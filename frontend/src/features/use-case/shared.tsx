import clsx from "clsx";
import { ArrowRight, X } from "lucide-react";
import { createContext, useContext, useId, useState, type ReactNode } from "react";

import {
  ApiError,
  useDeleteUseCase,
  useSetStatus,
  useTransition,
  useUpdateUseCase,
  useUsers,
  type Stage,
  type UseCase,
  type User,
} from "../../api";
import { Button, Field, Menu, Modal, Pill, Textarea, useToast, type MenuItem } from "../../components/ui";

export const STAGES: { key: Stage; label: string; path: string; step: string }[] = [
  { key: "identified", label: "Ideas", path: "/ideas", step: "Identification" },
  { key: "qualification", label: "Qualification", path: "/qualification", step: "Qualification" },
  { key: "prioritization", label: "Prioritization", path: "/prioritization", step: "Prioritization" },
  { key: "development", label: "Development", path: "/development", step: "Development" },
  { key: "deployed", label: "Deployed", path: "/deployed", step: "Deployed" },
];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.key === s)!.label;
export const stageIndex = (s: Stage) => STAGES.findIndex((x) => x.key === s);

// --- Session ---------------------------------------------------------------------

export const SessionContext = createContext<{ user: User; isAdmin: boolean; openUseCase: (id: number) => void }>(
  null as never,
);
export const useSession = () => useContext(SessionContext);

// --- Status ------------------------------------------------------------------------

export function StatusPill({ uc }: { uc: UseCase }) {
  if (uc.status === "declined") return <Pill tone="bad">Declined</Pill>;
  if (uc.status === "on_hold") return <Pill tone="warn">On hold</Pill>;
  return null;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.blockers.length ? `${e.message}: ${e.blockers.join(", ")}` : e.message;
  return "Something went wrong. Try again.";
}

// --- Moving forward ------------------------------------------------------------------

const ADVANCE_LABEL: Record<Stage, string> = {
  identified: "Qualify",
  qualification: "Prioritize",
  prioritization: "Start development",
  development: "Mark as deployed",
  deployed: "",
};
const ADVANCE_LABEL_LONG: Record<Stage, string> = {
  identified: "Move to qualification",
  qualification: "Move to prioritization",
  prioritization: "Start development",
  development: "Mark as deployed",
  deployed: "",
};

/** The one primary action of a use-case: take it to its next step. Admins only. */
export function AdvanceButton({ uc, size = "sm", long }: { uc: UseCase; size?: "sm" | "md"; long?: boolean }) {
  const { isAdmin } = useSession();
  const toast = useToast();
  const transition = useTransition();
  const [testing, setTesting] = useState(false);
  if (!isAdmin || uc.status !== "open" || !uc.next_stage) return null;

  // In development the next action is "start testing" until the project is being tested.
  if (uc.stage === "development" && uc.dev_status !== "in_testing") {
    return (
      <>
        <Button
          size={size}
          variant={long ? "primary" : "secondary"}
          onClick={(e) => {
            e.stopPropagation();
            setTesting(true);
          }}
        >
          Start testing
        </Button>
        {testing && <TestersDialog uc={uc} onClose={() => setTesting(false)} />}
      </>
    );
  }

  const blocked = uc.blockers.length > 0;
  return (
    <Button
      size={size}
      variant={long ? "primary" : "secondary"}
      disabled={blocked}
      loading={transition.isPending}
      title={blocked ? `To do first: ${uc.blockers.join(" · ")}` : undefined}
      iconRight={<ArrowRight className="size-4" aria-hidden />}
      onClick={(e) => {
        e.stopPropagation();
        transition.mutate(
          { id: uc.id, to_stage: uc.next_stage! },
          {
            onSuccess: () => toast(`“${uc.title}” moved to ${stageLabel(uc.next_stage!)}`),
            onError: (err) => toast(errorMessage(err), "bad"),
          },
        );
      }}
    >
      {(long ? ADVANCE_LABEL_LONG : ADVANCE_LABEL)[uc.stage]}
    </Button>
  );
}

