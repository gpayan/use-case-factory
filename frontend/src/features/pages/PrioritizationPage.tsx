import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { GripVertical } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useReorder, useUpdateUseCase, useUseCases, type UseCase } from "../../api";
import { Card, DomainTag, EmptyState, PageHeader, Pill, Select, Skeleton, useToast } from "../../components/ui";
import { currentMonth, euro, hours, monthLabel, plural, shiftMonth } from "../../lib/format";
import { AdvanceButton, RowMenu, errorMessage, useSession } from "../use-case/shared";
import { PriorityPill, targetMonthOptions } from "../use-case/UseCaseDrawer";
import { ArchivedNote, Toolbar, useStageList } from "./common";

const GRID = "lg:grid lg:grid-cols-[44px_minmax(0,1fr)_132px_168px_64px_132px_218px] lg:items-center lg:gap-x-5";

/** How many projects are due each month: what is planned plus what is already being built. */
function RoadmapLoad({ planned }: { planned: UseCase[] }) {
  const { data: building = [] } = useUseCases("development", "open");
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => shiftMonth(currentMonth(), i)), []);
  const count = (list: UseCase[], month: string) => list.filter((u) => u.target_month === month).length;
  const max = Math.max(1, ...months.map((m) => count(planned, m) + count(building, m)));
  return (
    <Card className="p-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">Delivery load</h2>
        <ul className="flex gap-5 text-[13px] text-ink-2">
          <li className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px] bg-brand" aria-hidden /> In development
          </li>
          <li className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px] bg-brand/25" aria-hidden /> Planned
          </li>
        </ul>
      </div>
      <ol className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-6">
        {months.map((m) => {
          const b = count(building, m);
          const p = count(planned, m);
          return (
            <li key={m}>
              <p className="text-[13px] text-ink-2">{monthLabel(m)}</p>
              <p className="mt-0.5 text-2xl font-semibold text-ink">{b + p}</p>
              <div className="mt-2 flex h-1.5 gap-0.5" role="presentation">
                {b > 0 && <span className="rounded-full bg-brand" style={{ width: `${(b / max) * 100}%` }} />}
                {p > 0 && <span className="rounded-full bg-brand/25" style={{ width: `${(p / max) * 100}%` }} />}
                {b + p === 0 && <span className="w-full rounded-full bg-ink/[0.06]" />}
              </div>
              <p className="mt-1.5 text-xs text-ink-2">{b + p === 0 ? "Free" : `${b} building · ${p} planned`}</p>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function BacklogRow({ uc, position, sortable }: { uc: UseCase; position: number; sortable: boolean }) {
  const { openUseCase, isAdmin } = useSession();
  const update = useUpdateUseCase();
  const toast = useToast();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: uc.id, disabled: !sortable });
  const save = (patch: Partial<UseCase>) => update.mutate({ id: uc.id, ...patch }, { onError: (e) => toast(errorMessage(e), "bad") });
  const money = (uc.expected_savings_month ?? 0) + (uc.expected_revenue_month ?? 0);
  const editable = isAdmin && uc.status === "open";

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={clsx(GRID, "relative flex flex-wrap items-center gap-x-4 gap-y-3 bg-white px-4 py-4", isDragging && "z-10 rounded-xl shadow-pop ring-1 ring-brand/30")}
    >
      <div className="flex items-center">
        {sortable ? (
          <button
            type="button"
            aria-label={`Reorder ${uc.title}, currently rank ${position}`}
            className="flex h-9 w-6 cursor-grab touch-none items-center justify-center rounded-md text-ink-3 hover:bg-ink/5 hover:text-ink active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        ) : (
          <span className="w-6" />
        )}
        <span className="tnum w-5 text-center text-sm font-semibold text-ink-2">{uc.status === "open" ? position : ""}</span>
      </div>

      <div className="min-w-0 basis-[calc(100%-60px)] lg:basis-auto">
        <button type="button" onClick={() => openUseCase(uc.id)} className="block max-w-full text-left text-[15px] font-semibold text-ink hover:underline lg:truncate">
          {uc.title}
        </button>
        <p className="mt-0.5 flex items-center gap-2.5 text-[13px] text-ink-2">
          <span className="truncate">{uc.entity}</span>
          <span aria-hidden className="text-line-strong">|</span>
          <DomainTag domain={uc.domain} />
        </p>
        <ArchivedNote uc={uc} />
      </div>

      <div>
        {editable ? (
          <div role="radiogroup" aria-label="Priority" className="inline-flex rounded-lg bg-ink/[0.06] p-0.5">
            {(["P1", "P2", "P3"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={uc.priority === p}
                onClick={() => save({ priority: p })}
                className={clsx(
                  "h-8 w-10 rounded-md text-[13px] font-medium transition-all",
                  uc.priority === p ? "bg-white font-semibold text-navy shadow-sm" : "text-ink-2 hover:text-ink",
                )}
              >
                {p}
              </button>
            ))}
          </div>
        ) : (
          <PriorityPill priority={uc.priority} />
        )}
      </div>

      <div className="w-40 lg:w-auto">
        {editable ? (
          <Select
            aria-label="Target delivery month"
            value={uc.target_month ?? ""}
            onChange={(e) => save({ target_month: e.target.value || null })}
            className={clsx("h-9! rounded-lg! text-[13px]!", !uc.target_month && "text-ink-3!")}
          >
            <option value="">Set a month</option>
            {targetMonthOptions(uc.target_month).map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </Select>
        ) : (
          <span className="text-sm text-ink">{monthLabel(uc.target_month)}</span>
        )}
      </div>

      <div className="text-sm text-ink">{uc.effort ? <Pill>{uc.effort}</Pill> : <span className="text-ink-3">—</span>}</div>

      <div className="ml-auto text-right lg:ml-0">
        <p className="tnum whitespace-nowrap text-sm font-semibold text-ink">{money ? euro(money) : uc.expected_hours_month ? hours(uc.expected_hours_month) : "—"}</p>
        {money > 0 && uc.expected_hours_month != null && <p className="tnum text-[13px] text-ink-2">{hours(uc.expected_hours_month)} saved</p>}
      </div>

      <div className={clsx("flex items-center justify-end gap-1", isAdmin ? "w-full lg:w-auto" : "hidden lg:flex")}>
        <AdvanceButton uc={uc} />
        {isAdmin && <RowMenu uc={uc} />}
      </div>
    </li>
  );
}

export function PrioritizationPage() {
  const { isAdmin } = useSession();
  const list = useStageList("prioritization");
  const reorder = useReorder();
  const toast = useToast();
  // Local order so a drop feels instant; the server order replaces it on refetch.
  const [order, setOrder] = useState<number[] | null>(null);
  useEffect(() => setOrder(null), [list.all]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const sortable = isAdmin && list.status === "open" && !list.filtered;
  const items = useMemo(() => {
    if (!order) return list.items;
    const byId = new Map(list.items.map((u) => [u.id, u]));
    return order.map((id) => byId.get(id)).filter((u): u is UseCase => !!u);
  }, [order, list.items]);
  const rankOf = (uc: UseCase) => (order ?? list.all.map((u) => u.id)).indexOf(uc.id) + 1;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = items.map((u) => u.id);
    const next = arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id)));
    setOrder(next);
    reorder.mutate(next, {
      onError: (e) => {
        setOrder(null);
        toast(errorMessage(e), "bad");
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prioritization"
        description={
          <>
            Step 3 · The AI Software team is small, so order matters. Qualified use-cases are ranked here, given a priority and
            a target month. The top of the list is what gets built next.
          </>
        }
      />
      {list.status === "open" && <RoadmapLoad planned={list.all} />}
      <Toolbar list={list} />

      {list.loading ? (
        <Card>
          <Skeleton />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState title={list.filtered ? "No use-case matches these filters" : list.status === "archived" ? "Nothing archived" : "The backlog is empty"}>
            {list.filtered ? "Try another search or domain." : "Qualified use-cases will show here, ready to be ranked."}
          </EmptyState>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="relative overflow-x-auto">
            <div className="lg:min-w-[1040px]">
              <div className={clsx(GRID, "hidden border-b border-line px-4 py-4")}>
                <span className="eyebrow pl-7">#</span>
                <span className="eyebrow">Use-case</span>
                <span className="eyebrow">Priority</span>
                <span className="eyebrow">Target delivery</span>
                <span className="eyebrow">Effort</span>
                <span className="eyebrow text-right">Expected / month</span>
                <span />
              </div>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={items.map((u) => u.id)} strategy={verticalListSortingStrategy}>
                  <ol className="divide-y divide-line">
                    {items.map((uc) => (
                      <BacklogRow key={uc.id} uc={uc} position={rankOf(uc)} sortable={sortable} />
                    ))}
                  </ol>
                </SortableContext>
              </DndContext>
            </div>
          </div>
          {isAdmin && list.status === "open" && (
            <p className="border-t border-line bg-wash px-6 py-3 text-[13px] text-ink-2">
              {sortable
                ? `${plural(items.length, "use-case")} ranked. Drag a row by its handle, or focus the handle and use Space and the arrow keys.`
                : "Clear the search and domain filter to change the ranking."}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
