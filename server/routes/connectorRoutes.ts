import express from 'express';
import { TenantRequest, requireTenantAdmin } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { encryptSecret } from '../lib/crypto';
import { safeFetch } from '../lib/ssrfGuard';
import {
  sanitizeConnectorConfig,
  parseCurlCommand,
  parseOpenApiSpec,
  TENANT_CONFIG_OVERRIDE_KEY,
  extractTenantConfigOverride,
  mergeConnectorEffectiveConfig,
} from '../services/connectorExecutionService';

const router = express.Router();

/**
 * Helper to verify tenant access to a connector (global official or owned by tenant).
 */
async function findAccessibleConnector(connectorId: string, tenantId: string) {
  const connector = await globalPrisma.nexusConnector.findUnique({
    where: { id: connectorId },
  });
  if (!connector) return null;
  if (connector.tenantId !== null && connector.tenantId !== tenantId) {
    return null;
  }
  return connector;
}

// GET all connectors (Registry + Tenant activations, with official defaults & tenant overrides merged)
router.get('/', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;

    const rawRegistry = await globalPrisma.nexusConnector.findMany({
      where: {
        OR: [{ tenantId: null }, { tenantId }],
      },
      orderBy: { name: 'asc' },
    });

    const rawActive = await db.tenantConnector.findMany({
      where: { tenantId },
      include: {
        connector: true,
        secrets: true,
      },
    });

    const overrideByConnectorId = new Map<string, any>();
    const active = rawActive.map((ac: any) => {
      const override = extractTenantConfigOverride(ac.secrets || []);
      if (override) overrideByConnectorId.set(ac.connectorId, override);
      return {
        ...ac,
        secrets: (ac.secrets || [])
          .filter((s: any) => s.secretKey !== TENANT_CONFIG_OVERRIDE_KEY)
          .map((s: any) => ({ secretKey: s.secretKey, updatedAt: s.updatedAt })),
      };
    });

    const registry = rawRegistry.map((conn: any) => {
      const merged = mergeConnectorEffectiveConfig(conn, overrideByConnectorId.get(conn.id));
      return {
        ...conn,
        config: merged.config,
        ioSchema: merged.ioSchema,
      };
    });

    res.json({ registry, active });
  } catch (err: any) {
    console.error('[ConnectorsAPI] GET / Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch connectors' });
  }
});

// GET single connector details + tenant activation state (with official defaults & tenant overrides merged)
router.get('/:id', async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;
    const { id } = req.params;

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    const rawActivation = await db.tenantConnector.findUnique({
      where: { tenantId_connectorId: { tenantId, connectorId: id } },
      include: { secrets: true },
    });

    const override = rawActivation ? extractTenantConfigOverride(rawActivation.secrets || []) : null;
    const merged = mergeConnectorEffectiveConfig(connector, override);

    const activation = rawActivation
      ? {
          ...rawActivation,
          secrets: (rawActivation.secrets || [])
            .filter((s: any) => s.secretKey !== TENANT_CONFIG_OVERRIDE_KEY)
            .map((s: any) => ({ secretKey: s.secretKey, updatedAt: s.updatedAt })),
        }
      : null;

    res.json({
      connector: { ...connector, config: merged.config, ioSchema: merged.ioSchema },
      activation,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load connector' });
  }
});

// ACTIVATE a connector
router.post('/:id/activate', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found in registry' });
    }

    const tenantConnector = await db.tenantConnector.upsert({
      where: {
        tenantId_connectorId: { tenantId, connectorId: id },
      },
      update: { isActive: true },
      create: {
        tenantId,
        connectorId: id,
        isActive: true,
        displayName: connector.name,
      },
      include: {
        secrets: { select: { secretKey: true, updatedAt: true } },
      },
    });

    res.json(tenantConnector);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DEACTIVATE a connector
