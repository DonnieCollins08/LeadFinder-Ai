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
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px disabled:opacity-50 disabled:pointer-events-none select-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-action text-action-ink shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_1px_2px_rgba(17,18,20,.2)] hover:bg-action/88',
        secondary: 'bg-surface text-ink border border-line shadow-xs hover:bg-sunken hover:border-line-strong',
        ghost: 'text-muted hover:text-ink hover:bg-ink/[.05]',
        amber: 'bg-action text-action-ink shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_1px_2px_rgba(17,18,20,.2)] hover:bg-action/88',
        danger: 'bg-danger text-white hover:brightness-110',
        link: 'text-sign underline-offset-4 hover:underline px-0 h-auto',
      },
      size: { sm: 'h-7 px-2.5 text-[13px] rounded-md [&_svg]:size-3.5', md: 'h-9 px-3.5 text-[13.5px] rounded-md [&_svg]:size-4', lg: 'h-11 px-5 text-[15px] rounded-lg', icon: 'h-8 w-8 rounded-md [&_svg]:size-4' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  });
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, loading, children, disabled, ...p }, ref) => {
  const C: any = asChild ? Slot : 'button';
  return <C ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} {...p}>{asChild ? children : <>{loading && <Loader2 className="size-4 animate-spin" aria-hidden />}{children}</>}</C>;
});

const field = 'w-full h-9 rounded-md border border-line bg-surface px-3 text-[13.5px] text-ink shadow-xs placeholder:text-faint transition-colors hover:border-line-strong focus:outline-none focus:border-ink/40 focus:ring-[3px] focus:ring-ink/[.07]';
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(field, className)} {...p} />);
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, 'h-auto py-2 min-h-24', className)} {...p} />);
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn(field, 'appearance-none pr-8 bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%276%27%3E%3Cpath d=%27M0 0l5 6 5-6z%27 fill=%27%235B6670%27/%3E%3C/svg%3E")] bg-no-repeat bg-[right_.75rem_center]', className)} {...p}>{children}</select>
));
export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) { return <label className={cn('block text-[13px] font-medium text-ink mb-1.5', className)} {...p} />; }
export function Field({ label, hint, error, children, id }: { label: string; hint?: string; error?: string; children: React.ReactNode; id?: string }) {
  return <div><Label htmlFor={id}>{label}</Label>{children}{hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}{error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}</div>;
}

export function Badge({ tone = 'neutral', className, children }: { tone?: 'neutral' | 'sign' | 'amber' | 'danger' | 'outline'; className?: string; children: React.ReactNode }) {
  const t = { neutral: 'bg-ink/[.05] text-ink/80 ring-ink/[.06]', sign: 'bg-sign-soft text-sign ring-sign/15', amber: 'bg-amber-soft text-amber ring-amber/20', danger: 'bg-danger-soft text-danger ring-danger/15', outline: 'bg-surface text-muted ring-line-strong' }[tone];
  return <span className={cn('inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-[5px] px-1.5 text-[11.5px] font-medium leading-none ring-1 ring-inset [&_svg]:size-3', t, className)}>{children}</span>;
}

export function Panel({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) { return <div className={cn('rounded-lg border border-line bg-surface shadow-card', className)} {...p} />; }
export function Skeleton({ className }: { className?: string }) { return <div className={cn('skeleton h-4', className)} aria-hidden />; }

export function Empty({ icon, title, children, action }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={"flex flex-col items-start gap-2 rounded-lg border border-line bg-surface px-6 py-10 shadow-card"}>
      {icon && <div className="mb-1 flex size-10 items-center justify-center rounded-lg border border-line bg-sunken text-muted [&_svg]:size-5">{icon}</div>}
      <h3 className="text-[15px] font-semibold">{title}</h3>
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
      <DialogP.Overlay data-overlay className="fixed inset-0 z-40 bg-[#0b0c0e]/40 backdrop-blur-[2px]" />
      <DialogP.Content {...(side ? { 'data-drawer': '' } : {})} className={cn('fixed z-50 bg-surface text-ink border border-line shadow-pop focus:outline-none',
        side ? 'inset-y-0 right-0 w-full max-w-[640px] overflow-y-auto sm:inset-y-2 sm:right-2 sm:rounded-xl' : 'left-1/2 top-1/2 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 max-h-[90vh] overflow-y-auto', className)}>
        <div className={cn('flex items-start justify-between gap-4', side ? 'sticky top-0 z-10 border-b border-line bg-surface/95 px-6 py-3.5 backdrop-blur' : 'mb-4')}>
          <div><DialogP.Title className={cn('font-semibold leading-snug', side ? 'text-[13px] text-muted' : 'text-[17px]')}>{title}</DialogP.Title>{description && <DialogP.Description className="text-sm text-muted">{description}</DialogP.Description>}</div>
          <DialogP.Close className="rounded-md p-1 text-muted transition-colors hover:bg-ink/5 hover:text-ink" aria-label="Close"><X className="size-4" /></DialogP.Close>
        </div>
        <div className={side ? 'px-6 py-5' : ''}>{children}</div>
      </DialogP.Content>
    </DialogP.Portal>
  );
}

