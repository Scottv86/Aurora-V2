import React, { useState } from 'react';
import { Clock, Calendar, CheckCircle2 } from 'lucide-react';
import { Button, Input, Select } from '../../UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
} from '../../UI/AuroraModal';

import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { toast } from 'sonner';

interface RequestLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberId: string;
  onSuccess: () => void;
}

export const RequestLeaveModal = ({ isOpen, onClose, memberId, onSuccess }: RequestLeaveModalProps) => {
  const { tenant } = usePlatform();
  const { session } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  
  const [leaveType, setLeaveType] = useState('Annual Leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    try {
      const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
      const tenantId = tenant?.id || localStorage.getItem('aurora_tenant_id') || '';
      const res = await fetch(`http://127.0.0.1:3001/api/members/${memberId}/leave-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenantId
        },
        body: JSON.stringify({
          leaveType,
          startDate,
          endDate: endDate || startDate,
          reason
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to submit leave request');
      }

      setIsSuccess(true);
      setTimeout(() => {
        onSuccess();
        onClose();
        setIsSuccess(false);
      }, 1500);
    } catch (err: any) {
      toast.error(err.message || 'Error submitting leave request');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-lg max-h-[90vh]">
      {isSuccess ? (
        <div className="p-12 text-center space-y-4 flex flex-col items-center">
          <div className="h-20 w-20 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mb-4">
            <CheckCircle2 size={48} className="animate-in zoom-in duration-500" />
          </div>
          <h2 className="text-2xl font-black">Request Submitted</h2>
          <p className="text-zinc-500">Your leave request has been sent for manager approval.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <AuroraModalHeader
            title="Request Time Off"
            icon={<Clock size={18} />}
            tone="amber"
            onClose={onClose}
          />

          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            <Select 
              label="Leave Type"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              options={[
                { label: 'Annual Leave', value: 'Annual Leave' },
                { label: 'Sick / Carer\'s Leave', value: 'Sick Leave' },
                { label: 'Unpaid Leave', value: 'Unpaid Leave' },
                { label: 'Bereavement', value: 'Bereavement' },
                { label: 'Public Holiday Substitute', value: 'Substitute' }
              ]}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input 
                label="Start Date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                icon={<Calendar size={16} />}
              />
              <Input 
                label="End Date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                icon={<Calendar size={16} />}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500">Notes</label>
              <textarea 
                className="w-full h-24 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl p-4 text-sm resize-none focus:ring-2 focus:ring-orange-500 outline-none"
                placeholder="Briefly describe your request..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>

          <AuroraModalFooter>
            <button type="button" onClick={onClose} className={AURORA_MODAL_CANCEL_BTN}>
              Cancel
            </button>
            <Button variant="primary" type="submit" loading={isSubmitting} className="px-5 h-9 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-semibold text-xs shadow-sm shadow-amber-500/25">
              Submit
            </Button>
          </AuroraModalFooter>
        </form>
      )}
    </AuroraModal>
  );
};
