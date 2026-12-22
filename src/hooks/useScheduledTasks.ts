import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { API_BASE_URL } from '../config';
import { useAuth } from './useAuth';
import { usePlatform } from './usePlatform';
import type { ScheduledTaskData } from '../components/chat/NewScheduledTaskModal';

const ANTIGRAVITY_API = `${API_BASE_URL}/api/antigravity`;

export interface UseScheduledTasksOptions {
  /** Optional trigger value (e.g. active view name) that triggers a silent refresh when changed */
  refreshKey?: string | boolean;
  /** Called when a scheduled task is triggered via Run Now and returns a sessionId */
  onRunStarted?: (sessionId: string) => void | Promise<void>;
  /** Called when polling detects a model reply in the newly triggered session */
  onRunSessionUpdated?: (sessionId: string) => void | Promise<void>;
}

export function useScheduledTasks(options: UseScheduledTasksOptions = {}) {
  const { refreshKey, onRunStarted, onRunSessionUpdated } = options;
  const { session: authSession, user: authUser } = useAuth();
  const { tenant, user: platformUser } = usePlatform();

  const token =
    authSession?.access_token ||
    localStorage.getItem('aurora_token') ||
    (import.meta as any).env?.VITE_DEV_TOKEN ||
    '';
  const tenantId = tenant?.id;
  const userId = platformUser?.id || authUser?.id || 'guest';

  const storageKey = useMemo(
    () => `aurora_scheduled_tasks_${userId}_${tenantId || 'global'}`,
    [userId, tenantId]
  );

  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTaskData[]>([]);
  const [isScheduledTasksLoading, setIsScheduledTasksLoading] = useState(false);

  const tasksRef = useRef<ScheduledTaskData[]>(scheduledTasks);
  tasksRef.current = scheduledTasks;

  const onRunStartedRef = useRef(onRunStarted);
  onRunStartedRef.current = onRunStarted;

  const onRunSessionUpdatedRef = useRef(onRunSessionUpdated);
  onRunSessionUpdatedRef.current = onRunSessionUpdated;

  // Hydrate from user+tenant scoped localStorage cache
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setScheduledTasks(JSON.parse(saved));
      } else {
        setScheduledTasks([]);
      }
    } catch {
      setScheduledTasks([]);
    }
  }, [storageKey]);

  const persistCache = useCallback(
    (tasks: ScheduledTaskData[]) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(tasks));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const fetchScheduledTasks = useCallback(
    async (silent = false) => {
      if (!tenantId || !token) return;
      try {
        if (!silent && tasksRef.current.length === 0) {
          setIsScheduledTasksLoading(true);
        }
        const res = await fetch(`${ANTIGRAVITY_API}/scheduled-tasks`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'x-tenant-id': tenantId,
          },
        });
        if (res.ok) {
          const data: ScheduledTaskData[] = await res.json();
          setScheduledTasks(data);
          persistCache(data);
        }
      } catch (error) {
        console.warn('Failed to fetch scheduled tasks from server:', error);
      } finally {
        if (!silent) {
          setIsScheduledTasksLoading(false);
        }
      }
    },
    [tenantId, token, persistCache]
  );

  useEffect(() => {
    if (tenantId && token) {
      fetchScheduledTasks(tasksRef.current.length > 0);
    }
  }, [refreshKey, tenantId, token, fetchScheduledTasks]);

  const saveScheduledTask = useCallback(
    async (taskData: ScheduledTaskData) => {
      try {
        let updatedTask: ScheduledTaskData;

        if (taskData.id) {
          const res = await fetch(`${ANTIGRAVITY_API}/scheduled-tasks/${taskData.id}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token || ''}`,
              'x-tenant-id': tenantId || '',
            },
            body: JSON.stringify(taskData),
          });
          if (res.ok) {
            updatedTask = await res.json();
          } else {
            updatedTask = { ...taskData };
          }
          setScheduledTasks((prev) => {
            const next = prev.map((t) => (t.id === taskData.id ? updatedTask : t));
            persistCache(next);
            return next;
          });
          toast.success('Scheduled task updated');
        } else {
          const res = await fetch(`${ANTIGRAVITY_API}/scheduled-tasks`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token || ''}`,
              'x-tenant-id': tenantId || '',
            },
            body: JSON.stringify(taskData),
          });
          if (res.ok) {
            updatedTask = await res.json();
          } else {
            updatedTask = { ...taskData, id: `task-${Date.now()}` };
          }
          setScheduledTasks((prev) => {
            const next = [updatedTask, ...prev];
            persistCache(next);
            return next;
          });
          toast.success('Scheduled task created');
        }
      } catch (err: any) {
        console.error(err);
        toast.error(err?.message || 'Failed to save scheduled task');
      }
    },
    [token, tenantId, persistCache]
  );

  const deleteScheduledTask = useCallback(
    async (taskId: string) => {
      try {
        fetch(`${ANTIGRAVITY_API}/scheduled-tasks/${taskId}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token || ''}`,
            'x-tenant-id': tenantId || '',
          },
        }).catch(() => {});

        setScheduledTasks((prev) => {
          const next = prev.filter((t) => t.id !== taskId);
          persistCache(next);
          return next;
        });
        toast.success('Scheduled task deleted');
      } catch (err: any) {
        console.error(err);
        toast.error('Failed to delete scheduled task');
      }
    },
    [token, tenantId, persistCache]
  );

  const toggleScheduledTaskActive = useCallback(
    async (taskId: string, isActive: boolean) => {
      try {
        setScheduledTasks((prev) => {
          const next = prev.map((t) => (t.id === taskId ? { ...t, isActive } : t));
          persistCache(next);
          return next;
        });

        await fetch(`${ANTIGRAVITY_API}/scheduled-tasks/${taskId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
            'x-tenant-id': tenantId || '',
          },
          body: JSON.stringify({ isActive }),
        });
      } catch (err) {
        console.error(err);
      }
    },
    [token, tenantId, persistCache]
  );

  const runScheduledTaskNow = useCallback(
    async (taskId: string) => {
      try {
        const res = await fetch(`${ANTIGRAVITY_API}/scheduled-tasks/${taskId}/run`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token || ''}`,
            'x-tenant-id': tenantId || '',
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.sessionId) {
            await onRunStartedRef.current?.(data.sessionId);

            // Poll for completion to update chat as soon as model finishes responding
            let attempts = 0;
            const pollInterval = setInterval(async () => {
              attempts++;
              try {
                const refreshed = await fetch(`${ANTIGRAVITY_API}/sessions/${data.sessionId}`, {
                  headers: {
                    Authorization: `Bearer ${token || ''}`,
                    'x-tenant-id': tenantId || '',
                  },
                });
                if (refreshed.ok) {
                  const sessionData = await refreshed.json();
                  const msgs = sessionData.messages || [];
                  const hasModelReply = msgs.some((m: any) => m.role === 'model');
                  if (hasModelReply || attempts >= 20) {
                    clearInterval(pollInterval);
                    await onRunSessionUpdatedRef.current?.(data.sessionId);
                  }
                }
              } catch {
                if (attempts >= 20) clearInterval(pollInterval);
              }
            }, 1500);
          }
          fetchScheduledTasks(true);
        } else {
          toast.error('Failed to run scheduled task');
        }
      } catch (err: any) {
        console.error(err);
        toast.error('Failed to run scheduled task');
      }
    },
    [token, tenantId, fetchScheduledTasks]
  );

  // Auto-poll scheduled tasks whenever any task is running
  const hasRunningScheduledTask = scheduledTasks.some((t) => t.status === 'running');
  useEffect(() => {
    if (!hasRunningScheduledTask) return;

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchScheduledTasks(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [hasRunningScheduledTask, fetchScheduledTasks]);

  return {
    scheduledTasks,
    isScheduledTasksLoading,
    hasRunningScheduledTask,
    fetchScheduledTasks,
    saveScheduledTask,
    deleteScheduledTask,
    toggleScheduledTaskActive,
    runScheduledTaskNow,
  };
}
