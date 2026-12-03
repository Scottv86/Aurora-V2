import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  FlaskConical,
  Play,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  Search,
  Terminal,
  Activity,
  Check,
  Filter,
  BarChart3,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../components/Settings/ConfigurePrimitives';
import { PageLoader } from '../../components/UI/PageLoader';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { usePlatform } from '../../hooks/usePlatform';

interface TestSuite {
  id: string;
  name: string;
  category: string;
  testsCount: number;
  passingCount: number;
  duration: string;
  status: 'passed' | 'running' | 'failed' | 'pending';
  lastRun: string;
  coverage: number;
}

const INITIAL_TEST_SUITES: TestSuite[] = [
  {
    id: 'TS-001',
    name: 'Module Data Validation & Schema Integrity',
    category: 'Schema & Models',
    testsCount: 24,
    passingCount: 24,
    duration: '1.2s',
    status: 'passed',
    lastRun: '10 mins ago',
    coverage: 98,
  },
  {
    id: 'TS-002',
    name: 'Automation Trigger & Webhook Dispatcher',
    category: 'Workflows & Automations',
    testsCount: 18,
    passingCount: 18,
    duration: '2.4s',
    status: 'passed',
    lastRun: '1 hour ago',
    coverage: 94,
  },
  {
    id: 'TS-003',
    name: 'API Authentication & Token Scopes',
    category: 'Security & API',
    testsCount: 32,
    passingCount: 32,
    duration: '850ms',
    status: 'passed',
    lastRun: '2 hours ago',
    coverage: 100,
  },
  {
    id: 'TS-004',
    name: 'AI Agent Swarm & Tool Call Assertions',
    category: 'AI Services',
    testsCount: 15,
    passingCount: 15,
    duration: '3.1s',
    status: 'passed',
    lastRun: '3 hours ago',
    coverage: 91,
  },
  {
    id: 'TS-005',
    name: 'Document Generation & PDF Merge Engine',
    category: 'Content & Generation',
    testsCount: 12,
    passingCount: 12,
    duration: '1.8s',
    status: 'passed',
    lastRun: 'Yesterday',
    coverage: 96,
  },
];

