import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../config';
import { usePlatform } from './usePlatform';
import { useAuth } from './useAuth';

export interface ActionPickerData {
  modules: any[];
  automations: any[];
  workflows: any[];
  agents: any[];
  connectors: any[];
  queues: any[];
  docTemplates: any[];
  members: any[];
  teams: any[];
  positions: any[];
  rulesets: any[];
  savedQueries: any[];
  kpis: any[];
  forms: any[];
  loading: boolean;
}

/**
 * Shared tenant-scoped registry hook for Workflow Studio and Automations Studio.
 * Fetches all supporting pickers (automations, workflows, AI agents, connectors,
 * queues, document templates, and workforce registries) in parallel.
 */
export function useActionPickerData(): ActionPickerData {
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();

  const [automations, setAutomations] = useState<any[]>([]);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [connectors, setConnectors] = useState<any[]>([]);
  const [queues, setQueues] = useState<any[]>([]);
  const [docTemplates, setDocTemplates] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [rulesets, setRulesets] = useState<any[]>([]);
  const [savedQueries, setSavedQueries] = useState<any[]>([]);
  const [kpis, setKpis] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadAll = async () => {
      const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN;
      if (!tenant?.id || !token) return;
      setLoading(true);
      const headers: Record<string, string> = {
        'x-tenant-id': tenant.id,
        Authorization: `Bearer ${token}`,
      };

      const fetchList = async (path: string): Promise<any[]> => {
        try {
          const r = await fetch(`${API_BASE_URL}${path}`, { headers });
          if (r.ok) {
            const d = await r.json();
            return Array.isArray(d)
              ? d
              : Array.isArray(d?.items)
                ? d.items
                : Array.isArray(d?.data)
                  ? d.data
                  : [];
          }
        } catch {
          // Non-fatal fallback to empty list
        }
        return [];
      };

      const [
        autoList,
        wfList,
        connList,
        queueList,
        tmplList,
        memberList,
        teamList,
        posList,
        ruleList,
        queryList,
        kpiList,
        formList,
      ] = await Promise.all([
        fetchList('/api/automations'),
        fetchList('/api/workflows'),
        fetchList('/api/connectors'),
        fetchList('/api/queues'),
        fetchList('/api/data/document-templates'),
        fetchList('/api/members'),
        fetchList('/api/teams'),
        fetchList('/api/positions'),
        fetchList('/api/validations'),
        fetchList('/api/saved-queries'),
        fetchList('/api/kpis'),
        fetchList('/api/forms'),
      ]);

      // AI Agents are stored as synthetic workforce members on /api/members
      const agentList = memberList.filter((m: any) => m?.isSynthetic);

      if (!cancelled) {
        setAutomations(autoList);
        setWorkflows(wfList);
        setAgents(agentList);
        setConnectors(connList);
        setQueues(queueList);
        setDocTemplates(tmplList);
        setMembers(memberList);
        setTeams(teamList);
        setPositions(posList);
        setRulesets(ruleList);
        setSavedQueries(queryList);
        setKpis(kpiList);
        setForms(formList);
        setLoading(false);
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [tenant?.id, session?.access_token]);

  return {
    modules: modules || [],
    automations,
    workflows,
    agents,
    connectors,
    queues,
    docTemplates,
    members,
    teams,
    positions,
    rulesets,
    savedQueries,
    kpis,
    forms,
    loading,
  };
}
