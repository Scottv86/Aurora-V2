import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { usePlatform } from './usePlatform';
import { useAuth } from './useAuth';
import { API_BASE_URL } from '../config';

export interface OrgOccupant {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isSynthetic: boolean;
  isContractor: boolean;
  status: string;
  roleId: string;
  licenceType: string;
  teamId: string | null;
  teamName: string | null;
  modelType: string | null;
  isOnLeave: boolean;
  leaveType: string | null;
}

export interface OrgSuccessor {
  id: string;
  memberId: string;
  ranking: number;
  name: string;
  isSynthetic: boolean;
}

export interface OrgPosition {
  id: string;
  positionNumber: string;
  title: string;
  description?: string | null;
  parentId: string | null;
  parentTitle: string | null;
  occupants: OrgOccupant[];
  occupantCount: number;
  humanCount: number;
  agentCount: number;
  teams: { id: string; name: string }[];
  successors: OrgSuccessor[];
  depth: number;
  directReportCount: number;
  totalSubtreePositions: number;
  totalSubtreeHeadcount: number;
  totalSubtreeVacancies: number;
  subtreeHumanCount: number;
  subtreeAgentCount: number;
  createdAt: string;
}

export interface OrgTeamMember {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isSynthetic: boolean;
  isContractor: boolean;
  status: string;
  roleId: string;
  positionId: string | null;
  positionTitle: string | null;
  positionNumber: string | null;
  parentPositionId: string | null;
  isOnLeave: boolean;
}

export interface OrgTeam {
  id: string;
  name: string;
  description?: string | null;
  avatarUrl?: string | null;
  memberCount: number;
  agentCount: number;
  totalCount: number;
  linkedPositionIds: string[];
  hasAiOverrides: boolean;
  members: OrgTeamMember[];
}

export interface OrgUnassignedMember {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isSynthetic: boolean;
  isContractor: boolean;
  status: string;
  roleId: string;
  teamId: string | null;
  teamName: string | null;
  isOnLeave: boolean;
}

export interface OrgSummary {
  totalHeadcount: number;
  humans: number;
  aiAgents: number;
  contractors: number;
  totalPositions: number;
  filledPositions: number;
  vacantPositions: number;
  fillRate: number;
  totalTeams: number;
  unassignedToPositionCount: number;
  unassignedToTeamCount: number;
  avgSpanOfControl: number;
  maxSpanOfControl: number;
  maxDepth: number;
  onLeaveToday: number;
  successionCoveragePct: number;
}

export interface OrgGraphData {
  organization: {
    id: string;
    name: string;
    logoUrl: string | null;
  };
  positions: OrgPosition[];
  teams: OrgTeam[];
  unassignedMembers: OrgUnassignedMember[];
  summary: OrgSummary;
}

export const useOrgGraph = () => {
  const { tenant, refreshMembers, refreshTeams } = usePlatform();
  const { session } = useAuth();
  const [graph, setGraph] = useState<OrgGraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getHeaders = useCallback(
    (json = false): Record<string, string> => {
      const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token;
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'x-tenant-id': tenant?.id || '',
      };
      if (json) headers['Content-Type'] = 'application/json';
      return headers;
    },
    [session?.access_token, tenant?.id]
  );

  const fetchGraph = useCallback(
    async (silent = false) => {
      if (!tenant?.id) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_BASE_URL}/api/positions/org-graph`, {
          headers: getHeaders(),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Failed to load organization graph');
        }
        const data: OrgGraphData = await res.json();
        setGraph(data);
      } catch (err: any) {
        setError(err.message);
        if (!silent) toast.error(err.message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tenant?.id, getHeaders]
  );

  useEffect(() => {
    fetchGraph();
  }, [fetchGraph]);

  const reparentPosition = useCallback(
    async (positionId: string, newParentId: string | null) => {
      if (!tenant?.id) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/positions/${positionId}`, {
          method: 'PATCH',
          headers: getHeaders(true),
          body: JSON.stringify({ parentId: newParentId }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Failed to update reporting line');
        }
        toast.success('Reporting line updated');
        await fetchGraph(true);
      } catch (err: any) {
        toast.error(err.message);
        throw err;
      }
    },
    [tenant?.id, getHeaders, fetchGraph]
  );

  const createSubordinatePosition = useCallback(
    async (data: {
      positionNumber: string;
      title: string;
      description?: string;
      parentId?: string | null;
    }) => {
      if (!tenant?.id) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/positions`, {
          method: 'POST',
          headers: getHeaders(true),
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Failed to create position');
        }
        const created = await res.json();
        toast.success(`Position "${data.title}" created`);
        await fetchGraph(true);
        return created;
      } catch (err: any) {
        toast.error(err.message);
        throw err;
      }
    },
    [tenant?.id, getHeaders, fetchGraph]
  );

  const updatePositionDetails = useCallback(
    async (
      positionId: string,
      data: { positionNumber?: string; title?: string; description?: string; parentId?: string | null }
    ) => {
      if (!tenant?.id) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/positions/${positionId}`, {
          method: 'PATCH',
          headers: getHeaders(true),
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Failed to update position');
        }
        toast.success('Position updated');
        await fetchGraph(true);
      } catch (err: any) {
        toast.error(err.message);
        throw err;
      }
    },
    [tenant?.id, getHeaders, fetchGraph]
  );

  const assignMember = useCallback(
    async (memberId: string, updates: { positionId?: string | null; teamId?: string | null }) => {
      if (!tenant?.id) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/members/${memberId}`, {
          method: 'POST',
          headers: getHeaders(true),
          body: JSON.stringify(updates),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Failed to update member assignment');
        }
        toast.success('Assignment updated');
        await Promise.all([fetchGraph(true), refreshMembers(), refreshTeams()]);
      } catch (err: any) {
        toast.error(err.message);
        throw err;
      }
    },
    [tenant?.id, getHeaders, fetchGraph, refreshMembers, refreshTeams]
  );

  return {
    graph,
    loading,
    error,
    refetch: fetchGraph,
    reparentPosition,
    createSubordinatePosition,
    updatePositionDetails,
    assignMember,
  };
};