router.post('/:id/deactivate', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    await db.tenantConnector.updateMany({
      where: { tenantId, connectorId: id },
      data: { isActive: false },
    });

    res.json({ success: true, isActive: false });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// TOGGLE activation state for a connector
router.post('/:id/toggle', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    const existing = await db.tenantConnector.findUnique({
      where: { tenantId_connectorId: { tenantId, connectorId: id } },
    });

    const nextActive = existing ? !existing.isActive : true;

    const updated = await db.tenantConnector.upsert({
      where: { tenantId_connectorId: { tenantId, connectorId: id } },
      update: { isActive: nextActive },
      create: {
        tenantId,
        connectorId: id,
        isActive: nextActive,
        displayName: connector.name,
      },
      include: {
        secrets: { select: { secretKey: true, updatedAt: true } },
      },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE config (encrypted secrets)
router.put('/:id/config', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { secrets, displayName } = req.body || {};

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    // Ensure TenantConnector exists before storing secrets
    const tenantConnector = await db.tenantConnector.upsert({
      where: { tenantId_connectorId: { tenantId, connectorId: id } },
      update: {
        ...(displayName ? { displayName: String(displayName) } : {}),
      },
      create: {
        tenantId,
        connectorId: id,
        isActive: false,
        displayName: displayName ? String(displayName) : connector.name,
      },
    });

    if (secrets && typeof secrets === 'object') {
      for (const [key, value] of Object.entries(secrets)) {
        if (key === TENANT_CONFIG_OVERRIDE_KEY) continue;
        if (value === undefined || value === null || String(value).trim() === '') continue;
        const encrypted = encryptSecret(String(value));
        await db.tenantConnectorSecret.upsert({
          where: {
            tenantConnectorId_secretKey: {
              tenantConnectorId: tenantConnector.id,
              secretKey: key,
            },
          },
          update: { secretValue: encrypted.encryptedKey },
          create: {
            tenantConnectorId: tenantConnector.id,
            secretKey: key,
            secretValue: encrypted.encryptedKey,
          },
        });
      }
    }

    const refreshed = await db.tenantConnector.findUnique({
      where: { id: tenantConnector.id },
      include: {
        secrets: {
          where: { secretKey: { not: TENANT_CONFIG_OVERRIDE_KEY } },
          select: { secretKey: true, updatedAt: true },
        },
      },
    });

    res.json({ success: true, activation: refreshed });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE / REVOKE a single vaulted secret key
router.delete('/:id/secrets/:secretKey', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id, secretKey } = req.params;

    if (secretKey === TENANT_CONFIG_OVERRIDE_KEY) {
      return res.status(400).json({ error: 'Reserved internal key cannot be revoked directly.' });
    }

    const tenantConnector = await db.tenantConnector.findUnique({
      where: { tenantId_connectorId: { tenantId, connectorId: id } },
    });
    if (!tenantConnector) {
      return res.status(404).json({ error: 'Connector activation not found' });
    }

    await db.tenantConnectorSecret.deleteMany({
      where: {
        tenantConnectorId: tenantConnector.id,
        secretKey,
      },
    });

    res.json({ success: true, revokedKey: secretKey });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET logs for a specific connector (admin-only to prevent operational/audit leakage)
router.get('/:id/logs', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined;

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector && !id.startsWith('webhook_')) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    const where: any = { tenantId, connectorId: id };
    if (statusFilter === 'SUCCESS' || statusFilter === 'ERROR') {
      where.status = statusFilter;
    }

    const logs = await db.connectorLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: 100,
    });

    res.json(logs);
  } catch (err: any) {
    console.error('[ConnectorsAPI] GET /:id/logs Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch logs' });
  }
});

