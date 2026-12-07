import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
} from '../../UI/AuroraModal';
import { MemberHRData } from './types';

interface SkillsCertificationsTabProps {
  hrData: MemberHRData;
  onAddCertification: (payload: {
    name: string;
    issuer?: string;
    issueDate?: string;
    expiryDate?: string;
  }) => Promise<boolean>;
  onDeleteCertification: (certId: string) => Promise<boolean>;
  onAddSkill: (payload: { name: string; level?: string }) => Promise<boolean>;
  onDeleteSkill: (skillId: string) => Promise<boolean>;
}

function getExpiryStatus(expiryDate?: string): { label: string; dot: string } {
  if (!expiryDate) return { label: 'Active', dot: 'bg-emerald-500' };
  const exp = new Date(expiryDate);
  if (isNaN(exp.getTime())) return { label: 'Active', dot: 'bg-emerald-500' };
  const daysLeft = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) return { label: 'Expired', dot: 'bg-red-500' };
  if (daysLeft <= 60) return { label: `Expires in ${daysLeft}d`, dot: 'bg-amber-500' };
  return { label: 'Verified', dot: 'bg-emerald-500' };
}

export const SkillsCertificationsTab: React.FC<SkillsCertificationsTabProps> = ({
  hrData,
  onAddCertification,
  onDeleteCertification,
  onAddSkill,
  onDeleteSkill
}) => {
  const certs = hrData.member.certifications || [];
  const skills = hrData.member.skills || [];

  const [showCertModal, setShowCertModal] = useState(false);
  const [certName, setCertName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [isSavingCert, setIsSavingCert] = useState(false);

  const [showSkillModal, setShowSkillModal] = useState(false);
  const [skillName, setSkillName] = useState('');
  const [skillLevel, setSkillLevel] = useState('Proficient');
  const [isSavingSkill, setIsSavingSkill] = useState(false);

  const handleAddCert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certName.trim()) return;
    setIsSavingCert(true);
    const ok = await onAddCertification({
      name: certName.trim(),
      issuer: issuer.trim() || undefined,
      issueDate: issueDate || undefined,
      expiryDate: expiryDate || undefined
    });
    setIsSavingCert(false);
    if (ok) {
      setShowCertModal(false);
      setCertName('');
      setIssuer('');
      setIssueDate('');
      setExpiryDate('');
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim()) return;
    setIsSavingSkill(true);
    const ok = await onAddSkill({
      name: skillName.trim(),
      level: skillLevel
    });
    setIsSavingSkill(false);
    if (ok) {
      setShowSkillModal(false);
      setSkillName('');
      setSkillLevel('Proficient');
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
            Skills
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Professional certifications, technical competencies, and renewal dates.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowSkillModal(true)}
            className={secondaryBtnClass}
          >
            <Plus size={13} />
            Add skill
          </button>
          <button
            type="button"
            onClick={() => setShowCertModal(true)}
            className={primaryBtnClass}
          >
            <Plus size={14} />
            Add credential
          </button>
        </div>
      </div>

      {/* Certifications List */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Certifications ({certs.length})
          </h4>
          <span className="text-[11px] text-zinc-400">
            Workforce registry
          </span>
        </div>

        {certs.length > 0 ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {certs.map((c) => {
              const status = getExpiryStatus(c.expiryDate);
              return (
                <div
                  key={c.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {c.name}
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      {c.issuer || 'Accredited Body'}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-zinc-400 pt-0.5 font-mono">
                      <span>Issued {c.issueDate || '—'}</span>
                      <span>·</span>
                      <span>Expires {c.expiryDate || 'No expiry'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                      {status.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteCertification(c.id)}
                      title="Remove credential"
                      className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-full transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-zinc-500">
            No certifications recorded yet. Click &ldquo;Add credential&rdquo; to add one.
          </div>
        )}
      </div>

      {/* Skills & Competencies */}
      <div className={`${cardClass} p-5 space-y-4`}>
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Endorsed skills ({skills.length})
          </h4>
          <span className="text-[11px] text-zinc-400">
            Mapped for project assignments
          </span>
        </div>

        {skills.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {skills.map((s) => (
              <div
                key={s.id}
                className="pl-3.5 pr-2 py-1.5 rounded-full bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex items-center gap-2"
              >
                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {s.name}
                </span>
                <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                  {s.level || 'Proficient'}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSkill(s.id)}
                  title="Remove skill"
                  className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full transition-colors"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">
            No skills added yet. Click &ldquo;Add skill&rdquo; to record your capabilities.
          </p>
        )}
      </div>

      {/* Add Credential Modal */}
      <AuroraModal
        isOpen={showCertModal}
        onClose={() => setShowCertModal(false)}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Add credential"
          subtitle="Record a certification, licence, or clearance to your profile."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowCertModal(false)}
        />
        <form onSubmit={handleAddCert} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Credential name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. AWS Certified DevOps Engineer"
                value={certName}
                onChange={(e) => setCertName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Issuing organization
              </label>
              <input
                type="text"
                placeholder="e.g. Amazon Web Services, Scrum Alliance"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Issue date
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Expiry date
                </label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowCertModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingCert || !certName.trim()}
              className={primaryBtnClass}
            >
              {isSavingCert ? 'Saving...' : 'Save credential'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* Add Skill Modal */}
      <AuroraModal
        isOpen={showSkillModal}
        onClose={() => setShowSkillModal(false)}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-950"
      >
        <AuroraModalHeader
          title="Add skill"
          subtitle="Add a technical or domain capability."
          tone="zinc"
          className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800"
          onClose={() => setShowSkillModal(false)}
        />
        <form onSubmit={handleAddSkill} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Skill name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. TypeScript, Project Management, SQL"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Proficiency level
              </label>
              <select
                value={skillLevel}
                onChange={(e) => setSkillLevel(e.target.value)}
                className={inputClass}
              >
                <option value="Foundational">Foundational</option>
                <option value="Proficient">Proficient</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
          </div>

          <AuroraModalFooter className="bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowSkillModal(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingSkill || !skillName.trim()}
              className={primaryBtnClass}
            >
              {isSavingSkill ? 'Saving...' : 'Save skill'}
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </div>
  );
};
