import React, { useState } from 'react';
import {
  GripVertical,
  Pencil,
  Trash2,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Clock,
  Building2,
  Zap,
  Check,
  Filter,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { cn } from '../../lib/utils';
import { SiderailCardConfig, SiderailCustomAction, evaluateSiderailCondition } from '../../types/siderail';

interface SiderailCardWrapperProps {
  card: SiderailCardConfig;
  index: number;
  total: number;
  designMode?: boolean;
  isSelected?: boolean;
  recordData?: Record<string, any>;
  onSelect?: () => void;
  onRename?: (nextLabel: string) => void;
  onRemove?: () => void;
  onMove?: (fromIdx: number, toIdx: number) => void;
  children: React.ReactNode;
}

export const SiderailCardWrapper: React.FC<SiderailCardWrapperProps> = ({
  card,
  index,
  total,
  designMode,
  isSelected,
  recordData,
  onSelect,
  onRename,
  onRemove,
  onMove,
  children,
}) => {
  const [editingLabel, setEditingLabel] = useState(false);
  const [draftLabel, setDraftLabel] = useState(card.label);
  const [isDragOver, setIsDragOver] = useState(false);

  const conditionPasses = evaluateSiderailCondition(card.visibilityCondition, recordData);

  // In live mode, hide card if invisible or conditional rule does not match
  if (!designMode && (!card.visible || !conditionPasses)) {
    return null;
  }

  // In design mode, skip hidden cards (they can be re-added from the left sidebar)
  if (designMode && !card.visible) {
    return null;
  }

  if (!designMode) {
    return <>{children}</>;
  }

  const commitRename = () => {
    setEditingLabel(false);
    const trimmed = draftLabel.trim();
    if (trimmed && trimmed !== card.label) {
      onRename?.(trimmed);
    } else {
      setDraftLabel(card.label);
    }
  };

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/siderail-card-index', String(index));
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('text/siderail-card-index')) {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const fromRaw = e.dataTransfer.getData('text/siderail-card-index');
        const fromIdx = Number(fromRaw);
        if (!Number.isNaN(fromIdx) && fromIdx !== index) {
          onMove?.(fromIdx, index);
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.();
      }}
      className={cn(
        'group/scard relative rounded-2xl transition-all cursor-pointer',
        isSelected
          ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-zinc-900'
          : 'hover:ring-1 hover:ring-indigo-400/60',
        isDragOver && 'ring-2 ring-indigo-500 border-t-2 border-indigo-500'
      )}
    >
      {/* Floating WYSIWYG Hover/Selected Toolbar */}
      <div
        className={cn(
          'absolute -top-2.5 right-2 z-30 flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-sm transition-opacity',
          isSelected ? 'opacity-100' : 'opacity-0 group-hover/scard:opacity-100'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="p-0.5 text-zinc-400 cursor-grab active:cursor-grabbing" title="Drag to reorder">
          <GripVertical size={11} />
        </span>
        {index > 0 && (
          <button
            type="button"
            onClick={() => onMove?.(index, index - 1)}
            className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            title="Move up"
          >
            <ArrowUp size={11} />
          </button>
        )}
        {index < total - 1 && (
          <button
            type="button"
            onClick={() => onMove?.(index, index + 1)}
            className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            title="Move down"
          >
            <ArrowDown size={11} />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setDraftLabel(card.label);
            setEditingLabel(true);
          }}
          className="p-0.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
          title="Rename card"
        >
          <Pencil size={11} />
        </button>
        <button
          type="button"
          onClick={() => onRemove?.()}
          className="p-0.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
          title={card.id.startsWith('card_') ? 'Hide card' : 'Remove card'}
        >
          {card.id.startsWith('card_') ? <EyeOff size={11} /> : <Trash2 size={11} />}
        </button>
      </div>

      {/* Inline Rename Popover Pill */}
      {editingLabel && (
        <div
          className="absolute -top-3 left-2 z-40 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-indigo-400 shadow-md"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="text"
            autoFocus
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraftLabel(card.label);
                setEditingLabel(false);
              }
            }}
            onBlur={commitRename}
            className="w-32 text-[11px] font-medium bg-transparent text-zinc-900 dark:text-white focus:outline-none"
          />
          <button type="button" onMouseDown={commitRename} className="text-indigo-600">
            <Check size={11} />
          </button>
        </div>
      )}

      {/* Conditional Visibility Pill in Design Mode */}
      {card.visibilityCondition?.fieldId && (
        <div className="absolute -top-2.5 left-2 z-20 inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-[9px] font-medium text-amber-700 dark:text-amber-300">
          <Filter size={9} />
          <span>Conditional</span>
        </div>
      )}

      {children}
    </div>
  );
};

interface CustomSiderailCardContentProps {
  card: SiderailCardConfig;
  allFields: any[];
  recordData: Record<string, any>;
  designMode?: boolean;
  onUpdateField?: (fieldId: string, val: any) => void;
  onTriggerCustomAction?: (actionLabel: string, automationId?: string) => void;
  onCustomActionClick?: (action: SiderailCustomAction) => void;
  runningActionId?: string | null;
}

