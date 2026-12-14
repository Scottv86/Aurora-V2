import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { executeConnectorRequest } from '../services/connectorExecutionService';

const router = express.Router();

router.post('/execute', async (req: TenantRequest, res) => {
  const db = req.db!;
  const tenantId = req.tenantId!;
  const { connectorId, payload, moduleId, actionId, test, noReshape } = req.body || {};

  if (!connectorId || typeof connectorId !== 'string') {
    return res.status(400).json({ error: 'connectorId is required.' });
  }

  try {
    const isAdmin =
      req.tenantRole === 'OWNER' ||
      req.tenantRole === 'ADMIN' ||
      req.user?.isSuperAdmin === true;

    const result = await executeConnectorRequest({
      db,
      tenantId,
      connectorId,
      payload: payload && typeof payload === 'object' ? payload : {},
      moduleId,
      actionId,
      test: test === true,
      noReshape: noReshape === true,
      allowInactiveForTest: test === true && isAdmin,
      source: test === true ? 'test' : 'proxy',
    });

    return res.json(result);
  } catch (err: any) {
    const status = typeof err?.status === 'number' ? err.status : 500;
    return res.status(status).json({
      success: false,
      error: err?.message || 'Connector execution failed',
      httpStatus: status,
      durationMs: err?.durationMs,
      attempts: err?.attempts,
      requestPreview: err?.requestPreview,
    });
  }
});

export default router;
