import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  ExternalLink,
  Palette,
  Compass,
  ListTodo,
  Mail,
  Globe,
  BarChart2,
} from 'lucide-react';
import { SolutionArtifact } from '../../../types/solutions';
import { normalizeArtifactType } from './solutionComponentCatalog';

interface BaseDraftProps {
  artifact: SolutionArtifact;
  allArtifacts: SolutionArtifact[];
  onSaveDraft: (name: string, content: any, description?: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  onOpenStandalone: () => void;
}

/** 1. MENUS (NAVIGATION) — 100% Draft-Isolated Visual Menu Builder (Synced with Menu Studio) */
export const DraftMenuBuilder: React.FC<BaseDraftProps> = ({
  artifact,
  allArtifacts,
  onSaveDraft,
  onDirtyChange,
  onOpenStandalone,
}) => {
  const [name, setName] = useState(artifact.name || 'App Menu');
  const [layoutStyle, setLayoutStyle] = useState<'sidebar' | 'slim' | 'top'>(
    artifact.content?.layoutStyle || 'sidebar'
  );
  const [showBreadcrumbs, setShowBreadcrumbs] = useState<boolean>(
    artifact.content?.showBreadcrumbs !== false
  );

  interface DraftMenuItem {
    id: string;
    label: string;
    targetId: string;
    iconName?: string;
    badge?: string;
    openInNewTab?: boolean;
    visibleToRoles?: string[];
  }
  interface DraftMenuSection {
    id: string;
    title: string;
    items: DraftMenuItem[];
  }

  const [sections, setSections] = useState<DraftMenuSection[]>(() => {
    if (Array.isArray(artifact.content?.sections) && artifact.content.sections.length > 0) {
      return artifact.content.sections;
    }
    const flatItems: DraftMenuItem[] = Array.isArray(artifact.content?.items)
      ? artifact.content.items
      : [{ id: '__home__', label: 'Home Overview', iconName: 'LayoutDashboard', targetId: '__home__' }];
    return [{ id: 'sec_main', title: artifact.name || 'Workspace', items: flatItems }];
  });

  const availableTargets = [
    { id: '__home__', label: 'Home Overview', type: 'HOME' },
    ...allArtifacts
      .filter((a) =>
        ['MODULE', 'FORM', 'PAGE', 'QUEUE', 'REPORT', 'SITE'].includes(normalizeArtifactType(a.type))
      )
      .map((a) => ({ id: a.id, label: a.name, type: a.type })),
  ];

  const roleArtifacts = allArtifacts.filter((a) => normalizeArtifactType(a.type) === 'PERMISSION');

  const moveItem = (secIdx: number, itemIdx: number, dir: -1 | 1) => {
    const nextIdx = itemIdx + dir;
    const sec = sections[secIdx];
    if (!sec || nextIdx < 0 || nextIdx >= sec.items.length) return;
    const nextSections = [...sections];
    const itemsCopy = [...sec.items];
    const [removed] = itemsCopy.splice(itemIdx, 1);
    itemsCopy.splice(nextIdx, 0, removed);
    nextSections[secIdx] = { ...sec, items: itemsCopy };
    setSections(nextSections);
    onDirtyChange(true);
  };

  const updateItem = (secIdx: number, itemIdx: number, updates: Partial<DraftMenuItem>) => {
    const nextSections = [...sections];
    const itemsCopy = [...nextSections[secIdx].items];
    itemsCopy[itemIdx] = { ...itemsCopy[itemIdx], ...updates };
    nextSections[secIdx] = { ...nextSections[secIdx], items: itemsCopy };
    setSections(nextSections);
    onDirtyChange(true);
  };

  const handleSave = () => {
    const flatItems = sections.flatMap((s) => s.items || []);
    onSaveDraft(name, {
      ...(artifact.content || {}),
      name,
      layoutStyle,
      showBreadcrumbs,
      sections,
      items: flatItems,
    });
  };

  return (
    <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-3xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Compass size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Menu Studio (Draft)</h3>
              <p className="text-xs text-zinc-500">Controls navigation sections, layout, and role visibility inside Live Preview and deployment.</p>
            </div>
          </div>
          <button type="button" onClick={onOpenStandalone} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 cursor-pointer">
            <span>Global Menus</span>
            <ExternalLink size={12} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Menu Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => { setName(e.target.value); onDirtyChange(true); }}
              className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Layout Style</label>
            <select
              value={layoutStyle}
              onChange={(e) => { setLayoutStyle(e.target.value as any); onDirtyChange(true); }}
              className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500"
            >
              <option value="sidebar">Left Sidebar</option>
              <option value="slim">Slim Icon Rail</option>
              <option value="top">Top Navigation Bar</option>
            </select>
          </div>
          <label className="flex items-center gap-2 py-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showBreadcrumbs}
              onChange={(e) => { setShowBreadcrumbs(e.target.checked); onDirtyChange(true); }}
              className="rounded border-zinc-300 text-indigo-600"
            />
            <span>Show Breadcrumbs</span>
          </label>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Menu Sections ({sections.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setSections((prev) => [...prev, { id: `sec_${Date.now()}`, title: 'New Section', items: [] }]);
                onDirtyChange(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-xs font-medium cursor-pointer"
            >
              <Plus size={12} />
              <span>Add Section</span>
            </button>
          </div>

          {sections.map((sec, secIdx) => (
            <div key={sec.id + secIdx} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5 bg-zinc-50/40 dark:bg-zinc-950/40">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={sec.title}
                  onChange={(e) => {
                    const next = [...sections];
                    next[secIdx] = { ...sec, title: e.target.value };
                    setSections(next);
                    onDirtyChange(true);
                  }}
                  className="text-xs font-semibold bg-transparent border-b border-transparent focus:border-indigo-500 outline-none text-zinc-900 dark:text-white px-1 py-0.5"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const first = availableTargets[0];
                      const next = [...sections];
                      next[secIdx] = {
                        ...sec,
                        items: [...sec.items, { id: `mi_${Date.now()}`, label: first.label, iconName: 'Layers', targetId: first.id }],
                      };
                      setSections(next);
                      onDirtyChange(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
                  >
                    <Plus size={11} /> Item
                  </button>
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSections(sections.filter((_, i) => i !== secIdx));
                        onDirtyChange(true);
                      }}
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-600 cursor-pointer"
                      title="Delete Section"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {sec.items.map((item, idx) => (
                  <div key={item.id + idx} className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) => updateItem(secIdx, idx, { label: e.target.value })}
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500"
                        placeholder="Label"
                      />
                      <select
                        value={item.targetId}
                        onChange={(e) => {
                          const target = availableTargets.find((t) => t.id === e.target.value);
                          updateItem(secIdx, idx, { targetId: e.target.value, label: target?.label || item.label });
                        }}
                        className="w-44 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none"
                      >
                        {availableTargets.map((t) => (
                          <option key={t.id} value={t.id}>{t.label} ({t.type})</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={item.badge || ''}
                        onChange={(e) => updateItem(secIdx, idx, { badge: e.target.value || undefined })}
                        placeholder="Badge"
                        className="w-20 px-2 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none"
                      />
                      <button type="button" onClick={() => moveItem(secIdx, idx, -1)} className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"><ArrowUp size={12} /></button>
                      <button type="button" onClick={() => moveItem(secIdx, idx, 1)} className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"><ArrowDown size={12} /></button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...sections];
                          next[secIdx] = { ...sec, items: sec.items.filter((_, i) => i !== idx) };
                          setSections(next);
                          onDirtyChange(true);
                        }}
                        className="p-1.5 rounded-md hover:bg-rose-50 text-zinc-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    {roleArtifacts.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-zinc-500 pt-0.5">
                        <span>Visible to roles:</span>
                        {roleArtifacts.map((r) => {
                          const selected = (item.visibleToRoles || []).includes(r.name);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                const current = item.visibleToRoles || [];
                                const next = selected ? current.filter((x) => x !== r.name) : [...current, r.name];
                                updateItem(secIdx, idx, { visibleToRoles: next });
                              }}
                              className={`px-2 py-0.5 rounded-full border text-[10px] cursor-pointer ${
                                selected
                                  ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-500'
                              }`}
                            >
                              {r.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSave}
            className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save size={13} />
            <span>Save Menu to Draft</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/** 2. LISTS (GLOBAL_LIST) — 100% Draft-Isolated Picklist Builder */
export const DraftListBuilder: React.FC<BaseDraftProps> = ({ artifact, onSaveDraft, onDirtyChange, onOpenStandalone }) => {
  const [name, setName] = useState(artifact.name || 'Picklist');
  const [options, setOptions] = useState<string[]>(() =>
    Array.isArray(artifact.content?.options) ? artifact.content.options : ['Option 1', 'Option 2']
  );
  const [newOption, setNewOption] = useState('');

  return (
    <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-2xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><ListTodo size={16} /></div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">List Studio (Draft)</h3>
              <p className="text-xs text-zinc-500">Reusable choice options staged in Solution draft.</p>
            </div>
          </div>
          <button type="button" onClick={onOpenStandalone} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 cursor-pointer"><span>Global Lists</span><ExternalLink size={12} /></button>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">List Name</label>
          <input type="text" value={name} onChange={(e) => { setName(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Values ({options.length})</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newOption}
              onChange={(e) => setNewOption(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newOption.trim()) {
                  e.preventDefault();
                  setOptions((p) => [...p, newOption.trim()]);
                  setNewOption('');
                  onDirtyChange(true);
                }
              }}
              placeholder="Add option and press Enter..."
              className="flex-1 px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => {
                if (!newOption.trim()) return;
                setOptions((p) => [...p, newOption.trim()]);
                setNewOption('');
                onDirtyChange(true);
              }}
              className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
            >
              Add
            </button>
          </div>
          <div className="space-y-1.5 pt-1">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs">
                <span>{opt}</span>
                <button type="button" onClick={() => { setOptions(options.filter((_, i) => i !== idx)); onDirtyChange(true); }} className="text-zinc-400 hover:text-rose-600 cursor-pointer"><Trash2 size={12} /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => onSaveDraft(name, { ...(artifact.content || {}), name, options })} className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Save size={13} /><span>Save List to Draft</span></button>
        </div>
      </div>
    </div>
  );
};

/** 3. BRANDS (BRAND) — 100% Draft-Isolated Brand Kit Builder */
export const DraftBrandBuilder: React.FC<BaseDraftProps> = ({ artifact, onSaveDraft, onDirtyChange, onOpenStandalone }) => {
  const [name, setName] = useState(artifact.name || 'Brand Kit');
  const [primary, setPrimary] = useState(artifact.content?.colors?.primary || '#4f46e5');
  const [secondary, setSecondary] = useState(artifact.content?.colors?.secondary || '#0f172a');
  const [accent, setAccent] = useState(artifact.content?.colors?.accent || '#10b981');
  const [headingFont, setHeadingFont] = useState(artifact.content?.typography?.headingFont || 'Inter');
  const [tagline, setTagline] = useState(artifact.content?.voiceAndTone?.tagline || '');

  return (
    <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-3xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Palette size={16} /></div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Brand Kit Builder (Draft)</h3>
              <p className="text-xs text-zinc-500">Immediately themes your Live Preview without modifying global tenant branding.</p>
            </div>
          </div>
          <button type="button" onClick={onOpenStandalone} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 cursor-pointer"><span>Brand Studio</span><ExternalLink size={12} /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Brand Name</label>
            <input type="text" value={name} onChange={(e) => { setName(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Heading Font</label>
            <select value={headingFont} onChange={(e) => { setHeadingFont(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none">
              <option value="Inter">Inter</option>
              <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
              <option value="DM Sans">DM Sans</option>
              <option value="Geist">Geist</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Primary Color', val: primary, set: setPrimary },
            { label: 'Secondary Color', val: secondary, set: setSecondary },
            { label: 'Accent Color', val: accent, set: setAccent },
          ].map((c) => (
            <div key={c.label} className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">{c.label}</label>
              <div className="flex items-center gap-2">
                <input type="color" value={c.val} onChange={(e) => { c.set(e.target.value); onDirtyChange(true); }} className="w-8 h-8 rounded cursor-pointer border-none bg-transparent" />
                <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">{c.val}</span>
              </div>
            </div>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Brand Tagline / Voice</label>
          <input type="text" value={tagline} onChange={(e) => { setTagline(e.target.value); onDirtyChange(true); }} placeholder="e.g. Clean, reliable solar operations" className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() =>
              onSaveDraft(name, {
                ...(artifact.content || {}),
                name,
                colors: { ...(artifact.content?.colors || {}), primary, secondary, accent },
                typography: { ...(artifact.content?.typography || {}), headingFont, bodyFont: headingFont },
                voiceAndTone: { ...(artifact.content?.voiceAndTone || {}), tagline },
              })
            }
            className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save size={13} />
            <span>Save Brand to Draft</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/** 4. CONTENT (Document / Email Templates) — 100% Draft-Isolated */
export const DraftContentBuilder: React.FC<BaseDraftProps> = ({ artifact, onSaveDraft, onDirtyChange, onOpenStandalone }) => {
  const [name, setName] = useState(artifact.name || 'Document Template');
  const [templateType, setTemplateType] = useState(artifact.content?.type || 'email');
  const [subject, setSubject] = useState(artifact.content?.metadata?.subject || artifact.name || '');
  const [body, setBody] = useState(
    typeof artifact.content?.content === 'string'
      ? artifact.content.content
      : 'Hi {{client_name}},\n\nYour request {{reference_number}} has been updated to {{status}}.\n\nRegards,\nOperations Team'
  );

  const tokens = ['{{client_name}}', '{{reference_number}}', '{{status}}', '{{site_address}}', '{{estimated_value}}'];

  return (
    <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-3xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Mail size={16} /></div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Content Template Studio (Draft)</h3>
              <p className="text-xs text-zinc-500">Email, PDF, and notice templates with dynamic merge tokens.</p>
            </div>
          </div>
          <button type="button" onClick={onOpenStandalone} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 cursor-pointer"><span>Content Studio</span><ExternalLink size={12} /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Template Name</label>
            <input type="text" value={name} onChange={(e) => { setName(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Channel / Type</label>
            <select value={templateType} onChange={(e) => { setTemplateType(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none">
              <option value="email">Email Notification</option>
              <option value="letter">Official Letter / PDF</option>
              <option value="certificate">Certificate / Receipt</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Subject / Heading</label>
          <input type="text" value={subject} onChange={(e) => { setSubject(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Body Content</label>
            <div className="flex flex-wrap gap-1">
              {tokens.map((tok) => (
                <button key={tok} type="button" onClick={() => { setBody((b: string) => `${b} ${tok}`); onDirtyChange(true); }} className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-mono cursor-pointer">{tok}</button>
              ))}
            </div>
          </div>
          <textarea rows={9} value={body} onChange={(e) => { setBody(e.target.value); onDirtyChange(true); }} className="w-full p-3 text-xs font-mono rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => onSaveDraft(name, { ...(artifact.content || {}), name, type: templateType, content: body, metadata: { ...(artifact.content?.metadata || {}), subject } })} className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Save size={13} /><span>Save Content to Draft</span></button>
        </div>
      </div>
    </div>
  );
};

/** 5. SITES (Portals & Public Sites) — 100% Draft-Isolated */
export const DraftSiteBuilder: React.FC<BaseDraftProps> = ({ artifact, allArtifacts, onSaveDraft, onDirtyChange, onOpenStandalone }) => {
  const [name, setName] = useState(artifact.name || 'Customer Portal');
  const [domain, setDomain] = useState(artifact.content?.domain || `${(artifact.slug || 'portal')}.aurora.app`);
  const [access, setAccess] = useState(artifact.content?.access || 'Public');
  const [linkedFormId, setLinkedFormId] = useState(artifact.content?.linkedFormId || '');
  const forms = allArtifacts.filter((a) => normalizeArtifactType(a.type) === 'FORM');

  return (
    <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-2xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Globe size={16} /></div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Site & Portal Builder (Draft)</h3>
              <p className="text-xs text-zinc-500">External client portal configuration staged in Solution draft.</p>
            </div>
          </div>
          <button type="button" onClick={onOpenStandalone} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 cursor-pointer"><span>Full Site Studio</span><ExternalLink size={12} /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Portal Name</label>
            <input type="text" value={name} onChange={(e) => { setName(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Domain</label>
            <input type="text" value={domain} onChange={(e) => { setDomain(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Access Policy</label>
            <select value={access} onChange={(e) => { setAccess(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none">
              <option value="Public">Public (Anonymous Intake)</option>
              <option value="Authenticated">Authenticated Portal Users</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Primary Embedded Form</label>
            <select value={linkedFormId} onChange={(e) => { setLinkedFormId(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none">
              <option value="">None</option>
              {forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => onSaveDraft(name, { ...(artifact.content || {}), name, domain, access, linkedFormId })} className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Save size={13} /><span>Save Site to Draft</span></button>
        </div>
      </div>
    </div>
  );
};

/** 6. REPORTS (BI Analytics) — 100% Draft-Isolated */
export const DraftReportBuilder: React.FC<BaseDraftProps> = ({ artifact, allArtifacts, onSaveDraft, onDirtyChange, onOpenStandalone }) => {
  const [name, setName] = useState(artifact.name || 'Analytics Report');
  const [chartType, setChartType] = useState(artifact.content?.chartType || 'bar');
  const [sourceModuleId, setSourceModuleId] = useState(artifact.content?.sourceModuleId || '');
  const [groupBy, setGroupBy] = useState(artifact.content?.groupBy || 'status');
  const modules = allArtifacts.filter((a) => normalizeArtifactType(a.type) === 'MODULE');

  return (
    <div className="h-full overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-2xl mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><BarChart2 size={16} /></div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Report Studio (Draft)</h3>
              <p className="text-xs text-zinc-500">Visual report configuration staged in Solution draft.</p>
            </div>
          </div>
          <button type="button" onClick={onOpenStandalone} className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 cursor-pointer"><span>Reports Studio</span><ExternalLink size={12} /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Report Title</label>
            <input type="text" value={name} onChange={(e) => { setName(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Visualization Type</label>
            <select value={chartType} onChange={(e) => { setChartType(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none">
              <option value="bar">Bar Chart</option>
              <option value="line">Trend Line</option>
              <option value="pie">Donut / Pie</option>
              <option value="table">Summary Table</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Source Module</label>
            <select value={sourceModuleId} onChange={(e) => { setSourceModuleId(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none">
              <option value="">Primary Solution Module</option>
              {modules.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Group By Field</label>
            <input type="text" value={groupBy} onChange={(e) => { setGroupBy(e.target.value); onDirtyChange(true); }} className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 outline-none focus:border-indigo-500" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => onSaveDraft(name, { ...(artifact.content || {}), name, chartType, sourceModuleId, groupBy })} className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"><Save size={13} /><span>Save Report to Draft</span></button>
        </div>
      </div>
    </div>
  );
};