export const CustomSiderailCardContent: React.FC<CustomSiderailCardContentProps> = ({
  card,
  allFields,
  recordData,
  designMode,
  onUpdateField,
  onTriggerCustomAction,
  onCustomActionClick,
  runningActionId,
}) => {
  const [collapsed, setCollapsed] = useState(Boolean(card.defaultCollapsed));

  const renderHeader = (icon: React.ReactNode) => (
    <div
      onClick={card.collapsible && !designMode ? () => setCollapsed((v) => !v) : undefined}
      className={cn(
        'flex items-center justify-between gap-2',
        card.collapsible && !designMode && 'cursor-pointer select-none'
      )}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {icon}
        <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
          {card.label}
        </h4>
      </div>
      {card.collapsible && (
        <span className="text-zinc-400">
          {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
        </span>
      )}
    </div>
  );

  if (card.type === 'field_group') {
    const selectedFields = (card.fieldIds || [])
      .map((fid) => allFields.find((f) => f.id === fid))
      .filter(Boolean);

    return (
      <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xs space-y-2.5">
        {renderHeader(null)}
        {!collapsed && (
          selectedFields.length === 0 ? (
            <p className="text-[11px] text-zinc-400 italic">
              {designMode ? 'Select this card to pick fields in Properties.' : 'No fields configured.'}
            </p>
          ) : (
            <div className="space-y-2 pt-0.5">
              {selectedFields.map((f: any) => {
                const val = recordData?.[f.id];
                return (
                  <div key={f.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400 truncate">{f.label || f.id}</span>
                    {card.allowInlineEdit && onUpdateField && !designMode ? (
                      <input
                        type="text"
                        value={val ?? ''}
                        onChange={(e) => onUpdateField(f.id, e.target.value)}
                        className="w-28 text-right text-xs font-medium text-zinc-900 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md px-1.5 py-0.5"
                      />
                    ) : (
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[140px]">
                        {val !== undefined && val !== null && val !== '' ? String(val) : '—'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
    );
  }

  if (card.type === 'party_card') {
    const partyField = card.partyFieldId
      ? allFields.find((f) => f.id === card.partyFieldId)
      : allFields.find((f) => f.type === 'party');
    const rawVal = partyField ? recordData?.[partyField.id] : null;
    const displayName =
      typeof rawVal === 'object' && rawVal
        ? rawVal.name || rawVal.displayName || rawVal.email || 'Linked Contact'
        : rawVal || (designMode ? 'Acme Holdings Pty Ltd' : 'No contact linked');

    return (
      <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xs space-y-2.5">
        {renderHeader(<Building2 size={13} className="text-indigo-500 shrink-0" />)}
        {!collapsed && (
          <div className="flex items-center gap-2.5 pt-0.5">
            <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-semibold shrink-0">
              {String(displayName).slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{String(displayName)}</div>
              <div className="text-[11px] text-zinc-400 truncate">
                {partyField ? `From ${partyField.label || partyField.id}` : 'People & Organisations'}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'sla_card') {
    const slaFieldId = card.slaFieldId || 'dueDate';
    const rawDate = recordData?.[slaFieldId];
    const targetMs = rawDate ? new Date(rawDate).getTime() : NaN;
    const diffHours = !Number.isNaN(targetMs) ? Math.round((targetMs - Date.now()) / 3600000) : null;
    const isBreached = diffHours !== null && diffHours < 0;

    return (
      <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xs space-y-2">
        {renderHeader(<Clock size={13} className={isBreached ? 'text-rose-500' : 'text-amber-500'} />)}
        {!collapsed && (
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">Target</span>
            <span
              className={cn(
                'px-2 py-0.5 rounded-full text-[11px] font-medium',
                isBreached
                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              )}
            >
              {diffHours === null
                ? designMode
                  ? '24h remaining'
                  : 'No deadline set'
                : isBreached
                ? `Overdue by ${Math.abs(diffHours)}h`
                : `${diffHours}h remaining`}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'ai_summary') {
    return (
      <div className="p-3 bg-gradient-to-br from-indigo-50/70 to-white dark:from-indigo-950/30 dark:to-zinc-900 border border-indigo-200/70 dark:border-indigo-500/25 rounded-2xl shadow-2xs space-y-2">
        {renderHeader(<Sparkles size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />)}
        {!collapsed && (
          <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {designMode
              ? 'Generates a concise AI summary of record fields, workflow stage, and recent activity.'
              : 'Click below to summarize this record and its latest updates with Aurora AI.'}
          </p>
        )}
      </div>
    );
  }

  // Custom Actions / Quick Actions standalone card
  if (card.type === 'quick_actions') {
    const actions = Array.isArray(card.customActions) ? card.customActions : [];
    return (
      <div className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xs space-y-2">
        {renderHeader(<Zap size={13} className="text-indigo-500 shrink-0" />)}
        {!collapsed && (
          actions.length === 0 ? (
            <p className="text-[11px] text-zinc-400 italic">
              {designMode ? 'Click this card to add custom automation action buttons.' : 'No actions configured.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {actions.map((act) => {
                const ActIcon = (act.iconName && (LucideIcons as Record<string, any>)[act.iconName]) || Zap;
                const isRunning = runningActionId === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => {
                      if (designMode) return;
                      if (onCustomActionClick) {
                        onCustomActionClick(act);
                      } else {
                        onTriggerCustomAction?.(act.label, act.automationId);
                      }
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                      act.variant === 'primary'
                        ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                        : act.variant === 'danger'
                        ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    )}
                  >
                    <ActIcon size={12} className={isRunning ? 'animate-spin' : ''} />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          )
        )}
      </div>
    );
  }

  return null;
};
