import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  KpiDefinition,
  KpiEvaluationResult,
  KpiEvaluationContext,
  KpiEmbedErrorCode
} from '../types/kpi';
import { KpiService } from '../services/kpiService';

export interface UseGlobalMetricOptions {
  tenantId: string;
  kpiId?: string;
  context?: KpiEvaluationContext;
  /** Skip network fetching when controlled data is passed (e.g., Metric Studio preview) */
  disabled?: boolean;
  /** Public/external portal mode (uses /api/kpis/public/:slug without workspace auth) */
  publicMode?: boolean;
}

export interface UseGlobalMetricState {
  kpi: KpiDefinition | null;
  result: KpiEvaluationResult | null;
  loading: boolean;
  evaluating: boolean;
  error: string | null;
  errorCode: KpiEmbedErrorCode | null;
  refresh: () => Promise<void>;
}

export function useGlobalMetric({
  tenantId,
  kpiId,
  context,
  disabled = false,
  publicMode = false
}: UseGlobalMetricOptions): UseGlobalMetricState {
  const [kpi, setKpi] = useState<KpiDefinition | null>(null);
  const [result, setResult] = useState<KpiEvaluationResult | null>(null);
  const [loading, setLoading] = useState<boolean>(!disabled && Boolean(kpiId));
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<KpiEmbedErrorCode | null>(null);

  const contextKey = useMemo(() => JSON.stringify(context || null), [context]);

  const load = useCallback(
    async (forceRefresh: boolean = false) => {
      if (disabled || !kpiId) {
        setLoading(false);
        return;
      }
      if (forceRefresh) {
        setEvaluating(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setErrorCode(null);

      try {
        const parsedContext: KpiEvaluationContext | undefined = contextKey && contextKey !== 'null'
          ? JSON.parse(contextKey)
          : undefined;

        const payload = publicMode
          ? await KpiService.evaluatePublicKpi(tenantId, kpiId, parsedContext?.portalAccountId)
          : await KpiService.requestMetric(tenantId, kpiId, parsedContext, forceRefresh);

        setKpi(payload.definition || null);
        setResult(payload.result || null);
        if (payload.error) {
          setError(payload.error.message);
          setErrorCode(payload.error.code);
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load metric');
        setErrorCode('EVALUATION_ERROR');
      } finally {
        setLoading(false);
        setEvaluating(false);
      }
    },
    [tenantId, kpiId, contextKey, disabled, publicMode]
  );

  useEffect(() => {
    let active = true;
    if (disabled || !kpiId) {
      setLoading(false);
      return;
    }

    const run = async () => {
      setLoading(true);
      setError(null);
      setErrorCode(null);
      try {
        const parsedContext: KpiEvaluationContext | undefined = contextKey && contextKey !== 'null'
          ? JSON.parse(contextKey)
          : undefined;

        const payload = publicMode
          ? await KpiService.evaluatePublicKpi(tenantId, kpiId, parsedContext?.portalAccountId)
          : await KpiService.requestMetric(tenantId, kpiId, parsedContext, false);

        if (!active) return;
        setKpi(payload.definition || null);
        setResult(payload.result || null);
        if (payload.error) {
          setError(payload.error.message);
          setErrorCode(payload.error.code);
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Failed to load metric');
        setErrorCode('EVALUATION_ERROR');
      } finally {
        if (active) setLoading(false);
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [tenantId, kpiId, contextKey, disabled, publicMode]);

  const refresh = useCallback(async () => {
    await load(true);
  }, [load]);

  return { kpi, result, loading, evaluating, error, errorCode, refresh };
}
