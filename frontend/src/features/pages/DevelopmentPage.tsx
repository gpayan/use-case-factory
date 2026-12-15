import type { UseCase } from "../../api";
import { Meter } from "../../components/charts";
import { AvatarStack, Button, Card, DomainTag, EmptyState, PageHeader, Person, Pill, Skeleton } from "../../components/ui";
import { daysFromToday, monthLabel, relativeDay } from "../../lib/format";
import { AdvanceButton, RowMenu, useSession } from "../use-case/shared";
import { MilestoneList } from "../use-case/UseCaseDrawer";
import { ArchivedNote, Toolbar, useStageList } from "./common";

function Health({ uc }: { uc: UseCase }) {
  const open = uc.milestones.filter((m) => !m.done_at);
  const late = open.filter((m) => daysFromToday(m.due_date) < 0);
  if (late.length > 0) return <Pill tone="bad">{late.length === 1 ? "1 milestone late" : `${late.length} milestones late`}</Pill>;
  if (open.length > 0) return <Pill tone="good">On track · next {relativeDay(open[0].due_date)}</Pill>;
  if (uc.milestones.length > 0) return <Pill tone="good">All milestones done</Pill>;
  return <Pill>No milestones yet</Pill>;
}

function ProjectCard({ uc }: { uc: UseCase }) {
  const { openUseCase, isAdmin } = useSession();
  const done = uc.milestones.filter((m) => m.done_at).length;
  const total = uc.milestones.length;
  return (
    <Card className="flex flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-ink-2">
          <DomainTag domain={uc.domain} />
          <span aria-hidden className="text-line-strong">|</span>
          <span className="truncate">{uc.entity}</span>
        </p>
        <div className="-mr-2 -mt-2">{isAdmin && <RowMenu uc={uc} />}</div>
      </div>
      <button type="button" onClick={() => openUseCase(uc.id)} className="mt-1.5 text-left text-lg font-semibold leading-snug text-ink hover:underline">
        {uc.title}
      </button>
      <ArchivedNote uc={uc} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Health uc={uc} />
        {uc.target_month && <Pill>Due {monthLabel(uc.target_month)}</Pill>}
      </div>

      <div className="mt-5 border-t border-line pt-5">
        <div className="mb-3 flex items-center justify-between gap-4">
          <p className="eyebrow">Milestones</p>
          {total > 0 && (
            <div className="flex items-center gap-2.5">
              <Meter value={done / total} className="w-20" />
              <span className="tnum text-[13px] text-ink-2">
                {done} of {total}
              </span>
            </div>
          )}
        </div>
        <MilestoneList uc={uc} editable={false} />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5">
        <div>
          <dt className="eyebrow mb-2">Lead</dt>
          <dd>{uc.lead ? <Person name={uc.lead} size="sm" /> : <span className="text-sm text-ink-3">Not assigned</span>}</dd>
        </div>
        <div>
          <dt className="eyebrow mb-2">{uc.dev_status === "in_testing" ? "Testing now" : "Testers"}</dt>
          <dd>
            {uc.testers.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <AvatarStack names={uc.testers} />
                <span className="text-[13px] text-ink-2">{uc.testers.length <= 2 ? uc.testers.join(" and ") : `${uc.testers[0]} and ${uc.testers.length - 1} others`}</span>
              </div>
            ) : (
              <span className="text-sm text-ink-3">Chosen when testing starts</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-3 pt-6">
        <Button variant="link" onClick={() => openUseCase(uc.id)}>
          {isAdmin ? "Open and edit" : "See details"}
        </Button>
        <AdvanceButton uc={uc} />
      </div>
    </Card>
  );
}

function Group({ title, hint, items }: { title: string; hint: string; items: UseCase[] }) {
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-base font-semibold text-ink">
          {title} <span className="font-normal text-ink-3">{items.length}</span>
        </h2>
        <p className="text-[13px] text-ink-2">{hint}</p>
      </div>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center text-sm text-ink-2">Nothing here right now.</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {items.map((uc) => (
            <ProjectCard key={uc.id} uc={uc} />
          ))}
        </div>
      )}
    </section>
  );
}

export function DevelopmentPage() {
  const list = useStageList("development");
  const byDue = (a: UseCase, b: UseCase) => (a.target_month ?? "9999").localeCompare(b.target_month ?? "9999");
  const testing = list.items.filter((u) => u.dev_status === "in_testing").sort(byDue);
  const building = list.items.filter((u) => u.dev_status !== "in_testing").sort(byDue);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Development"
        description={
          <>
            Step 4 · What the AI Software team is building right now, with the next milestones and their dates. A project is
            tested by its future users before it is deployed.
          </>
        }
      />
      <Toolbar list={list} />
      {list.loading ? (
        <Card>
          <Skeleton />
        </Card>
      ) : list.items.length === 0 ? (
        <Card>
          <EmptyState title={list.filtered ? "No project matches these filters" : list.status === "archived" ? "Nothing archived" : "Nothing in development"}>
            {list.filtered ? "Try another search or domain." : "Projects started from the prioritized backlog will show here."}
          </EmptyState>
        </Card>
      ) : list.status === "archived" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {list.items.map((uc) => (
            <ProjectCard key={uc.id} uc={uc} />
          ))}
        </div>
      ) : (
        <div className="space-y-10 pt-2">
          <Group title="In testing" hint="Being tried by future users before deployment." items={testing} />
          <Group title="In development" hint="Being built by the AI Software team." items={building} />
        </div>
      )}
    </div>
  );
}
