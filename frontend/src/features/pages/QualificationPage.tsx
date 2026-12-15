import { Check, Circle } from "lucide-react";

import type { UseCase } from "../../api";
import { AvatarStack, Card, EmptyState, PageHeader, Pill, Skeleton } from "../../components/ui";
import { euro, hours } from "../../lib/format";
import { AdvanceButton, RowMenu, useSession } from "../use-case/shared";
import { DocLink } from "../use-case/UseCaseDrawer";
import { ArchivedNote, Row, TableCard, Td, Th, TitleCell, Toolbar, useStageList } from "./common";

function Checklist({ uc }: { uc: UseCase }) {
  const items = [
    { label: "SOP linked", done: !!uc.sop_url },
    {
      label: "ROI quantified",
      done: !!(uc.expected_hours_month || uc.expected_savings_month || uc.expected_revenue_month),
    },
  ];
  const ready = items.every((i) => i.done);
  if (ready) {
    return (
      <Pill tone="good">
        <Check className="size-3.5" strokeWidth={3} aria-hidden /> Ready to prioritize
      </Pill>
    );
  }
  return (
    <ul className="space-y-1.5">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2 whitespace-nowrap text-sm">
          {i.done ? (
            <Check className="size-4 text-good" strokeWidth={3} aria-label="Done" />
          ) : (
            <Circle className="size-4 text-ink-3" aria-label="To do" />
          )}
          <span className={i.done ? "text-ink-2" : "font-medium text-ink"}>{i.label}</span>
        </li>
      ))}
    </ul>
  );
}

function Expected({ uc }: { uc: UseCase }) {
  const money = (uc.expected_savings_month ?? 0) + (uc.expected_revenue_month ?? 0);
  if (!money && !uc.expected_hours_month) return <span className="text-sm text-ink-3">Not quantified yet</span>;
  return (
    <>
      <p className="whitespace-nowrap text-sm font-semibold text-ink">{money ? `${euro(money)} / month` : `${hours(uc.expected_hours_month)} / month`}</p>
      <p className="mt-0.5 text-[13px] text-ink-2 lg:whitespace-nowrap">
        {[
          money && uc.expected_hours_month ? `${hours(uc.expected_hours_month)} saved` : null,
          uc.expected_revenue_month ? `${euro(uc.expected_revenue_month)} revenue` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </>
  );
}

export function QualificationPage() {
  const { openUseCase, isAdmin } = useSession();
  const list = useStageList("qualification");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Qualification"
        description={
          <>
            Step 2 · Together with the requester, we write down how the work is done today (the{" "}
            <strong className="font-semibold text-ink">SOP</strong>) and put numbers on the expected return. A use-case can be
            prioritized once both are in place.
          </>
        }
      />
      <Toolbar list={list} />
      {list.loading ? (
        <div className="rounded-2xl border border-line bg-white">
          <Skeleton />
        </div>
      ) : list.items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white">
          <EmptyState title={list.filtered ? "No use-case matches these filters" : list.status === "archived" ? "Nothing archived" : "Nothing to qualify"}>
            {list.filtered ? "Try another search or domain." : "Ideas the team picks up will show here."}
          </EmptyState>
        </div>
      ) : (
        <>
          <ul className="space-y-4 lg:hidden">
            {list.items.map((uc) => (
              <li key={uc.id}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <TitleCell uc={uc} onOpen={() => openUseCase(uc.id)} lines={false} />
                      <ArchivedNote uc={uc} />
                    </div>
                    <div className="-mr-2 -mt-2">{isAdmin && <RowMenu uc={uc} />}</div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4">
                    <div>
                      <p className="eyebrow mb-1.5">Current process</p>
                      {uc.sop_url ? <DocLink url={uc.sop_url} compact /> : <span className="text-sm text-ink-3">No SOP yet</span>}
                    </div>
                    <div>
                      <p className="eyebrow mb-1.5">Expected return</p>
                      <Expected uc={uc} />
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                    <Checklist uc={uc} />
                    <AdvanceButton uc={uc} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
        <TableCard
          head={
            <>
              <Th className="w-[30%]">Use-case</Th>
              <Th>Current process</Th>
              <Th>People involved</Th>
              <Th>Expected return</Th>
              <Th>Readiness</Th>
              <Th />
            </>
          }
        >
          {list.items.map((uc) => (
            <Row key={uc.id} onOpen={() => openUseCase(uc.id)}>
              <Td>
                <TitleCell uc={uc} onOpen={() => openUseCase(uc.id)} lines={false} />
                <ArchivedNote uc={uc} />
              </Td>
              <Td className="pt-[22px]!">
                {uc.sop_url ? <DocLink url={uc.sop_url} compact /> : <span className="text-sm text-ink-3">No SOP yet</span>}
              </Td>
              <Td>
                <AvatarStack names={uc.contacts} />
              </Td>
              <Td>
                <Expected uc={uc} />
              </Td>
              <Td>
                <Checklist uc={uc} />
              </Td>
              <Td className="py-4!">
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
    </div>
  );
}
