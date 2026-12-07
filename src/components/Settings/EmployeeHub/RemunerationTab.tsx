import React, { useState } from 'react';
import { Eye, EyeOff, Download } from 'lucide-react';
import { MemberHRData } from './types';
import { toast } from 'sonner';

interface RemunerationTabProps {
  hrData: MemberHRData;
}

export const RemunerationTab: React.FC<RemunerationTabProps> = ({ hrData }) => {
  const [showMasked, setShowMasked] = useState(false);

  const activeContract = hrData.contracts[0];
  const activeRemuneration = activeContract?.remuneration?.[0];
  const annualBase = activeRemuneration?.amount || 115000;
  const currency = activeRemuneration?.currency || 'AUD';

  const fortnightlyGross = annualBase / 26;
  const estimatedTaxFortnight = fortnightlyGross * 0.28;
  const estimatedNetFortnight = fortnightlyGross - estimatedTaxFortnight;
  const superRate = 0.115;
  const annualSuper = annualBase * superRate;

  const mask = (val: string | number) => {
    if (showMasked) return val;
    return '$••••••';
  };

  const handleDownloadPayslip = (dateStr: string) => {
    toast.success(`Generated official PDF payslip for ${dateStr}. Download starting...`);
  };

  const payslips = [
    { period: '24 Oct 2026 – 06 Nov 2026', payDate: '06 Nov 2026', gross: fortnightlyGross, tax: estimatedTaxFortnight, net: estimatedNetFortnight },
    { period: '10 Oct 2026 – 23 Oct 2026', payDate: '23 Oct 2026', gross: fortnightlyGross, tax: estimatedTaxFortnight, net: estimatedNetFortnight },
    { period: '26 Sep 2026 – 09 Oct 2026', payDate: '09 Oct 2026', gross: fortnightlyGross, tax: estimatedTaxFortnight, net: estimatedNetFortnight }
  ];

  const cardClass =
    'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800';

  const secondaryBtnClass =
    'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors shrink-0';

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Pay
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Privacy-shielded view of your salary package, superannuation, payslips, and allowances.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowMasked(!showMasked)}
          className={`${secondaryBtnClass} self-start sm:self-auto`}
        >
          {showMasked ? <EyeOff size={14} /> : <Eye size={14} />}
          {showMasked ? 'Hide values' : 'Reveal values'}
        </button>
      </div>

      {/* Main Salary & Super Snapshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
        <div className={`${cardClass} p-5 space-y-3`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Annual base salary</span>
          <div className="text-2xl font-semibold font-mono tracking-tight text-zinc-900 dark:text-zinc-100">
            {mask(`$${annualBase.toLocaleString()} ${currency}`)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
            <span>Cycle: Fortnightly</span>
            <span className="text-zinc-700 dark:text-zinc-300 font-medium">Full-time</span>
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-3`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Est. fortnightly take-home</span>
          <div className="text-2xl font-semibold font-mono tracking-tight text-zinc-900 dark:text-zinc-100">
            {mask(`$${estimatedNetFortnight.toFixed(2)}`)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
            <span>Gross: {mask(`$${fortnightlyGross.toFixed(2)}`)}</span>
            <span className="text-zinc-700 dark:text-zinc-300 font-medium">Next: 20 Nov 2026</span>
          </div>
        </div>

        <div className={`${cardClass} p-5 space-y-3`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">Superannuation (11.5%)</span>
          <div className="text-2xl font-semibold font-mono tracking-tight text-zinc-900 dark:text-zinc-100">
            {mask(`$${annualSuper.toLocaleString()} / yr`)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
            <span>AustralianSuper</span>
            <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Compliant
            </span>
          </div>
        </div>
      </div>

      {/* 2-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        {/* Left Column (8 cols): Payslips */}
        <div className={`xl:col-span-8 ${cardClass} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Payslips
            </h4>
            <span className="text-[11px] text-zinc-400">
              Verified by Aurora Payroll
            </span>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {payslips.map((slip, idx) => (
              <div
                key={idx}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {slip.period}
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Paid {slip.payDate} · Direct bank transfer
                  </p>
                </div>

                <div className="flex items-center gap-5 self-end sm:self-auto">
                  <div className="text-right">
                    <span className="text-[10px] text-zinc-400 block">Net paid</span>
                    <span className="text-xs font-semibold font-mono text-zinc-900 dark:text-zinc-100">
                      {mask(`$${slip.net.toFixed(2)}`)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadPayslip(slip.payDate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <Download size={12} />
                    PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column (4 cols): Tax & Super Breakdown */}
        <div className={`xl:col-span-4 ${cardClass} p-5 space-y-4`}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Tax & super breakdown
          </h4>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-zinc-500 dark:text-zinc-400">Gross fortnightly</span>
              <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{mask(`$${fortnightlyGross.toFixed(2)}`)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-zinc-500 dark:text-zinc-400">PAYG withholding (~28%)</span>
              <span className="font-mono font-medium text-zinc-600 dark:text-zinc-400">{mask(`-$${estimatedTaxFortnight.toFixed(2)}`)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-zinc-500 dark:text-zinc-400">Employer super</span>
              <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{mask(`+$${(annualSuper / 26).toFixed(2)}`)}</span>
            </div>
            <div className="flex items-center justify-between pt-2.5">
              <span className="font-medium text-zinc-900 dark:text-zinc-100">Net take-home</span>
              <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{mask(`$${estimatedNetFortnight.toFixed(2)}`)}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500 space-y-1">
            <div><span className="text-zinc-400">Super member ID:</span> <span className="text-zinc-700 dark:text-zinc-300 font-mono">AUS-94827103</span></div>
            <div><span className="text-zinc-400">Tax declaration:</span> <span className="text-zinc-700 dark:text-zinc-300">Lodged with ATO</span></div>
          </div>
        </div>
      </div>

      {/* Benefits & Allowances */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
        <div className={`${cardClass} p-5 space-y-1`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Learning & development</span>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">$2,500 / year</p>
          <p className="text-[11px] text-zinc-500">Conferences, certifications, and courses.</p>
        </div>

        <div className={`${cardClass} p-5 space-y-1`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Wellness allowance</span>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">$600 / year</p>
          <p className="text-[11px] text-zinc-500">Gym memberships, health subscriptions, and gear.</p>
        </div>

        <div className={`${cardClass} p-5 space-y-1`}>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Hardware refresh</span>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">$800 / biennial</p>
          <p className="text-[11px] text-zinc-500">Monitors, keyboards, chairs, and home peripherals.</p>
        </div>
      </div>
    </div>
  );
};
