import { useState } from 'react';
import { Globe2, Clock, Banknote, Calendar } from 'lucide-react';
import {
  CONFIGURE_CARD,
  CONFIGURE_SELECT,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';

interface RegionalSettingsProps {
  tenant: any;
  onUpdate: (updates: any) => Promise<void>;
}

const TIMEZONE_OPTIONS = [
  { label: '(UTC+00:00) London', value: 'Europe/London' },
  { label: '(UTC+01:00) Berlin', value: 'Europe/Berlin' },
  { label: '(UTC+05:30) Mumbai', value: 'Asia/Kolkata' },
  { label: '(UTC+08:00) Perth', value: 'Australia/Perth' },
  { label: '(UTC+10:00) Sydney', value: 'Australia/Sydney' },
  { label: '(UTC-05:00) New York', value: 'America/New_York' },
  { label: '(UTC-08:00) Los Angeles', value: 'America/Los_Angeles' },
];

const CURRENCY_OPTIONS = [
  { label: 'USD - US Dollar ($)', value: 'USD' },
  { label: 'AUD - Australian Dollar ($)', value: 'AUD' },
  { label: 'EUR - Euro (€)', value: 'EUR' },
  { label: 'GBP - British Pound (£)', value: 'GBP' },
  { label: 'SGD - Singapore Dollar ($)', value: 'SGD' },
];

const LANGUAGE_OPTIONS = [
  { label: 'English (US)', value: 'en-US' },
  { label: 'English (UK/AU)', value: 'en-GB' },
  { label: 'German', value: 'de' },
  { label: 'Spanish', value: 'es' },
  { label: 'French', value: 'fr' },
];

const DATE_FORMAT_OPTIONS = [
  { label: 'DD/MM/YYYY', value: 'DD/MM/YYYY' },
  { label: 'MM/DD/YYYY', value: 'MM/DD/YYYY' },
  { label: 'YYYY-MM-DD', value: 'YYYY-MM-DD' },
  { label: 'MMM D, YYYY', value: 'MMM D, YYYY' },
];

export const RegionalSettings = ({ tenant, onUpdate }: RegionalSettingsProps) => {
  const [localization, setLocalization] = useState({
    timezone: tenant?.localization?.timezone || 'UTC',
    currency: tenant?.localization?.currency || 'USD',
    language: tenant?.localization?.language || 'en',
    dateFormat: tenant?.localization?.dateFormat || 'DD/MM/YYYY',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdate({
      localization: {
        ...localization,
      },
    });
  };

  return (
    <form id="org-settings-form" onSubmit={handleSubmit} className="w-full space-y-5">
      <div className={cn(CONFIGURE_CARD, 'p-5 lg:p-6 space-y-6')}>
        <ConfigureCardHeader
          icon={<Globe2 size={15} />}
          tone="blue"
          title="Localization & Regional Standards"
          description="Configure timezone defaults, primary currency, date formats, and language settings."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              System Timezone
            </label>
            <div className="relative">
              <Clock
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              />
              <select
                value={localization.timezone}
                onChange={(e) => setLocalization((prev) => ({ ...prev, timezone: e.target.value }))}
                className={cn(CONFIGURE_SELECT, 'pl-9')}
              >
                {TIMEZONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Primary Currency
            </label>
            <div className="relative">
              <Banknote
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              />
              <select
                value={localization.currency}
                onChange={(e) => setLocalization((prev) => ({ ...prev, currency: e.target.value }))}
                className={cn(CONFIGURE_SELECT, 'pl-9')}
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              System Language
            </label>
            <div className="relative">
              <Globe2
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              />
              <select
                value={localization.language}
                onChange={(e) => setLocalization((prev) => ({ ...prev, language: e.target.value }))}
                className={cn(CONFIGURE_SELECT, 'pl-9')}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Date Format
            </label>
            <div className="relative">
              <Calendar
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              />
              <select
                value={localization.dateFormat}
                onChange={(e) => setLocalization((prev) => ({ ...prev, dateFormat: e.target.value }))}
                className={cn(CONFIGURE_SELECT, 'pl-9')}
              >
                {DATE_FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
