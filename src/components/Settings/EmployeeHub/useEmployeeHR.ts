import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import { usePlatform } from '../../../hooks/usePlatform';
import { API_BASE_URL } from '../../../config';
import { toast } from 'sonner';
import { MemberHRData, WorkArrangementsData, TimesheetEntry } from './types';

export const useEmployeeHR = () => {
  const { session, user: authUser } = useAuth();
  const { user: platformUser, tenant } = usePlatform();

  const [data, setData] = useState<MemberHRData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getHeaders = useCallback(() => {
    const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
    const tenantId = tenant?.id || localStorage.getItem('aurora_tenant_id') || 'default-tenant';
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'x-tenant-id': tenantId
    };
  }, [session, tenant]);

  const targetMemberId = (platformUser as any)?.memberId
    || (platformUser as any)?.cuid
    || platformUser?.id
    || 'me';

  const fetchHRData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/hr`, {
        headers
      });

      if (!res.ok) {
        throw new Error(`Failed to load HR data (${res.status})`);
      }

      const json = await res.json();
      setData(json);
    } catch (err: any) {
      console.warn('[useEmployeeHR] Fetch failed, using structured fallback state:', err);
      setError(err.message || 'Error fetching HR details');

      setData((prev) => prev || {
        member: {
          id: targetMemberId,
          firstName: platformUser?.firstName || 'Aurora',
          familyName: platformUser?.lastName || 'Team Member',
          workEmail: platformUser?.email || authUser?.email || 'user@aurora.internal',
          personalEmail: '',
          homeAddress: '',
          emergencyContact: '',
          startDate: new Date().toISOString(),
          position: { id: 'p1', title: platformUser?.position || 'Team Member' },
          team: { id: 't1', name: 'Core Team' },
          certifications: [],
          skills: []
        },
        manager: null,
        teamMembers: [],
        teamAway: [],
        contracts: [],
        leaveBalances: [
          { id: 'lb-1', memberId: targetMemberId, type: 'Annual Leave', accrued: 20, used: 0 },
          { id: 'lb-2', memberId: targetMemberId, type: "Sick & Carer's Leave", accrued: 10, used: 0 },
          { id: 'lb-3', memberId: targetMemberId, type: 'Time In Lieu (TOIL)', accrued: 0, used: 0 },
          { id: 'lb-4', memberId: targetMemberId, type: 'Compassionate Leave', accrued: 3, used: 0 }
        ],
        leaveRequests: [],
        timesheets: [],
        workArrangements: {
          pattern: 'Hybrid (3 Office / 2 Home)',
          schedule: {
            monday: 'Home',
            tuesday: 'Office',
            wednesday: 'Office',
            thursday: 'Office',
            friday: 'Home'
          },
          location: 'HQ & Home Office',
          flexibleHours: true,
          notes: 'Standard flexible hybrid schedule'
        },
        requests: []
      });
    } finally {
      setIsLoading(false);
    }
  }, [getHeaders, targetMemberId, platformUser, authUser]);

  useEffect(() => {
    fetchHRData();
  }, [fetchHRData]);

  // Submit Leave Request
  const submitLeave = async (payload: {
    leaveType: string;
    startDate: string;
    endDate: string;
    isHalfDay?: boolean;
    halfDayPeriod?: 'AM' | 'PM';
    reason?: string;
    handoverMemberId?: string;
    handoverTo?: string;
    enableTwinHandover?: boolean;
    attachmentName?: string;
  }) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/leave-requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to submit leave request');
      }

      toast.success('Leave request submitted for approval');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error lodging leave request');
      return false;
    }
  };

  // Withdraw Pending Leave Request
  const withdrawLeave = async (leaveId: string) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/leave-requests/${leaveId}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to withdraw leave request');
      }
      toast.success('Leave request withdrawn');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error withdrawing leave request');
      return false;
    }
  };

  // Save / Upsert Timesheet
  const saveTimesheet = async (payload: {
    timesheetId?: string;
    periodStart: string;
    periodEnd: string;
    status?: 'Draft' | 'Submitted';
    overtimeMode?: 'PAID' | 'TOIL';
    overtimeReason?: string;
    entries: TimesheetEntry[];
  }) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/timesheets`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save timesheet');
      }

      toast.success(payload.status === 'Submitted' ? 'Timesheet submitted for manager approval' : 'Timesheet draft saved');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error saving timesheet');
      return false;
    }
  };

  // Submit Timesheet for approval
  const submitTimesheet = async (timesheetId: string) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/timesheets/${timesheetId}/submit`, {
        method: 'PUT',
        headers
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to submit timesheet');
      }

      toast.success('Timesheet submitted for manager sign-off');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error submitting timesheet');
      return false;
    }
  };

  // Recall Submitted Timesheet back to Draft
  const recallTimesheet = async (timesheetId: string) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/timesheets/${timesheetId}/recall`, {
        method: 'PUT',
        headers
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to recall timesheet');
      }

      toast.success('Timesheet recalled to draft');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error recalling timesheet');
      return false;
    }
  };

  // Update Work Arrangements
  const updateWorkArrangements = async (arrangements: WorkArrangementsData) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/work-arrangements`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(arrangements)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update work arrangements');
      }

      toast.success('Schedule updated');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error updating schedule');
      return false;
    }
  };

  // Lodge Workplace Request
  const lodgeRequest = async (payload: {
    type: 'expense' | 'equipment' | 'letter' | 'general';
    title: string;
    description?: string;
    amount?: number | null;
    currency?: string;
    urgency?: 'Normal' | 'Urgent' | 'Critical';
    attachments?: string[];
  }) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to lodge request');
      }

      toast.success('Request submitted for approval');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error lodging request');
      return false;
    }
  };

  // Withdraw Pending Request
  const withdrawRequest = async (requestId: string) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/requests/${requestId}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to withdraw request');
      }
      toast.success('Request withdrawn');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error withdrawing request');
      return false;
    }
  };

  // Add Certification
  const addCertification = async (payload: {
    name: string;
    issuer?: string;
    issueDate?: string;
    expiryDate?: string;
  }) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/certifications`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to add credential');
      }
      toast.success('Credential saved');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error saving credential');
      return false;
    }
  };

  // Delete Certification
  const deleteCertification = async (certId: string) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/certifications/${certId}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to remove credential');
      }
      toast.success('Credential removed');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error removing credential');
      return false;
    }
  };

  // Add Skill
  const addSkill = async (payload: { name: string; level?: string }) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/skills`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to add skill');
      }
      toast.success('Skill added');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error adding skill');
      return false;
    }
  };

  // Delete Skill
  const deleteSkill = async (skillId: string) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/skills/${skillId}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to remove skill');
      }
      toast.success('Skill removed');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error removing skill');
      return false;
    }
  };

  // Update Personal / Emergency details
  const updatePersonalDetails = async (payload: {
    emergencyContact?: string;
    homeAddress?: string;
    personalEmail?: string;
    workEmail?: string;
  }) => {
    try {
      const headers = getHeaders();
      const res = await fetch(`${API_BASE_URL}/api/members/${targetMemberId}/personal-details`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update personal details');
      }

      toast.success('Contact and emergency details saved');
      await fetchHRData();
      return true;
    } catch (err: any) {
      toast.error(err.message || 'Error updating personal details');
      return false;
    }
  };

  return {
    data,
    isLoading,
    error,
    refetch: fetchHRData,
    submitLeave,
    withdrawLeave,
    saveTimesheet,
    submitTimesheet,
    recallTimesheet,
    updateWorkArrangements,
    lodgeRequest,
    withdrawRequest,
    addCertification,
    deleteCertification,
    addSkill,
    deleteSkill,
    updatePersonalDetails
  };
};
