import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { statusLabel } from '../lib/shared';
import type { BookingStatus } from '../lib/types';

/* ------------------------------------------------------------------ Spinner */
export function Spinner({ className = 'h-5 w-5', label }: { className?: string; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
      <Loader2 className={`${className} animate-spin`} aria-hidden />
      {label && <span>{label}</span>}
    </span>
  );
}

export function LoadingBlock({ label = 'Wird geladen …' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-16 text-slate-500">
      <Spinner className="h-6 w-6" label={label} />
    </div>
  );
}

/* ------------------------------------------------------------------ Toasts */
type ToastKind = 'success' | 'error' | 'info' | 'warning';
interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  text?: string;
  sticky?: boolean;
}
interface ToastApi {
  show: (kind: ToastKind, title: string, text?: string, sticky?: boolean) => void;
  success: (title: string, text?: string) => void;
  error: (title: string, text?: string) => void;
  warning: (title: string, text?: string, sticky?: boolean) => void;
  info: (title: string, text?: string) => void;
}
const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const remove = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (kind: ToastKind, title: string, text?: string, sticky = false) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-3), { id, kind, title, text, sticky }]);
      if (!sticky) window.setTimeout(() => remove(id), kind === 'error' ? 8000 : 4500);
    },
    [remove],
  );
  const api: ToastApi = {
    show,
    success: (a, b) => show('success', a, b),
    error: (a, b) => show('error', a, b),
    warning: (a, b, s) => show('warning', a, b, s),
    info: (a, b) => show('info', a, b),
  };
  const icon = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };
  const tone = {
    success: 'border-emerald-200 text-emerald-700',
    error: 'border-red-200 text-red-700',
    info: 'border-ice-300 text-night-700',
    warning: 'border-amber-300 text-amber-700',
  };
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-3 sm:bottom-6 sm:items-end sm:pr-6">
        {toasts.map((t) => {
          const Icon = icon[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === 'error' || t.kind === 'warning' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-md animate-rise items-start gap-3 rounded-2xl border bg-white/95 p-4 shadow-2xl shadow-night-950/30 backdrop-blur ${tone[t.kind]}`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-night-900">{t.title}</p>
                {t.text && <p className="mt-0.5 text-sm text-slate-600">{t.text}</p>}
              </div>
              <button className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => remove(t.id)} aria-label="Schließen">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast außerhalb des ToastProviders');
  return ctx;
}

/* ------------------------------------------------------------------ Modal */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose in einer Ref halten: Die Seiten übergeben bei jedem Tastendruck eine neue
  // Funktion. Stünde onClose in den Effekt-Abhängigkeiten, liefe der Effekt bei jedem
  // Buchstaben erneut und würde den Fokus aus dem Eingabefeld auf das Fenster ziehen.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open) return null;
  const width = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-night-950/55 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={`panel-light relative flex max-h-[94dvh] w-full ${width} animate-rise flex-col rounded-b-none outline-none sm:rounded-3xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 pb-4 pt-5 sm:px-7">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-semibold leading-tight text-night-900 sm:text-[1.7rem]">{title}</h2>
            {subtitle && <div className="mt-1 text-sm text-slate-500">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-night-900" aria-label="Schließen">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4 sm:px-7">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Bestätigungsdialog */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Bestätigen',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button className="btn-ghost" onClick={onCancel} disabled={busy}>
            Abbrechen
          </button>
          <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} {confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        {danger && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
        )}
        <div className="text-[15px] leading-relaxed text-slate-700">{message}</div>
      </div>
      {children && <div className="mt-5">{children}</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ Status */
const STATUS_STYLE: Record<string, string> = {
  bestaetigt: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  angefragt: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  vorlaeufig: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  storniert: 'bg-slate-100 text-slate-500 ring-1 ring-slate-200 line-through',
};
export function StatusBadge({ status }: { status: BookingStatus | null }) {
  if (!status) return null;
  return <span className={`chip ${STATUS_STYLE[status] ?? ''}`}>{statusLabel(status)}</span>;
}

export const STATUS_OPTIONS: { value: BookingStatus | ''; label: string }[] = [
  { value: '', label: 'Ohne Status' },
  { value: 'bestaetigt', label: 'Bestätigt' },
  { value: 'vorlaeufig', label: 'Vorläufig' },
  { value: 'angefragt', label: 'Angefragt' },
  { value: 'storniert', label: 'Storniert' },
];

export const COLOR_OPTIONS = [
  { value: '#1e4e8c', label: 'Alpenblau' },
  { value: '#0e7490', label: 'Gletscher' },
  { value: '#3f6212', label: 'Arve' },
  { value: '#b45309', label: 'Abendrot' },
  { value: '#9f1239', label: 'Bündner Rot' },
  { value: '#6d28d9', label: 'Enzian' },
  { value: '#334155', label: 'Fels' },
  { value: '#0f766e', label: 'Bergsee' },
];

/* ------------------------------------------------------------------ Diverses */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={`flex cursor-pointer items-start justify-between gap-4 py-2 ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
      <span>
        <span className="block text-sm font-medium text-night-900">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-slate-500">{description}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-night-700 peer-focus-visible:ring-4 peer-focus-visible:ring-ice-200" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ice-100 text-night-700">{icon}</div>}
      <p className="font-semibold text-night-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ kind = 'info', title, children }: { kind?: 'info' | 'warning' | 'error' | 'success'; title?: string; children?: ReactNode }) {
  const styles = {
    info: 'border-ice-300 bg-ice-50 text-night-800',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
    error: 'border-red-200 bg-red-50 text-red-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  }[kind];
  const Icon = { info: Info, warning: AlertTriangle, error: XCircle, success: CheckCircle2 }[kind];
  return (
    <div className={`flex gap-3 rounded-2xl border p-4 text-sm ${styles}`} role={kind === 'error' || kind === 'warning' ? 'alert' : undefined}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      </div>
    </div>
  );
}