export const Menu = DropdownP.Root;
export const MenuTrigger = DropdownP.Trigger;
export function MenuContent({ children, align = 'end' }: { children: React.ReactNode; align?: 'start' | 'end' }) {
  return <DropdownP.Portal><DropdownP.Content align={align} sideOffset={6} className="z-50 min-w-52 rounded-lg border border-line bg-surface p-1 shadow-pop">{children}</DropdownP.Content></DropdownP.Portal>;
}
export function MenuItem({ children, onSelect, danger, disabled }: { children: React.ReactNode; onSelect?: () => void; danger?: boolean; disabled?: boolean }) {
  return <DropdownP.Item disabled={disabled} onSelect={onSelect} className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] outline-none data-[highlighted]:bg-ink/[.05] data-[disabled]:opacity-50 [&_svg]:text-muted', danger && 'text-danger')}>{children}</DropdownP.Item>;
}
export const MenuSeparator = () => <DropdownP.Separator className="my-1 h-px bg-line" />;

export const Tabs = TabsP.Root;
export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) { return <TabsP.List className={cn('flex gap-1 overflow-x-auto border-b border-line', className)}>{children}</TabsP.List>; }
export function TabsTrigger({ value, children }: { value: string; children: React.ReactNode }) {
  return <TabsP.Trigger value={value} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-[13px] text-muted transition-colors hover:text-ink data-[state=active]:border-ink data-[state=active]:font-medium data-[state=active]:text-ink">{children}</TabsP.Trigger>;
}
export const TabsContent = (p: { value: string; children: React.ReactNode; className?: string }) => <TabsP.Content value={p.value} className={cn('pt-5 focus:outline-none', p.className)}>{p.children}</TabsP.Content>;

export function Tip({ label, children }: { label: string; children: React.ReactElement }) {
  return <TooltipP.Provider delayDuration={250}><TooltipP.Root><TooltipP.Trigger asChild>{children}</TooltipP.Trigger><TooltipP.Portal><TooltipP.Content sideOffset={4} className="z-50 max-w-64 rounded-md bg-ink px-2 py-1 text-xs text-paper shadow-pop">{label}</TooltipP.Content></TooltipP.Portal></TooltipP.Root></TooltipP.Provider>;
}

export function Checkbox({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; id: string }) {
  return <div className="flex items-center gap-2">
    <CheckboxP.Root id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="flex size-4 items-center justify-center rounded-[4px] border border-line-strong bg-surface shadow-xs data-[state=checked]:border-action data-[state=checked]:bg-action">
      <CheckboxP.Indicator><Check className="size-3 text-action-ink" strokeWidth={3} /></CheckboxP.Indicator>
    </CheckboxP.Root><label htmlFor={id} className="cursor-pointer text-[13px]">{label}</label></div>;
}

export function ScoreMeter({ score, confidence }: { score: number; confidence?: string }) {
  const tone = score >= 70 ? 'text-sign' : score >= 40 ? 'text-amber' : 'text-faint';
  const segs = 5, filled = Math.round((score / 100) * segs);
  return <div className="flex items-center gap-2" aria-label={`Opportunity score ${score} of 100${confidence ? `, ${confidence} confidence` : ''}`}>
    <span className={cn('flex gap-[2px]', tone)} aria-hidden>{Array.from({ length: segs }, (_, i) => <span key={i} className={cn('h-3 w-[5px] rounded-[1.5px]', i < filled ? 'bg-current' : 'bg-line')} />)}</span>
    <span className="w-6 font-mono text-[12.5px] font-medium tabular-nums text-ink">{score}</span>
    {confidence && <span className="text-[11.5px] text-faint">{confidence}</span>}
  </div>;
}
