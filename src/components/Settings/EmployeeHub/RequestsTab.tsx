import React, { useState } from 'react';
import {
  DollarSign,
  Laptop,
  FileCheck2,
  HelpCircle,
  Plus,
  UploadCloud,
  Send,
  Trash2
} from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { MemberHRData } from './types';
import { toast } from 'sonner';

interface RequestsTabProps {
  hrData: MemberHRData;
  onLodgeRequest: (payload: {
    type: 'expense' | 'equipment' | 'letter' | 'general';
    title: string;
    description?: string;
    amount?: number | null;
    currency?: string;
    urgency?: 'Normal' | 'Urgent' | 'Critical';
    attachments?: string[];
  }) => Promise<boolean>;
  onWithdrawRequest?: (requestId: string) => Promise<boolean>;
}

export const RequestsTab: React.FC<RequestsTabProps> = ({
  hrData,
  onLodgeRequest,
  onWithdrawRequest
}) => {
  const [showModal, setShowModal] = useState(false);
  const [requestType, setRequestType] = useState<'expense' | 'equipment' | 'letter' | 'general'>('expense');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('AUD');
  const [urgency, setUrgency] = useState<'Normal' | 'Urgent' | 'Critical'>('Normal');
  const [receiptName, setReceiptName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setReceiptName(file.name);
      toast.success(`Attached: ${file.name}`);
    }
  };

  const resetForm = () => {
    setRequestType('expense');
    setTitle('');
    setDescription('');
    setAmount('');
    setUrgency('Normal');
    setReceiptName(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    const success = await onLodgeRequest({
      type: requestType,
      title: title.trim(),
      description,
      amount: amount ? parseFloat(amount) : null,
      currency,
      urgency,
      attachments: receiptName ? [receiptName] : []
    });

    setIsSubmitting(false);
    if (success) {
      setShowModal(false);
      resetForm();
    }
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Requests
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Submit expense claims, order equipment, request verification letters, or contact HR.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className={`${primaryBtnClass} self-start sm:self-auto`}
        >
          <Plus size={14} />
          New request
        </button>
      </div>

      {/* Submitted Requests List */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Submitted requests
          </h4>
          <span className="text-[11px] text-zinc-400">
            Manager & HR review tracking
          </span>
        </div>

        {hrData.requests && hrData.requests.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {hrData.requests.map((item) => {
              const lowerStatus = item.status.toLowerCase();
              const isPending = lowerStatus.includes('pending');
              const dotClass = lowerStatus.includes('approved')
                ? 'bg-emerald-500'
                : lowerStatus.includes('rejected')
                ? 'bg-red-500'
                : 'bg-amber-500';

              return (
                <div
                  key={item.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 capitalize">
                        {item.type}
                      </span>
                      {item.amount !== null && item.amount !== undefined && (
                        <span className="text-xs font-mono font-medium text-zinc-700 dark:text-zinc-300">
                          ${item.amount.toLocaleString()} {item.currency}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 pt-0.5 flex-wrap">
                      <span>Submitted {new Date(item.submittedAt).toLocaleDateString()}</span>
                      <span>·</span>
                      <span>Urgency: {item.urgency || 'Normal'}</span>
                      {item.approvedByName && (
                        <>
                          <span>·</span>
                          <span>Reviewed by {item.approvedByName}</span>
                        </>
                      )}
                    </div>
                    {item.reviewerNotes && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 text-[11px] text-zinc-500 border border-zinc-100 dark:border-zinc-800">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">Reviewer note:</span> {item.reviewerNotes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                      {item.status}
                    </span>

                    {isPending && onWithdrawRequest && (
                      <button
                        type="button"
                        onClick={() => onWithdrawRequest(item.id)}
                        title="Withdraw request"
                        className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-full transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            No requests yet. Click &ldquo;New request&rdquo; to submit an expense, equipment order, or HR inquiry.
          </div>
        )}
      </div>

      {/* New Request Modal */}
      <AuroraModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="New request"
          subtitle="Select a category and provide details for manager or HR approval."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowModal(false)}
        />
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { id: 'expense', label: 'Expense claim', icon: DollarSign },
                { id: 'equipment', label: 'IT hardware', icon: Laptop },
                { id: 'letter', label: 'Proof letter', icon: FileCheck2 },
                { id: 'general', label: 'HR inquiry', icon: HelpCircle }
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRequestType(id as any)}
                  className={`p-3 rounded-xl border flex items-center gap-2 transition-colors text-xs font-medium ${
                    requestType === id
                      ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <Icon size={14} className="shrink-0 opacity-75" />
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    requestType === 'expense'
                      ? 'e.g. Flight to tech conference or team lunch'
                      : requestType === 'equipment'
                      ? 'e.g. Ergonomic monitor arm or wireless keyboard'
                      : requestType === 'letter'
                      ? 'e.g. Employment verification letter for lease'
                      : 'e.g. Question regarding parental leave policy'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Urgency
                </label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as any)}
                  className={inputClass}
                >
                  <option value="Normal">Normal</option>
                  <option value="Urgent">Urgent</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            </div>

            {requestType === 'expense' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={inputClass}
                  >
                    <option value="AUD">AUD ($)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Receipt / invoice
                  </label>
                  <label className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-white dark:bg-zinc-950/60 border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer flex items-center justify-center gap-1.5 truncate transition-colors">
                    <UploadCloud size={14} className="shrink-0" />
                    <span className="truncate">{receiptName || 'Upload receipt'}</span>
                    <input type="file" className="hidden" onChange={handleFileSelect} />
                  </label>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Details
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide business context, recipient contact, or details for the reviewer..."
                className={inputClass}
              />
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className={primaryBtnClass}
            >
              <Send size={13} />
              {isSubmitting ? 'Submitting...' : 'Submit request'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
