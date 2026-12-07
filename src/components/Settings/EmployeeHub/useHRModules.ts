import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { API_BASE_URL } from '../../../config';
import { toast } from 'sonner';

export interface TrainingCourseItem {
  id: string;
  title: string;
  category: string;
  provider?: string | null;
  description?: string | null;
  durationMinutes: number;
  isMandatory: boolean;
  recurrenceMonths?: number | null;
}

export interface TrainingAssignmentItem {
  id: string;
  courseId?: string | null;
  title: string;
  category: string;
  provider?: string | null;
  status: string;
  dueDate?: string | null;
  completedAt?: string | null;
  expiryDate?: string | null;
  score?: number | null;
  certificateRef?: string | null;
  notes?: string | null;
}

export interface PerformanceGoalItem {
  id: string;
  title: string;
  category: string;
  description?: string | null;
  actionSteps?: string | null;
  successMeasure?: string | null;
  targetDate?: string | null;
  progress: number;
  status: string;
  managerComment?: string | null;
}

export interface PerformanceReviewItem {
  id: string;
  cycleName: string;
  reviewType: string;
  status: string;
  dueDate?: string | null;
  selfAssessment?: string | null;
  selfRating?: number | null;
  managerAssessment?: string | null;
  managerRating?: number | null;
  reviewerName?: string | null;
  signedOffByEmployeeAt?: string | null;
  signedOffByManagerAt?: string | null;
  createdAt: string;
}

export interface SafetyIncidentItem {
  id: string;
  kind: string;
  category: string;
  severity: string;
  occurredAt: string;
  location?: string | null;
  title: string;
  description: string;
  immediateAction?: string | null;
  witnesses?: string | null;
  isNotifiable: boolean;
  status: string;
  assignedOfficer?: string | null;
  correctiveActions?: string | null;
}

export interface ErgonomicAssessmentItem {
  id: string;
  workstation: string;
  checklist?: Record<string, boolean> | null;
  status: string;
  notes?: string | null;
  completedAt: string;
  nextReviewDate?: string | null;
}

export interface ComplaintMessageItem {
  id: string;
  senderRole: string;
  senderLabel: string;
  body: string;
  createdAt: string;
}

export interface WorkplaceComplaintItem {
  id: string;
  caseCode: string;
  category: string;
  subject: string;
  description: string;
  isAnonymous: boolean;
  excludeManager: boolean;
  severity: string;
  status: string;
  assignedOfficer?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  messages?: ComplaintMessageItem[];
}

export interface HRModulesOverview {
  training: { courses: TrainingCourseItem[]; assignments: TrainingAssignmentItem[] };
  performance: { goals: PerformanceGoalItem[]; reviews: PerformanceReviewItem[] };
  safety: { incidents: SafetyIncidentItem[]; ergonomicAssessments: ErgonomicAssessmentItem[] };
  complaints: { cases: WorkplaceComplaintItem[] };
}

