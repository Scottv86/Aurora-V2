import React, { useState } from 'react';
import { Plus, CheckCircle2 } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { ErgonomicAssessmentItem, SafetyIncidentItem } from './useHRModules';

interface SafetyTabProps {
  incidents: SafetyIncidentItem[];
  ergonomicAssessments: ErgonomicAssessmentItem[];
  onReportIncident: (payload: {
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
  }) => Promise<boolean>;
  onSubmitErgonomic: (payload: {
    workstation: string;
    checklist: Record<string, boolean>;
    notes?: string;
  }) => Promise<boolean>;
}

const ERGO_ITEMS = [
  { key: 'chair', label: 'Chair provides lumbar support and feet rest flat on the floor or footrest' },
  { key: 'monitor', label: 'Top of screen is at or slightly below eye level, ~arm’s length away' },
  { key: 'posture', label: 'Keyboard and mouse allow neutral wrists and relaxed shoulders' },
  { key: 'lighting', label: 'Adequate ambient lighting without screen glare or harsh shadows' },
  { key: 'electrical', label: 'Cables, power boards, and walkways are clear of trip or electrical hazards' },
  { key: 'breaks', label: 'Regular micro-breaks and posture changes are taken throughout the day' }
];

const KIND_LABELS: Record<string, string> = {
  INCIDENT: 'Incident',
  NEAR_MISS: 'Near miss',
  HAZARD: 'Hazard'
};

