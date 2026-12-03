import React, { useState } from 'react';
import { 
  Calendar, 
  Clock, 
  MapPin, 
  DollarSign, 
  CheckCircle2, 
  Sparkles, 
  ArrowRight, 
  Eye, 
  EyeOff, 
  Plane, 
  Laptop, 
} from 'lucide-react';
import { MemberHRData } from './types';

interface HROverviewTabProps {
  hrData: MemberHRData;
  onNavigateTab: (tab: string) => void;
}

export const HROverviewTab: React.FC<HROverviewTabProps> = ({ hrData, onNavigateTab }) => {
  const [showPayAmount, setShowPayAmount] = useState(false);

  const annualLeave = hrData.leaveBalances.find(b => b.type.toLowerCase().includes('annual')) || { accrued: 20, used: 0 };
  const daysRemaining = Math.max(0, annualLeave.accrued - annualLeave.used);

  const activeContract = hrData.contracts[0];
  const activeRemuneration = activeContract?.remuneration?.[0];
  const rawSalary = activeRemuneration?.amount || 115000;
  const currency = activeRemuneration?.currency || 'AUD';

  const currentTimesheet = hrData.timesheets[0];
  const loggedHours = currentTimesheet?.entries?.reduce((sum, e) => sum + (e.hours || 0), 0) || 0;
  const targetHours = 38.0;

  // Today's day of week
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const todayName = days[new Date().getDay()] as keyof typeof hrData.workArrangements.schedule;
  const todayLocation = hrData.workArrangements?.schedule?.[todayName] || 'Office';

  const pendingRequestsCount = (hrData.requests || []).filter(r => r.status.toLowerCase().includes('pending')).length;

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  return (
    <div className="space-y-6 w-full">
      {/* Top Hero Card */}
      <div className={`${cardClass} p-6 w-full`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Workforce profile active
              </span>
              <span className="text-zinc-300 dark:text-zinc-700">·</span>
              <span className="inline-flex items-center gap-1">
                <Sparkles size={11} className="text-indigo-600 dark:text-indigo-400" />
                Digital Twin linked
              </span>
            </div>
            <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Welcome back, {hrData.member.firstName || 'Team Member'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl">
              {hrData.member.position?.title || 'Systems Analyst'} · {hrData.member.team?.name || 'Core Engineering'} · Self-service leave, time tracking, and compensation records.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('hr-leave')}
              className="px-4 py-2 rounded-full text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white transition-colors inline-flex items-center gap-1.5"
            >
              <Plane size={13} />
              Book leave
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('hr-timesheet')}
              className="px-4 py-2 rounded-full text-xs font-medium bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700 transition-colors inline-flex items-center gap-1.5"
            >
              <Clock size={13} />
              Log hours
            </button>
          </div>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
        
        {/* Card 1: Leave Balance */}
        <div 
          onClick={() => onNavigateTab('hr-leave')}
          className={`${cardClass} cursor-pointer group p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between space-y-4`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Annual leave</span>
            <Calendar size={15} className="text-zinc-400" />
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {daysRemaining.toFixed(1)}
              </span>
              <span className="text-xs text-zinc-500">days available</span>
            </div>
            <div className="mt-2.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, annualLeave.accrued > 0 ? (daysRemaining / annualLeave.accrued) * 100 : 0)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>Accrued: {annualLeave.accrued}d</span>
            <span className="text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5 font-medium">
              Manage <ArrowRight size={11} />
            </span>
          </div>
        </div>

        {/* Card 2: Timesheet Status */}
        <div 
          onClick={() => onNavigateTab('hr-timesheet')}
          className={`${cardClass} cursor-pointer group p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between space-y-4`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Current timesheet</span>
            <Clock size={15} className="text-zinc-400" />
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {loggedHours.toFixed(1)}h
              </span>
              <span className="text-xs text-zinc-500">/ {targetHours}h</span>
            </div>
            <div className="mt-2.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, (loggedHours / targetHours) * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium text-[10px]">
              {currentTimesheet?.status || 'Draft'}
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5 font-medium">
              Review <ArrowRight size={11} />
            </span>
          </div>
        </div>

        {/* Card 3: Today's Location */}
        <div 
          onClick={() => onNavigateTab('hr-arrangements')}
          className={`${cardClass} cursor-pointer group p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between space-y-4`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Location today</span>
            <MapPin size={15} className="text-zinc-400" />
          </div>
          <div>
            <div className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 capitalize">
              {todayLocation}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
              {hrData.workArrangements?.pattern || 'Hybrid 3/2 Arrangement'}
            </p>
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>5-day planner</span>
            <span className="text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5 font-medium">
              Update <ArrowRight size={11} />
            </span>
          </div>
        </div>

        {/* Card 4: Remuneration Snapshot */}
        <div 
          onClick={() => onNavigateTab('hr-pay')}
          className={`${cardClass} cursor-pointer group p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between space-y-4`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Annual package</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowPayAmount(!showPayAmount);
              }}
              className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title="Toggle privacy mask"
            >
              {showPayAmount ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <div>
            <div className="text-xl font-semibold tracking-tight font-mono text-zinc-900 dark:text-zinc-100">
              {showPayAmount ? `$${rawSalary.toLocaleString()} ${currency}` : '$•••,••• AUD'}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              Next pay: 20 Nov 2026
            </p>
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>Payslips & super</span>
            <span className="text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5 font-medium">
              View <ArrowRight size={11} />
            </span>
          </div>
        </div>

      </div>

      {/* Two Column Layout: Quick Actions + Recent Requests */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        
        {/* Left Column: Quick Launch Actions */}
        <div className={`xl:col-span-5 ${cardClass} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Quick actions
            </h2>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            <button
              type="button"
              onClick={() => onNavigateTab('hr-leave')}
              className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                  <Plane size={14} />
                </div>
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Lodge leave request</p>
                  <p className="text-[11px] text-zinc-500">Annual, sick, or personal time off</p>
                </div>
              </div>
              <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('hr-requests')}
              className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                  <DollarSign size={14} />
                </div>
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Claim expense</p>
                  <p className="text-[11px] text-zinc-500">Submit receipt for reimbursement</p>
                </div>
              </div>
              <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('hr-requests')}
              className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                  <Laptop size={14} />
                </div>
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Request equipment</p>
                  <p className="text-[11px] text-zinc-500">Hardware, monitors & accessories</p>
                </div>
              </div>
              <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('hr-arrangements')}
              className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                  <MapPin size={14} />
                </div>
                <div>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">Set weekly schedule</p>
                  <p className="text-[11px] text-zinc-500">Update days in office vs remote</p>
                </div>
              </div>
              <ArrowRight size={14} className="text-zinc-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          </div>
        </div>

        {/* Right Column: Active Requests & Digital Twin Notice */}
        <div className="xl:col-span-7 space-y-4">
          <div className={`${cardClass} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Active workplace requests
                <span className="ml-2 text-[11px] font-normal text-zinc-400">({pendingRequestsCount} pending)</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('hr-requests')}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                View all
              </button>
            </div>

            {hrData.requests && hrData.requests.length > 0 ? (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {hrData.requests.slice(0, 3).map((req) => (
                  <div
                    key={req.id}
                    className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {req.title}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                          {req.type}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 line-clamp-1">
                        {req.description}
                      </p>
                      <span className="text-[10px] text-zinc-400">
                        Submitted {new Date(req.submittedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                      req.status.toLowerCase().includes('approved')
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                    }`}>
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 py-10 text-center">
                <CheckCircle2 size={22} className="mx-auto text-zinc-300 dark:text-zinc-700 mb-2" />
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">No active pending requests</p>
                <p className="text-[11px] text-zinc-500 mt-0.5">Use the quick actions on the left to lodge leave, claims, or equipment requests.</p>
              </div>
            )}
          </div>

          {/* Handover & Digital Twin Delegation Notice */}
          <div className={`${cardClass} p-4 flex items-center justify-between gap-4`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Sparkles size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Aurora Digital Twin delegation</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Auto-arms whenever leave or away status is active to handle team triage.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('hr-leave')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 inline-flex items-center gap-1"
            >
              Configure <ArrowRight size={12} />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
