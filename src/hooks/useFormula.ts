import { useState, useEffect, useMemo } from 'react';
import { createFormulaContext } from '../lib/formulaEngine';
import { fetchGlobalListRowsByName } from '../lib/globalListLookup';
import { getFieldValue } from '../lib/utils';
import { usePlatform } from './usePlatform';
import { useAuth } from './useAuth';

/**
 * Hook to evaluate formulas with support for Global List VLOOKUPs.
 * Used in FieldInput for live previews in record views.
 */
// Tenant-scoped global cache for global list data to share across hook instances
const globalListCache = new Map<string, any[]>();
const pendingListRequests = new Map<string, Promise<any[]>>();

const getCacheKey = (tenantId: string | undefined, name: string) =>
  `${tenantId || 'default'}:${name.trim().toLowerCase()}`;

export const useFormula = (formula: string, recordData: Record<string, any>, fields: any[] = []) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [localCache, setLocalCache] = useState<Record<string, any[]>>({});
  const [isFetching, setIsFetching] = useState(false);

  // 1. Detect VLOOKUP lists in formula
  const listNames = useMemo(() => {
    const names = new Set<string>();
    let match;
    const regex = /VLOOKUP\s*\(\s*[\s\S]*?\s*,\s*['"]([^'"]+)['"]/gi;
    while ((match = regex.exec(formula)) !== null) {
      names.add(match[1]);
    }
    return Array.from(names);
  }, [formula]);

  // Sync local state with global cache when listNames or tenant changes
  useEffect(() => {
    const newLocal: Record<string, any[]> = {};
    let changed = false;
    listNames.forEach(name => {
      const key = getCacheKey(tenant?.id, name);
      if (globalListCache.has(key)) {
        const cached = globalListCache.get(key)!;
        if (localCache[name] !== cached) {
          newLocal[name] = cached;
          changed = true;
        } else {
          newLocal[name] = localCache[name];
        }
      } else if (localCache[name]) {
        newLocal[name] = localCache[name];
      }
    });
    if (changed) setLocalCache(newLocal);
  }, [listNames.join(','), tenant?.id]);

  // Map slugs and labels to fields for resolution (case-insensitive & trimmed)
  const { slugMap, labelMap, fieldByIdMap } = useMemo(() => {
    const slugs: Record<string, any> = {};
    const labels: Record<string, any> = {};
    const byId: Record<string, any> = {};

    fields.forEach(f => {
      if (f.id) byId[f.id] = f;
      if (f.name) {
        slugs[f.name.toLowerCase().trim()] = f;
      }
      if (f.label) {
        labels[f.label.toLowerCase().trim()] = f;
      }
    });

    return { slugMap: slugs, labelMap: labels, fieldByIdMap: byId };
  }, [fields]);

  // 2. Fetch missing lists
  useEffect(() => {
    if (!listNames.length) return;

    const fetchMissing = async () => {
      const missing = listNames.filter(name => !globalListCache.has(getCacheKey(tenant?.id, name)));
      if (missing.length === 0) {
        const needsSync = listNames.some(name => !localCache[name]);
        if (needsSync) {
          const newLocal: Record<string, any[]> = {};
          listNames.forEach(name => {
            const key = getCacheKey(tenant?.id, name);
            if (globalListCache.has(key)) newLocal[name] = globalListCache.get(key)!;
          });
          setLocalCache(newLocal);
        }
        return;
      }

      setIsFetching(true);
      try {
        for (const name of missing) {
          const key = getCacheKey(tenant?.id, name);
          if (pendingListRequests.has(key)) {
            await pendingListRequests.get(key);
            continue;
          }

          const fetchPromise = (async () => {
            try {
              const transformed = await fetchGlobalListRowsByName(name, {
                token: session?.access_token,
                tenantId: tenant?.id,
              });
              globalListCache.set(key, transformed);
              return transformed;
            } finally {
              pendingListRequests.delete(key);
            }
          })();

          pendingListRequests.set(key, fetchPromise);
          await fetchPromise;
        }

        const finalLocal: Record<string, any[]> = {};
        listNames.forEach(name => {
          const key = getCacheKey(tenant?.id, name);
          if (globalListCache.has(key)) finalLocal[name] = globalListCache.get(key)!;
        });
        setLocalCache(finalLocal);
      } catch (err) {
        console.error('[useFormula] Fetch Error:', err);
      } finally {
        setIsFetching(false);
      }
    };

    fetchMissing();
  }, [listNames.join(','), tenant?.id, session?.access_token]);

  // 3. Evaluate Formula
  const result = useMemo(() => {
    if (!formula) return null;

    const hasAllLists = listNames.every(
      name => !!localCache[name] || globalListCache.has(getCacheKey(tenant?.id, name))
    );
    if (!hasAllLists) return null;

    try {
      let executable = formula.replace(/\{([^{}]+)\}/g, (_match, identifier) => {
        const normalized = identifier.toLowerCase().trim();

        // Priority: Slug -> ID -> Label
        const matchedField =
          slugMap[normalized] ||
          fieldByIdMap[identifier] ||
          labelMap[normalized];

        const targetId = matchedField?.id || identifier;

        // Resolve from root OR nested field groups
        let val = getFieldValue(recordData, targetId, matchedField?.name);
        if (val === undefined) {
          val = recordData[normalized] ?? recordData[identifier];
        }

        if (val === undefined || val === null) return 'null';
        return isNaN(Number(val)) || String(val).trim() === ''
          ? `"${val.toString().replace(/"/g, '\\"')}"`
          : val;
      });

      // Logical operators fix
      executable = executable.replace(/==/g, '===');

      const context = createFormulaContext({
        getGlobalListItems: (name) => {
          if (localCache[name]) return localCache[name];
          const key = getCacheKey(tenant?.id, name);
          if (globalListCache.has(key)) return globalListCache.get(key)!;
          const lower = String(name).trim().toLowerCase();
          const matchEntry = Object.entries(localCache).find(([k]) => k.trim().toLowerCase() === lower);
          return matchEntry ? matchEntry[1] : [];
        },
      });

      // eslint-disable-next-line no-new-func
      const func = new Function(...Object.keys(context), `return ${executable}`);
      const evalResult = func(...Object.values(context));

      return evalResult;
    } catch (err) {
      console.error('[useFormula] Eval Error:', err);
      return null;
    }
  }, [formula, recordData, listNames, localCache, slugMap, labelMap, fieldByIdMap, tenant?.id]);

  return {
    result,
    isFetching,
    hasAllData: listNames.every(
      name => !!localCache[name] || globalListCache.has(getCacheKey(tenant?.id, name))
    ),
  };
};
