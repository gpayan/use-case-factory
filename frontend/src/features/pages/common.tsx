import clsx from "clsx";
import { Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { useMeta, useUseCases, type Domain, type Stage, type UseCase } from "../../api";
import { Card, DomainTag, FilterPills, Select } from "../../components/ui";

export function useStageList(stage: Stage) {
  const [status, setStatus] = useState<"open" | "archived">("open");
  const [q, setQ] = useState("");
  const [domain, setDomain] = useState<Domain | "">("");
  const { data: meta } = useMeta();
  const query = useUseCases(stage, status);
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (query.data ?? []).filter(
      (u) =>
        (!domain || u.domain === domain) &&
        (!needle ||
          [u.title, u.description, u.entity, u.submitter.name].some((s) => s.toLowerCase().includes(needle))),
    );
  }, [query.data, q, domain]);
  return {
    stage,
    status,
    setStatus,
    q,
    setQ,
    domain,
    setDomain,
    items,
    all: query.data ?? [],
    loading: query.isPending,
    filtered: !!q.trim() || !!domain,
    counts: meta?.counts[stage] ?? { open: 0, archived: 0 },
    domains: meta?.domains ?? [],
  };
}

export type StageList = ReturnType<typeof useStageList>;

export function Toolbar({ list, children }: { list: StageList; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <FilterPills
        value={list.status}
        onChange={list.setStatus}
        options={[
          { value: "open", label: `Open (${list.counts.open})` },
          { value: "archived", label: `Archived (${list.counts.archived})` },
        ]}
      />
      <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto sm:flex-1">
        {children}
        <label className="relative block min-w-0 flex-1 sm:w-64 sm:flex-none">
          <span className="sr-only">Search use-cases</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            type="search"
            value={list.q}
            onChange={(e) => list.setQ(e.target.value)}
            placeholder="Search"
            className="h-10 w-full rounded-full border border-line-strong bg-white pl-10 pr-4 text-sm placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15"
          />
        </label>
        <Select
          aria-label="Filter by domain"
          value={list.domain}
          onChange={(e) => list.setDomain(e.target.value as Domain | "")}
          className="h-10! w-40! rounded-full! sm:w-44!"
        >
          <option value="">All domains</option>
          {list.domains.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </Select>
      </div>
    </div>
  );
}

export function TableCard({
  head,
  children,
  minWidth = 960,
  cols,
}: {
  head: ReactNode;
  children: ReactNode;
  minWidth?: number;
  /** Fixed column widths in px; `null` takes the remaining space. */
  cols?: (number | null)[];
}) {
  return (
    <Card className="overflow-hidden">
      <div className="relative overflow-x-auto">
        <table className={clsx("w-full border-collapse text-left", cols && "table-fixed")} style={{ minWidth }}>
          {cols && (
            <colgroup>
              {cols.map((w, i) => (
                <col key={i} style={w ? { width: w } : undefined} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr className="border-b border-line">{head}</tr>
          </thead>
          <tbody className="divide-y divide-line">{children}</tbody>
        </table>
      </div>
    </Card>
  );
}

export function Th({ children, className, right }: { children?: ReactNode; className?: string; right?: boolean }) {
  return (
    <th scope="col" className={clsx("eyebrow whitespace-nowrap px-6 py-4 font-semibold", right && "text-right", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={clsx("px-6 py-5 align-top", className)}>{children}</td>;
}

/** Row that opens the detail drawer; the title button keeps it keyboard reachable. */
export function Row({ onOpen, children, className }: { onOpen: () => void; children: ReactNode; className?: string }) {
  return (
    <tr onClick={onOpen} className={clsx("cursor-pointer transition-colors hover:bg-brand-softer/70", className)}>
      {children}
    </tr>
  );
}

export function TitleCell({ uc, onOpen, lines = true }: { uc: UseCase; onOpen: () => void; lines?: boolean }) {
  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        className="text-left text-[15px] font-semibold leading-snug text-ink hover:underline"
      >
        {uc.title}
      </button>
      {lines ? (
        <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-2">{uc.description}</p>
      ) : (
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[13px] text-ink-2">
          <span>{uc.entity}</span>
          <span aria-hidden className="text-line-strong">|</span>
          <DomainTag domain={uc.domain} />
        </p>
      )}
    </div>
  );
}

export function ArchivedNote({ uc }: { uc: UseCase }) {
  if (uc.status === "open") return null;
  return (
    <p className="mt-2 text-[13px] leading-snug text-ink-2">
      <span className={clsx("font-semibold", uc.status === "declined" ? "text-bad" : "text-warn")}>
        {uc.status === "declined" ? "Declined" : "On hold"}
      </span>
      {uc.status_reason ? ` — ${uc.status_reason}` : ""}
    </p>
  );
}
