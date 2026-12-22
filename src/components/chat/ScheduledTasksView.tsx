import React, { useState } from 'react';
import { Search, Plus, Clock, Play, Edit2, Trash2, Folder, Sparkles, CheckCircle2, AlertCircle, Calendar, History, ExternalLink, X } from 'lucide-react';
import { ScheduledTaskData, AVAILABLE_SCHEDULE_MODELS } from './NewScheduledTaskModal';
import { cn } from '../../lib/utils';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';
import { PageLoader } from '../UI/PageLoader';
import { AuroraSpinner } from '../UI/Primitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
} from '../UI/AuroraModal';

interface ScheduledTasksViewProps {
  tasks: ScheduledTaskData[];
  onOpenNewModal: () => void;
  onEditTask: (task: ScheduledTaskData) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleTaskActive: (taskId: string, isActive: boolean) => Promise<void>;
  onRunTaskNow: (taskId: string) => Promise<void>;
  onSelectSession?: (sessionId: string) => void;
  isLoading?: boolean;
  compact?: boolean;
}

export const ScheduledTasksView: React.FC<ScheduledTasksViewProps> = ({
  tasks,
  onOpenNewModal,
  onEditTask,
  onDeleteTask,
  onToggleTaskActive,
  onRunTaskNow,
  onSelectSession,
  isLoading = false,
  compact = false,
}) => {
  const { session: authSession } = useAuth();
  const { tenant } = usePlatform();
  const [searchQuery, setSearchQuery] = useState('');
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);
  const [historyModalTask, setHistoryModalTask] = useState<ScheduledTaskData | null>(null);
  const [historySessions, setHistorySessions] = useState<any[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  const filteredTasks = tasks.filter((t) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.prompt.toLowerCase().includes(q) ||
      t.project.toLowerCase().includes(q) ||
      (t.model && t.model.toLowerCase().includes(q))
    );
  });

  const activeRunningCount = tasks.filter(t => t.status === 'running' || runningTaskId === t.id).length;

  React.useEffect(() => {
    if (runningTaskId) {
      const currentTask = tasks.find(t => t.id === runningTaskId);
      if (currentTask && currentTask.status !== 'running') {
        setRunningTaskId(null);
      }
    }
  }, [tasks, runningTaskId]);

  const handleRun = async (taskId: string) => {
    try {
      setRunningTaskId(taskId);
      await onRunTaskNow(taskId);
    } catch {
      setRunningTaskId(null);
    }
  };

  const openHistoryModal = async (task: ScheduledTaskData) => {
    if (!task.id) return;
    setHistoryModalTask(task);
    setIsHistoryLoading(true);
    try {
      const token = authSession?.access_token || localStorage.getItem('supabase.auth.token') || '';
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (tenant?.id) headers['x-tenant-id'] = tenant.id;
      const res = await fetch(`${API_BASE_URL}/api/antigravity/scheduled-tasks/${task.id}/history`, {
        headers,
      });
      if (res.ok) {
        const data = await res.json();
        setHistorySessions(data || []);
      } else {
        setHistorySessions([]);
      }
    } catch {
      setHistorySessions([]);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const getModelLabel = (modelId: string) => {
    const match = AVAILABLE_SCHEDULE_MODELS.find(
      m => m.id.toLowerCase() === (modelId || '').toLowerCase() || m.value.toLowerCase() === (modelId || '').toLowerCase()
    );
    return match ? match.id : (modelId || 'Default');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent text-zinc-100 overflow-hidden min-w-0 font-sans">
      {/* Secondary Header Bar (Glassmorphic) */}
      <div
        className={cn(
          'border-b border-zinc-200/50 dark:border-zinc-800/40 flex items-center justify-between flex-shrink-0 bg-white/40 dark:bg-zinc-950/40 backdrop-blur-2xl z-10 shadow-sm',
          compact ? 'h-10 px-3' : 'h-12 px-6'
        )}
      >
        {/* Left Side: Title & Badge */}
        <div className={cn('flex items-center min-w-0 flex-1', compact ? 'gap-2 mr-2' : 'gap-3 mr-4')}>
          <span
            className={cn(
              'font-semibold text-zinc-900 dark:text-zinc-100 truncate min-w-0 select-none tracking-tight',
              compact ? 'text-xs' : 'text-xs sm:text-sm'
            )}
          >
            Scheduled Tasks
          </span>
          {activeRunningCount > 0 && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full bg-purple-500/20 text-purple-600 dark:text-purple-300 border border-purple-500/30 font-semibold animate-pulse shadow-sm shadow-purple-500/20 shrink-0',
                compact ? 'px-2 py-0.5 text-[10px]' : 'gap-1.5 px-2.5 py-0.5 text-[11px]'
              )}
            >
              <AuroraSpinner className="h-3 w-3 text-purple-400" />
              {compact
                ? `${activeRunningCount} running`
                : `${activeRunningCount} ${activeRunningCount === 1 ? 'Task Executing' : 'Tasks Executing'}`}
            </span>
          )}
        </div>

        {/* Right Side: + New Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewModal}
            className={cn(
              'flex items-center gap-1 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 hover:from-indigo-600 hover:via-purple-700 text-white font-semibold transition-all duration-200 shadow-md shadow-indigo-500/20 hover:shadow-indigo-500/35 hover:scale-[1.02] active:scale-[0.98] cursor-pointer',
              compact ? 'text-[11px] py-1 px-2.5 rounded-lg' : 'gap-1.5 text-xs py-1.5 px-3.5 rounded-xl'
            )}
          >
            <Plus className={cn(compact ? 'h-3 w-3' : 'h-3.5 w-3.5', 'text-white')} />
            <span>{compact ? 'New' : 'New Task'}</span>
          </button>
        </div>
      </div>

      {/* Main Content Body */}
      <div
        className={cn(
          'flex-1 overflow-y-auto flex flex-col items-center w-full scrollbar-thin',
          compact ? 'p-3 space-y-3' : 'p-6 max-w-4xl mx-auto space-y-6'
        )}
      >
        {/* Glassmorphic Search Input Bar */}
        <div className={cn('w-full relative group', !compact && 'max-w-lg')}>
          <Search
            className={cn(
              'absolute text-zinc-400 dark:text-zinc-500 group-focus-within:text-indigo-500 transition-colors',
              compact ? 'left-3 top-2 h-3.5 w-3.5' : 'left-4 top-3 h-4 w-4'
            )}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              compact
                ? 'Search scheduled tasks...'
                : 'Search scheduled tasks by name, prompt, folder or model...'
            }
            className={cn(
              'w-full bg-white/40 dark:bg-zinc-900/40 backdrop-blur-2xl border border-zinc-200/60 dark:border-zinc-800/70 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20 transition-all duration-300',
              compact
                ? 'rounded-xl pl-8 pr-7 py-1.5 text-xs shadow-sm'
                : 'rounded-2xl pl-11 pr-9 py-2.5 text-xs sm:text-sm shadow-xl shadow-black/5'
            )}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Content Area */}
        {isLoading ? (
          <div className={cn('flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs gap-2', compact ? 'py-10' : 'py-20')}>
            <Sparkles className="h-5 w-5 animate-pulse text-indigo-500" />
            <span>Loading scheduled tasks...</span>
          </div>
        ) : filteredTasks.length === 0 ? (
          /* Empty State */
          <div
            className={cn(
              'flex-1 flex flex-col items-center justify-center text-center space-y-2.5 bg-white/30 dark:bg-zinc-900/20 backdrop-blur-xl border border-zinc-200/40 dark:border-zinc-800/40 w-full',
              compact ? 'py-10 px-4 rounded-2xl' : 'py-24 p-8 rounded-3xl space-y-3'
            )}
          >
            <Clock className={cn('text-zinc-400 dark:text-zinc-600 stroke-[1.5]', compact ? 'h-8 w-8' : 'h-10 w-10')} />
            <p className={cn('text-zinc-500 font-medium', compact ? 'text-xs' : 'text-sm')}>
              {searchQuery ? 'No matching scheduled tasks found.' : 'No scheduled tasks configured.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={onOpenNewModal}
                className={cn(
                  'mt-1 flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-semibold transition-all shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 cursor-pointer',
                  compact ? 'px-3 py-2 rounded-lg' : 'mt-2 gap-2 px-4 py-2.5 rounded-xl'
                )}
              >
                <Plus className="h-3.5 w-3.5" /> Create First Task
              </button>
            )}
          </div>
        ) : (
          /* Task List Glass Cards */
          <div className={cn('w-full', compact ? 'space-y-2.5' : 'space-y-3.5')}>
            {filteredTasks.map((task) => {
              const isRunning = task.status === 'running' || runningTaskId === task.id;
              const isFailed = task.status === 'failed';

              if (compact) {
                return (
                  <div
                    key={task.id || task.name}
                    className={cn(
                      'relative overflow-hidden bg-white/70 dark:bg-zinc-900/50 border rounded-xl p-3 transition-all duration-200 shadow-xs hover:border-indigo-500/40 space-y-2',
                      isRunning
                        ? 'border-indigo-500/60 ring-1 ring-indigo-500/20'
                        : task.isActive !== false
                        ? 'border-zinc-200/80 dark:border-zinc-800/80'
                        : 'border-zinc-200/40 dark:border-zinc-800/40 opacity-70'
                    )}
                  >
                    {/* Top row: Name + Toggle */}
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate tracking-tight">
                        {task.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => task.id && onToggleTaskActive(task.id, !task.isActive)}
                        className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          task.isActive !== false ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                        title={task.isActive !== false ? 'Disable task' : 'Enable task'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            task.isActive !== false ? 'translate-x-3' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Metadata Pills */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isRunning && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-500 dark:text-indigo-400 border border-indigo-500/30 text-[10px] font-semibold animate-pulse">
                          <AuroraSpinner className="h-2.5 w-2.5" /> Running
                        </span>
                      )}
                      {!isRunning && isFailed && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-500 dark:text-rose-400 border border-rose-500/25 text-[10px] font-semibold">
                          <AlertCircle className="h-2.5 w-2.5" /> Failed
                        </span>
                      )}
                      {task.frequency === 'Once' || task.scheduleType === 'Once' ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-cyan-500/10 dark:bg-cyan-500/15 text-[10px] font-medium text-cyan-700 dark:text-cyan-400 border border-cyan-500/20">
                          <Calendar className="h-2.5 w-2.5" />
                          {task.runDate || 'Once'} · {task.scheduleTime}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/10 dark:bg-amber-500/15 text-[10px] font-medium text-amber-700 dark:text-amber-400 border border-amber-500/20">
                          <Clock className="h-2.5 w-2.5" />
                          {task.scheduleType} · {task.scheduleTime}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-500/10 dark:bg-indigo-500/15 text-[10px] font-medium text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        <Folder className="h-2.5 w-2.5" />
                        {task.project}
                      </span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-500/10 dark:bg-purple-500/15 text-[10px] font-medium text-purple-600 dark:text-purple-400 border border-purple-500/20">
                        <Sparkles className="h-2.5 w-2.5" />
                        {getModelLabel(task.model)}
                      </span>
                    </div>

                    {/* Prompt Snippet */}
                    <p className="text-[11px] text-zinc-700 dark:text-zinc-300/90 line-clamp-2 font-normal bg-zinc-50 dark:bg-zinc-950/60 p-2 rounded-lg border border-zinc-200/60 dark:border-zinc-800/60">
                      "{task.prompt}"
                    </p>

                    {/* Footer: Last Run + Compact Actions */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="min-w-0 flex-1">
                        {task.lastRunAt && (
                          <div className="flex items-center gap-1 text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                            <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
                            <span className="truncate">
                              {new Date(task.lastRunAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(task)}
                          className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 hover:bg-indigo-600 hover:text-white text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70 transition-colors cursor-pointer"
                          title="View Execution History"
                        >
                          <History className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => task.id && handleRun(task.id)}
                          disabled={isRunning}
                          className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 hover:bg-indigo-600 hover:text-white text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70 transition-colors cursor-pointer disabled:opacity-50"
                          title="Run Task Now"
                        >
                          {isRunning ? (
                            <AuroraSpinner className="h-3 w-3 text-indigo-400" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70 transition-colors cursor-pointer"
                          title="Edit Task"
                        >
                          <Edit2 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => task.id && onDeleteTask(task.id)}
                          className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 hover:bg-rose-600 hover:text-white text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/70 transition-colors cursor-pointer"
                          title="Delete Task"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={task.id || task.name}
                  className={`relative overflow-hidden bg-white/50 dark:bg-zinc-900/40 backdrop-blur-2xl border rounded-2xl p-5 transition-all duration-300 shadow-lg shadow-black/5 hover:shadow-2xl hover:shadow-indigo-500/10 hover:border-indigo-500/40 hover:-translate-y-0.5 group ${
                    isRunning
                      ? 'border-indigo-500/60 ring-2 ring-indigo-500/20'
                      : task.isActive !== false
                      ? 'border-zinc-200/80 dark:border-zinc-800/80'
                      : 'border-zinc-200/40 dark:border-zinc-800/40 opacity-70'
                  }`}
                >
                  {/* Ambient Glass Glow Highlight */}
                  <div className={`absolute -top-24 -right-24 w-48 h-48 rounded-full blur-3xl transition-all duration-500 pointer-events-none ${isRunning ? 'bg-indigo-500/30' : 'bg-indigo-500/10 dark:bg-indigo-500/15 group-hover:bg-indigo-500/20'}`} />

                  <div className="flex items-start justify-between gap-4 relative z-10">
                    {/* Left Task Details */}
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate tracking-tight">
                          {task.name}
                        </h3>

                        {/* Live Running Badge */}
                        {isRunning && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 text-[11px] font-semibold animate-pulse shadow-sm shadow-indigo-500/20">
                            <AuroraSpinner className="h-3 w-3" /> Executing Task...
                          </span>
                        )}

                        {/* Failed Badge */}
                        {!isRunning && isFailed && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/25 text-[11px] font-semibold">
                            <AlertCircle className="h-3 w-3 text-rose-400" /> Execution Failed
                          </span>
                        )}

                        {/* Folder Glass Tag */}
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-indigo-500/10 dark:bg-indigo-500/15 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 backdrop-blur-md shadow-sm">
                          <Folder className="h-3 w-3 text-indigo-500 dark:text-indigo-400" />
                          {task.project}
                        </span>

                        {/* Model Glass Tag */}
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-purple-500/10 dark:bg-purple-500/15 text-[11px] font-semibold text-purple-600 dark:text-purple-400 border border-purple-500/20 backdrop-blur-md shadow-sm">
                          <Sparkles className="h-3 w-3" />
                          {getModelLabel(task.model)}
                        </span>

                        {/* Schedule Time Pill */}
                        {task.frequency === 'Once' || task.scheduleType === 'Once' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-cyan-500/10 dark:bg-cyan-500/15 text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 backdrop-blur-md shadow-sm">
                            <Calendar className="h-3 w-3" />
                            Once off on {task.runDate || 'selected date'} at {task.scheduleTime}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500/10 dark:bg-amber-500/15 text-[11px] font-medium text-amber-600 dark:text-amber-400 border border-amber-500/20 backdrop-blur-md shadow-sm">
                            <Clock className="h-3 w-3" />
                            {task.scheduleType} around {task.scheduleTime}
                            {(task.startDate || task.endDate) && (
                              <span className="text-[10px] opacity-80 font-normal pl-0.5">
                                ({task.startDate ? task.startDate : 'Now'} → {task.endDate ? task.endDate : '∞'})
                              </span>
                            )}
                          </span>
                        )}
                      </div>

                      {/* Prompt Snippet in Glass Container */}
                      <p className="text-xs text-zinc-700 dark:text-zinc-300/90 line-clamp-2 pt-1 font-normal bg-white/40 dark:bg-zinc-950/40 backdrop-blur-md p-3 rounded-xl border border-zinc-200/60 dark:border-zinc-800/60 shadow-inner">
                        "{task.prompt}"
                      </p>

                      {/* Last Executed Timestamp Footer */}
                      {task.lastRunAt && (
                        <div className="flex items-center gap-2 pt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          <span>Last run: {new Date(task.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                          {task.lastResult && <span className="truncate text-zinc-400">({task.lastResult})</span>}
                        </div>
                      )}
                    </div>

                    {/* Right Actions & Toggle */}
                    <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                      {/* Toggle Switch */}
                      <button
                        onClick={() => task.id && onToggleTaskActive(task.id, !task.isActive)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          task.isActive !== false ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-800'
                        }`}
                        title={task.isActive !== false ? 'Disable task' : 'Enable task'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                            task.isActive !== false ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>

                      {/* View Run History Button */}
                      <button
                        onClick={() => openHistoryModal(task)}
                        className="p-2 rounded-xl bg-white/60 dark:bg-zinc-800/60 hover:bg-indigo-600 hover:text-white text-zinc-700 dark:text-zinc-300 border border-zinc-200/60 dark:border-zinc-700/60 backdrop-blur-md transition-all duration-200 cursor-pointer shadow-sm hover:shadow-indigo-500/30"
                        title="View Execution History"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>

                      {/* Run Now Glass Button */}
                      <button
                        onClick={() => task.id && handleRun(task.id)}
                        disabled={isRunning}
                        className="p-2 rounded-xl bg-white/60 dark:bg-zinc-800/60 hover:bg-indigo-600 hover:text-white text-zinc-700 dark:text-zinc-300 border border-zinc-200/60 dark:border-zinc-700/60 backdrop-blur-md transition-all duration-200 cursor-pointer shadow-sm hover:shadow-indigo-500/30 disabled:opacity-50"
                        title="Run Task Now"
                      >
                        {isRunning ? (
                          <AuroraSpinner className="h-3.5 w-3.5 text-indigo-400" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {/* Edit Glass Button */}
                      <button
                        onClick={() => onEditTask(task)}
                        className="p-2 rounded-xl bg-white/60 dark:bg-zinc-800/60 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200/60 dark:border-zinc-700/60 backdrop-blur-md transition-all duration-200 cursor-pointer shadow-sm"
                        title="Edit Task"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>

                      {/* Delete Glass Button */}
                      <button
                        onClick={() => task.id && onDeleteTask(task.id)}
                        className="p-2 rounded-xl bg-white/60 dark:bg-zinc-800/60 hover:bg-rose-600 hover:text-white text-zinc-700 dark:text-zinc-300 border border-zinc-200/60 dark:border-zinc-700/60 backdrop-blur-md transition-all duration-200 cursor-pointer shadow-sm hover:shadow-rose-500/30"
                        title="Delete Task"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Run History Modal */}
      <AuroraModal
        isOpen={Boolean(historyModalTask)}
        onClose={() => setHistoryModalTask(null)}
        className="max-w-xl max-h-[85vh]"
      >
        <AuroraModalHeader
          title="Task Run History"
          subtitle={historyModalTask?.name}
          icon={<History className="h-4 w-4" />}
          tone="indigo"
          onClose={() => setHistoryModalTask(null)}
        />

        {/* Modal Content / Sessions List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3 custom-scrollbar">
          {isHistoryLoading ? (
            <PageLoader variant="compact" label="Fetching execution history..." className="py-12" />
          ) : historySessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-zinc-500 gap-2">
              <Clock className="h-8 w-8 text-zinc-600 stroke-[1.5]" />
              <p className="text-xs">No execution history recorded yet for this task.</p>
            </div>
          ) : (
            historySessions.map((session, idx) => {
              const runNum = session.metadata?.runNumber || (historySessions.length - idx);
              const isRunSuccess = session.title && !session.title.includes('failed');
              return (
                <div
                  key={session.id}
                  className="flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-zinc-800/50 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/50 rounded-xl transition-all group"
                >
                  <div className="space-y-1 min-w-0 flex-1 mr-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-200 truncate">
                        {session.title || `Execution #${runNum}`}
                      </span>
                      <span className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border",
                        isRunSuccess
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                      )}>
                        {isRunSuccess ? 'Success' : 'Failed'} • Run #{runNum}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                      <Clock className="h-3 w-3 text-zinc-400 dark:text-zinc-500" />
                      <span>{new Date(session.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </p>
                  </div>

                  {onSelectSession && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        setHistoryModalTask(null);
                      }}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-600/10 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-300 hover:text-white border border-indigo-500/30 transition-all cursor-pointer shadow-2xs shrink-0"
                    >
                      <span>Open Chat</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <AuroraModalFooter>
          <button
            type="button"
            onClick={() => setHistoryModalTask(null)}
            className={AURORA_MODAL_CANCEL_BTN}
          >
            Close
          </button>
        </AuroraModalFooter>
      </AuroraModal>
    </div>
  );
};
