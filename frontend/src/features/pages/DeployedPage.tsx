import clsx from "clsx";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";

import { useSummary, type Summary } from "../../api";
import { Legend, Meter, RankedBars, Sparkline, StackedColumns, type Series } from "../../components/charts";
import { Button, Card, DomainTag, EmptyState, InfoTip, PageHeader, Segmented } from "../../components/ui";
import { compact, currentMonth, euro, euroCompact, euroExact, hours, int, monthLabel, plural, shiftMonth } from "../../lib/format";
import { useSession } from "../use-case/shared";

const PERIODS = [
  { value: "1", label: "This month" },
  { value: "3", label: "3 months" },
  { value: "6", label: "6 months" },
  { value: "12", label: "12 months" },
  { value: "all", label: "All time" },
];

const SERIES: Series[] = [
  { key: "savings", name: "Costs saved", color: "var(--color-series-1)" },
  { key: "revenue", name: "Revenue generated", color: "var(--color-series-2)" },
];

function Delta({ now, before, label, upIsGood = true }: { now: number; before: number; label: string; upIsGood?: boolean }) {
  if (!before || !Number.isFinite(before)) return null;
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return null;
  const up = change > 0;
  const good = up === upIsGood;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const pct = `${Math.round(Math.abs(change) * 100)}%`;
  return (
    <span className={clsx("inline-flex items-center gap-0.5 whitespace-nowrap text-[13px] font-semibold", good ? "text-good" : "text-bad")}>
      <Icon className="size-4" aria-hidden />
      {pct}
      <span className="sr-only">{up ? "up" : "down"}</span>
      <span className="ml-1 font-normal text-ink-2">{label}</span>
    </span>
  );
}

function Tile({
  label,
  tag,
  value,
  sub,
  delta,
  info,
  hero,
}: {
  label: string;
  tag?: string;
  value: string;
  sub: ReactNode;
  delta?: ReactNode;
  info?: string;
  hero?: boolean;
}) {
  return (
    <Card className={clsx("flex flex-col p-6", hero && "border-brand/30 bg-brand-softer")}>
      <p className="flex items-center gap-1.5 text-sm font-medium text-ink-2">
        {label}
        {info && <InfoTip text={info} />}
      </p>
      <p className={clsx("mt-3 font-bold leading-none tracking-tight", hero ? "text-[40px] text-navy" : "text-[32px] text-ink")}>{value}</p>
      <p className="mt-3 text-[13px] leading-snug text-ink-2">
        {tag && <span className="font-semibold text-ink">{tag} · </span>}
        {sub}
      </p>
      {delta && <div className="mt-auto pt-3">{delta}</div>}
    </Card>
  );
}

