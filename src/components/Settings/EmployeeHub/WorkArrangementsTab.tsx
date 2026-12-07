import React, { useState } from 'react';
import {
  Home,
  Building2,
  Plane,
  Clock,
  Save,
  ArrowRight,
} from 'lucide-react';
import { MemberHRData, WorkArrangementsData, WorkSchedule } from './types';
import { toast } from 'sonner';

interface WorkArrangementsTabProps {
  hrData: MemberHRData;
  onUpdateArrangements: (arrangements: WorkArrangementsData) => Promise<boolean>;
}

export const WorkArrangementsTab: React.FC<WorkArrangementsTabProps> = ({
  hrData,
  onUpdateArrangements
}) => {
  const defaultSchedule: WorkSchedule = {
    monday: 'Home',
    tuesday: 'Office',
    wednesday: 'Office',
    thursday: 'Office',
    friday: 'Home'
  };

  const initialSchedule = hrData.workArrangements?.schedule || defaultSchedule;
  const [schedule, setSchedule] = useState<WorkSchedule>(initialSchedule);
  const [pattern, setPattern] = useState(hrData.workArrangements?.pattern || 'Hybrid (3 Office / 2 Home)');
  const [location] = useState(hrData.workArrangements?.location || 'Sydney HQ & Home Office');
  const [notes] = useState(hrData.workArrangements?.notes || 'Standard flexible hybrid schedule');
  const [isSaving, setIsSaving] = useState(false);

  const daysList: Array<{ key: keyof WorkSchedule; label: string }> = [
    { key: 'monday', label: 'Monday' },
    { key: 'tuesday', label: 'Tuesday' },
    { key: 'wednesday', label: 'Wednesday' },
    { key: 'thursday', label: 'Thursday' },
    { key: 'friday', label: 'Friday' }
  ];

  const cycleStatus = (dayKey: keyof WorkSchedule) => {
    const states: Array<WorkSchedule[keyof WorkSchedule]> = ['Office', 'Home', 'Client', 'Off'];
    const current = schedule[dayKey];
    const nextIdx = (states.indexOf(current) + 1) % states.length;
    setSchedule(prev => ({
      ...prev,
      [dayKey]: states[nextIdx]
    }));
  };

  const counts = Object.values(schedule).reduce((acc, curr) => {
    acc[curr] = (acc[curr] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const handleSaveSchedule = async () => {
    setIsSaving(true);
    const updatedPattern = `${counts['Office'] || 0} Office / ${counts['Home'] || 0} Home Hybrid`;
    setPattern(updatedPattern);

    const payload: WorkArrangementsData = {
      pattern: updatedPattern,
      schedule,
      location,
      notes,
      flexibleHours: true
    };

    await onUpdateArrangements(payload);
    setIsSaving(false);
  };

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const primaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50 shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Schedule
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Manage your weekly remote and in-office schedule and flexible working arrangements.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveSchedule}
          disabled={isSaving}
          className={`${primaryBtnClass} self-start sm:self-auto`}
        >
          <Save size={13} />
          {isSaving ? 'Saving...' : 'Save schedule'}
        </button>
      </div>

      {/* Arrangement Summary Card */}
      <div className={`${cardClass} p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">Arrangement</span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              {pattern}
            </span>
          </div>
          <p className="text-xs text-zinc-700 dark:text-zinc-300">
            Primary base: <span className="font-medium text-zinc-900 dark:text-zinc-100">{location}</span>
          </p>
          <p className="text-[11px] text-zinc-500 max-w-2xl">
            {notes}
          </p>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div className="text-right">
            <span className="text-[11px] text-zinc-500">Office</span>
            <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">{counts['Office'] || 0}d</p>
          </div>
          <div className="text-right pl-6 border-l border-zinc-100 dark:border-zinc-800">
            <span className="text-[11px] text-zinc-500">Remote</span>
            <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">{counts['Home'] || 0}d</p>
          </div>
        </div>
      </div>

      {/* 5-Day Weekly Planner */}
      <div className="space-y-3 w-full">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Weekly planner
          </h4>
          <span className="text-[11px] text-zinc-400">
            Click a day to cycle location
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 w-full">
          {daysList.map(({ key, label }) => {
            const status = schedule[key];
            const isOffice = status === 'Office';
            const isHome = status === 'Home';
            const isClient = status === 'Client';

            return (
              <button
                key={key}
                type="button"
                onClick={() => cycleStatus(key)}
                className={`${cardClass} p-5 text-center transition-colors flex flex-col items-center gap-3 group hover:border-zinc-300 dark:hover:border-zinc-700`}
              >
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {label}
                </span>

                <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isOffice
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}>
                  {isOffice && <Building2 size={18} />}
                  {isHome && <Home size={18} />}
                  {isClient && <Plane size={18} />}
                  {!isOffice && !isHome && !isClient && <Clock size={18} />}
                </div>

                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 capitalize block">
                    {status}
                  </span>
                  <p className="text-[11px] text-zinc-500">
                    {isOffice ? 'Sydney Desk 4B' : isHome ? 'Remote setup' : isClient ? 'Client site' : 'RDO / Off'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
        <div className={`${cardClass} p-5 space-y-2.5`}>
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Home office & ergonomics
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Workstation compliant with company WHS safety policy. Eligible for annual $600 work-from-home hardware refresh allowance.
          </p>
          <div className="pt-1 flex items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Ergonomic self-assessment completed for 2026
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-2.5`}>
          <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Formal schedule variation
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Apply for compressed 9-day fortnights, adjusted core hours (e.g. 7am – 3:30pm), or temporary remote work periods.
          </p>
          <button
            type="button"
            onClick={() => toast.info('Arrangement variation workflow lodged with People Operations.')}
            className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white inline-flex items-center gap-1 pt-1 transition-colors"
          >
            Request flexible work variation <ArrowRight size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};
