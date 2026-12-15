import { Plus } from "lucide-react";
import { useState } from "react";

import { Button, Card, DomainTag, EmptyState, PageHeader, Person, RoiGrid, Skeleton } from "../../components/ui";
import { dateLabel, hours, int } from "../../lib/format";
import { AdvanceButton, RowMenu, useSession } from "../use-case/shared";
import { UseCaseForm } from "../use-case/UseCaseForm";
import { ArchivedNote, Row, TableCard, Td, Th, TitleCell, Toolbar, useStageList } from "./common";

export function IdeasPage() {
  const { openUseCase, isAdmin } = useSession();
  const list = useStageList("identified");
  const [creating, setCreating] = useState(false);
  const newButton = (
    <Button variant="primary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setCreating(true)}>
      New use-case
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ideas"
        description={
          <>
            Step 1 · Spotted a task where AI could help? Submit it here. The AI Transformation team reviews every idea and
            takes the most promising ones to <strong className="font-semibold text-ink">qualification</strong>.
          </>
        }
        action={newButton}
      />
      <Toolbar list={list} />

      {list.loading ? (
        <TableCard head={<Th>Use-case</Th>}>
          <tr>
            <td>
              <Skeleton />
            </td>
          </tr>
        </TableCard>
      ) : list.items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white">
          {list.filtered ? (
            <EmptyState title="No use-case matches these filters">Try another search or domain.</EmptyState>
          ) : list.status === "archived" ? (
            <EmptyState title="Nothing archived">Declined and on-hold ideas are kept here.</EmptyState>
          ) : (
            <EmptyState title="No ideas waiting" action={newButton}>
              Every idea has been picked up. Be the first to submit the next one.
            </EmptyState>
          )}
        </div>
      ) : (
        <>
          <ul className="space-y-4 lg:hidden">
            {list.items.map((uc) => (
              <li key={uc.id}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-ink-2">
                      <DomainTag domain={uc.domain} />
                      <span aria-hidden className="text-line-strong">|</span>
                      <span>{uc.entity}</span>
                    </p>
                    <div className="-mr-2 -mt-2">{isAdmin && <RowMenu uc={uc} />}</div>
                  </div>
                  <div className="mt-1.5">
                    <TitleCell uc={uc} onOpen={() => openUseCase(uc.id)} />
                    <ArchivedNote uc={uc} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
                    <Person name={uc.submitter.name} sub={dateLabel(uc.created_at)} size="sm" />
                    <p className="text-sm font-semibold text-ink">
                      {uc.hours_per_month != null ? `${hours(uc.hours_per_month)} / month` : <span className="font-normal text-ink-3">Time not estimated</span>}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                    <RoiGrid uc={uc} />
                    <AdvanceButton uc={uc} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
          <TableCard
          minWidth={1160}
          cols={[null, 262, 128, 148, 312, isAdmin ? 172 : 24]}
          head={
            <>
              <Th>Use-case</Th>
              <Th>Requested by</Th>
              <Th>Domain</Th>
              <Th>Time spent today</Th>
              <Th>Expected return</Th>
              <Th />
            </>
          }
        >
          {list.items.map((uc) => (
            <Row key={uc.id} onOpen={() => openUseCase(uc.id)}>
              <Td>
                <TitleCell uc={uc} onOpen={() => openUseCase(uc.id)} />
                <ArchivedNote uc={uc} />
              </Td>
              <Td>
                <Person name={uc.submitter.name} sub={uc.entity} />
                <p className="mt-1 pl-[46px] text-[13px] text-ink-3">{dateLabel(uc.created_at)}</p>
              </Td>
              <Td className="pt-[22px]!">
                <DomainTag domain={uc.domain} />
              </Td>
              <Td>
                {uc.hours_per_month != null ? (
                  <>
                    <p className="whitespace-nowrap text-sm font-semibold text-ink">{hours(uc.hours_per_month)} / month</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] text-ink-2">
                      {int(uc.minutes_per_occurrence)} min × {int(uc.occurrences_per_month)}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-ink-3">Not estimated</p>
                )}
              </Td>
              <Td className="pt-[22px]!">
                <RoiGrid uc={uc} />
              </Td>
              <Td className="px-4! py-4!">
                <div className="flex items-center justify-end gap-1">
                  <AdvanceButton uc={uc} />
                  {isAdmin && <RowMenu uc={uc} />}
                </div>
              </Td>
            </Row>
          ))}
        </TableCard>
          </div>
        </>
      )}
      {creating && <UseCaseForm onClose={() => setCreating(false)} />}
    </div>
  );
}
