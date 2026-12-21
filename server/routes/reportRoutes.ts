import { Router, Response } from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { authorize, requireApiScope } from '../middleware/authorize';
import { checkAIFeatureOrThrow } from '../lib/aiPermissions';
import {
  executeReportConfig,
  formatReportExportCsv,
  generateReportWithAI,
  getReportDependencies,
} from '../services/reportExecutionService';
import dotenv from 'dotenv';

dotenv.config();

const router = Router();

// GET all reports for the tenant
router.get('/', requireApiScope('read:reports'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;

    const reports = await db.report.findMany({
      where: { tenantId },
      orderBy: { updatedAt: 'desc' },
    });

    res.json(reports);
  } catch (err: any) {
    console.error('[ReportsAPI] GET / Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch reports' });
  }
});

// POST execute an ad-hoc report configuration (Report Studio live preview & sandbox)
router.post(
  '/execute',
  requireApiScope('execute:reports'),
  authorize('view:settings'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { config, filters, dateRange, maxRows } = req.body || {};

      if (!config || typeof config !== 'object') {
        return res.status(400).json({ error: 'Report config is required' });
      }

      const result = await executeReportConfig({
        db,
        tenantId,
        user: {
          uid: req.user?.uid || 'system',
          email: req.user?.email,
          isSuperAdmin: req.user?.isSuperAdmin,
        },
        config,
        filters: filters || {},
        dateRange,
        maxRows: Math.min(Number(maxRows || 2000), 5000),
      });

      res.json(result);
    } catch (err: any) {
      console.error('[ReportsAPI] POST /execute Error:', err);
      res.status(err.statusCode || 500).json({ error: err.message || 'Failed to execute report' });
    }
  }
);

// POST generate report with AI (dynamically grounded in tenant Modules, People, Queries & Connectors)
router.post(
  '/ai-builder',
  requireApiScope('write:reports'),
  authorize('manage:settings'),
  async (req: TenantRequest, res: Response) => {
    try {
      const { prompt } = req.body || {};
      const tenantId = req.tenantId;
      const userId = req.user?.uid;

      if (!tenantId) {
        return res.status(401).json({ error: 'Tenant context is required' });
      }
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Prompt is required' });
      }

      await checkAIFeatureOrThrow(tenantId, userId, 'ai:report_generator', req.db);

      const reportData = await generateReportWithAI({
        db: req.db!,
        tenantId,
        prompt: prompt.trim(),
      });

      res.json(reportData);
    } catch (err: any) {
      console.error('[ReportsAPI] AI Builder Error:', err);
      res.status(err.statusCode || 500).json({ error: err.message || 'Failed to generate report via Aurora AI.' });
    }
  }
);

// GET single report by ID
router.get('/:id', requireApiScope('read:reports'), async (req: TenantRequest, res: Response) => {
  try {
    const db = req.db!;
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const report = await db.report.findFirst({
      where: { id, tenantId },
    });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    res.json(report);
  } catch (err: any) {
    console.error('[ReportsAPI] GET /:id Error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch report' });
  }
});

// GET report dependencies (Where Used across Workspace Pages & Automations)
router.get(
  '/:id/dependencies',
  requireApiScope('read:reports'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const existing = await db.report.findFirst({ where: { id, tenantId } });
      if (!existing) {
        return res.status(404).json({ error: 'Report not found' });
      }

      const dependencies = await getReportDependencies(db, tenantId, id);
      res.json({ reportId: id, dependencies });
    } catch (err: any) {
      console.error('[ReportsAPI] GET /:id/dependencies Error:', err);
      res.status(500).json({ error: err.message || 'Failed to inspect report dependencies' });
    }
  }
);

// POST execute a saved report by ID (used by Workspace Pages, Preview & Developer API)
router.post(
  '/:id/execute',
  requireApiScope('execute:reports'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { filters, dateRange, maxRows } = req.body || {};

      const report = await db.report.findFirst({
        where: { id, tenantId },
      });

      if (!report) {
        return res.status(404).json({ error: 'Report not found' });
      }

      const result = await executeReportConfig({
        db,
        tenantId,
        user: {
          uid: req.user?.uid || 'system',
          email: req.user?.email,
          isSuperAdmin: req.user?.isSuperAdmin,
        },
        config: (report.config || { dataSource: { type: 'local', tables: [] }, widgets: [] }) as any,
        filters: filters || {},
        dateRange,
        maxRows: Math.min(Number(maxRows || 2000), 5000),
      });

      res.json({
        report: {
          id: report.id,
          name: report.name,
          description: report.description,
          status: report.status,
          updatedAt: report.updatedAt,
        },
        ...result,
      });
    } catch (err: any) {
      console.error('[ReportsAPI] POST /:id/execute Error:', err);
      res.status(err.statusCode || 500).json({ error: err.message || 'Failed to execute report' });
    }
  }
);

