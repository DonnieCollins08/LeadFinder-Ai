// Shadcn-style primitives built on Radix UI, themed with LeadFinder tokens.
import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import * as DialogP from '@radix-ui/react-dialog';
import * as DropdownP from '@radix-ui/react-dropdown-menu';
import * as TabsP from '@radix-ui/react-tabs';
import * as TooltipP from '@radix-ui/react-tooltip';
import * as CheckboxP from '@radix-ui/react-checkbox';
import { cva, type VariantProps } from 'class-variance-authority';
import { Check, X, Loader2 } from 'lucide-react';
import { cn } from '@/lib/format';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none select-none',
  {
    variants: {
      variant: {
        primary: 'bg-sign text-sign-ink hover:brightness-110 active:brightness-95',
        secondary: 'bg-surface text-ink border border-line hover:border-ink/30',
        ghost: 'text-ink hover:bg-ink/5',
        amber: 'bg-amber text-white dark:text-[#1d1500] hover:brightness-110',
        danger: 'bg-danger text-white hover:brightness-110',
        link: 'text-sign underline-offset-4 hover:underline px-0 h-auto',
      },
      size: { sm: 'h-8 px-3 text-sm rounded-md', md: 'h-10 px-4 text-sm rounded-md', lg: 'h-12 px-6 text-base rounded-lg', icon: 'h-9 w-9 rounded-md' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  });
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, loading, children, disabled, ...p }, ref) => {
  const C: any = asChild ? Slot : 'button';
  return <C ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} {...p}>{asChild ? children : <>{loading && <Loader2 className="size-4 animate-spin" aria-hidden />}{children}</>}</C>;
});

const field = 'w-full h-10 rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:border-sign focus:ring-2 focus:ring-sign/20';
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(field, className)} {...p} />);
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, 'h-auto py-2 min-h-24', className)} {...p} />);
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn(field, 'appearance-none pr-8 bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%276%27%3E%3Cpath d=%27M0 0l5 6 5-6z%27 fill=%27%235B6670%27/%3E%3C/svg%3E")] bg-no-repeat bg-[right_.75rem_center]', className)} {...p}>{children}</select>
));
export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) { return <label className={cn('block text-sm font-medium text-ink mb-1.5', className)} {...p} />; }
export function Field({ label, hint, error, children, id }: { label: string; hint?: string; error?: string; children: React.ReactNode; id?: string }) {
  return <div><Label htmlFor={id}>{label}</Label>{children}{hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}{error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}</div>;
}

export function Badge({ tone = 'neutral', className, children }: { tone?: 'neutral' | 'sign' | 'amber' | 'danger' | 'outline'; className?: string; children: React.ReactNode }) {
  const t = { neutral: 'bg-ink/[.06] text-ink', sign: 'bg-sign-soft text-sign', amber: 'bg-amber-soft text-amber', danger: 'bg-danger-soft text-danger', outline: 'border border-line text-muted' }[tone];
  return <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium leading-tight', t, className)}>{children}</span>;
}

