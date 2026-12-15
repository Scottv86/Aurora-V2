import assert from 'assert';
import { authorize, requireApiScope } from '../server/middleware/authorize';
import { sanitizeHtml } from '../src/lib/sanitizeHtml';
import {
  WIDGET_CATALOG,
  PAGE_STARTER_TEMPLATES,
  normalizeWidgetLayout,
  isWidgetVisibleToUser,
} from '../src/components/Pages/widgetCatalog';
import { DEEP_BUILDER_SCHEMA_CONTRACTS } from '../server/services/builderSchemaContracts';
import { AURORA_BUILDER_SCHEMA_REFERENCE } from '../server/services/solutionSchemaReference';
import { runSolutionCriticAndRepair } from '../server/services/solutionCriticService';

function runMiddleware(mw: any, req: any): Promise<{ status: number; body: any; nextCalled: boolean }> {
  return new Promise((resolve) => {
    let resolved = false;
    const res = {
      status(code: number) {
        return {
          json(body: any) {
            if (!resolved) {
              resolved = true;
              resolve({ status: code, body, nextCalled: false });
            }
          },
        };
      },
    };
    const next = () => {
      if (!resolved) {
        resolved = true;
        resolve({ status: 200, body: null, nextCalled: true });
      }
    };
    Promise.resolve(mw(req, res, next)).catch((err) => {
      if (!resolved) {
        resolved = true;
        resolve({ status: 500, body: err?.message, nextCalled: false });
      }
    });
  });
}

