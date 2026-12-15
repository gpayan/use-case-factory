import clsx from "clsx";
import { Check, Copy, ExternalLink, FileText, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import {
  useAddMilestone,
  useDeleteMilestone,
  useMeta,
  useProjectMetrics,
  useRotateKey,
  useSetMonth,
  useUpdateMilestone,
  useUpdateUseCase,
  useUseCase,
  type MetricMonth,
  type StageEvent,
  type UseCase,
  type UseCasePatch,
} from "../../api";
import {
  AvatarStack,
  Button,
  DomainTag,
  Drawer,
  Field,
  IconButton,
  Input,
  Menu,
  Modal,
  NumberInput,
  Person,
  Pill,
  RoiGrid,
  Segmented,
  Select,
  Textarea,
  useToast,
} from "../../components/ui";
import {
  currentMonth,
  dateLabel,
  daysFromToday,
  euro,
  euroExact,
  hours,
  int,
  isGoogleDoc,
  monthLabel,
  shiftMonth,
} from "../../lib/format";
import {
  AdvanceButton,
  PeopleInput,
  STAGES,
  StatusPill,
  errorMessage,
  stageIndex,
  stageLabel,
  useSecondaryActions,
  useSession,
} from "./shared";
import { UseCaseForm } from "./UseCaseForm";

// --- Autosave ---------------------------------------------------------------------

type SaveState = "idle" | "saving" | "saved";

function useAutosave(uc: UseCase) {
  const update = useUpdateUseCase();
  const toast = useToast();
  const [state, setState] = useState<SaveState>("idle");
  const save = (patch: UseCasePatch) => {
    setState("saving");
    update.mutate(
      { id: uc.id, ...patch },
      {
        onSuccess: () => setState("saved"),
        onError: (e) => {
          setState("idle");
          toast(errorMessage(e), "bad");
        },
      },
    );
  };
  return { save, state };
}

/** Text field that saves when you leave it. */
function TextCommit({
  value,
  onCommit,
  multiline,
  ...rest
}: {
  value: string | null;
  onCommit: (v: string | null) => void;
  multiline?: boolean;
  placeholder?: string;
  type?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const commit = () => {
    const next = draft.trim() || null;
    if (next !== (value ?? null)) onCommit(next);
  };
  if (multiline)
    return <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} rows={3} {...rest} />;
  return (
    <Input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      {...rest}
    />
  );
}

function NumberCommit({
  value,
  onCommit,
  ...rest
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  suffix?: string;
  prefix?: string;
  step?: string;
}) {
  const [draft, setDraft] = useState<number | null>(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <NumberInput
      value={draft}
      onChange={setDraft}
      onBlur={() => draft !== value && onCommit(draft)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      {...rest}
    />
  );
}

// --- Small layout helpers -----------------------------------------------------------

function Section({
  title,
  step,
  current,
  action,
  children,
}: {
  title: string;
  step?: number;
  current?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-line px-6 py-7 sm:px-8">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h3 className="flex items-center gap-2.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-navy">
          {step != null && (
            <span
              className={clsx(
                "tnum flex size-5 items-center justify-center rounded-full text-[11px] tracking-normal",
                current ? "bg-brand text-white" : "bg-brand-soft text-navy",
              )}
            >
              {step}
            </span>
          )}
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Read-only label/value pair. */
function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-ink">{children}</dd>
    </div>
  );
}

const none = <span className="font-normal text-ink-3">Not set</span>;

// --- Stepper --------------------------------------------------------------------------

function Stepper({ uc }: { uc: UseCase }) {
  const current = stageIndex(uc.stage);
  return (
    <ol className="flex items-start" aria-label="Progress">
      {STAGES.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-center" aria-current={active ? "step" : undefined}>
            {i > 0 && (
              <span
                className={clsx("absolute right-1/2 top-3 h-0.5 w-full -translate-y-1/2", i <= current ? "bg-brand" : "bg-line")}
                aria-hidden
              />
            )}
            <span
              className={clsx(
                "tnum relative z-10 flex size-6 items-center justify-center rounded-full text-[11px] font-semibold",
                done && "bg-brand text-white",
                active && "bg-white text-navy ring-2 ring-brand",
                !done && !active && "bg-white text-ink-3 ring-1 ring-line-strong",
              )}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
            <span
              className={clsx(
                "mt-2 text-center text-xs",
                active ? "font-semibold text-navy" : done ? "font-medium text-ink" : "text-ink-3",
              )}
            >
              {s.step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// --- Sections -----------------------------------------------------------------------

function RequestSection({ uc, current }: { uc: UseCase; current: boolean }) {
  const { user, isAdmin } = useSession();
  const [editing, setEditing] = useState(false);
  const canEdit = isAdmin || (uc.submitter.id === user.id && uc.stage === "identified" && uc.status === "open");
  return (
    <Section
      title="The request"
      step={1}
      current={current}
      action={
        canEdit && (
          <Button variant="link" icon={<Pencil className="size-3.5" aria-hidden />} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )
      }
    >
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{uc.description}</p>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
        <Fact label="Requested by">
          <Person name={uc.submitter.name} sub={uc.entity} size="sm" />
        </Fact>
        <Fact label="Time spent today">
          {uc.hours_per_month != null ? (
            <>
              {hours(uc.hours_per_month)} / month
              <span className="mt-0.5 block text-[13px] font-normal text-ink-2">
                {int(uc.minutes_per_occurrence)} min × {int(uc.occurrences_per_month)} a month
              </span>
            </>
          ) : (
            <span className="font-normal text-ink-3">Not estimated</span>
          )}
        </Fact>
        <Fact label="Submitted">{dateLabel(uc.created_at)}</Fact>
      </dl>
      <div className="mt-6 rounded-xl bg-wash px-5 py-4">
        <p className="mb-3 text-[13px] text-ink-2">Where the return is expected</p>
        <RoiGrid uc={uc} wide />
      </div>
      {editing && <UseCaseForm existing={uc} onClose={() => setEditing(false)} />}
    </Section>
  );
}

function QualificationSection({ uc, current, save }: { uc: UseCase; current: boolean; save: (p: UseCasePatch) => void }) {
  const { isAdmin } = useSession();
  const { data: meta } = useMeta();
  const timeValue = uc.expected_hours_month && meta ? Math.round(uc.expected_hours_month * meta.hourly_cost) : null;

  if (!isAdmin) {
    return (
      <Section title="Qualification" step={2} current={current}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
          <Fact label="Current process (SOP)" className="col-span-2 sm:col-span-3">
            {uc.sop_url ? <DocLink url={uc.sop_url} /> : <span className="font-normal text-ink-3">Not written yet</span>}
          </Fact>
          <Fact label="People involved" className="col-span-2 sm:col-span-3">
            <AvatarStack names={uc.contacts} max={8} />
          </Fact>
          <Fact label="Hours saved">{uc.expected_hours_month != null ? `${hours(uc.expected_hours_month)} / month` : none}</Fact>
          <Fact label="Costs saved">{uc.expected_savings_month != null ? `${euro(uc.expected_savings_month)} / month` : none}</Fact>
          <Fact label="Revenue generated">{uc.expected_revenue_month != null ? `${euro(uc.expected_revenue_month)} / month` : none}</Fact>
          <Fact label="Quality indicator" className="col-span-2 sm:col-span-3">{uc.quality_indicator ?? none}</Fact>
          {uc.qualification_notes && (
            <Fact label="Notes" className="col-span-2 sm:col-span-3">
              <span className="whitespace-pre-line font-normal leading-relaxed">{uc.qualification_notes}</span>
            </Fact>
          )}
        </dl>
      </Section>
    );
  }

  return (
    <Section title="Qualification" step={2} current={current}>
      <div className="space-y-5">
        <Field
          label="Current process (SOP)"
          hint={
            uc.sop_url ? (
              <DocLink url={uc.sop_url} />
            ) : (
              "Paste the link to the Google Doc that describes how the work is done today."
            )
          }
        >
          <TextCommit
            value={uc.sop_url}
            onCommit={(v) => save({ sop_url: v })}
            type="url"
            placeholder="https://docs.google.com/document/d/…"
          />
        </Field>
        <Field label="People involved" hint="Who we work with to write the SOP and check the numbers.">
          <PeopleInput value={uc.contacts} onChange={(v) => save({ contacts: v })} />
        </Field>

        <div>
          <p className="text-sm font-semibold text-ink">Expected return, per month</p>
          <p className="mt-0.5 text-[13px] text-ink-2">Fill in what applies. These become the targets on the Deployed dashboard.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <Field label="Hours saved" hint="Speed">
              <NumberCommit value={uc.expected_hours_month} onCommit={(v) => save({ expected_hours_month: v })} suffix="h" />
            </Field>
            <Field
              label="Costs saved"
              hint={
                timeValue && timeValue !== uc.expected_savings_month ? (
                  <button
                    type="button"
                    className="text-left underline decoration-line-strong underline-offset-2 hover:decoration-ink"
                    onClick={() => save({ expected_savings_month: timeValue })}
                  >
                    Use the value of the time saved: {euro(timeValue)}
                  </button>
                ) : (
                  "Bottom-line"
                )
              }
            >
              <NumberCommit value={uc.expected_savings_month} onCommit={(v) => save({ expected_savings_month: v })} prefix="€" />
            </Field>
            <Field label="Revenue generated" hint="Top-line">
              <NumberCommit value={uc.expected_revenue_month} onCommit={(v) => save({ expected_revenue_month: v })} prefix="€" />
            </Field>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Time saved per run" hint="Turns each run of the tool into hours saved once it is live.">
            <NumberCommit value={uc.minutes_saved_per_run} onCommit={(v) => save({ minutes_saved_per_run: v })} suffix="min" />
          </Field>
          <Field label="Quality indicator" hint="How we will tell the output got better." className="sm:col-span-2">
            <TextCommit
              value={uc.quality_indicator}
              onCommit={(v) => save({ quality_indicator: v })}
              placeholder="e.g. Share of plans accepted without rework"
            />
          </Field>
        </div>
        <Field label="Notes" optional>
          <TextCommit value={uc.qualification_notes} onCommit={(v) => save({ qualification_notes: v })} multiline />
        </Field>
      </div>
    </Section>
  );
}

export function DocLink({ url, compact }: { url: string; compact?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
    >
      <FileText className="size-4 text-brand" aria-hidden />
      {compact ? "Open SOP" : isGoogleDoc(url) ? "Open the SOP in Google Docs" : "Open the SOP"}
      <ExternalLink className="size-3.5 text-ink-3" aria-hidden />
    </a>
  );
}

export function targetMonthOptions(selected: string | null): string[] {
  const start = currentMonth();
  const months = Array.from({ length: 18 }, (_, i) => shiftMonth(start, i));
  if (selected && !months.includes(selected)) months.unshift(selected);
  return months;
}

const PRIORITIES = [
  { value: "P1" as const, label: "P1" },
  { value: "P2" as const, label: "P2" },
  { value: "P3" as const, label: "P3" },
];
const EFFORTS = [
  { value: "S" as const, label: "S" },
  { value: "M" as const, label: "M" },
  { value: "L" as const, label: "L" },
  { value: "XL" as const, label: "XL" },
];

export function PriorityPill({ priority }: { priority: UseCase["priority"] }) {
  if (!priority) return <span className="text-sm text-ink-3">—</span>;
  return <Pill tone={priority === "P1" ? "brand" : "neutral"}>{priority}</Pill>;
}

function PrioritizationSection({ uc, current, save }: { uc: UseCase; current: boolean; save: (p: UseCasePatch) => void }) {
  const { isAdmin } = useSession();
  if (!isAdmin) {
    return (
      <Section title="Prioritization" step={3} current={current}>
        <dl className="grid grid-cols-3 gap-x-6">
          <Fact label="Priority">{uc.priority ? <PriorityPill priority={uc.priority} /> : none}</Fact>
          <Fact label="Target delivery">{uc.target_month ? monthLabel(uc.target_month) : none}</Fact>
          <Fact label="Effort">{uc.effort ?? none}</Fact>
        </dl>
      </Section>
    );
  }
  return (
    <Section title="Prioritization" step={3} current={current}>
      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-ink">Priority</span>
          <Segmented label="Priority" options={PRIORITIES} value={uc.priority} onChange={(v) => save({ priority: v })} />
        </div>
        <Field label="Target delivery">
          <Select value={uc.target_month ?? ""} onChange={(e) => save({ target_month: e.target.value || null })}>
            <option value="">Not set</option>
            {targetMonthOptions(uc.target_month).map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </Select>
        </Field>
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-ink">Effort</span>
          <Segmented label="Effort" options={EFFORTS} value={uc.effort} onChange={(v) => save({ effort: v })} />
        </div>
      </div>
    </Section>
  );
}

export function MilestoneList({ uc, editable }: { uc: UseCase; editable: boolean }) {
  const add = useAddMilestone();
  const update = useUpdateMilestone();
  const remove = useDeleteMilestone();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const onError = (e: unknown) => toast(errorMessage(e), "bad");
  const next = uc.milestones.find((m) => !m.done_at);

  return (
    <div>
      {uc.milestones.length === 0 && !editable && <p className="text-sm text-ink-3">No milestones yet.</p>}
      <ul className="space-y-1">
        {uc.milestones.map((m) => {
          const late = !m.done_at && daysFromToday(m.due_date) < 0;
          return (
            <li key={m.id} className="group flex items-center gap-3 rounded-lg py-1.5">
              <button
                type="button"
                role="checkbox"
                aria-checked={!!m.done_at}
                aria-label={`${m.title} done`}
                disabled={!editable}
                onClick={() => update.mutate({ id: m.id, done: !m.done_at }, { onError })}
                className={clsx(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                  m.done_at ? "border-brand bg-brand text-white" : late ? "border-bad bg-white" : "border-line-strong bg-white",
                  editable && !m.done_at && "hover:border-brand",
                  !editable && "cursor-default!",
                )}
              >
                {m.done_at && <Check className="size-3" strokeWidth={3.5} aria-hidden />}
              </button>
              <span className={clsx("min-w-0 flex-1 text-sm", m.done_at ? "text-ink-2" : "font-medium text-ink")}>
                {m.title}
                {m === next && !late && <span className="ml-2 text-xs font-semibold uppercase tracking-wide text-brand">Next</span>}
              </span>
              <span className={clsx("tnum whitespace-nowrap text-[13px]", late ? "font-semibold text-bad" : "text-ink-2")}>
                {late ? `${-daysFromToday(m.due_date)} days late · ` : ""}
                {dateLabel(m.due_date, false)}
              </span>
              {editable && (
                <IconButton
                  label={`Delete milestone ${m.title}`}
                  className="size-7! opacity-0 focus:opacity-100 group-hover:opacity-100"
                  onClick={() => remove.mutate(m.id, { onError })}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              )}
            </li>
          );
        })}
      </ul>
      {editable && (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !due) return;
            add.mutate(
              { id: uc.id, title: title.trim(), due_date: due },
              {
                onError,
                onSuccess: () => {
                  setTitle("");
                  setDue("");
                },
              },
            );
          }}
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New milestone"
            aria-label="Milestone name"
            className="h-10! min-w-40 flex-1"
          />
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" className="h-10! w-40!" />
          <Button size="sm" className="h-10!" type="submit" disabled={!title.trim() || !due} loading={add.isPending} icon={<Plus className="size-4" aria-hidden />}>
            Add
          </Button>
        </form>
      )}
    </div>
  );
}

const DEV_STATUS = [
  { value: "in_development" as const, label: "In development" },
  { value: "in_testing" as const, label: "In testing" },
];

function DevelopmentSection({ uc, current, save }: { uc: UseCase; current: boolean; save: (p: UseCasePatch) => void }) {
  const { isAdmin } = useSession();
  const toast = useToast();
  const editable = isAdmin;
  return (
    <Section title="Development" step={4} current={current}>
      <div className="space-y-6">
        {editable ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-sm font-semibold text-ink">Status</span>
              <Segmented
                label="Status"
                options={DEV_STATUS}
                value={uc.dev_status}
                disabled={uc.stage === "deployed"}
                onChange={(v) => {
                  if (v === "in_testing" && uc.testers.length === 0) {
                    toast("Add at least one tester first", "bad");
                    return;
                  }
                  save({ dev_status: v });
                }}
              />
            </div>
            <Field label="Lead">
              <TextCommit value={uc.lead} onCommit={(v) => save({ lead: v })} placeholder="Who builds it" />
            </Field>
            <Field label="Testers" hint="Needed before the project can go to testing." className="sm:col-span-2">
              <PeopleInput value={uc.testers} onChange={(v) => save({ testers: v })} placeholder="Add a tester" />
            </Field>
          </div>
        ) : (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            <Fact label="Status">
              {uc.stage === "deployed" ? "Delivered" : uc.dev_status === "in_testing" ? "In testing" : "In development"}
            </Fact>
            <Fact label="Lead">{uc.lead ? <Person name={uc.lead} size="sm" /> : none}</Fact>
            <Fact label="Testers">
              <AvatarStack names={uc.testers} max={6} />
            </Fact>
          </dl>
        )}
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Milestones</p>
          <MilestoneList uc={uc} editable={editable} />
        </div>
      </div>
    </Section>
  );
}

// --- Deployed -------------------------------------------------------------------------

function MonthEditor({ uc, row, onClose }: { uc: UseCase; row: MetricMonth; onClose: () => void }) {
  const setMonth = useSetMonth();
  const toast = useToast();
  const [d, setD] = useState({
    unique_users: row.manual.unique_users ?? null,
    runs: row.manual.runs ?? null,
    token_cost: row.manual.token_cost ?? null,
    revenue: row.manual.revenue ?? null,
    other_savings: row.manual.other_savings ?? null,
    quality_value: row.manual.quality_value ?? "",
    note: row.manual.note ?? "",
  });
  const reported = (v: number | undefined, fmt: (n: number) => string) =>
    v != null ? `Reported by the tool: ${fmt(v)}. Leave empty to keep it.` : "Nothing reported by the tool this month.";
  return (
    <Modal
      title={`Figures for ${monthLabel(row.month)}`}
      description="Correct what the tool reported, and add what it cannot know."
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={setMonth.isPending}
            onClick={() =>
              setMonth.mutate(
                { id: uc.id, month: row.month, ...d, quality_value: d.quality_value || undefined, note: d.note || undefined } as never,
                {
                  onSuccess: () => {
                    toast(`Figures for ${monthLabel(row.month)} saved`);
                    onClose();
                  },
                  onError: (e) => toast(errorMessage(e), "bad"),
                },
              )
            }
          >
            Save figures
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="eyebrow mb-3">Usage</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Unique users" hint={reported(row.reported.unique_users, int)}>
              <NumberInput value={d.unique_users} onChange={(v) => setD({ ...d, unique_users: v })} data-autofocus />
            </Field>
            <Field label="Runs" hint={reported(row.reported.runs, int)}>
              <NumberInput value={d.runs} onChange={(v) => setD({ ...d, runs: v })} />
            </Field>
            <Field label="Token cost" hint={reported(row.reported.token_cost, euroExact)}>
              <NumberInput value={d.token_cost} onChange={(v) => setD({ ...d, token_cost: v })} prefix="€" step="0.01" />
            </Field>
          </div>
        </div>
        <div>
          <p className="eyebrow mb-3">Gains</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Revenue generated" hint="Top-line. Revenue this project helped bring in.">
              <NumberInput value={d.revenue} onChange={(v) => setD({ ...d, revenue: v })} prefix="€" />
            </Field>
            <Field label="Other savings" hint="Bottom-line, on top of time saved (freelancers, licences…).">
              <NumberInput value={d.other_savings} onChange={(v) => setD({ ...d, other_savings: v })} prefix="€" />
            </Field>
            <Field label={uc.quality_indicator ?? "Quality indicator"} hint="Quality. This month's value." className="sm:col-span-2">
              <Input value={d.quality_value} onChange={(e) => setD({ ...d, quality_value: e.target.value })} placeholder="e.g. 4.2%" />
            </Field>
            <Field label="Note" optional className="sm:col-span-2">
              <Textarea value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} rows={2} />
            </Field>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ApiKeyBlock({ uc }: { uc: UseCase }) {
  const rotate = useRotateKey();
  const toast = useToast();
  const [key, setKey] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const create = () =>
    rotate.mutate(uc.id, {
      onSuccess: (r) => {
        setKey(r.api_key);
        setConfirm(false);
      },
      onError: (e) => toast(errorMessage(e), "bad"),
    });
  const snippet = `curl -X POST ${window.location.origin}/api/ingest/events \\
  -H "X-API-Key: ${key ?? "<your key>"}" \\
  -H "Content-Type: application/json" \\
  -d '{"user": "jane.doe@webedia-group.com", "runs": 1, "token_cost": 0.12}'`;

  return (
    <div className="rounded-xl border border-line p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">Automatic usage tracking</p>
          <p className="mt-0.5 text-[13px] text-ink-2">
            {uc.api_key_hint
              ? <>Key <code className="rounded bg-wash px-1.5 py-0.5 font-mono text-xs text-ink">{uc.api_key_hint}…</code> is active. The tool reports each run with it.</>
              : "Let the tool report its own runs, users and token cost."}
          </p>
        </div>
        <Button size="sm" loading={rotate.isPending && !confirm} onClick={() => (uc.api_key_hint ? setConfirm(true) : create())}>
          {uc.api_key_hint ? "Replace key" : "Create API key"}
        </Button>
      </div>
      {key && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg bg-warn-soft px-4 py-3 text-[13px] text-[#8a5200]">
            Copy this key now — it is only shown once.
          </div>
          <CopyBox text={key} label="API key" />
          <CopyBox text={snippet} label="Example call" multiline />
          <p className="text-[13px] leading-relaxed text-ink-2">
            Send one event per run (or batches with <code className="font-mono text-xs">{`{"events": [...]}`}</code>). The user is only
            used to count unique users and is stored hashed.
          </p>
        </div>
      )}
      {confirm && (
        <Modal
          title="Replace the API key?"
          description="The current key stops working immediately. The tool must be updated with the new one to keep reporting."
          onClose={() => setConfirm(false)}
          width="max-w-lg"
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Cancel
              </Button>
              <Button variant="primary" loading={rotate.isPending} onClick={create}>
                Replace key
              </Button>
            </>
          }
        >
          {null}
        </Modal>
      )}
    </div>
  );
}

function CopyBox({ text, label, multiline }: { text: string; label: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative rounded-lg bg-ink text-white">
      <pre className={clsx("overflow-x-auto px-4 py-3 pr-12 font-mono text-xs leading-relaxed", !multiline && "whitespace-nowrap")}>
        {text}
      </pre>
      <button
        type="button"
        aria-label={`Copy ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white"
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}

function DeployedSection({ uc, save }: { uc: UseCase; save: (p: UseCasePatch) => void }) {
  const { isAdmin } = useSession();
  const { data } = useProjectMetrics(uc.id, true);
  const [editing, setEditing] = useState<MetricMonth | null>(null);
  const months = data?.months ?? [];
  const total = months.reduce(
    (a, m) => ({ runs: a.runs + m.runs, cost: a.cost + m.token_cost, gains: a.gains + m.gains, hours: a.hours + m.hours_saved }),
    { runs: 0, cost: 0, gains: 0, hours: 0 },
  );

  return (
    <Section title="Deployed" step={5} current>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Gains", euro(total.gains)],
          ["Hours saved", hours(total.hours)],
          ["Runs", int(total.runs)],
          ["Token cost", euroExact(total.cost)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-wash px-4 py-3">
            <dt className="text-[13px] text-ink-2">{label}</dt>
            <dd className="mt-0.5 text-xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-ink-2">
        Since deployment on {dateLabel(uc.deployed_at)}
        {uc.minutes_saved_per_run ? ` · ${int(uc.minutes_saved_per_run)} min saved per run` : " · set “time saved per run” in Qualification to count hours saved"}
        {data ? ` · ${euro(data.hourly_cost)} per hour` : ""}
      </p>

      <div className="mt-6">
        <p className="mb-2 text-sm font-semibold text-ink">Month by month</p>
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line bg-wash text-left">
                {["Month", "Users", "Runs", "Token cost", "Revenue", "Savings", uc.quality_indicator ? "Quality" : null, ""].filter((h) => h !== null).map((h, i) => (
                  <th key={i} className={clsx("eyebrow px-4 py-2.5", i > 0 && i < 6 && h !== "Quality" && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {months.map((m) => (
                <tr key={m.month}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium">{monthLabel(m.month)}</td>
                  <td className="tnum px-4 py-2.5 text-right">{int(m.unique_users)}</td>
                  <td className="tnum px-4 py-2.5 text-right">{int(m.runs)}</td>
                  <td className="tnum px-4 py-2.5 text-right">{euroExact(m.token_cost)}</td>
                  <td className="tnum px-4 py-2.5 text-right">{m.revenue ? euro(m.revenue) : "—"}</td>
                  <td className="tnum px-4 py-2.5 text-right">{euro(m.savings)}</td>
                  {uc.quality_indicator && <td className="px-4 py-2.5">{m.quality_value ?? "—"}</td>}
                  <td className="w-10 px-2 py-1 text-right">
                    {isAdmin && (
                      <IconButton label={`Edit ${monthLabel(m.month)}`} className="size-8!" onClick={() => setEditing(m)}>
                        <Pencil className="size-4" />
                      </IconButton>
                    )}
                  </td>
                </tr>
              ))}
              {months.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-ink-3">
                    {data ? "No figures yet." : "Loading…"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin ? (
        <div className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Link to the tool" optional>
              <TextCommit value={uc.tool_url} onCommit={(v) => save({ tool_url: v })} type="url" placeholder="https://…" />
            </Field>
            <Field label="Deployed on">
              <Input type="date" value={uc.deployed_at ?? ""} onChange={(e) => e.target.value && save({ deployed_at: e.target.value })} />
            </Field>
          </div>
          <ApiKeyBlock uc={uc} />
        </div>
      ) : (
        uc.tool_url && (
          <a href={uc.tool_url} target="_blank" rel="noreferrer noopener" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            Open the tool <ExternalLink className="size-3.5 text-ink-3" aria-hidden />
          </a>
        )
      )}
      {editing && <MonthEditor uc={uc} row={editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

// --- Activity ---------------------------------------------------------------------------

function describeEvent(e: StageEvent): string {
  switch (e.kind) {
    case "created":
      return "submitted the use-case";
    case "moved":
      return e.from_stage && e.to_stage && stageIndex(e.to_stage) < stageIndex(e.from_stage)
        ? `moved it back to ${stageLabel(e.to_stage)}`
        : `moved it to ${stageLabel(e.to_stage!)}`;
    case "declined":
      return "declined it";
    case "on_hold":
      return "put it on hold";
    case "reopened":
      return "reopened it";
  }
}

function Activity({ events }: { events: StageEvent[] }) {
  return (
    <Section title="Activity">
      <ol className="space-y-4">
        {events.map((e, i) => (
          <li key={e.id} className="relative flex gap-3 pl-0.5">
            {i < events.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-line" aria-hidden />}
            <span className={clsx("relative mt-1.5 size-2 shrink-0 rounded-full", i === 0 ? "bg-brand" : "bg-line-strong")} aria-hidden />
            <div className="min-w-0 text-sm">
              <p className="text-ink">
                <span className="font-semibold">{e.actor?.name ?? "Someone"}</span> {describeEvent(e)}
                <span className="text-ink-3"> · {dateLabel(e.created_at)}</span>
              </p>
              {e.note && <p className="mt-0.5 text-ink-2">“{e.note}”</p>}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

// --- Drawer -----------------------------------------------------------------------------

export function UseCaseDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: uc, isError } = useUseCase(id);
  return (
    <Drawer label={uc ? uc.title : "Use-case"} onClose={onClose}>
      {uc ? (
        <DrawerContent uc={uc} onClose={onClose} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-ink-2">
          {isError ? (
            <>
              <p className="text-sm">This use-case does not exist anymore.</p>
              <Button onClick={onClose}>Close</Button>
            </>
          ) : (
            <Loader2 className="size-6 animate-spin" aria-label="Loading" />
          )}
        </div>
      )}
    </Drawer>
  );
}

function DrawerContent({ uc, onClose }: { uc: UseCase; onClose: () => void }) {
  const { isAdmin } = useSession();
  const { save, state } = useAutosave(uc);
  const { items, dialogs } = useSecondaryActions(uc, onClose);
  const at = stageIndex(uc.stage);
  const canAdvance = isAdmin && uc.status === "open" && uc.next_stage;
  const waitingForTesting = uc.stage === "development" && uc.dev_status !== "in_testing";
  const blockers = waitingForTesting ? [] : uc.blockers;

  const sections = [
    <RequestSection key="r" uc={uc} current={at === 0} />,
    at >= 1 && <QualificationSection key="q" uc={uc} current={at === 1} save={save} />,
    at >= 2 && <PrioritizationSection key="p" uc={uc} current={at === 2} save={save} />,
    at >= 3 && <DevelopmentSection key="d" uc={uc} current={at === 3} save={save} />,
    at >= 4 && <DeployedSection key="l" uc={uc} save={save} />,
  ]
    .filter(Boolean)
    .reverse();

  return (
    <>
      <header className="px-6 pb-6 pt-5 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
            <DomainTag domain={uc.domain} />
            <span aria-hidden className="text-line-strong">|</span>
            <span className="truncate">{uc.entity}</span>
            <StatusPill uc={uc} />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {isAdmin && (
              <span className="mr-2 text-[13px] text-ink-3" aria-live="polite">
                {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}
              </span>
            )}
            <Menu items={items} />
            <IconButton label="Close" onClick={onClose}>
              <X className="size-5" />
            </IconButton>
          </div>
        </div>
        <h2 className="mt-3 text-2xl font-semibold leading-snug text-ink">{uc.title}</h2>
        {uc.status !== "open" && (
          <div className={clsx("mt-4 rounded-xl px-4 py-3 text-sm", uc.status === "declined" ? "bg-bad-soft text-[#8f1f23]" : "bg-warn-soft text-[#8a5200]")}>
            <span className="font-semibold">{uc.status === "declined" ? "Declined" : "On hold"}</span>
            {uc.status_reason ? ` — ${uc.status_reason}` : ""}
          </div>
        )}
        <div className="mt-6">
          <Stepper uc={uc} />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {sections}
        {uc.events && <Activity events={uc.events} />}
      </div>

      {canAdvance && (
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line bg-white px-6 py-4 sm:px-8">
          <div className="min-w-0 flex-1 text-[13px] leading-snug">
            {blockers.length > 0 ? (
              <>
                <p className="font-semibold text-ink">Before the next step</p>
                <p className="text-ink-2">{blockers.join(" · ")}</p>
              </>
            ) : (
              <p className="text-ink-2">
                {waitingForTesting ? "Next: hand it to testers before deployment." : `Ready for ${stageLabel(uc.next_stage!)}.`}
              </p>
            )}
          </div>
          <AdvanceButton uc={uc} size="md" long />
        </footer>
      )}
      {dialogs}
    </>
  );
}
