import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { usePlatform } from './usePlatform';
import { useAuth } from './useAuth';

export interface Occupant {
  id: string;
  name: string;
  isSynthetic: boolean;
}

export interface Position {
  id: string;
  positionNumber: string;
  title: string;
  description?: string;
  parentId?: string;
  parentTitle?: string;
  occupants: Occupant[];
  occupantCount: number;
  successors?: { memberId: string; ranking: number; member?: any }[];
  createdAt: string;
}

export interface PositionNumberingConfig {
  prefix: string;
  padding: number;
  startNumber: number;
}

export const DEFAULT_POSITION_NUMBERING: PositionNumberingConfig = {
  prefix: 'POS-',
  padding: 4,
  startNumber: 1,
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const formatPositionSequence = (num: number, config: PositionNumberingConfig): string => {
  const padding = Math.max(0, Math.min(10, Math.floor(config.padding || 0)));
  const digits = padding > 0 ? String(num).padStart(padding, '0') : String(num);
  return `${config.prefix ?? ''}${digits}`;
};

export const computeNextPositionNumber = (
  positions: Pick<Position, 'positionNumber'>[],
  config: PositionNumberingConfig = DEFAULT_POSITION_NUMBERING
): string => {
  const existingNumbers = positions.map(p => p.positionNumber || '');
  const existingLower = new Set(existingNumbers.map(n => n.trim().toLowerCase()));
  const prefix = config.prefix ?? '';
  const startNumber = Math.max(1, Math.floor(config.startNumber || 1));
  const pattern = new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`, 'i');

  let maxNum = startNumber - 1;
  for (const rawNum of existingNumbers) {
    const match = rawNum.trim().match(pattern);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  let candidateNum = maxNum + 1;
  let candidate = formatPositionSequence(candidateNum, config);
  while (existingLower.has(candidate.toLowerCase())) {
    candidateNum += 1;
    candidate = formatPositionSequence(candidateNum, config);
  }
  return candidate;
};

const API_BASE_URL = 'http://localhost:3001/api/positions';

export const usePositions = (enabled: boolean = true) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [numberingConfig, setNumberingConfig] = useState<PositionNumberingConfig>(() => ({
    ...DEFAULT_POSITION_NUMBERING,
    ...(tenant?.workspaceSettings?.positionNumbering || {}),
  }));

  const fetchPositions = useCallback(async () => {
    if (!tenant?.id || !enabled) return;
    setLoading(true);
    try {
      const res = await fetch(API_BASE_URL, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) throw new Error('Failed to fetch positions');
      const data = await res.json();
      setPositions(data);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, session?.access_token, enabled]);

  const fetchNumberingConfig = useCallback(async () => {
    if (!tenant?.id || !enabled) return;
    try {
      const res = await fetch(`${API_BASE_URL}/numbering-config`, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.config) {
        setNumberingConfig(data.config);
      }
    } catch {
      // Fall back silently to defaults / cached tenant settings
    }
  }, [tenant?.id, session?.access_token, enabled]);

  useEffect(() => {
    fetchPositions();
    fetchNumberingConfig();
  }, [fetchPositions, fetchNumberingConfig]);

  const updateNumberingConfig = async (config: PositionNumberingConfig) => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/numbering-config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify(config)
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to save numbering settings');
      }
      const data = await res.json();
      if (data?.config) {
        setNumberingConfig(data.config);
      }
      toast.success('Position numbering format saved');
      return data as { config: PositionNumberingConfig; nextNumber: string };
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  const fetchNextPositionNumber = useCallback(async (): Promise<string> => {
    if (!tenant?.id) {
      return computeNextPositionNumber(positions, numberingConfig);
    }
    try {
      const res = await fetch(`${API_BASE_URL}/next-number`, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) throw new Error('Failed to generate position number');
      const data = await res.json();
      if (data?.config) setNumberingConfig(data.config);
      if (data?.nextNumber) return data.nextNumber;
    } catch {
      // Fall back to local calculation
    }
    return computeNextPositionNumber(positions, numberingConfig);
  }, [tenant?.id, session?.access_token, positions, numberingConfig]);

  const createPosition = async (data: Partial<Position>) => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(API_BASE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Failed to create position');
      }
      const newPosition = await res.json();
      setPositions(prev => [...prev, newPosition]);
      toast.success(`Position ${data.title} created`);
      return newPosition;
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  const updatePosition = async (id: string, data: Partial<Position>) => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to update position');
      }
      const updated = await res.json();
      setPositions(prev => prev.map(p => p.id === id ? { ...p, ...updated } : p));
      toast.success('Position updated');
      return updated;
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  const deletePosition = async (id: string) => {
    if (!tenant?.id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) throw new Error('Failed to delete position');
      setPositions(prev => prev.filter(p => p.id !== id));
      toast.success('Position removed');
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  return {
    positions,
    loading,
    numberingConfig,
    createPosition,
    updatePosition,
    deletePosition,
    updateNumberingConfig,
    fetchNextPositionNumber,
    refetch: fetchPositions,
  };
};

export const usePosition = (id?: string) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [position, setPosition] = useState<Position | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPosition = useCallback(async () => {
    if (!tenant?.id || !id) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/${id}`, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.details || errorData.error || 'Failed to fetch position');
      }
      const data = await res.json();
      setPosition(data);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [tenant?.id, id, session?.access_token]);

  useEffect(() => {
    fetchPosition();
  }, [fetchPosition]);

  const updatePosition = async (data: Partial<Position>) => {
    if (!tenant?.id || !id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to update position');
      }
      const updated = await res.json();
      setPosition(prev => prev ? { ...prev, ...updated } : null);
      toast.success('Position updated successfully');
      return updated;
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  const deletePosition = async () => {
    if (!tenant?.id || !id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        }
      });
      if (!res.ok) throw new Error('Failed to delete position');
      toast.success('Position removed');
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  const updateSuccessors = async (successors: { memberId: string, ranking: number }[]) => {
    if (!tenant?.id || !id) return;
    try {
      const res = await fetch(`${API_BASE_URL}/${id}/successors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
          'x-tenant-id': tenant.id
        },
        body: JSON.stringify({ successors })
      });
      if (!res.ok) throw new Error('Failed to update successors');
      toast.success('Succession rankings updated');
      fetchPosition(); // Refresh local state
    } catch (err: any) {
      toast.error(err.message);
      throw err;
    }
  };

  return { position, loading, updatePosition, deletePosition, updateSuccessors, refetch: fetchPosition };
};
