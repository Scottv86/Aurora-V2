import React, { useState, useEffect, useMemo } from 'react';
import { 
  Layers,
  Check,
  Sparkles,
  User,
} from 'lucide-react';
import { EmailThread } from '../../../types/inbox';
import { InboxService } from '../../../services/inboxService';
import { usePlatform } from '../../../hooks/usePlatform';
import { toast } from 'sonner';
import { AuroraSpinner } from '../../UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../UI/AuroraModal';

interface InboxConvertModalProps {
  isOpen: boolean;
  onClose: () => void;
  thread: EmailThread | null;
  onConvertedSuccess?: () => void;
}

export const InboxConvertModal: React.FC<InboxConvertModalProps> = ({
  isOpen,
  onClose,
  thread,
  onConvertedSuccess
}) => {
  const { tenant, modules } = usePlatform();
  const [selectedModuleId, setSelectedModuleId] = useState<string>('');
  const [recordTitle, setRecordTitle] = useState('');
  const [recordDescription, setRecordDescription] = useState('');
  const [recordPriority, setRecordPriority] = useState('Medium');
  const [recordStatus, setRecordStatus] = useState('New');
  const [isExtractingAi, setIsExtractingAi] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Available custom modules for conversion with guaranteed defaults
  const availableModules = useMemo(() => {
    const valid = (modules || []).filter((m: any) => m.type !== 'PAGE' && m.status !== 'ARCHIVED');
    if (valid.length > 0) return valid;
    return [
      { id: 'mod_support_tickets', name: 'Support Tickets', category: 'Customer Care' },
      { id: 'mod_applications', name: 'Applications & Leads', category: 'Sales' },
      { id: 'mod_licences', name: 'Licences & Contracts', category: 'Legal & Ops' },
      { id: 'mod_fleet', name: 'Fleet Management', category: 'Operations' }
    ];
  }, [modules]);

  useEffect(() => {
    if (availableModules.length > 0) {
      if (!selectedModuleId || !availableModules.some(m => m.id === selectedModuleId)) {
        setSelectedModuleId(availableModules[0].id);
      }
    }
  }, [availableModules, selectedModuleId]);

  useEffect(() => {
    if (thread) {
      setRecordTitle(thread.subject || '');
      setRecordDescription(thread.snippet || thread.messages?.[0]?.bodyText || '');
      if (thread.aiInsights?.urgencyScore && thread.aiInsights.urgencyScore >= 4) {
        setRecordPriority('High');
      }
    }
  }, [thread]);

  const handleAiExtract = async () => {
    if (!thread) return;
    try {
      setIsExtractingAi(true);
      const targetMod = availableModules.find(m => m.id === selectedModuleId);
      const modName = targetMod ? targetMod.name : 'Custom Record';

      const fields = await InboxService.extractRecordFieldsFromThread(
        thread,
        modName,
        ['title', 'description', 'priority', 'status']
      );

      if (fields) {
        if (fields.title) setRecordTitle(fields.title);
        if (fields.description) setRecordDescription(fields.description);
        if (fields.priority) setRecordPriority(fields.priority);
        if (fields.status) setRecordStatus(fields.status);
      }
      toast.success('AI successfully extracted structured fields from conversation!');
    } catch (_) {
      toast.error('Failed to extract fields with AI');
    } finally {
      setIsExtractingAi(false);
    }
  };

  const handleConvert = async () => {
    if (!selectedModuleId || !recordTitle.trim() || !thread) {
      toast.error('Please select a target module and enter a title');
      return;
    }

    try {
      setIsSubmitting(true);
      const targetMod = availableModules.find(m => m.id === selectedModuleId);
      const modName = targetMod ? targetMod.name : 'Module';

      await InboxService.convertEmailToRecord(
        thread,
        selectedModuleId,
        modName,
        {
          title: recordTitle.trim(),
          name: recordTitle.trim(),
          description: recordDescription.trim(),
          priority: recordPriority,
          status: recordStatus,
          senderName: thread.from?.name || '',
          senderEmail: thread.from?.address || '',
          source: 'EMAIL_INBOX',
          createdAt: new Date().toISOString()
        },
        tenant?.id
      );

      toast.success(`Successfully created and linked new record in "${modName}"!`);
      if (onConvertedSuccess) onConvertedSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to convert email to record');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuroraModal isOpen={Boolean(isOpen && thread)} onClose={onClose} className="max-w-lg max-h-[90vh]">
      {thread && (
        <>
          <AuroraModalHeader
            title="Convert Email to Record"
            subtitle="Transform this email thread into an Aurora workspace record"
            icon={<Layers size={18} />}
            tone="violet"
            onClose={onClose}
          />

          {/* Form Body */}
          <div className="p-6 space-y-4 text-xs overflow-y-auto custom-scrollbar flex-1">
            
            {/* Target Module Picker */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Target Aurora Module *
                </label>
                <button
                  type="button"
                  onClick={handleAiExtract}
                  disabled={isExtractingAi}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] border border-zinc-200 dark:border-zinc-700/80 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isExtractingAi ? <AuroraSpinner size={12} className="text-zinc-500" /> : <Sparkles size={12} className="text-zinc-500" />}
                  <span>AI Auto-Extract Fields</span>
                </button>
              </div>
              <select
                value={selectedModuleId}
                onChange={(e) => setSelectedModuleId(e.target.value)}
                className="w-full p-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-zinc-500/20 cursor-pointer"
              >
                {availableModules.map(mod => (
                  <option key={mod.id} value={mod.id}>
                    {mod.name} ({mod.category || 'Module'})
                  </option>
                ))}
              </select>
            </div>

            {/* Record Title */}
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Record Title / Subject *
              </label>
              <input
                type="text"
                value={recordTitle}
                onChange={(e) => setRecordTitle(e.target.value)}
                className="w-full p-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-zinc-500/20"
                placeholder="e.g. Enterprise SLA Request"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Description / Notes
              </label>
              <textarea
                rows={3}
                value={recordDescription}
                onChange={(e) => setRecordDescription(e.target.value)}
                className="w-full p-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-zinc-500/20 resize-none"
                placeholder="Extracted details from email..."
              />
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Initial Status
                </label>
                <select
                  value={recordStatus}
                  onChange={(e) => setRecordStatus(e.target.value)}
                  className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:outline-none cursor-pointer"
                >
                  <option value="New">New</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Pending Review">Pending Review</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Priority
                </label>
                <select
                  value={recordPriority}
                  onChange={(e) => setRecordPriority(e.target.value)}
                  className="w-full p-2.5 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:outline-none cursor-pointer"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            </div>

            {/* Sender Entity Note */}
            <div className="p-3 bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl flex items-center gap-2.5 text-zinc-800 dark:text-zinc-200">
              <User size={15} className="shrink-0 text-zinc-500" />
              <div className="text-[11px] truncate">
                <span className="font-bold">Sender:</span> {thread.from.name} ({thread.from.address})
              </div>
            </div>

          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={onClose}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleConvert}
              disabled={isSubmitting || !recordTitle.trim()}
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              {isSubmitting ? <AuroraSpinner size={14} /> : <Check size={14} />}
              <span>Create & Link Record</span>
            </button>
          </AuroraModalFooter>
        </>
      )}
    </AuroraModal>
  );
};
