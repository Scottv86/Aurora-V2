import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, Globe, Layout, Database, ArrowRight, ShieldCheck, Target, BarChart3, Search, Zap, Bot } from 'lucide-react';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
} from '../../UI/AuroraModal';

export interface DependencyItem {
  id: string;
  name: string;
  type: 'site' | 'workspace' | 'module' | 'kpi' | 'report' | 'search' | 'automation' | 'agent';
  url?: string;
  lastUpdated?: string;
}

export interface DependencyDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entityName: string;
  entityType: 'Form' | 'Workflow' | 'Validation Ruleset' | 'Queue' | 'List' | 'Query' | string;
  dependencies: DependencyItem[];
}

export const DependencyDrawer: React.FC<DependencyDrawerProps> = ({
  isOpen,
  onClose,
  entityName,
  entityType,
  dependencies,
}) => {
  const navigate = useNavigate();

  const getTypeIcon = (type: DependencyItem['type']) => {
    switch (type) {
      case 'site':
        return <Globe size={15} className="text-emerald-500" />;
      case 'workspace':
        return <Layout size={15} className="text-indigo-500" />;
      case 'kpi':
        return <Target size={15} className="text-amber-500" />;
      case 'report':
        return <BarChart3 size={15} className="text-sky-500" />;
      case 'search':
        return <Search size={15} className="text-violet-500" />;
      case 'automation':
        return <Zap size={15} className="text-orange-500" />;
      case 'agent':
        return <Bot size={15} className="text-pink-500" />;
      case 'module':
      default:
        return <Database size={15} className="text-purple-500" />;
    }
  };

  const getTypeLabel = (type: DependencyItem['type']) => {
    switch (type) {
      case 'site':
        return 'Site';
      case 'workspace':
        return 'Workspace Page';
      case 'kpi':
        return 'KPI / Metric';
      case 'report':
        return 'Report';
      case 'search':
        return 'Search';
      case 'automation':
        return 'Automation';
      case 'agent':
        return 'AI Agent';
      case 'module':
      default:
        return 'Module';
    }
  };

  return (
    <AuroraModal isOpen={isOpen} onClose={onClose} className="max-w-lg max-h-[82vh]">
      <AuroraModalHeader
        title="Where Used"
        subtitle={`Active references to ${entityName}`}
        badge={`${dependencies.length} ${dependencies.length === 1 ? 'location' : 'locations'}`}
        icon={<Layers size={18} />}
        tone="indigo"
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-6 space-y-4">
        {dependencies.length === 0 ? (
          <div className="py-10 px-6 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 space-y-2">
            <div className="w-10 h-10 mx-auto rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center">
              <Layers size={18} />
            </div>
            <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              No active references found
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
              This {entityType.toLowerCase()} is not currently linked to any Modules, Forms, or platform registries.
            </p>
          </div>
        ) : (
          <>
            <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 rounded-xl flex items-start gap-3">
              <ShieldCheck size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <p className="text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                This {entityType.toLowerCase()} is used in{' '}
                <strong>
                  {dependencies.length} {dependencies.length === 1 ? 'location' : 'locations'}
                </strong>
                . Updates saved here will apply across all connected items.
              </p>
            </div>

            <div className="space-y-2">
              {dependencies.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.url) {
                      onClose();
                      navigate(item.url);
                    }
                  }}
                  disabled={!item.url}
                  className="w-full text-left p-3.5 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 rounded-xl flex items-center justify-between hover:border-indigo-400/60 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/10 transition-all group cursor-pointer disabled:cursor-default"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-2xs shrink-0">
                      {getTypeIcon(item.type)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                        {item.name}
                      </h4>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {getTypeLabel(item.type)}
                      </span>
                    </div>
                  </div>

                  {item.url && (
                    <ArrowRight
                      size={14}
                      className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-all group-hover:translate-x-0.5 shrink-0 ml-2"
                    />
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <AuroraModalFooter>
        <button type="button" onClick={onClose} className={AURORA_MODAL_CANCEL_BTN}>
          Close
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