// POST export a saved report (CSV or JSON)
router.post(
  '/:id/export',
  requireApiScope('execute:reports'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { format = 'csv', filters, dateRange, widgetId } = req.body || {};

      const report = await db.report.findFirst({
        where: { id, tenantId },
      });

      if (!report) {
        return res.status(404).json({ error: 'Report not found' });
      }

      const result = await executeReportConfig({
        db,
        tenantId,
        user: {
          uid: req.user?.uid || 'system',
          email: req.user?.email,
          isSuperAdmin: req.user?.isSuperAdmin,
        },
        config: (report.config || { dataSource: { type: 'local', tables: [] }, widgets: [] }) as any,
        filters: filters || {},
        dateRange,
        maxRows: 5000,
      });

      const exportRows =
        widgetId && result.widgets[widgetId]
          ? result.widgets[widgetId].data.map((d) => ({
              Category: d.name,
              Value: d.value,
              Count: d.count,
            }))
          : result.rows;

      const safeFilename = String(report.name || 'report')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'report';

      if (String(format).toLowerCase() === 'json') {
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.json"`);
        return res.json({
          reportId: report.id,
          name: report.name,
          exportedAt: new Date().toISOString(),
          rowCount: exportRows.length,
          rows: exportRows,
        });
      }

      const csv = formatReportExportCsv(exportRows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.csv"`);
      return res.send(csv);
    } catch (err: any) {
      console.error('[ReportsAPI] POST /:id/export Error:', err);
      res.status(err.statusCode || 500).json({ error: err.message || 'Failed to export report' });
    }
  }
);

// POST duplicate a report
router.post(
  '/:id/duplicate',
  requireApiScope('write:reports'),
  authorize('manage:settings'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const existing = await db.report.findFirst({ where: { id, tenantId } });
      if (!existing) {
        return res.status(404).json({ error: 'Report not found' });
      }

      const createdBy = req.user?.email || req.user?.uid || 'System';
      const clone = await db.report.create({
        data: {
          tenantId,
          name: req.body?.name || `${existing.name} (Copy)`,
          description: existing.description || '',
          config: existing.config || { dataSource: { type: 'local', tables: [] }, widgets: [] },
          status: 'Draft',
          createdBy,
        },
      });

      res.status(201).json(clone);
    } catch (err: any) {
      console.error('[ReportsAPI] POST /:id/duplicate Error:', err);
      res.status(500).json({ error: err.message || 'Failed to duplicate report' });
    }
  }
);

// POST create a report
router.post(
  '/',
  requireApiScope('write:reports'),
  authorize('manage:settings'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { name, description, config, status } = req.body || {};

      if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Report name is required' });
      }

      const createdBy = req.user?.email || req.user?.uid || 'System';
      const report = await db.report.create({
        data: {
          tenantId,
          name: String(name).trim(),
          description: description || '',
          config: config || { dataSource: { type: 'local', tables: [] }, widgets: [] },
          status: status === 'Published' ? 'Published' : 'Draft',
          createdBy,
        },
      });

      res.status(201).json(report);
    } catch (err: any) {
      console.error('[ReportsAPI] POST / Error:', err);
      res.status(500).json({ error: err.message || 'Failed to create report' });
    }
  }
);

// PUT update a report
router.put(
  '/:id',
  requireApiScope('write:reports'),
  authorize('manage:settings'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const { name, description, config, status } = req.body || {};

      const existing = await db.report.findFirst({
        where: { id, tenantId },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Report not found' });
      }

      const updated = await db.report.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() || existing.name : existing.name,
          description: description !== undefined ? description : existing.description,
          config: config !== undefined ? config : existing.config,
          status: status !== undefined ? (status === 'Published' ? 'Published' : 'Draft') : existing.status,
        },
      });

      res.json(updated);
    } catch (err: any) {
      console.error('[ReportsAPI] PUT /:id Error:', err);
      res.status(500).json({ error: err.message || 'Failed to update report' });
    }
  }
);

// DELETE a report
router.delete(
  '/:id',
  requireApiScope('write:reports'),
  authorize('manage:settings'),
  async (req: TenantRequest, res: Response) => {
    try {
      const db = req.db!;
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const existing = await db.report.findFirst({
        where: { id, tenantId },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Report not found' });
      }

      await db.report.delete({
        where: { id: existing.id },
      });

      res.json({ success: true });
    } catch (err: any) {
      console.error('[ReportsAPI] DELETE /:id Error:', err);
      res.status(500).json({ error: err.message || 'Failed to delete report' });
    }
  }
);

export default router;