export function TestersDialog({ uc, onClose }: { uc: UseCase; onClose: () => void }) {
  const [testers, setTesters] = useState<string[]>(uc.testers);
  const update = useUpdateUseCase();
  const toast = useToast();
  return (
    <Modal
      title="Start testing"
      description="Who is testing this project before it is deployed? They are shown on the Development tab."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={testers.length === 0}
            loading={update.isPending}
            onClick={() =>
              update.mutate(
                { id: uc.id, testers, dev_status: "in_testing" },
                {
                  onSuccess: () => {
                    toast(`“${uc.title}” is now in testing`);
                    onClose();
                  },
                  onError: (err) => toast(errorMessage(err), "bad"),
                },
              )
            }
          >
            Start testing
          </Button>
        </>
      }
    >
      <Field label="Testers" hint="Type a name and press Enter. Add as many people as needed.">
        <PeopleInput value={testers} onChange={setTesters} autoFocus placeholder="Add a tester" />
      </Field>
    </Modal>
  );
}

// --- Secondary actions ------------------------------------------------------------------

type Pending = { kind: "declined" | "on_hold" | "back" | "delete" } | null;

/** Decline, hold, reopen, move back, delete: everything that is not the happy path. */
export function useSecondaryActions(uc: UseCase, onDone?: () => void): { items: MenuItem[]; dialogs: ReactNode } {
  const { isAdmin } = useSession();
  const [pending, setPending] = useState<Pending>(null);
  const setStatus = useSetStatus();
  const toast = useToast();

  if (!isAdmin) return { items: [], dialogs: null };

  const items: MenuItem[] = [];
  if (uc.status === "open") {
    if (stageIndexOf(uc) > 0) items.push({ label: "Move back a step…", onSelect: () => setPending({ kind: "back" }) });
    if (uc.stage !== "deployed") {
      items.push({ label: "Put on hold…", onSelect: () => setPending({ kind: "on_hold" }) });
      items.push({ label: "Decline…", onSelect: () => setPending({ kind: "declined" }) });
    }
  } else {
    items.push({
      label: "Reopen",
      onSelect: () =>
        setStatus.mutate(
          { id: uc.id, status: "open" },
          { onSuccess: () => toast(`“${uc.title}” reopened`), onError: (e) => toast(errorMessage(e), "bad") },
        ),
    });
  }
  items.push({ label: "Delete…", danger: true, onSelect: () => setPending({ kind: "delete" }) });

  const dialogs = pending && (
    <ActionDialog
      uc={uc}
      kind={pending.kind}
      onClose={(done) => {
        setPending(null);
        if (done) onDone?.();
      }}
    />
  );
  return { items, dialogs };
}

const stageIndexOf = (uc: UseCase) => stageIndex(uc.stage);

export function RowMenu({ uc }: { uc: UseCase }) {
  const { items, dialogs } = useSecondaryActions(uc);
  return (
    <>
      <Menu items={items} label={`More actions for ${uc.title}`} />
      {dialogs}
    </>
  );
}