export const useHRModules = () => {
  const { session } = useAuth();
  const { tenant } = usePlatform();

  const [overview, setOverview] = useState<HRModulesOverview>({
    training: { courses: [], assignments: [] },
    performance: { goals: [], reviews: [] },
    safety: { incidents: [], ergonomicAssessments: [] },
    complaints: { cases: [] }
  });
  const [isLoading, setIsLoading] = useState(true);

  const getHeaders = useCallback(() => {
    const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
    const tenantId = tenant?.id || localStorage.getItem('aurora_tenant_id') || 'default-tenant';
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'x-tenant-id': tenantId
    };
  }, [session, tenant]);

  const fetchOverview = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/hr/me/overview`, { headers: getHeaders() });
      if (res.ok) {
        const json = await res.json();
        setOverview(json);
      }
    } catch (err) {
      console.warn('[useHRModules] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const enrollTraining = async (payload: {
    courseId?: string;
    title?: string;
    category?: string;
    provider?: string;
    completedAt?: string;
    certificateRef?: string;
    notes?: string;
  }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/training`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      toast.error(e.error || 'Failed to record training');
      return false;
    }
    toast.success('Training recorded');
    await fetchOverview();
    return true;
  };

  const completeTraining = async (id: string, payload?: { certificateRef?: string; score?: number }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/training/${id}/complete`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload || {})
    });
    if (!res.ok) {
      toast.error('Failed to mark training complete');
      return false;
    }
    toast.success('Training marked complete');
    await fetchOverview();
    return true;
  };

  const createGoal = async (payload: {
    title: string;
    category: string;
    description?: string;
    actionSteps?: string;
    successMeasure?: string;
    targetDate?: string;
  }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/goals`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to create PDP goal');
      return false;
    }
    toast.success('PDP goal added');
    await fetchOverview();
    return true;
  };

  const updateGoal = async (id: string, payload: { progress?: number; status?: string }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/goals/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to update goal');
      return false;
    }
    await fetchOverview();
    return true;
  };

  const deleteGoal = async (id: string) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/goals/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) {
      toast.error('Failed to remove goal');
      return false;
    }
    toast.success('Goal removed');
    await fetchOverview();
    return true;
  };

  const createReview = async (payload: {
    cycleName: string;
    reviewType: string;
    selfAssessment?: string;
    selfRating?: number;
  }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/reviews`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to start review');
      return false;
    }
    toast.success('Performance review saved');
    await fetchOverview();
    return true;
  };

  const submitSelfAssessment = async (id: string, payload: { selfAssessment: string; selfRating: number }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/reviews/${id}/self-assess`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to submit self-assessment');
      return false;
    }
    toast.success('Self-assessment submitted for manager review');
    await fetchOverview();
    return true;
  };

  const signOffReview = async (id: string) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/reviews/${id}/sign-off`, {
      method: 'PUT',
      headers: getHeaders()
    });
    if (!res.ok) {
      toast.error('Failed to sign off review');
      return false;
    }
    toast.success('Review acknowledged and signed off');
    await fetchOverview();
    return true;
  };

  const reportSafetyIncident = async (payload: {
    kind: string;
    category: string;
    severity: string;
    occurredAt?: string;
    location?: string;
    title: string;
    description: string;
    immediateAction?: string;
    witnesses?: string;
    isNotifiable?: boolean;
  }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/safety/incidents`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to submit safety report');
      return false;
    }
    toast.success('Safety report lodged with WHS Officer');
    await fetchOverview();
    return true;
  };

  const submitErgonomicAssessment = async (payload: {
    workstation: string;
    checklist: Record<string, boolean>;
    notes?: string;
  }) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/safety/ergonomics`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to save ergonomic assessment');
      return false;
    }
    toast.success('Ergonomic self-assessment recorded');
    await fetchOverview();
    return true;
  };

  const lodgeComplaint = async (payload: {
    category: string;
    subject: string;
    description: string;
    isAnonymous: boolean;
    excludeManager: boolean;
    severity: string;
  }): Promise<WorkplaceComplaintItem | null> => {
    const res = await fetch(`${API_BASE_URL}/api/hr/me/complaints`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      toast.error('Failed to lodge confidential report');
      return null;
    }
    const created: WorkplaceComplaintItem = await res.json();
    toast.success(`Confidential case ${created.caseCode} received`);
    await fetchOverview();
    return created;
  };

  const lookupComplaintByCode = async (caseCode: string): Promise<WorkplaceComplaintItem | null> => {
    const res = await fetch(`${API_BASE_URL}/api/hr/complaints/lookup/${encodeURIComponent(caseCode)}`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      toast.error('Case code not found');
      return null;
    }
    return await res.json();
  };

  const sendComplaintMessage = async (complaintId: string, body: string) => {
    const res = await fetch(`${API_BASE_URL}/api/hr/complaints/${complaintId}/messages`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ body, senderRole: 'EMPLOYEE' })
    });
    if (!res.ok) {
      toast.error('Failed to send message');
      return false;
    }
    toast.success('Confidential reply sent');
    await fetchOverview();
    return true;
  };

  return {
    overview,
    isLoading,
    refetch: fetchOverview,
    enrollTraining,
    completeTraining,
    createGoal,
    updateGoal,
    deleteGoal,
    createReview,
    submitSelfAssessment,
    signOffReview,
    reportSafetyIncident,
    submitErgonomicAssessment,
    lodgeComplaint,
    lookupComplaintByCode,
    sendComplaintMessage
  };
};