export const SafetyTab: React.FC<SafetyTabProps> = ({
  incidents,
  ergonomicAssessments,
  onReportIncident,
  onSubmitErgonomic
}) => {
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [kind, setKind] = useState('INCIDENT');
  const [category, setCategory] = useState('Workplace Safety');
  const [severity, setSeverity] = useState('Low');
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [location, setLocation] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [immediateAction, setImmediateAction] = useState('');
  const [witnesses, setWitnesses] = useState('');
  const [isNotifiable, setIsNotifiable] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [showErgoModal, setShowErgoModal] = useState(false);
  const [workstation, setWorkstation] = useState('Home Office');
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    chair: true,
    monitor: true,
    posture: true,
    lighting: true,
    electrical: true,
    breaks: true
  });
  const [ergoNotes, setErgoNotes] = useState('');

  const latestErgo = ergonomicAssessments[0] || null;

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setIsSaving(true);
    const ok = await onReportIncident({
      kind,
      category,
      severity,
      occurredAt: occurredAt || undefined,
      location: location.trim() || undefined,
      title: title.trim(),
      description: description.trim(),
      immediateAction: immediateAction.trim() || undefined,
      witnesses: witnesses.trim() || undefined,
      isNotifiable
    });
    setIsSaving(false);
    if (ok) {
      setShowIncidentModal(false);
      setTitle('');
      setDescription('');
      setLocation('');
      setImmediateAction('');
      setWitnesses('');
      setIsNotifiable(false);
    }
  };

  const handleErgoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const ok = await onSubmitErgonomic({
      workstation,
      checklist,
      notes: ergoNotes.trim() || undefined
    });
    setIsSaving(false);
    if (ok) {
      setShowErgoModal(false);
      setErgoNotes('');
    }
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none transition-colors';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  const secondaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Safety
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Report workplace incidents, near-misses, hazards, and complete annual WHS ergonomic checks.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button type="button" onClick={() => setShowErgoModal(true)} className={secondaryBtnClass}>
            <CheckCircle2 size={13} />
            Ergonomic check
          </button>
          <button type="button" onClick={() => setShowIncidentModal(true)} className={primaryBtnClass}>
            <Plus size={14} />
            Report incident
          </button>
        </div>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        {/* Left Column (8 cols): Reported Incidents & Hazards */}
        <div className={`xl:col-span-8 ${cardClass} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              My safety reports ({incidents.length})
            </h4>
            <span className="text-[11px] text-zinc-400">WHS Register</span>
          </div>

          {incidents.length > 0 ? (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {incidents.map((inc) => {
                const dotClass =
                  inc.status === 'Closed'
                    ? 'bg-emerald-500'
                    : inc.status === 'Actioned'
                    ? 'bg-indigo-500'
                    : 'bg-amber-500';

                return (
                  <div key={inc.id} className="px-5 py-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {inc.title}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                          {KIND_LABELS[inc.kind] || inc.kind}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                          {inc.severity}
                        </span>
                        {inc.isNotifiable && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400">
                            Notifiable
                          </span>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                        <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                        {inc.status}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{inc.description}</p>

                    <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 flex-wrap">
                      <span>{new Date(inc.occurredAt).toLocaleDateString()}</span>
                      {inc.location && (
                        <>
                          <span>·</span>
                          <span>{inc.location}</span>
                        </>
                      )}
                      {inc.assignedOfficer && (
                        <>
                          <span>·</span>
                          <span>Officer: {inc.assignedOfficer}</span>
                        </>
                      )}
                    </div>

                    {inc.correctiveActions && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">Corrective action:</span> {inc.correctiveActions}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-xs text-zinc-500">
              No incidents or hazards reported. Click &ldquo;Report incident&rdquo; to log a WHS event or near-miss.
            </div>
          )}
        </div>

        {/* Right Column (4 cols): Workstation Ergonomics & Emergency Info */}
        <div className="xl:col-span-4 space-y-5">
          <div className={`${cardClass} p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Workstation ergonomics
              </h4>
              {latestErgo && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                  <span className={`w-1.5 h-1.5 rounded-full ${latestErgo.status === 'Compliant' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  {latestErgo.status}
                </span>
              )}
            </div>

            {latestErgo ? (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="text-zinc-500">Workstation</span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">{latestErgo.workstation}</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-zinc-500">Last assessed</span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300">
                    {new Date(latestErgo.completedAt).toLocaleDateString()}
                  </span>
                </div>
                {latestErgo.nextReviewDate && (
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-zinc-500">Next review</span>
                    <span className="font-mono text-zinc-700 dark:text-zinc-300">
                      {new Date(latestErgo.nextReviewDate).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 leading-relaxed">
                No annual WFH or office ergonomic assessment recorded yet. Complete your 2-minute self-check to confirm WHS compliance.
              </p>
            )}
          </div>

          <div className={`${cardClass} p-5 space-y-2.5`}>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Emergency &amp; WHS contacts
            </h4>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
              <div className="flex items-center justify-between py-2">
                <span className="text-zinc-500">Emergency services</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">000</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-zinc-500">EAP support (24/7)</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">1800 818 728</span>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-zinc-500">WHS Officer</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">People &amp; Safety Team</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Report Incident / Hazard Modal */}
      <AuroraModal
        isOpen={showIncidentModal}
        onClose={() => setShowIncidentModal(false)}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Report safety incident or hazard"
          subtitle="All reports are routed immediately to the WHS Officer for assessment and action."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowIncidentModal(false)}
        />
        <form onSubmit={handleIncidentSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 'INCIDENT', label: 'Incident / Injury' },
                { id: 'NEAR_MISS', label: 'Near miss' },
                { id: 'HAZARD', label: 'Hazard' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKind(opt.id)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    kind === opt.id
                      ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                  <option value="Workplace Safety">Workplace Safety</option>
                  <option value="Injury / Illness">Injury / Illness</option>
                  <option value="Psychosocial / Fatigue">Psychosocial / Fatigue</option>
                  <option value="Equipment / Electrical">Equipment / Electrical</option>
                  <option value="Environmental">Environmental</option>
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
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Date &amp; time</label>
                <input
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Summary title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Loose floor cable in Level 4 kitchen"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Location</label>
                <input
                  type="text"
                  placeholder="e.g. Sydney HQ Level 4 / Home Office"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">What happened?</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the incident, near-miss, or hazard in detail..."
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Immediate action taken</label>
                <input
                  type="text"
                  placeholder="e.g. Area cordoned off, first aid applied"
                  value={immediateAction}
                  onChange={(e) => setImmediateAction(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Witnesses (optional)</label>
                <input
                  type="text"
                  placeholder="Names of any witnesses"
                  value={witnesses}
                  onChange={(e) => setWitnesses(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={isNotifiable}
                onChange={(e) => setIsNotifiable(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
              />
              Flag as a potentially notifiable WHS incident (serious injury or dangerous incident)
            </label>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowIncidentModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving || !title.trim() || !description.trim()} className={primaryBtnClass}>
              {isSaving ? 'Submitting...' : 'Submit report'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Ergonomic Self-Assessment Modal */}
      <AuroraModal
        isOpen={showErgoModal}
        onClose={() => setShowErgoModal(false)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Ergonomic self-assessment"
          subtitle="Annual WHS workstation compliance check."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowErgoModal(false)}
        />
        <form onSubmit={handleErgoSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Workstation</label>
              <select value={workstation} onChange={(e) => setWorkstation(e.target.value)} className={inputClass}>
                <option value="Home Office">Home Office</option>
                <option value="Primary Office Desk">Primary Office Desk</option>
                <option value="Hybrid (Home & Office)">Hybrid (Home &amp; Office)</option>
              </select>
            </div>

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden">
              {ERGO_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]"
                >
                  <span className="text-xs text-zinc-700 dark:text-zinc-300">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(checklist[item.key])}
                    onChange={(e) => setChecklist(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                  />
                </label>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Equipment needs or notes (optional)
              </label>
              <textarea
                rows={2}
                value={ergoNotes}
                onChange={(e) => setErgoNotes(e.target.value)}
                placeholder="Note any ergonomic equipment or adjustments needed..."
                className={inputClass}
              />
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowErgoModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className={primaryBtnClass}>
              {isSaving ? 'Saving...' : 'Complete assessment'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