function ActionDialog({
  uc,
  kind,
  onClose,
}: {
  uc: UseCase;
  kind: NonNullable<Pending>["kind"];
  onClose: (done: boolean) => void;
}) {
  const [text, setText] = useState("");
  const setStatus = useSetStatus();
  const transition = useTransition();
  const remove = useDeleteUseCase();
  const toast = useToast();
  const previous = STAGES[stageIndex(uc.stage) - 1];

  const copy = {
    declined: {
      title: "Decline this use-case",
      description: "It moves to Archived. The requester sees your reason, so say where it should go instead if you can.",
      label: "Reason",
      placeholder: "e.g. Not a fit for the AI Software team — better handled by the CRM vendor.",
      cta: "Decline",
      required: true,
    },
    on_hold: {
      title: "Put on hold",
      description: "It moves to Archived until someone reopens it. Nothing is lost.",
      label: "Why is it on hold?",
      placeholder: "e.g. Waiting for the new CMS to be rolled out.",
      cta: "Put on hold",
      required: false,
    },
    back: {
      title: `Move back to ${previous?.label ?? ""}`,
      description: "Everything already filled in is kept.",
      label: "Note",
      placeholder: "What needs to be reworked?",
      cta: `Move back to ${previous?.label ?? ""}`,
      required: false,
    },
    delete: {
      title: "Delete this use-case?",
      description: `“${uc.title}” and its history, milestones and figures will be removed for everyone. This cannot be undone.`,
      label: "",
      placeholder: "",
      cta: "Delete for everyone",
      required: false,
    },
  }[kind];

  const busy = setStatus.isPending || transition.isPending || remove.isPending;
  const handlers = {
    onError: (e: unknown) => toast(errorMessage(e), "bad"),
  };
  const run = () => {
    if (kind === "delete") {
      remove.mutate(uc.id, {
        ...handlers,
        onSuccess: () => {
          toast("Use-case deleted");
          onClose(true);
        },
      });
    } else if (kind === "back") {
      transition.mutate(
        { id: uc.id, to_stage: previous.key, note: text },
        {
          ...handlers,
          onSuccess: () => {
            toast(`“${uc.title}” moved back to ${previous.label}`);
            onClose(false);
          },
        },
      );
    } else {
      setStatus.mutate(
        { id: uc.id, status: kind, reason: text },
        {
          ...handlers,
          onSuccess: () => {
            toast(kind === "declined" ? "Use-case declined" : "Use-case put on hold");
            onClose(false);
          },
        },
      );
    }
  };

  return (
    <Modal
      title={copy.title}
      description={copy.description}
      onClose={() => onClose(false)}
      width="max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onClose(false)}>
            Cancel
          </Button>
          <Button
            variant={kind === "delete" || kind === "declined" ? "danger" : "primary"}
            disabled={copy.required && !text.trim()}
            loading={busy}
            onClick={run}
          >
            {copy.cta}
          </Button>
        </>
      }
    >
      {kind !== "delete" && (
        <Field label={copy.label} optional={!copy.required}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={copy.placeholder} data-autofocus />
        </Field>
      )}
    </Modal>
  );
}

// --- People input -------------------------------------------------------------------

/** Free-text names with suggestions from people who already signed in. */
export function PeopleInput({
  value,
  onChange,
  placeholder = "Add a person",
  autoFocus,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const { data: users } = useUsers();
  const listId = useId();

  const add = (raw: string) => {
    const names = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((n) => !value.some((v) => v.toLowerCase() === n.toLowerCase()));
    if (names.length) onChange([...value, ...names]);
    setDraft("");
  };

  return (
    <div
      className={clsx(
        "flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-line-strong bg-white px-2 py-1.5 transition-colors",
        "hover:border-ink-3 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15",
      )}
    >
      {value.map((name) => (
        <span key={name} className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-soft pl-3 pr-1 text-[13px] font-medium text-navy">
          {name}
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => onChange(value.filter((v) => v !== name))}
            className="inline-flex size-5 items-center justify-center rounded-full hover:bg-navy/10"
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <input
        list={listId}
        value={draft}
        autoFocus={autoFocus}
        data-autofocus={autoFocus || undefined}
        placeholder={value.length ? "" : placeholder}
        aria-label={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          // Picking a suggestion fills the whole name at once.
          if (users?.some((u) => u.name === v)) add(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === ",") && draft.trim()) {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft.trim() && add(draft)}
        className="h-7 min-w-32 flex-1 bg-transparent px-1.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none"
      />
      <datalist id={listId}>
        {users?.filter((u) => !value.includes(u.name)).map((u) => <option key={u.id} value={u.name} />)}
      </datalist>
    </div>
  );
}
