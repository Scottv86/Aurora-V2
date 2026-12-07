import React, { useState } from 'react';
import { Plus, Lock, Copy, Send, Search } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { WorkplaceComplaintItem } from './useHRModules';
import { toast } from 'sonner';

interface ComplaintsTabProps {
  cases: WorkplaceComplaintItem[];
  onLodgeComplaint: (payload: {
    category: string;
    subject: string;
    description: string;
    isAnonymous: boolean;
    excludeManager: boolean;
    severity: string;
  }) => Promise<WorkplaceComplaintItem | null>;
  onLookupByCode: (caseCode: string) => Promise<WorkplaceComplaintItem | null>;
  onSendMessage: (complaintId: string, body: string) => Promise<boolean>;
}

export const ComplaintsTab: React.FC<ComplaintsTabProps> = ({
  cases,
  onLodgeComplaint,
  onLookupByCode,
  onSendMessage
}) => {
  const [showModal, setShowModal] = useState(false);
  const [category, setCategory] = useState('Workplace Dispute');
  const [severity, setSeverity] = useState('Medium');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [excludeManager, setExcludeManager] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [createdAnonCode, setCreatedAnonCode] = useState<string | null>(null);
  const [lookupCode, setLookupCode] = useState('');
  const [lookedUpCase, setLookedUpCase] = useState<WorkplaceComplaintItem | null>(null);

  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setIsSaving(true);
    const created = await onLodgeComplaint({
      category,
      subject: subject.trim(),
      description: description.trim(),
      isAnonymous,
      excludeManager,
      severity
    });
    setIsSaving(false);
    if (created) {
      if (created.isAnonymous) {
        setCreatedAnonCode(created.caseCode);
      }
      setShowModal(false);
      setSubject('');
      setDescription('');
      setIsAnonymous(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    const found = await onLookupByCode(lookupCode.trim());
    setLookedUpCase(found);
  };

  const handleSendReply = async (caseId: string) => {
    if (!replyBody.trim()) return;
    const ok = await onSendMessage(caseId, replyBody.trim());
    if (ok) {
      setReplyBody('');
      if (lookedUpCase && lookedUpCase.id === caseId) {
        const refreshed = await onLookupByCode(lookedUpCase.caseCode);
        if (refreshed) setLookedUpCase(refreshed);
      }
    }
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const renderCaseCard = (c: WorkplaceComplaintItem) => {
    const isExpanded = activeCaseId === c.id || lookedUpCase?.id === c.id;
    const dotClass =
      c.status === 'Resolved' || c.status === 'Closed'
        ? 'bg-emerald-500'
        : c.status === 'Investigating'
        ? 'bg-indigo-500'
        : 'bg-amber-500';

    return (
      <div key={c.id} className="px-5 py-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono font-semibold text-zinc-500">
                {c.caseCode}
              </span>
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {c.subject}
              </span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                {c.category}
              </span>
              {c.excludeManager && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                  Manager excluded
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{c.description}</p>
            <div className="flex items-center gap-2.5 text-[11px] text-zinc-400">
              <span>Lodged {new Date(c.createdAt).toLocaleDateString()}</span>
              {c.assignedOfficer && (
                <>
                  <span>·</span>
                  <span>Case officer: {c.assignedOfficer}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
              <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
              {c.status}
            </span>
            <button
              type="button"
              onClick={() => setActiveCaseId(activeCaseId === c.id ? null : c.id)}
              className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {isExpanded ? 'Hide thread' : `Messages (${c.messages?.length || 0})`}
            </button>
          </div>
        </div>

        {c.resolutionNotes && (
          <div className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300">
            <span className="font-semibold">Outcome:</span> {c.resolutionNotes}
          </div>
        )}

        {isExpanded && (
          <div className="pt-2 space-y-2.5 border-t border-zinc-100 dark:border-zinc-800">
            {c.messages && c.messages.length > 0 ? (
              <div className="space-y-2">
                {c.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`px-3.5 py-2.5 rounded-xl text-xs ${
                      m.senderRole === 'OFFICER'
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                        : 'bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-100 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
                      <span className="font-medium text-zinc-600 dark:text-zinc-300">{m.senderLabel}</span>
                      <span>{new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-400">No messages yet. Add an update or question for the case officer below.</p>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Write a confidential follow-up message..."
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => handleSendReply(c.id)}
                disabled={!replyBody.trim()}
                className={primaryBtnClass}
              >
                <Send size={13} />
                Send
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Complaints
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Confidential workplace grievances, ethics concerns, and optional anonymous whistleblowing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className={`${primaryBtnClass} self-start sm:self-auto`}
        >
          <Plus size={14} />
          Lodge report
        </button>
      </div>

      {/* Newly Created Anonymous Case Code Notice */}
      {createdAnonCode && (
        <div className={`${cardClass} p-5 space-y-2 border-emerald-500/40`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Lock size={14} className="text-emerald-600" />
              Anonymous report submitted — save your case code
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(createdAnonCode);
                toast.success('Case code copied');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <Copy size={13} />
              Copy {createdAnonCode}
            </button>
          </div>
          <p className="text-[11px] text-zinc-500">
            Because this report is anonymous, it will not appear in your personal case list. Use <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">{createdAnonCode}</span> in the lookup bar below to check updates or message the Ethics Officer.
          </p>
        </div>
      )}

      {/* Anonymous Case Lookup */}
      <div className={`${cardClass} p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Track an anonymous case
            </h4>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Enter your case reference code (e.g. ETH-2026-4821) to view status and confidential replies.
            </p>
          </div>

          <form onSubmit={handleLookup} className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              placeholder="ETH-2026-XXXX"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              className={`${inputClass} w-44 font-mono uppercase`}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
            >
              <Search size={13} />
              Look up
            </button>
          </form>
        </div>

        {lookedUpCase && (
          <div className="mt-3 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {renderCaseCard(lookedUpCase)}
          </div>
        )}
      </div>

      {/* Personal Confidential Cases */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            My confidential cases ({cases.length})
          </h4>
          <span className="text-[11px] text-zinc-400 flex items-center gap-1">
            <Lock size={11} /> Restricted to HR &amp; Ethics Officers
          </span>
        </div>

        {cases.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {cases.map(renderCaseCard)}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            No personal confidential cases lodged. Click &ldquo;Lodge report&rdquo; to submit a confidential or anonymous concern.
          </div>
        )}
      </div>

      {/* Lodge Confidential Report Modal */}
      <AuroraModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Lodge confidential report"
          subtitle="Handled strictly by designated HR & Ethics Officers. Optional full anonymity."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowModal(false)}
        />
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                  <option value="Workplace Dispute">Workplace Dispute</option>
                  <option value="Bullying / Harassment">Bullying / Harassment</option>
                  <option value="Discrimination">Discrimination</option>
                  <option value="Policy / Ethics Breach">Policy / Ethics Breach</option>
                  <option value="Whistleblower / Fraud">Whistleblower / Fraud</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Severity</label>
                <select value={severity} onChange={(e) => setSeverity(e.target.value)} className={inputClass}>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Subject</label>
              <input
                type="text"
                required
                placeholder="Brief summary of the concern"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Details</label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide dates, people involved, and any supporting context..."
                className={inputClass}
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="p-3.5 rounded-xl bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Submit anonymously</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Your identity will not be stored on this case. You will receive a private reference code to track updates.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                />
              </label>

              <label className="p-3.5 rounded-xl bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Exclude my direct manager</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Route directly to People &amp; Culture / Ethics Officers only.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={excludeManager}
                  onChange={(e) => setExcludeManager(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                />
              </label>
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
            <button type="submit" disabled={isSaving || !subject.trim() || !description.trim()} className={primaryBtnClass}>
              {isSaving ? 'Submitting...' : 'Submit confidential report'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
