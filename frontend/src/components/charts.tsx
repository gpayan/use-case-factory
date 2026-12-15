import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Width of the element, kept up to date. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis maximum and evenly spaced ticks: 0, 10K, 20K, 30K… */
function niceScale(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

export interface Series {
  key: string;
  name: string;
  color: string;
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-2 text-[13px] text-ink-2">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

/**
 * Stacked columns on one axis. Thin bars, 2px gap between segments,
 * rounded top, a hover/focus readout for every column.
 */
export function StackedColumns({
  data,
  series,
  format,
  axisFormat,
  height = 248,
}: {
  data: { label: string; title: string; values: Record<string, number> }[];
  series: Series[];
  format: (v: number) => string;
  axisFormat: (v: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const pad = { top: 12, right: 8, bottom: 28, left: 52 };
  const plotW = Math.max(0, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const totals = data.map((d) => series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0));
  const ticks = niceScale(Math.max(...totals, 0));
  const yMax = ticks[ticks.length - 1];
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.min(24, Math.max(6, band * 0.5));
  const y = (v: number) => pad.top + plotH - (v / yMax) * plotH;
  // Skip x labels when they would collide.
  const labelEvery = Math.max(1, Math.ceil(44 / Math.max(band, 1)));

  const tip = active != null ? data[active] : null;
  const tipLeft = active != null ? pad.left + band * active + band / 2 : 0;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Gains per month, stacked by type">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--color-line-strong)" : "var(--color-line)"} />
              <text x={pad.left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="tnum fill-ink-2 text-[11px]">
                {axisFormat(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = pad.left + band * i + band / 2;
            let base = 0;
            const segments = series
              .map((s) => ({ s, v: d.values[s.key] ?? 0 }))
              .filter((x) => x.v > 0);
            return (
              <g key={d.label}>
                {active === i && (
                  <rect x={pad.left + band * i + 2} y={pad.top} width={Math.max(0, band - 4)} height={plotH} rx={6} className="fill-ink/[0.04]" />
                )}
                {segments.map(({ s, v }, j) => {
                  const y0 = y(base);
                  const y1 = y(base + v);
                  base += v;
                  const top = j === segments.length - 1;
                  // 2px surface gap between stacked segments.
                  const h = Math.max(1, y0 - y1 - (top ? 0 : 2));
                  const yy = top ? y1 : y1 + 2;
                  const r = top ? Math.min(4, h) : 0;
                  return (
                    <path
                      key={s.key}
                      d={`M${cx - barW / 2},${yy + h} V${yy + r} Q${cx - barW / 2},${yy} ${cx - barW / 2 + r},${yy} H${cx + barW / 2 - r} Q${cx + barW / 2},${yy} ${cx + barW / 2},${yy + r} V${yy + h} Z`}
                      fill={s.color}
                    />
                  );
                })}
                {i % labelEvery === 0 && (
                  <text x={cx} y={height - 8} textAnchor="middle" className="fill-ink-2 text-[11px]">
                    {d.label}
                  </text>
                )}
                {/* Hit target: the whole band, not only the painted bar. */}
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH + pad.bottom}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.title}: ${series.map((s) => `${s.name} ${format(d.values[s.key] ?? 0)}`).join(", ")}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive((a) => (a === i ? null : a))}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="outline-none"
                />
              </g>
            );
          })}
        </svg>
      )}
      {tip && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-44 rounded-xl border border-line bg-white px-3.5 py-3 text-[13px] shadow-pop"
          style={{
            left: Math.min(Math.max(tipLeft, 96), Math.max(96, width - 96)),
            transform: "translateX(-50%)",
          }}
        >
          <p className="mb-1.5 font-semibold text-ink">{tip.title}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center justify-between gap-5 py-0.5">
              <span className="flex items-center gap-2 text-ink-2">
                <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} aria-hidden />
                {s.name}
              </span>
              <span className="tnum font-semibold text-ink">{format(tip.values[s.key] ?? 0)}</span>
            </p>
          ))}
          <p className="mt-1.5 flex items-center justify-between gap-5 border-t border-line pt-1.5">
            <span className="text-ink-2">Total</span>
            <span className="tnum font-semibold text-ink">{format(totals[active!])}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars, one hue, value at the end of each row. */
export function RankedBars({
  rows,
  format,
}: {
  rows: { label: ReactNode; key: string; value: number; note?: string }[];
  format: (v: number) => string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  return (
    <ul className="space-y-5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{r.label}</span>
            <span className="tnum shrink-0 font-semibold text-ink">{format(r.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-brand/10" role="presentation">
            <div
              className="h-2 rounded-full bg-brand transition-[width] duration-300"
              style={{ width: max > 0 ? `${Math.max((r.value / max) * 100, r.value > 0 ? 1.5 : 0)}%` : 0 }}
            />
          </div>
          {r.note && <p className="mt-1 text-xs text-ink-2">{r.note}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Thin progress bar: same-hue track, optional over-target state. */
export function Meter({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(value, 1)) * 100;
  return (
    <div className={clsx("h-1.5 rounded-full bg-brand/15", className)} role="presentation">
      <div className="h-1.5 rounded-full bg-brand" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const w = 84;
  const h = 28;
  if (values.length < 2) return <span className="text-ink-3">—</span>;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [3 + (i / (values.length - 1)) * (w - 8), h - 4 - ((v - min) / span) * (h - 8)] as const);
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={w} height={h} role="img" aria-label={label} className="overflow-visible">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--color-ink-3)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={3.5} fill="var(--color-brand)" stroke="white" strokeWidth={2} />
    </svg>
  );
}