function ChartCard({ title, subtitle, action, children }: { title: string; subtitle: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-sm text-ink-2">{subtitle}</p>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function MonthTable({ s }: { s: Summary }) {
  return (
    <div className="max-h-[320px] overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-wash">
          <tr className="text-left">
            <th className="eyebrow px-4 py-2.5">Month</th>
            <th className="eyebrow px-4 py-2.5 text-right">Costs saved</th>
            <th className="eyebrow px-4 py-2.5 text-right">Revenue</th>
            <th className="eyebrow px-4 py-2.5 text-right">Token cost</th>
            <th className="eyebrow px-4 py-2.5 text-right">Net gains</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {s.by_month.map((m) => (
            <tr key={m.month}>
              <td className="px-4 py-2 font-medium">{monthLabel(m.month)}</td>
              <td className="tnum px-4 py-2 text-right">{euro(m.savings)}</td>
              <td className="tnum px-4 py-2 text-right">{euro(m.revenue)}</td>
              <td className="tnum px-4 py-2 text-right">{euroExact(m.token_cost)}</td>
              <td className="tnum px-4 py-2 text-right font-semibold">{euro(m.net_gain)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DeployedPage() {
  const { openUseCase } = useSession();
  const [period, setPeriod] = useState("6");
  const [showData, setShowData] = useState(false);
  const to = currentMonth();
  const from = period === "all" ? null : shiftMonth(to, -(Number(period) - 1));
  const { data: s, isPlaceholderData } = useSummary(from, to);

  const header = (
    <PageHeader
      title="Deployed"
      description={
        <>
          Step 5 · What the projects in production give back: who uses them, what they cost to run, and the gains measured
          against what was expected at qualification.
        </>
      }
      action={
        <div className="relative -mx-5 max-w-[100vw] overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <Segmented label="Period" options={PERIODS} value={period} onChange={setPeriod} size="sm" />
        </div>
      }
    />
  );

  if (!s) return <div className="space-y-6">{header}</div>;
  if (s.totals.projects_live === 0) {
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <EmptyState title="No project deployed yet">Gains will show here as soon as the first project goes live.</EmptyState>
        </Card>
      </div>
    );
  }

  const t = s.totals;
  const p = s.previous;
  // No comparison for "this month" (a partial month against a full one) nor when there is nothing comparable before.
  const compare = p && period !== "1" && period !== "all" ? `vs previous ${period} months` : null;
  const delta = (now: number, before: number | undefined, upIsGood = true) =>
    compare && before != null ? <Delta now={now} before={before} label={compare} upIsGood={upIsGood} /> : undefined;
  const partial = s.period.to === currentMonth();
  const range = s.period.months.length === 1 ? monthLabel(s.period.from) : `${monthLabel(s.period.from)} – ${monthLabel(s.period.to)}`;

  return (
    <div className={clsx("space-y-6 transition-opacity", isPlaceholderData && "opacity-60")}>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr_1fr]">
        <Tile
          hero
          label="Net gains"
          value={euroCompact(t.net_gain)}
          sub={
            <>
              {euroCompact(t.gains)} gains − {euroExact(t.token_cost)} token cost
            </>
          }
          delta={delta(t.net_gain, p?.net_gain)}
          info="Costs saved plus revenue generated, minus what the models cost to run."
        />
        <Tile
          label="Costs saved"
          tag="Bottom-line"
          value={euroCompact(t.savings)}
          sub={`Time saved valued at ${euro(s.hourly_cost)} an hour, plus other savings`}
          delta={delta(t.savings, p?.savings)}
        />
        <Tile
          label="Revenue generated"
          tag="Top-line"
          value={euroCompact(t.revenue)}
          sub="Reported each month by the teams using the tools"
          delta={delta(t.revenue, p?.revenue)}
        />
        <Tile
          label="Hours saved"
          tag="Speed"
          value={compact(Math.round(t.hours_saved))}
          sub={`Across ${int(t.runs)} runs by ${plural(t.unique_users, "person", "people")}`}
          delta={delta(t.hours_saved, p?.hours_saved)}
          info="Each run counts for the time saved per run set at qualification. People are counted once per project."
        />
        <Tile
          label="Token cost"
          value={euroExact(t.token_cost)}
          sub={t.runs ? `${euroExact(t.token_cost / t.runs)} per run${t.roi_multiple ? ` · every €1 returns ${euro(t.roi_multiple)}` : ""}` : "No runs in this period"}
          delta={delta(t.token_cost, p?.token_cost, false)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <ChartCard
          title="Gains over time"
          subtitle={partial ? `${range} · ${monthLabel(s.period.to)} is month to date` : range}
          action={
            <Button variant="link" onClick={() => setShowData((v) => !v)} aria-pressed={showData}>
              {showData ? "Show chart" : "Show data"}
            </Button>
          }
        >
          {showData ? (
            <MonthTable s={s} />
          ) : (
            <>
              <div className="mb-3">
                <Legend series={SERIES} />
              </div>
              <StackedColumns
                series={SERIES}
                format={euro}
                axisFormat={(v) => (v === 0 ? "€0" : euroCompact(v).replace(".0", ""))}
                height={264}
                data={s.by_month.map((m) => ({
                  label: monthLabel(m.month, true),
                  title: monthLabel(m.month),
                  values: { savings: m.savings, revenue: m.revenue },
                }))}
              />
            </>
          )}
        </ChartCard>
        <ChartCard title="Gains by domain" subtitle={`${plural(t.projects_live, "live project")}`}>
          <RankedBars
            format={euroCompact}
            rows={s.by_domain.map((d) => ({
              key: d.domain,
              label: (
                <span className="flex items-baseline gap-2.5">
                  <DomainTag domain={d.domain} />
                  <span className="text-[13px] text-ink-3">{plural(d.projects, "project")}</span>
                </span>
              ),
              value: d.gains,
            }))}
          />
        </ChartCard>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 pb-2 pt-6">
          <h2 className="text-base font-semibold text-ink">Projects</h2>
          <p className="text-sm text-ink-2">
            {plural(t.projects_live, "live project")} · {plural(t.unique_users, "user")} · {int(t.runs)} runs · {range}
          </p>
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left">
            <thead>
              <tr className="border-b border-line">
                <th className="eyebrow w-[26%] px-6 py-4">Project</th>
                <th className="eyebrow whitespace-nowrap px-4 py-4 text-right">Users</th>
                <th className="eyebrow whitespace-nowrap px-4 py-4 text-right">Runs</th>
                <th className="eyebrow whitespace-nowrap px-4 py-4 text-right">Token cost</th>
                <th className="eyebrow whitespace-nowrap px-4 py-4 text-right">Hours saved</th>
                <th className="eyebrow whitespace-nowrap px-4 py-4 text-right">Gains</th>
                <th className="eyebrow px-4 py-4">
                  <span className="inline-flex items-center gap-1.5">
                    Vs expected <InfoTip text="Gains in the period compared with the monthly return expected at qualification, for the months the project was live." />
                  </span>
                </th>
                <th className="eyebrow px-4 py-4">Quality</th>
                <th className="eyebrow px-6 py-4 text-right">Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {s.projects.map((row) => {
                const ratio = row.expected_gains ? row.gains / row.expected_gains : null;
                return (
                  <tr key={row.id} onClick={() => openUseCase(row.id)} className="cursor-pointer transition-colors hover:bg-brand-softer/70">
                    <td className="px-6 py-5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openUseCase(row.id);
                        }}
                        className="text-left text-[15px] font-semibold leading-snug text-ink hover:underline"
                      >
                        {row.title}
                      </button>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[13px] text-ink-2">
                        <span>{row.entity}</span>
                        <span aria-hidden className="text-line-strong">|</span>
                        <DomainTag domain={row.domain} />
                      </p>
                    </td>
                    <td className="tnum px-4 py-5 text-right text-sm">{int(row.unique_users)}</td>
                    <td className="tnum px-4 py-5 text-right text-sm">{int(row.runs)}</td>
                    <td className="tnum px-4 py-5 text-right text-sm">{euroExact(row.token_cost)}</td>
                    <td className="tnum px-4 py-5 text-right text-sm">{hours(Math.round(row.hours_saved))}</td>
                    <td className="tnum px-4 py-5 text-right text-[15px] font-semibold">{euro(row.gains)}</td>
                    <td className="px-4 py-5">
                      {ratio != null ? (
                        <div className="w-36">
                          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
                            <span className="tnum font-semibold text-ink">{Math.round(ratio * 100)}%</span>
                            <span className="tnum text-ink-2">of {euroCompact(row.expected_gains!)}</span>
                          </div>
                          <Meter value={ratio} />
                        </div>
                      ) : (
                        <span className="text-sm text-ink-3">No target</span>
                      )}
                    </td>
                    <td className="px-4 py-5">
                      {row.quality_value ? (
                        <>
                          <p className="text-sm font-semibold text-ink">{row.quality_value}</p>
                          <p className="max-w-40 text-[13px] leading-snug text-ink-2">{row.quality_indicator}</p>
                        </>
                      ) : (
                        <span className="text-sm text-ink-3">{row.quality_indicator ? "Not measured yet" : "—"}</span>
                      )}
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex justify-end">
                        <Sparkline
                          values={partial && row.trend.length > 2 ? row.trend.slice(0, -1) : row.trend}
                          label={`Gains per complete month for ${row.title}`}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
