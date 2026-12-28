import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useScrollRow } from '@/hooks/useScrollRow';
import { tr } from '@/i18n';

/* ---------------- Slider ---------------- */

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  hideLabel?: boolean;
  className?: string;
  disabled?: boolean;
  icon?: ReactNode;
}

export function Slider({ label, value, min, max, step = 1, onChange, format, hideLabel, className, disabled, icon }: SliderProps) {
  const id = useId();
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className={cn('min-w-0', className)}>
      {!hideLabel && (
        <div className="mb-0.5 flex items-center justify-between gap-2 text-xs">
          <label htmlFor={id} className="flex items-center gap-1.5 font-semibold text-muted">
            {icon}
            {label}
          </label>
          <span className="font-mono tabular text-fg">{format ? format(value) : value}</span>
        </div>
      )}
      <input
        id={id}
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={hideLabel ? label : undefined}
        aria-valuetext={format ? format(value) : String(value)}
        style={{ ['--fill' as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/* ---------------- Select ---------------- */

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export function Select<T extends string = string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  className,
  ...rest
}: {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
  className?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'>) {
  const id = useId();
  return (
    <div className={cn('min-w-0', className)}>
      {!hideLabel && (
        <label htmlFor={id} className="mb-1 block text-xs font-semibold text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={id}
          aria-label={hideLabel ? label : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="h-tap-md w-full appearance-none text-ellipsis rounded-xl border border-line bg-elevated pl-3 pr-9 text-field font-medium text-fg hover:border-line-strong focus:border-blue"
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
      </div>
    </div>
  );
}

/* ---------------- Toggle ---------------- */

export function Toggle({ label, checked, onChange, description, className, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string; className?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-semibold text-fg">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors after:absolute after:-inset-2.5 after:content-['']", checked ? 'border-amber bg-amber' : 'border-line-strong bg-elevated-2')}
      >
        <span className={cn('absolute left-0 top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}

/* ---------------- Segmented ---------------- */

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  className,
  fullWidth,
  columns,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  fullWidth?: boolean;
  /** lay options out on a grid with this many columns (wraps instead of scrolling) */
  columns?: number;
}) {
  const row = useScrollRow(value);
  return (
    <div
      ref={row}
      role="radiogroup"
      aria-label={label}
      className={cn(columns ? 'grid w-full gap-1 rounded-xl border border-line bg-elevated p-1' : 'scroll-row inline-flex max-w-full gap-1 rounded-xl border border-line bg-elevated p-1', !columns && fullWidth && 'flex w-full', className)}
      style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              'shrink-0 rounded-lg font-semibold transition-colors',
              size === 'sm' ? 'min-h-tap-xs px-2.5 text-xs' : 'min-h-tap-sm px-3 text-sm',
              fullWidth && 'flex-1',
              active ? 'bg-surface text-fg shadow-sm ring-1 ring-line-strong' : 'text-muted hover:text-fg',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Stepper ---------------- */

export function Stepper({ label, value, onChange, min, max, step = 1, format }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label={tr('Decrease {label}', { label })} className="grid h-tap-md w-tap-md place-items-center rounded-lg border border-line bg-elevated text-lg font-bold hover:bg-elevated-2 disabled:opacity-40" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min}>
        −
      </button>
      <span className="min-w-[3.5rem] text-center font-mono text-sm tabular" aria-live="polite">
        {format ? format(value) : value}
      </span>
      <button type="button" aria-label={tr('Increase {label}', { label })} className="grid h-tap-md w-tap-md place-items-center rounded-lg border border-line bg-elevated text-lg font-bold hover:bg-elevated-2 disabled:opacity-40" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max}>
        +
      </button>
    </div>
  );
}

/* ---------------- TextInput ---------------- */

export function TextInput({ label, value, onChange, placeholder, icon, className, hideLabel, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; icon?: ReactNode; className?: string; hideLabel?: boolean; type?: string }) {
  const id = useId();
  return (
    <div className={cn('min-w-0', className)}>
      {!hideLabel && (
        <label htmlFor={id} className="mb-1 block text-xs font-semibold text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle">{icon}</span>}
        <input
          id={id}
          type={type}
          value={value}
          aria-label={hideLabel ? label : undefined}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={cn('h-tap-md w-full rounded-xl border border-line bg-elevated pr-3 text-field text-fg placeholder:text-subtle hover:border-line-strong focus:border-blue focus:outline-none', icon ? 'pl-9' : 'pl-3')}
        />
      </div>
    </div>
  );
}
