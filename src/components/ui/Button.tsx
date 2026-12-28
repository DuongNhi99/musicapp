import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '@/utils/cn';

export type ButtonVariant = 'primary' | 'success' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'blue';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-[background-color,border-color,color,transform] duration-150 select-none active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100 whitespace-nowrap';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-amber text-on-amber hover:brightness-110',
  success: 'bg-green text-on-green hover:brightness-110',
  secondary: 'bg-elevated text-fg hover:bg-elevated-2 border border-line',
  ghost: 'text-muted hover:text-fg hover:bg-elevated',
  outline: 'border border-line-strong text-fg hover:bg-elevated',
  danger: 'bg-red-soft text-red hover:bg-red/20 border border-red/30',
  blue: 'bg-blue-soft text-blue hover:bg-blue/20 border border-blue/30',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-tap-sm px-3 text-xs',
  md: 'h-tap-md px-4 text-sm',
  lg: 'h-tap-lg px-5 text-base',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  active?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, active, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(base, variants[variant], sizes[size], active && 'ring-2 ring-amber/60', className)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: LinkProps & { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode }) {
  return (
    <Link className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: ButtonVariant;
  active?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 'md', variant = 'ghost', active, className, children, type = 'button', ...rest },
  ref,
) {
  const dims = size === 'sm' ? 'h-tap-sm w-tap-sm' : size === 'lg' ? 'h-tap-lg w-tap-lg' : 'h-tap-md w-tap-md';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(base, variants[variant], dims, 'shrink-0 px-0', active && 'bg-amber-soft text-amber', className)}
      {...rest}
    >
      {children}
    </button>
  );
});
