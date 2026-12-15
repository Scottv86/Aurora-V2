import React from 'react';

interface FormSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}

export const FormSwitch: React.FC<FormSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  size = 'md',
}) => {
  const trackCls = size === 'sm' ? 'w-8 h-4.5' : 'w-9 h-5';
  const knobCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const translateCls = size === 'sm' ? 'translate-x-3.5' : 'translate-x-4';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex items-center shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 ${trackCls} ${
        checked ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-700'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <span
        className={`inline-block rounded-full bg-white shadow-sm transform transition-transform ${knobCls} ${
          checked ? translateCls : 'translate-x-0.5'
        }`}
      />
    </button>
  );
};