// GET dependencies ("Where Used") across Modules, Automations, Workflows, Global Lists & Saved Queries
router.get('/:id/dependencies', async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const connector = await findAccessibleConnector(id, tenantId);
    if (!connector) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    const [modules, automations, workflows, globalLists, savedQueries] = await Promise.all([
      db.module.findMany({ where: { tenantId }, select: { id: true, name: true, slug: true, config: true } }).catch(() => []),
      db.automation.findMany({ where: { tenantId }, select: { id: true, name: true, isActive: true, actions: true, triggers: true } }).catch(() => []),
      db.workflow.findMany({ where: { tenantId }, select: { id: true, name: true, steps: true, config: true } }).catch(() => []),
      (db as any).globalList?.findMany?.({ where: { tenantId }, select: { id: true, name: true, config: true } }).catch(() => []) ?? [],
      (db as any).savedQuery?.findMany?.({ where: { tenantId }, select: { id: true, name: true, connectorId: true } }).catch(() => []) ?? [],
    ]);

    const references: Array<{
      assetType: 'module' | 'automation' | 'workflow' | 'global_list' | 'saved_query';
      id: string;
      name: string;
      detail: string;
      route: string;
    }> = [];

    // 1. Modules (fields, connectorMappings, dataPopulationRules)
    for (const mod of modules) {
      const cfg = (mod.config as any) || {};
      const layoutStr = JSON.stringify(cfg.layout || cfg.fields || []);
      const hasMapping = Boolean(cfg.connectorMappings?.[id]);
      const hasRule = Array.isArray(cfg.dataPopulationRules) && cfg.dataPopulationRules.some((r: any) => r.connectorId === id);
      const hasFieldRef = layoutStr.includes(`"connectorId":"${id}"`);

      if (hasMapping || hasRule || hasFieldRef) {
        const reasons: string[] = [];
        if (hasFieldRef) reasons.push('Lookup / Connector field');
        if (hasMapping) reasons.push('Data mapping');
        if (hasRule) reasons.push('Auto-fill rule');
        references.push({
          assetType: 'module',
          id: mod.id,
          name: mod.name,
          detail: reasons.join(' · '),
          route: `/workspace/settings/platform-modules/module-builder/${mod.id}`,
        });
      }
    }

    // 2. Automations
    for (const auto of automations) {
      const actionsStr = JSON.stringify(auto.actions || []);
      if (actionsStr.includes(id)) {
        references.push({
          assetType: 'automation',
          id: auto.id,
          name: auto.name,
          detail: auto.isActive ? 'Active Automation action' : 'Inactive Automation action',
          route: `/workspace/settings/platform-modules/automation-management`,
        });
      }
    }

    // 3. Workflows
    for (const wf of workflows) {
      const wfStr = JSON.stringify({ steps: wf.steps, config: wf.config });
      if (wfStr.includes(id)) {
        references.push({
          assetType: 'workflow',
          id: wf.id,
          name: wf.name,
          detail: 'Workflow step action',
          route: `/workspace/settings/platform-modules/workflows-library`,
        });
      }
    }

    // 4. Global Lists (connectorSync)
    for (const gl of globalLists) {
      const glCfg = (gl.config as any) || {};
      if (glCfg.connectorSync?.tenantConnectorId === id || glCfg.connectorSync?.connectorId === id) {
        references.push({
          assetType: 'global_list',
          id: gl.id,
          name: gl.name,
          detail: `Synced Global List (${glCfg.connectorSync.schedule || 'manual'})`,
          route: `/workspace/settings/platform-modules/global-lists`,
        });
      }
    }

    // 5. Saved Queries
    for (const sq of savedQueries) {
      if (sq.connectorId === id) {
        references.push({
          assetType: 'saved_query',
          id: sq.id,
          name: sq.name,
          detail: 'Query data source',
          route: `/workspace/settings/platform-modules/query-builder`,
        });
      }
    }

    res.json({
      connectorId: id,
      count: references.length,
      references,
    });
  } catch (err: any) {
    console.error('[ConnectorsAPI] GET /:id/dependencies Error:', err);
    res.status(500).json({ error: err.message || 'Failed to inspect dependencies' });
  }
});

// CREATE a custom declarative HTTP connector
router.post('/custom', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { name, icon, category, ioSchema, edgeFunctionLogic, config, description } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Connector name is required.' });
    }

    if (edgeFunctionLogic || config?.edgeFunctionLogic) {
      return res.status(400).json({
        error: 'Arbitrary script evaluation is disabled for security. Specify declarative HTTP endpoint settings in config.url.',
      });
    }

    const sanitizedConfig = sanitizeConnectorConfig(config);
    // Ensure config.url / method / auth are normalized if passed in ioSchema
    if (!sanitizedConfig.url && ioSchema?.endpointUrl) {
      sanitizedConfig.url = ioSchema.endpointUrl;
    }
    if (!sanitizedConfig.method && ioSchema?.method) {
      sanitizedConfig.method = ioSchema.method;
    }
    if (!sanitizedConfig.auth && ioSchema?.authType) {
      sanitizedConfig.auth = { type: ioSchema.authType };
    }
    if (description && !sanitizedConfig.description) {
      sanitizedConfig.description = description;
    }
    if (!sanitizedConfig.version) {
      sanitizedConfig.version = '1.0.0';
    }

    const connector = await globalPrisma.nexusConnector.create({
      data: {
        name: name.trim(),
        icon: icon || 'Plug',
        category: category || 'Custom REST',
        ioSchema: ioSchema || { inputs: [], outputs: [], config: [] },
        isCustom: true,
        tenantId,
        config: sanitizedConfig,
        edgeFunctionUrl: '/api/nexus-proxy/execute',
      },
    });

    const tenantConnector = await db.tenantConnector.create({
      data: {
        tenantId,
        connectorId: connector.id,
        isActive: true,
        displayName: connector.name,
      },
      include: {
        secrets: { select: { secretKey: true, updatedAt: true } },
      },
    });

    res.status(201).json({ connector, activation: tenantConnector });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE a connector (custom connector directly, or tenant-isolated override for official connectors)