async function run() {
  console.log('🧪 Running Pages Studio Security, RBAC, WYSIWYG & AI Sync Suite...\n');

  // 1. RBAC & Developer API Key Scope Enforcement
  const unauthRes = await runMiddleware(authorize('manage:pages'), { user: null });
  assert.strictEqual(unauthRes.status, 401, 'Unauthenticated request must return 401');

  const wrongScopeRead = await runMiddleware(requireApiScope('read:pages'), {
    user: { isApiKey: true, apiKeyScopes: ['read:workflows'] },
  });
  assert.strictEqual(wrongScopeRead.status, 403, 'API key without read:pages must be denied (403)');

  const readOnlyWrite = await runMiddleware(authorize('manage:pages'), {
    user: { isApiKey: true, apiKeyScopes: ['read:pages'] },
  });
  assert.strictEqual(readOnlyWrite.status, 403, 'Read-only pages API key must be denied on manage:pages');

  const validRead = await runMiddleware(requireApiScope('read:pages'), {
    user: { isApiKey: true, apiKeyScopes: ['read:pages'] },
  });
  assert.strictEqual(validRead.nextCalled, true, 'API key with read:pages must pass read gate');

  const validWrite = await runMiddleware(authorize('manage:pages'), {
    user: { isApiKey: true, apiKeyScopes: ['write:pages'] },
  });
  assert.strictEqual(validWrite.nextCalled, true, 'API key with write:pages must pass manage:pages gate');

  const superAdminPass = await runMiddleware(authorize('manage:pages'), {
    user: { isSuperAdmin: true },
  });
  assert.strictEqual(superAdminPass.nextCalled, true, 'SuperAdmin must pass manage:pages gate');
  console.log('  ✅ RBAC & API key scope enforcement (read:pages / write:pages / manage:pages) verified');

  // 2. Legacy Layout Normalization & Clamping
  const normalized = normalizeWidgetLayout(
    { id: 'w1', type: 'chart', name: 'Legacy Chart', layout: { x: 2, y: 4, w: 18, h: 6 }, config: { chartType: 'line' } },
    0
  );
  assert.strictEqual(normalized.x, 2);
  assert.strictEqual(normalized.y, 4);
  assert.strictEqual(normalized.w, 12, 'Width must be clamped to 12 columns');
  assert.strictEqual(normalized.h, 6);
  assert.strictEqual(normalized.title, 'Legacy Chart');
  assert.strictEqual((normalized as any).layout, undefined, 'Legacy nested layout should be removed');
  console.log('  ✅ Widget layout normalization & 12-column clamping verified');

  // 3. Per-Widget RBAC Visibility
  const restrictedWidget = {
    id: 'w-sec',
    type: 'stats-grid',
    properties: { visibility: { mode: 'restricted', allowedRoles: ['finance'], allowedTeams: ['team-1'] } },
  };
  assert.strictEqual(isWidgetVisibleToUser(restrictedWidget, { role: 'staff', teamIds: [] }, false), false);
  assert.strictEqual(isWidgetVisibleToUser(restrictedWidget, { role: 'finance', teamIds: [] }, false), true);
  assert.strictEqual(isWidgetVisibleToUser(restrictedWidget, { role: 'staff', teamIds: ['team-1'] }, false), true);
  assert.strictEqual(isWidgetVisibleToUser(restrictedWidget, { role: 'staff', teamIds: [] }, true), true, 'Admins bypass widget visibility');
  console.log('  ✅ Per-widget RBAC visibility evaluation verified');

  // 4. XSS Sanitization on Rich Text / Noticeboard
  const dirty = '<p>Hello</p><script>alert("xss")</script><img src=x onerror="alert(1)"><a href="javascript:evil()">Click</a>';
  const clean = sanitizeHtml(dirty);
  assert.ok(!clean.includes('<script'), 'Script tags must be stripped');
  assert.ok(!clean.includes('onerror'), 'Inline event handlers must be stripped');
  assert.ok(!clean.includes('javascript:'), 'javascript: URLs must be stripped');
  assert.ok(clean.includes('<p>Hello</p>'), 'Safe HTML must be preserved');
  console.log('  ✅ XSS sanitization verified');

  // 5. Starter Templates Integrity
  for (const tpl of PAGE_STARTER_TEMPLATES) {
    const built = tpl.buildWidgets();
    assert.ok(Array.isArray(built), `Template ${tpl.id} must return widget array`);
  }
  console.log(`  ✅ All ${PAGE_STARTER_TEMPLATES.length} starter templates verified`);

  // 6. Solution Studio AI Sync (Zero Drift Check)
  const catalogTypes = WIDGET_CATALOG.map((w) => w.type);
  const contractTypes: string[] = DEEP_BUILDER_SCHEMA_CONTRACTS.PAGE.widgetTypes;
  for (const t of catalogTypes) {
    assert.ok(contractTypes.includes(t), `DEEP_BUILDER_SCHEMA_CONTRACTS.PAGE missing widget type: ${t}`);
    assert.ok(AURORA_BUILDER_SCHEMA_REFERENCE.includes(`"${t}"`), `solutionSchemaReference missing widget type: ${t}`);
  }

  const pageArtifact = {
    id: 'pg1',
    type: 'PAGE',
    name: 'Ops Home',
    content: {
      widgets: [{ id: 'w1', type: 'kpi', title: 'Legacy KPI', layout: { x: 0, y: 0, w: 6, h: 4 } }],
    },
  };
  runSolutionCriticAndRepair(
    { patches: [{ op: 'add_component', artifact: pageArtifact }] } as any,
    { existingArtifacts: [] } as any
  );
  const repairedWidget: any = pageArtifact.content.widgets[0];
  assert.strictEqual(repairedWidget.type, 'global-metric', 'Critic must upgrade legacy kpi -> global-metric');
  assert.strictEqual(repairedWidget.x, 0);
  assert.strictEqual(repairedWidget.w, 6);
  assert.strictEqual(repairedWidget.layout, undefined, 'Critic must flatten legacy nested layout');
  console.log(`  ✅ Solution Studio AI Sync verified across all ${catalogTypes.length} canonical widget types & critic auto-repair`);

  console.log('\n🎉 All Pages Studio enterprise checks passed!');
}

run().catch((err) => {
  console.error('❌ Pages Studio test failed:', err);
  process.exit(1);
});
