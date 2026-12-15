import clsx from "clsx";
import { Check, Info, Loader2, MoreHorizontal, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";

import type { Domain, Level, UseCase } from "../api";
import { initials } from "../lib/format";

// --- Button -------------------------------------------------------------------

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "link";
  size?: "sm" | "md";
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
};

export function Button({
  variant = "secondary",
  size = "md",
  loading,
  icon,
  iconRight,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors",
        variant !== "link" && (size === "sm" ? "h-9 rounded-lg px-3.5 text-[13px]" : "h-11 rounded-[10px] px-5 text-sm"),
        variant === "primary" &&
          "bg-brand text-white hover:bg-brand-dark disabled:bg-brand/35 disabled:text-white",
        variant === "secondary" &&
          "border border-line-strong bg-white text-ink hover:border-ink-3 hover:bg-wash disabled:text-ink-3 disabled:hover:border-line-strong disabled:hover:bg-white",
        variant === "ghost" && "text-ink-2 hover:bg-ink/5 hover:text-ink disabled:text-ink-3",
        variant === "danger" && "border border-bad/30 bg-white text-bad hover:bg-bad-soft disabled:opacity-50",
        variant === "link" &&
          "text-[13px] text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink disabled:text-ink-3",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-ink/5 hover:text-ink disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

// --- Pills, tags, avatars --------------------------------------------------------

type Tone = "neutral" | "brand" | "good" | "warn" | "bad";

const TONES: Record<Tone, string> = {
  neutral: "bg-ink/[0.06] text-ink-2",
  brand: "bg-brand-soft text-navy",
  good: "bg-good-soft text-[#0a6b36]",
  warn: "bg-warn-soft text-[#8a5200]",
  bad: "bg-bad-soft text-[#b3262b]",
};

export function Pill({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const DOMAIN_COLOR: Record<Domain, string> = {
  Publishing: "var(--color-series-1)",
  Sales: "var(--color-series-2)",
  Production: "var(--color-series-3)",
  Support: "var(--color-series-4)",
  Tech: "var(--color-series-5)",
};

export function DomainTag({ domain }: { domain: Domain }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-ink">
      <span className="size-2 rounded-full" style={{ background: DOMAIN_COLOR[domain] }} aria-hidden />
      {domain}
    </span>
  );
}

const AVATAR_TINTS = [
  "bg-[#fde8e4] text-[#b4412b]",
  "bg-[#e3f1fb] text-[#1f6aa5]",
  "bg-[#fdeedd] text-[#a85a13]",
  "bg-[#ece8fb] text-[#5b3fc4]",
  "bg-[#e2f5ee] text-[#0f7a55]",
  "bg-[#fbe6f0] text-[#b0346f]",
];

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-white",
        size === "sm" ? "size-7 text-[10px]" : "size-9 text-xs",
        AVATAR_TINTS[hash % AVATAR_TINTS.length],
      )}
    >
      {initials(name)}
    </span>
  );
}

export function Person({ name, sub, size = "md" }: { name: string; sub?: ReactNode; size?: "sm" | "md" }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} size={size} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink">{name}</span>
        {sub && <span className="block truncate text-[13px] text-ink-2">{sub}</span>}
      </span>
    </span>
  );
}

export function AvatarStack({ names, max = 4 }: { names: string[]; max?: number }) {
  if (names.length === 0) return <span className="text-sm text-ink-3">—</span>;
  const shown = names.slice(0, max);
  return (
    <span className="flex items-center" title={names.join(", ")}>
      <span className="flex -space-x-1.5">
        {shown.map((n) => (
          <Avatar key={n} name={n} size="sm" />
        ))}
      </span>
      {names.length > max && <span className="ml-2 text-[13px] font-medium text-ink-2">+{names.length - max}</span>}
      <span className="sr-only">{names.join(", ")}</span>
    </span>
  );
}

// --- ROI meters ------------------------------------------------------------------

export const ROI_CRITERIA = [
  { key: "roi_topline", label: "Top-line", help: "Helps us make more money" },
  { key: "roi_bottomline", label: "Bottom-line", help: "Helps us save money" },
  { key: "roi_speed", label: "Speed", help: "Helps us do things faster" },
  { key: "roi_quality", label: "Quality", help: "Improves the quality of the output" },
] as const;

const LEVEL_N: Record<Level, number> = { low: 1, medium: 2, high: 3 };

export function LevelMeter({ level }: { level: Level }) {
  return (
    <span className="inline-flex gap-[3px]" aria-hidden>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={clsx("h-1.5 w-3 rounded-full", i <= LEVEL_N[level] ? "bg-brand" : "bg-brand/15")}
        />
      ))}
    </span>
  );
}