router.put('/:id', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;
    const { id } = req.params;
    const { name, icon, category, ioSchema, config, edgeFunctionLogic } = req.body || {};

    const existing = await findAccessibleConnector(id, tenantId);
    if (!existing) {
      return res.status(404).json({ error: 'Connector not found.' });
    }

    if (edgeFunctionLogic || config?.edgeFunctionLogic) {
      return res.status(400).json({
        error: 'Arbitrary script evaluation is disabled for security.',
      });
    }

    // Tenant-owned custom connector: update NexusConnector directly
    if (existing.isCustom && existing.tenantId === tenantId) {
      const mergedConfig =
        config !== undefined
          ? sanitizeConnectorConfig({ ...((existing.config as any) || {}), ...config })
          : sanitizeConnectorConfig(existing.config);

      const updated = await globalPrisma.nexusConnector.update({
        where: { id },
        data: {
          ...(name ? { name: String(name).trim() } : {}),
          ...(icon ? { icon: String(icon) } : {}),
          ...(category ? { category: String(category) } : {}),
          ...(ioSchema !== undefined ? { ioSchema } : {}),
          config: mergedConfig,
        },
      });

      if (name) {
        await db.tenantConnector.updateMany({
          where: { tenantId, connectorId: id },
          data: { displayName: String(name).trim() },
        });
      }

      return res.json(updated);
    }

    // Global official connector: persist tenant-isolated config/schema override (never mutates global row)
    const tenantConnector = await db.tenantConnector.upsert({
      where: { tenantId_connectorId: { tenantId, connectorId: id } },
      update: {},
      create: {
        tenantId,
        connectorId: id,
        isActive: false,
        displayName: existing.name,
      },
      include: { secrets: true },
    });

    const prevOverride = extractTenantConfigOverride(tenantConnector.secrets || []) || {};
    const nextOverride = {
      config:
        config !== undefined
          ? sanitizeConnectorConfig({ ...(prevOverride.config || {}), ...config })
          : prevOverride.config,
      ioSchema:
        ioSchema !== undefined
          ? { ...(prevOverride.ioSchema || {}), ...ioSchema }
          : prevOverride.ioSchema,
    };

    const encryptedOverride = encryptSecret(JSON.stringify(nextOverride));
    await db.tenantConnectorSecret.upsert({
      where: {
        tenantConnectorId_secretKey: {
          tenantConnectorId: tenantConnector.id,
          secretKey: TENANT_CONFIG_OVERRIDE_KEY,
        },
      },
      update: { secretValue: encryptedOverride.encryptedKey },
      create: {
        tenantConnectorId: tenantConnector.id,
        secretKey: TENANT_CONFIG_OVERRIDE_KEY,
        secretValue: encryptedOverride.encryptedKey,
      },
    });

    const merged = mergeConnectorEffectiveConfig(existing, nextOverride);
    res.json({
      ...existing,
      config: merged.config,
      ioSchema: merged.ioSchema,
      isTenantOverride: true,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE a custom connector (enforces tenant ownership)
router.delete('/:id', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const tenantId = req.tenantId!;
    const db = req.db!;
    const { id } = req.params;

    const existing = await globalPrisma.nexusConnector.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Connector not found' });
    }

    // If official global connector, only remove tenant activation (never delete global record)
    if (!existing.isCustom || existing.tenantId !== tenantId) {
      await db.tenantConnector.deleteMany({
        where: { tenantId, connectorId: id },
      });
      return res.json({ success: true, mode: 'deactivated_global' });
    }

    // Custom tenant-owned connector: remove activation & connector
    await db.tenantConnector.deleteMany({
      where: { tenantId, connectorId: id },
    });
    await globalPrisma.nexusConnector.delete({ where: { id } });

    res.json({ success: true, mode: 'deleted_custom' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PARSE cURL command into declarative connector draft
router.post('/parse-curl', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const { curl } = req.body || {};
    if (!curl || typeof curl !== 'string') {
      return res.status(400).json({ error: 'A cURL command string is required.' });
    }
    const parsed = parseCurlCommand(curl);
    res.json(parsed);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to parse cURL command.' });
  }
});

// IMPORT OpenAPI 3.x / Swagger 2.0 specification (from URL or raw JSON)
router.post('/import-openapi', requireTenantAdmin, async (req: TenantRequest, res) => {
  try {
    const { specUrl, specJson } = req.body || {};
    let spec: any = null;

    if (specUrl && typeof specUrl === 'string') {
      const fetchRes = await safeFetch(specUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!fetchRes.ok) {
        return res.status(400).json({ error: `Failed to fetch OpenAPI spec (HTTP ${fetchRes.status}).` });
      }
      spec = await fetchRes.json();
    } else if (specJson) {
      spec = typeof specJson === 'string' ? JSON.parse(specJson) : specJson;
    } else {
      return res.status(400).json({ error: 'Provide either specUrl or specJson.' });
    }

    const parsed = parseOpenApiSpec(spec);
    res.json(parsed);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to parse OpenAPI specification.' });
  }
});

export default router;
