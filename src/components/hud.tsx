import type { KeyboardEvent, ReactNode } from "react";

export type Tone = "brass" | "sage" | "rust" | "neutral";

const TAG_TONES: Record<Tone, string> = {
  brass: "bg-brass-soft text-brass",
  sage: "bg-sage-soft text-sage",
  rust: "bg-rust-soft text-rust",
  neutral: "bg-surface-raised text-ink-secondary",
};

export function Tag({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TAG_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`flex flex-col border-b border-border ${className}`}>
      {title ? (
        <header className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <h2 className="text-sm font-semibold text-ink-primary">{title}</h2>
          {action}
        </header>
      ) : null}
      <div className={`flex flex-col gap-4 px-4 pb-5 sm:px-6 ${bodyClassName}`}>
        {children}
      </div>
    </section>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex min-h-10 w-full items-center justify-between gap-4 py-1 text-left transition-colors"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-ink-primary group-hover:text-white">
          {label}
        </span>
        {hint ? (
          <span className="text-xs leading-4 text-ink-muted">{hint}</span>
        ) : null}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? "border-brass/60 bg-brass"
            : "border-border-strong bg-recessed group-hover:bg-surface-hover"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform motion-reduce:transition-none ${
            checked
              ? "translate-x-5 bg-brass-ink"
              : "translate-x-0.5 bg-ink-muted group-hover:bg-ink-secondary"
          }`}
        />
      </span>
    </button>
  );
}

export type Segment = {
  id: string;
  label: string;
  hint?: string;
};

export function SegmentedControl({
  segments,
  value,
  onChange,
  ariaLabel,
  compact = false,
}: {
  segments: Segment[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  compact?: boolean;
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (segments.length <= 1) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % segments.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + segments.length) % segments.length;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    onChange(segments[nextIndex].id);
    const parent = event.currentTarget.parentElement;
    const buttons = parent?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[nextIndex]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid min-w-0 gap-1 rounded-md border border-border bg-recessed p-1"
      style={{ gridTemplateColumns: `repeat(${segments.length}, minmax(0, 1fr))` }}
    >
      {segments.map((segment, index) => {
        const active = segment.id === value;
        return (
          <button
            key={segment.id}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(segment.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`min-w-0 rounded-sm text-left transition-colors ${
              compact ? "min-h-8 px-2 py-1 text-center" : "min-h-9 px-2 py-1.5"
            } ${
              active
                ? "bg-surface-raised text-brass"
                : "text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
            }`}
          >
            <span
              className={`block truncate font-semibold ${
                compact ? "text-xs" : "text-xs sm:text-sm"
              }`}
            >
              {segment.label}
            </span>
            {segment.hint ? (
              <span className="mt-0.5 block text-[11px] leading-4 text-ink-muted">
                {segment.hint}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function PipStepper({
  value,
  max,
  onChange,
  format = (level: number) => `LL${level}`,
  levelAria,
}: {
  value: number;
  max: number;
  onChange: (level: number) => void;
  format?: (level: number) => string;
  levelAria?: (level: number) => string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5">
        {Array.from({ length: max }, (_, index) => {
          const level = index + 1;
          const active = level <= value;
          return (
            <button
              key={level}
              type="button"
              aria-label={levelAria ? levelAria(level) : `LL${level}`}
              aria-pressed={level === value}
              onClick={() => onChange(level)}
              className="group flex min-h-7 min-w-7 items-center justify-center rounded-sm px-0.5 transition-colors hover:bg-surface-hover"
            >
              <span
                aria-hidden="true"
                className={`block h-2.5 w-full rounded-sm transition-colors ${
                  active
                    ? "bg-brass group-hover:bg-brass-hover"
                    : "bg-recessed ring-1 ring-inset ring-border-strong"
                }`}
              />
            </button>
          );
        })}
      </div>
      <span className="tabular w-7 text-right font-mono text-xs font-semibold text-ink-secondary">
        {format(value)}
      </span>
    </div>
  );
}

export function StatBar({
  label,
  value,
  fraction,
  tone = "brass",
  unit,
  delta,
}: {
  label: string;
  value: string;
  fraction?: number;
  tone?: Tone;
  unit?: string;
  delta?: string;
}) {
  const barColor =
    tone === "sage"
      ? "bg-sage"
      : tone === "rust"
        ? "bg-rust"
        : tone === "neutral"
          ? "bg-ink-muted"
          : "bg-brass";
  const clamped =
    fraction !== undefined ? Math.min(1, Math.max(0, fraction)) : undefined;

  return (
    <div className="flex flex-col gap-1.5 px-4 py-3.5 sm:px-5">
      <dt className="text-xs font-medium text-ink-muted">{label}</dt>
      <dd className="tabular flex items-baseline gap-1 font-mono text-2xl leading-none font-semibold text-ink-primary">
        <span>{value}</span>
        {unit ? (
          <span className="text-xs font-normal text-ink-muted">{unit}</span>
        ) : null}
      </dd>
      {delta ? (
        <span className="tabular font-mono text-xs text-ink-secondary">
          {delta}
        </span>
      ) : null}
      {clamped !== undefined ? (
        <span
          aria-hidden="true"
          className="mt-1 h-1 w-full overflow-hidden rounded-full bg-recessed"
        >
          <span
            className={`block h-full w-full origin-left rounded-full transition-transform duration-200 motion-reduce:transition-none ${barColor}`}
            style={{ transform: `scaleX(${clamped})` }}
          />
        </span>
      ) : null}
    </div>
  );
}
