import React, { useMemo } from 'react';
import { FormRenderer, QueueRenderer } from '../Builders';
import { GlobalMetricEmbed } from '../UI/GlobalMetricEmbed';
import { KpiRibbon } from '../UI/KpiRibbon';
import { GlobalMetricEmbedConfig } from '../../types/kpi';
import { SearchRenderer } from '../Search/SearchRenderer';
import { WorkQueue } from '../WorkQueue';
import { 
  Database, Globe, Cpu, ShieldCheck, Workflow, 
  HelpCircle, Boxes, CalendarClock, Calendar, Clock, Plus, MapPin
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import { usePlatform } from '../../hooks/usePlatform';

export interface UniversalWidgetProps {
  widget: {
    id: string;
    type: string;
    title?: string;
    subtitle?: string;
    properties?: Record<string, any>;
    formFields?: any[];
    buttonLabel?: string;
  };
  mode?: 'site' | 'workspace';
}

export const UniversalWidgetRenderer: React.FC<UniversalWidgetProps> = ({
  widget,
  mode: _mode = 'workspace'
}) => {
  const { modules } = usePlatform();

  const liveWorkflows = useMemo(() => {
    const list: any[] = [];
    (modules || []).forEach((m: any) => {
      if (m.workflow?.name) {
        list.push({ name: `${m.name}: ${m.workflow.name}`, status: 'Running', queue: m.workflow.nodes?.length || 1 });
      } else if (m.workflows && Array.isArray(m.workflows)) {
        m.workflows.forEach((w: any) => {
          list.push({ name: `${m.name}: ${w.name || 'Workflow'}`, status: 'Running', queue: w.nodes?.length || 1 });
        });
      }
    });
    if (list.length > 0) return list.slice(0, 5);
    return [
      { name: 'Customer Onboarding', status: 'Running', queue: 24 },
      { name: 'Vendor Approval', status: 'Running', queue: 8 },
      { name: 'Support Escalation', status: 'Healthy', queue: 3 }
    ];
  }, [modules]);

  const liveStats = useMemo(() => {
    const modCount = (modules || []).filter((m: any) => m.type !== 'PAGE').length;
    const wfCount = (modules || []).reduce((acc: number, m: any) => {
      return acc + (m.workflow ? 1 : 0) + (Array.isArray(m.workflows) ? m.workflows.length : 0);
    }, 0);

    return [
      { label: 'Active Modules', value: modCount > 0 ? String(modCount) : '1,420', icon: Database, color: 'text-indigo-500 bg-indigo-500/10' },
      { label: 'Active Workflows', value: wfCount > 0 ? String(wfCount) : '384', icon: Workflow, color: 'text-emerald-500 bg-emerald-500/10' },
      { label: 'AI Operations', value: '89', icon: Cpu, color: 'text-purple-500 bg-purple-500/10' },
      { label: 'System Uptime', value: '99.9%', icon: ShieldCheck, color: 'text-amber-500 bg-amber-500/10' }
    ];
  }, [modules]);

  switch (widget.type) {
    case 'standalone-form':
    case 'custom_form':
      return (
        <div className="relative group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm overflow-hidden">
          {/* Global Component Hover Badge */}
          <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity z-20 flex items-center gap-1 bg-zinc-900/90 backdrop-blur-md text-white p-1 rounded-xl shadow-lg border border-zinc-700 text-[10px] font-bold">
            <span className="px-2 py-0.5 text-emerald-400 bg-emerald-950/60 rounded-md">Global Library Form</span>
            <button 
              onClick={() => toast.info('Launching in-context builder...')}
              className="px-2 py-0.5 hover:bg-zinc-800 rounded-md transition-colors"
            >
              Edit Inline
            </button>
          </div>

          <FormRenderer
            title={widget.title}
            subtitle={widget.subtitle || widget.properties?.subtitle}
            fields={widget.formFields || widget.properties?.fields || [
              { id: 'name', label: 'Full Name', type: 'text', required: true, colSpan: 6 },
              { id: 'email', label: 'Email Address', type: 'email', required: true, colSpan: 6 },
              { id: 'comments', label: 'Comments / Inquiry', type: 'textarea', required: false, colSpan: 12 }
            ]}
            onSubmit={() => { toast.success('Form entry submitted!'); }}
            submitButtonText={widget.buttonLabel || 'Submit Request'}
          />
        </div>
      );


    case 'global-metric': {
      const metricConfig: GlobalMetricEmbedConfig = widget.properties?.metricConfig || {
        kpiId: widget.properties?.kpiId || '',
        variant: widget.properties?.variant || 'standard',
        titleOverride: widget.title
      };
      return (
        <div className="h-full w-full">
          <GlobalMetricEmbed
            config={metricConfig}
            publicMode={_mode === 'site'}
          />
        </div>
      );
    }

    case 'global-metric-strip': {
      const metrics: GlobalMetricEmbedConfig[] = Array.isArray(widget.properties?.metrics)
        ? widget.properties.metrics
        : [];
      const layoutMode = widget.properties?.layoutMode || 'grid';
      if (layoutMode === 'ribbon') {
        return <KpiRibbon metrics={metrics} variant="strip" />;
      }
      const cols = Math.min(4, Math.max(1, metrics.length || 3));
      return (
        <div
          className={cn(
            'grid gap-4 h-full w-full',
            cols === 1 ? 'grid-cols-1' : cols === 2 ? 'grid-cols-1 sm:grid-cols-2' : cols === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          )}
        >
          {metrics.length > 0 ? (
            metrics.map((cfg, idx) => (
              <GlobalMetricEmbed
                key={`${cfg.kpiId || 'm'}_${idx}`}
                config={{ ...cfg, variant: cfg.variant || 'compact' }}
                publicMode={_mode === 'site'}
              />
            ))
          ) : (
            <GlobalMetricEmbed config={{ kpiId: '', variant: 'compact' }} publicMode={_mode === 'site'} />
          )}
        </div>
      );
    }

    case 'stats-grid':
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {liveStats.map((stat, i) => (
            <div key={i} className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between shadow-sm">
              <div>
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{stat.label}</span>
                <p className="text-xl font-bold text-zinc-900 dark:text-white mt-0.5">{stat.value}</p>
              </div>
              <div className={cn("p-2.5 rounded-xl", stat.color)}>
                <stat.icon size={18} />
              </div>
            </div>
          ))}
        </div>
      );

    case 'active-workflows':
      return (
        <div className="h-full flex flex-col p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-3 mb-3">
            <Workflow size={16} className="text-indigo-500" />
            <h3 className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-wider">{widget.title || 'Active Workflows'}</h3>
          </div>
          <div className="space-y-2 flex-1 overflow-y-auto">
            {liveWorkflows.map((wf, idx) => (
              <div key={idx} className="flex items-center justify-between p-2.5 bg-zinc-50 dark:bg-zinc-800/50 rounded-xl text-xs">
                <span className="font-medium text-zinc-800 dark:text-zinc-200">{wf.name}</span>
                <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-semibold px-2 py-0.5 rounded-md">
                  {wf.status} ({wf.queue})
                </span>
              </div>
            ))}
          </div>
        </div>
      );

    case 'work-queue':
    case 'queue':
      return (
        <div className="relative group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-3 shadow-sm overflow-hidden h-full">
          {widget.properties?.queueId && (
            <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity z-20 flex items-center gap-1 bg-zinc-900/90 backdrop-blur-md text-white p-1 rounded-xl shadow-lg border border-zinc-700 text-[10px] font-bold">
              <span className="px-2 py-0.5 text-indigo-400 bg-indigo-950/60 rounded-md">Global Library Queue</span>
            </div>
          )}
          {widget.properties?.queueId || widget.properties?.queueConfig ? (
            <QueueRenderer
              name={widget.title}
              queueId={widget.properties.queueId}
              queueConfig={widget.properties.queueConfig}
              moduleId={widget.properties?.moduleId}
              moduleIds={widget.properties?.moduleIds}
              isUnifiedQueue={widget.properties?.isUnifiedQueue}
              showHeader={widget.properties?.showHeader ?? true}
              pageSize={widget.properties?.pageSize || 8}
            />
          ) : (
            <WorkQueue
              isWidget={true}
              widgetTitle={widget.title}
              widgetProperties={widget.properties}
              className="w-full h-full"
            />
          )}
        </div>
      );

    case 'rich-text':
      return (
        <div className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm prose dark:prose-invert max-w-none text-xs text-zinc-700 dark:text-zinc-300">
          {widget.title && <h3 className="text-sm font-bold text-zinc-900 dark:text-white mb-2">{widget.title}</h3>}
          <div dangerouslySetInnerHTML={{ __html: widget.properties?.content || '<p>Configure HTML or text announcement content.</p>' }} />
        </div>
      );

    case 'hero':
      return (
        <div className="p-8 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-3xl shadow-lg text-center space-y-4">
          <h2 className="text-3xl font-black">{widget.title || 'Welcome to Aurora Platform'}</h2>
          <p className="text-sm text-indigo-100 max-w-xl mx-auto">{widget.subtitle || 'Empowering operational excellence with modular low-code engines.'}</p>
          <div className="pt-2">
            <button className="px-6 py-2.5 bg-white text-indigo-600 font-bold text-xs rounded-xl shadow-md hover:bg-indigo-50 transition-all">
              {widget.buttonLabel || 'Explore Portal'}
            </button>
          </div>
        </div>
      );

    case 'faq':
      return (
        <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2 mb-4">
            <HelpCircle size={16} className="text-indigo-500" />
            <span>Frequently Asked Questions</span>
          </h3>
          {[
            { q: 'How do I embed a form?', a: 'Use the Form Library to pick or build a form, then drop the Standalone Form widget onto your page.' },
            { q: 'Can I export custom mobile apps?', a: 'Yes, open Site Studio settings to export branded PWA, Android, and iOS app manifests.' }
          ].map((item, i) => (
            <div key={i} className="p-3 bg-zinc-50 dark:bg-zinc-800/40 rounded-xl text-xs">
              <p className="font-semibold text-zinc-900 dark:text-white mb-1">Q: {item.q}</p>
              <p className="text-zinc-500 dark:text-zinc-400">{item.a}</p>
            </div>
          ))}
        </div>
      );

    case 'accessible-modules':
    case 'module-directory':
      return (
        <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <div className="flex items-center gap-2">
              <Boxes size={18} className="text-indigo-500" />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider">
                {widget.title || 'Accessible Modules'}
              </h3>
            </div>
            <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full uppercase">
              {widget.properties?.displayStyle || 'Cards'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { name: 'Customer Inquiries', category: 'Support', desc: 'Manage incoming customer requests and support tickets' },
              { name: 'Financial Invoices', category: 'Finance', desc: 'Process vendor bills and accounts payable' },
              { name: 'Employee Directory', category: 'Human Resources', desc: 'Company workforce registry and team structures' }
            ].map((mod, i) => (
              <div key={i} className="p-3.5 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-zinc-900 dark:text-white">{mod.name}</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-white dark:bg-zinc-900 text-zinc-500 font-semibold border border-zinc-200 dark:border-zinc-800">{mod.category}</span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">{mod.desc}</p>
              </div>
            ))}
          </div>
        </div>
      );

    case 'search-view':
    case 'search-widget':
    case 'advanced-search':
      return (
        <div className="relative group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-4 shadow-sm overflow-hidden h-full flex flex-col">
          <SearchRenderer
            searchId={widget.properties?.searchId}
            title={widget.title}
            displayMode={widget.properties?.displayMode || 'full'}
            layout={widget.properties?.layout || 'table'}
            presetParameters={widget.properties?.presetParameters}
            lockedParameters={widget.properties?.lockedParameters}
            className="w-full h-full flex-1"
          />
        </div>
      );

    case 'booking-calendar':
    case 'dispatch-board':
    case 'scheduling-widget':
    case 'calendar-schedule':
      return (
        <div className="relative group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 shadow-sm overflow-hidden h-full flex flex-col">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <CalendarClock size={18} className="text-indigo-500" />
              <div>
                <h3 className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-wider">
                  {widget.title || (widget.type === 'dispatch-board' ? 'Field Dispatch Board' : 'Operational Schedule')}
                </h3>
                {widget.subtitle && <p className="text-[11px] text-zinc-400">{widget.subtitle}</p>}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full uppercase">
                {widget.type === 'dispatch-board' ? 'Timeline' : 'Week View'}
              </span>
              <button 
                onClick={() => toast.info('Opening quick booking drawer...')}
                className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-500 transition-colors"
                title="Book New Slot"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto min-h-[160px]">
            {[
              { time: '09:00 AM', title: 'Marcus Vance — Seaside Villa Check-in', type: 'Rental Stay', status: 'Confirmed', color: 'border-l-amber-500 bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200' },
              { time: '11:00 AM', title: 'Elena Rostova — Executive Consultation', type: '30m Session', status: 'Confirmed', color: 'border-l-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200' },
              { time: '01:30 PM', title: 'Apex Logistics — HVAC Van 4 Dispatch', type: 'On-Site Callout', status: 'In Route', color: 'border-l-rose-500 bg-rose-50/50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200' },
              { time: '04:00 PM', title: 'David Kim — Leadership Masterclass', type: 'Room Suite A', status: '8 / 15 Booked', color: 'border-l-purple-500 bg-purple-50/50 dark:bg-purple-950/20 text-purple-900 dark:text-purple-200' }
            ].map((event, idx) => (
              <div 
                key={idx} 
                className={cn("p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 border-l-4 flex items-center justify-between text-xs transition-all hover:shadow-xs", event.color)}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] font-bold shrink-0">{event.time}</span>
                  <div>
                    <p className="font-bold text-zinc-900 dark:text-white leading-tight">{event.title}</p>
                    <p className="text-[10px] opacity-75">{event.type}</p>
                  </div>
                </div>
                <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/70 dark:bg-zinc-900/70 border border-zinc-200/50 dark:border-zinc-700/50 shrink-0">
                  {event.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      );

    default:
      return (
        <div className="p-4 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl text-xs text-zinc-500">
          Widget: <span className="font-bold text-zinc-800 dark:text-zinc-200">{widget.title || widget.type}</span>
        </div>
      );
  }
};