export function Panel({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) { return <div className={cn('rounded-lg border border-line bg-surface', className)} {...p} />; }
export function Skeleton({ className }: { className?: string }) { return <div className={cn('skeleton h-4', className)} aria-hidden />; }

export function Empty({ icon, title, children, action }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-line px-6 py-10">
      {icon && <div className="text-muted">{icon}</div>}
      <h3 className="font-semibold">{title}</h3>
      {children && <div className="max-w-prose text-sm text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: any; onRetry?: () => void }) {
  if (!error) return null;
  return <div role="alert" className="flex items-start justify-between gap-4 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
    <span>{error.message || String(error)}</span>{onRetry && <button className="font-medium underline" onClick={onRetry}>Try again</button>}
  </div>;
}

export const Dialog = DialogP.Root;
export const DialogTrigger = DialogP.Trigger;
export const DialogClose = DialogP.Close;
export function DialogContent({ title, description, children, className, side }: { title: string; description?: string; children: React.ReactNode; className?: string; side?: boolean }) {
  return (
    <DialogP.Portal>
      <DialogP.Overlay className="fixed inset-0 z-40 bg-[#0b1118]/45 data-[state=open]:animate-in" />
      <DialogP.Content className={cn('fixed z-50 bg-surface text-ink border border-line shadow-2xl focus:outline-none',
        side ? 'inset-y-0 right-0 w-full max-w-2xl overflow-y-auto' : 'left-1/2 top-1/2 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg p-6 max-h-[90vh] overflow-y-auto', className)}>
        <div className={cn('flex items-start justify-between gap-4', side ? 'sticky top-0 z-10 border-b border-line bg-surface px-6 py-4' : 'mb-4')}>
          <div><DialogP.Title className="text-lg font-semibold leading-snug">{title}</DialogP.Title>{description && <DialogP.Description className="text-sm text-muted">{description}</DialogP.Description>}</div>
          <DialogP.Close className="rounded p-1 text-muted hover:bg-ink/5" aria-label="Close"><X className="size-5" /></DialogP.Close>
        </div>
        <div className={side ? 'px-6 py-5' : ''}>{children}</div>
      </DialogP.Content>
    </DialogP.Portal>
  );
}

export const Menu = DropdownP.Root;
export const MenuTrigger = DropdownP.Trigger;
export function MenuContent({ children, align = 'end' }: { children: React.ReactNode; align?: 'start' | 'end' }) {
  return <DropdownP.Portal><DropdownP.Content align={align} sideOffset={6} className="z-50 min-w-48 rounded-md border border-line bg-surface p-1 shadow-lg">{children}</DropdownP.Content></DropdownP.Portal>;
}
export function MenuItem({ children, onSelect, danger, disabled }: { children: React.ReactNode; onSelect?: () => void; danger?: boolean; disabled?: boolean }) {
  return <DropdownP.Item disabled={disabled} onSelect={onSelect} className={cn('flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-ink/5 data-[disabled]:opacity-50', danger && 'text-danger')}>{children}</DropdownP.Item>;
}
export const MenuSeparator = () => <DropdownP.Separator className="my-1 h-px bg-line" />;

export const Tabs = TabsP.Root;
export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) { return <TabsP.List className={cn('flex gap-1 overflow-x-auto border-b border-line', className)}>{children}</TabsP.List>; }
export function TabsTrigger({ value, children }: { value: string; children: React.ReactNode }) {
  return <TabsP.Trigger value={value} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm text-muted hover:text-ink data-[state=active]:border-sign data-[state=active]:font-medium data-[state=active]:text-ink">{children}</TabsP.Trigger>;
}
export const TabsContent = (p: { value: string; children: React.ReactNode; className?: string }) => <TabsP.Content value={p.value} className={cn('pt-5 focus:outline-none', p.className)}>{p.children}</TabsP.Content>;

export function Tip({ label, children }: { label: string; children: React.ReactElement }) {
  return <TooltipP.Provider delayDuration={250}><TooltipP.Root><TooltipP.Trigger asChild>{children}</TooltipP.Trigger><TooltipP.Portal><TooltipP.Content sideOffset={4} className="z-50 max-w-64 rounded bg-ink px-2 py-1 text-xs text-paper">{label}</TooltipP.Content></TooltipP.Portal></TooltipP.Root></TooltipP.Provider>;
}

export function Checkbox({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; id: string }) {
  return <div className="flex items-center gap-2">
    <CheckboxP.Root id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="flex size-4 items-center justify-center rounded-sm border border-line bg-surface data-[state=checked]:border-sign data-[state=checked]:bg-sign">
      <CheckboxP.Indicator><Check className="size-3 text-sign-ink" strokeWidth={3} /></CheckboxP.Indicator>
    </CheckboxP.Root><label htmlFor={id} className="cursor-pointer text-sm">{label}</label></div>;
}

export function ScoreMeter({ score, confidence }: { score: number; confidence?: string }) {
  const tone = score >= 70 ? 'bg-sign' : score >= 40 ? 'bg-amber' : 'bg-muted/60';
  return <div className="flex items-center gap-2" aria-label={`Opportunity score ${score} of 100${confidence ? `, ${confidence} confidence` : ''}`}>
    <span className="w-7 text-right text-sm font-semibold tabular-nums">{score}</span>
    <span className="h-1.5 w-14 overflow-hidden rounded-full bg-line"><span className={cn('block h-full rounded-full', tone)} style={{ width: `${score}%` }} /></span>
    {confidence && <span className="text-xs text-muted">{confidence}</span>}
  </div>;
}