/** The four ROI criteria as a compact 2x2 grid of labelled meters. */
export function RoiGrid({ uc, wide }: { uc: UseCase; wide?: boolean }) {
  return (
    <dl className={clsx("grid", wide ? "grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4" : "w-[264px] grid-cols-2 gap-x-6 gap-y-2")}>
      {ROI_CRITERIA.map((c) => (
        <div key={c.key} className={clsx("flex items-center gap-2", wide ? "flex-col items-start gap-1.5" : "justify-between")}>
          <dt className={clsx("whitespace-nowrap", wide ? "text-[13px] text-ink-2" : "text-xs", !wide && (uc[c.key] === "low" ? "text-ink-3" : "text-ink-2"))}>
            {c.label}
          </dt>
          <dd className="flex items-center gap-2">
            <LevelMeter level={uc[c.key]} />
            {wide ? (
              <span className="text-[13px] font-medium capitalize text-ink">{uc[c.key]}</span>
            ) : (
              <span className="sr-only">{uc[c.key]}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// --- Layout pieces -------------------------------------------------------------

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("rounded-2xl border border-line bg-white shadow-card", className)}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <div className="max-w-3xl">
        <h1 className="text-lg font-bold uppercase tracking-[0.16em] text-navy">{title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function FilterPills<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="flex gap-2" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "h-9 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
            value === o.value
              ? "bg-brand-soft font-semibold text-navy"
              : "border border-line-strong bg-white text-ink-2 hover:border-ink-3 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-brand-soft">
        <span className="size-2.5 rounded-full bg-brand" />
      </div>
      <p className="text-base font-semibold text-ink">{title}</p>
      {children && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-2">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-6 px-6 py-6">
          <div className="h-4 w-1/3 animate-pulse rounded bg-ink/[0.06]" />
          <div className="h-4 w-1/5 animate-pulse rounded bg-ink/[0.06]" />
          <div className="h-4 w-1/6 animate-pulse rounded bg-ink/[0.06]" />
        </div>
      ))}
    </div>
  );
}

export function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        aria-label="More information"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex size-[18px] items-center justify-center rounded-full text-ink-3 hover:text-ink-2"
      >
        <Info className="size-[15px]" aria-hidden />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute left-1/2 top-full z-30 mt-2 w-60 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-white shadow-pop"
        >
          {text}
        </span>
      )}
    </span>
  );
}

// --- Form controls ---------------------------------------------------------------

const CONTROL =
  "w-full rounded-[10px] border border-line-strong bg-white px-3.5 text-sm text-ink placeholder:text-ink-3 transition-colors hover:border-ink-3 focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 disabled:bg-wash disabled:text-ink-2";

export function Field({
  label,
  hint,
  optional,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold text-ink">
        {label}
        {optional && <span className="text-xs font-normal text-ink-3">Optional</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-[13px] leading-snug text-ink-2">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={clsx(CONTROL, "h-11", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={clsx(CONTROL, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        CONTROL,
        "h-11 appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9",
        "bg-[url('data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23595e72%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')]",
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
}

/** A number input that works with `number | null` instead of strings. */
export function NumberInput({
  value,
  onChange,
  suffix,
  prefix,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "prefix"> & {
  value: number | null;
  onChange: (v: number | null) => void;
  suffix?: string;
  prefix?: string;
}) {
  return (
    <span className="relative block">
      {prefix && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-2">{prefix}</span>
      )}
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={clsx("tnum", prefix && "pl-8", suffix && "pr-20")}
        {...rest}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-ink-2">
          {suffix}
        </span>
      )}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
  disabled,
}: {
  value: T | null;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[10px] bg-ink/[0.06] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={clsx(
            "whitespace-nowrap rounded-[7px] font-medium transition-all",
            size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-sm",
            value === o.value ? "bg-white font-semibold text-navy shadow-sm" : "text-ink-2 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// --- Dialogs -----------------------------------------------------------------------

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let openDialogs = 0;

/** Escape to close, focus kept inside, page scroll locked, focus restored on close. */
function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current!;
    openDialogs += 1;
    document.body.style.overflow = "hidden";
    const auto = node.querySelector<HTMLElement>("[data-autofocus]") ?? node;
    auto.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      // Only the top-most dialog reacts.
      const dialogs = document.querySelectorAll("[data-dialog]");
      if (dialogs[dialogs.length - 1] !== node) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === "Tab") {
        const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === node)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      openDialogs -= 1;
      if (openDialogs === 0) document.body.style.overflow = "";
      previous?.focus?.({ preventScroll: true });
    };
  }, []);
  return ref;
}

export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  width = "max-w-xl",
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const ref = useDialog(onClose);
  const titleId = useId();
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-[fade-in_.15s_ease-out] bg-ink/40" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        data-dialog
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={clsx(
          "relative flex max-h-[92vh] w-full animate-[pop-in_.18s_ease-out] flex-col rounded-t-2xl bg-white shadow-pop outline-none sm:rounded-2xl",
          width,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-5 pt-6 sm:px-8 sm:pt-7">
          <div>
            <h2 id={titleId} className="text-xl font-semibold text-ink">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm leading-relaxed text-ink-2">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose} className="-mr-2 -mt-1">
            <X className="size-5" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 py-4 sm:px-8">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useDialog(onClose);
  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 animate-[fade-in_.15s_ease-out] bg-ink/30" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        data-dialog
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-[760px] animate-[drawer-in_.2s_ease-out] flex-col bg-white shadow-drawer outline-none"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

// --- Menu ------------------------------------------------------------------------

export interface MenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

export function Menu({ items, label = "More actions" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  if (items.length === 0) return null;
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <IconButton label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal className="size-5" />
      </IconButton>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1 min-w-52 animate-[pop-in_.12s_ease-out] rounded-xl border border-line bg-white p-1.5 shadow-pop"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={clsx(
                "block w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-wash",
                item.danger ? "text-bad" : "text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Toasts ------------------------------------------------------------------------

type Toast = { id: number; message: string; tone: "good" | "bad" };
const ToastContext = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast["tone"] = "good") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "bad" ? 6000 : 3500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex max-w-md animate-[toast-in_.2s_ease-out] items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-pop"
            >
              <span
                className={clsx(
                  "flex size-5 shrink-0 items-center justify-center rounded-full",
                  t.tone === "good" ? "bg-good" : "bg-bad",
                )}
              >
                {t.tone === "good" ? <Check className="size-3.5" strokeWidth={3} /> : <X className="size-3.5" strokeWidth={3} />}
              </span>
              {t.message}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