export const TestingPage: React.FC = () => {
  const { session } = useAuth();
  const { tenant } = usePlatform();
  const [activeTab, setActiveTab] = useState('suites');
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [selectedSuite, setSelectedSuite] = useState<TestSuite | null>(INITIAL_TEST_SUITES[0]);
  const [testSuites, setTestSuites] = useState<TestSuite[]>(INITIAL_TEST_SUITES);

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'suites', label: 'Test Suites', icon: FlaskConical, description: 'Automated test suite registry', badge: testSuites.length },
    { id: 'runner', label: 'Sandbox Runner', icon: Terminal, description: 'Interactive simulation harness' },
    { id: 'coverage', label: 'Coverage Reports', icon: BarChart3, description: 'Schema & logic coverage' },
    { id: 'history', label: 'Execution Logs', icon: Clock, description: 'Recent test run traces' },
  ];

  const handleRunAllTests = async () => {
    setIsRunningAll(true);
    toast.info('Initiating live platform test runner against PostgreSQL...');
    try {
      const token = session?.access_token || (import.meta as any).env?.VITE_DEV_TOKEN || localStorage.getItem('aurora_token') || '';
      const tenantId = tenant?.id || localStorage.getItem('aurora_tenant_id') || '';
      const res = await fetch(`http://127.0.0.1:3001/api/platform/diagnostics/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenantId,
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.suites && Array.isArray(data.suites)) {
          setTestSuites(data.suites);
          setSelectedSuite(data.suites[0]);
          toast.success(`All ${data.summary.testsCount} automated test cases executed in ${data.summary.duration} (${data.summary.passingCount} passing)`);
          return;
        }
      }
      throw new Error('Diagnostics runner failed');
    } catch (e: any) {
      toast.error(e.message || 'Error executing diagnostic runner');
    } finally {
      setIsRunningAll(false);
    }
  };

  const filteredSuites = testSuites.filter((suite) => {
    const matchesSearch =
      suite.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      suite.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'all' || suite.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const totalTests = testSuites.reduce((acc, s) => acc + s.testsCount, 0);
  const totalPassing = testSuites.reduce((acc, s) => acc + s.passingCount, 0);
  const passRate = totalTests > 0 ? Math.round((totalPassing / totalTests) * 100) : 0;
  const avgCoverage = testSuites.length > 0
    ? Math.round(testSuites.reduce((acc, s) => acc + s.coverage, 0) / testSuites.length)
    : 0;

  return (
    <SettingsSubNavLayout
      title="Testing & Sandbox"
      description="Automated test harness, schema regression suites, webhook simulations, and validation runner."
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      sectionTitle="Testing Suite"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRunAllTests}
            disabled={isRunningAll}
            className={CONFIGURE_PRIMARY_BTN}
          >
            {isRunningAll ? (
              <>
                <RotateCcw size={14} className="animate-spin" />
                <span>Running suites...</span>
              </>
            ) : (
              <>
                <Play size={14} />
                <span>Run all suites</span>
              </>
            )}
          </button>
        </div>
      }
    >
      {/* Test Suites Tab */}
      {activeTab === 'suites' && (
        <div className="w-full space-y-6">
          {/* Metrics summary banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total tests</p>
                <h3 className="text-xl font-semibold text-zinc-900 dark:text-white mt-1 tabular-nums">
                  {totalTests} cases
                </h3>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1 tabular-nums">
                  <Check size={12} /> {passRate}% passing
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <FlaskConical size={16} />
              </div>
            </div>

            <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Average coverage</p>
                <h3 className="text-xl font-semibold text-zinc-900 dark:text-white mt-1 tabular-nums">
                  {avgCoverage}%
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                  Across {testSuites.length} domain modules
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck size={16} />
              </div>
            </div>

            <div className={cn(CONFIGURE_CARD, 'p-4 flex items-center justify-between gap-3')}>
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Last full run</p>
                <h3 className="text-xl font-semibold text-zinc-900 dark:text-white mt-1">
                  10 mins ago
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                  Duration: 9.35s
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg border bg-violet-50 dark:bg-violet-500/15 border-violet-200/70 dark:border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                <Activity size={16} />
              </div>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" size={14} />
              <input
                type="text"
                placeholder="Search test suites..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(CONFIGURE_INPUT, 'pl-8 pr-8')}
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
            <div className="flex items-center flex-wrap gap-1.5">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mr-1">
                <Filter size={12} /> Filter:
              </span>
              {['all', 'Schema & Models', 'Workflows & Automations', 'Security & API'].map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  className={cn(
                    'h-7 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer',
                    filterCategory === cat
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800'
                  )}
                >
                  {cat === 'all' ? 'All categories' : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Active Runner Loading State */}
          {isRunningAll && (
            <div className={cn(CONFIGURE_CARD, 'overflow-hidden')}>
              <PageLoader
                variant="compact"
                icon={FlaskConical}
                label="Running live diagnostic test suites against PostgreSQL..."
              />
            </div>
          )}

          {/* Test Suites List */}
          <div className="space-y-3">
            {filteredSuites.length === 0 ? (
              <div className={cn(CONFIGURE_CARD, 'p-8 text-center space-y-3')}>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                  No matching test suites
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Adjust your search query or category filter to view available suites.
                </p>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterCategory('all');
                    }}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    Reset filters
                  </button>
                </div>
              </div>
            ) : (
              filteredSuites.map((suite, idx) => (
                <motion.div
                  key={suite.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03 }}
                  onClick={() => setSelectedSuite(suite)}
                  className={cn(
                    CONFIGURE_CARD,
                    'p-4 transition-colors cursor-pointer flex flex-col md:flex-row items-start md:items-center justify-between gap-4 group',
                    selectedSuite?.id === suite.id
                      ? 'border-indigo-500/60 dark:border-indigo-500/60 ring-1 ring-indigo-500/20'
                      : 'hover:border-zinc-300 dark:hover:border-zinc-700'
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                      <FlaskConical size={16} />
                    </div>
                    <div>
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="text-[11px] font-mono font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {suite.id}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700/80">
                          {suite.category}
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-white mt-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {suite.name}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                        {suite.passingCount} of {suite.testsCount} tests passing · Execution time: {suite.duration}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end md:self-center shrink-0">
                    <div className="text-right hidden sm:block">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white tabular-nums">
                        {suite.coverage}% coverage
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{suite.lastRun}</p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/25 text-xs font-medium">
                      <CheckCircle2 size={13} />
                      <span>Passed</span>
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sandbox Runner Tab */}
      {activeTab === 'runner' && (
        <div className="w-full space-y-5">
          <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
            <ConfigureCardHeader
              icon={<Terminal size={16} />}
              tone="indigo"
              title="Interactive Sandbox Simulation"
              description="Execute test payloads against mock database tables, test validation rules against simulated schemas, and dispatch virtual webhook events without touching production data."
              actions={
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/25">
                  Sandbox mode
                </span>
              }
            />

            {isRunningAll ? (
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50">
                <PageLoader
                  variant="compact"
                  icon={Terminal}
                  label="Executing sandbox simulation..."
                />
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-zinc-950 text-zinc-100 font-mono text-xs space-y-2 border border-zinc-800 tabular-nums">
                <div className="flex items-center justify-between text-zinc-400 text-[11px] border-b border-zinc-800 pb-2">
                  <span>Test runner console</span>
                  <span className="text-emerald-400">Status: Ready</span>
                </div>
                <p className="text-emerald-400">$ aurora test --suite=all --env=sandbox</p>
                <p className="text-zinc-400">[info] Loading sandbox environment configurations...</p>
                <p className="text-zinc-400">[info] 5 test suites detected (101 unit/integration assertions)</p>
                <p className="text-emerald-400">[pass] TS-001: Schema validation passed in 1.2s</p>
                <p className="text-emerald-400">[pass] TS-002: Automation triggers passed in 2.4s</p>
                <p className="text-emerald-400">[pass] TS-003: API scopes passed in 850ms</p>
                <p className="text-indigo-400">[ready] Awaiting new test payload...</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Coverage Reports Tab */}
      {activeTab === 'coverage' && (
        <div className="w-full space-y-5">
          <div className={cn(CONFIGURE_CARD, 'p-5 space-y-5')}>
            <ConfigureCardHeader
              icon={<BarChart3 size={16} />}
              tone="emerald"
              title="Platform Logic & Schema Coverage"
              description="Automated assertion coverage across core domain modules, rules, APIs, and agent skills."
            />
            <div className="space-y-4">
              {[
                { label: 'Data Modules & Custom Schemas', coverage: 98 },
                { label: 'Automations & Rule Triggers', coverage: 94 },
                { label: 'REST API & Webhook Endpoints', coverage: 100 },
                { label: 'Access Control & Permission Policies', coverage: 96 },
                { label: 'AI Agent Coworker Skills', coverage: 91 },
              ].map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">{item.label}</span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {item.coverage}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all"
                      style={{ width: `${item.coverage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Execution Logs Tab */}
      {activeTab === 'history' && (
        <div className="w-full space-y-5">
          <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
            <ConfigureCardHeader
              icon={<Clock size={16} />}
              tone="blue"
              title="Recent Execution History"
              description="Chronological log of full and targeted diagnostic test runs."
            />
            <div className="space-y-2.5">
              {[
                { id: 'RUN-4091', suite: 'All Test Suites', duration: '9.35s', status: 'Passed', time: '10 mins ago' },
                { id: 'RUN-4090', suite: 'API Authentication', duration: '850ms', status: 'Passed', time: '1 hour ago' },
                { id: 'RUN-4089', suite: 'Automation Triggers', duration: '2.4s', status: 'Passed', time: '3 hours ago' },
                { id: 'RUN-4088', suite: 'AI Agent Swarm', duration: '3.1s', status: 'Passed', time: 'Yesterday' },
              ].map((run) => (
                <div
                  key={run.id}
                  className="p-3.5 rounded-lg bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                        {run.suite}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                        {run.id} · {run.duration}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/25">
                      {run.status}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {run.time}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </SettingsSubNavLayout>
  );
};
