import clsx from "clsx";
import { useId, useState, type FormEvent } from "react";

import { useCreateUseCase, useMeta, useUpdateUseCase, type Domain, type Level, type UseCase } from "../../api";
import {
  Button,
  DOMAIN_COLOR,
  Field,
  Input,
  Modal,
  NumberInput,
  ROI_CRITERIA,
  Segmented,
  Textarea,
  useToast,
} from "../../components/ui";
import { hours } from "../../lib/format";
import { errorMessage } from "./shared";

const LEVELS: { value: Level; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const DOMAINS: Domain[] = ["Publishing", "Sales", "Production", "Support", "Tech"];

type Draft = {
  title: string;
  description: string;
  entity: string;
  domain: Domain | null;
  minutes_per_occurrence: number | null;
  occurrences_per_month: number | null;
  roi_topline: Level;
  roi_bottomline: Level;
  roi_speed: Level;
  roi_quality: Level;
};

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-6 first:border-t-0 first:pt-1">
      <div className="mb-4 flex items-baseline gap-3">
        <span className="tnum flex size-6 shrink-0 items-center justify-center self-start rounded-full bg-brand-soft text-xs font-semibold text-navy">
          {n}
        </span>
        <div>
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {hint && <p className="mt-0.5 text-[13px] leading-snug text-ink-2">{hint}</p>}
        </div>
      </div>
      <div className="space-y-4 sm:pl-9">{children}</div>
    </section>
  );
}

/** Create a use-case, or edit the request part of an existing one. */
export function UseCaseForm({ existing, onClose }: { existing?: UseCase; onClose: () => void }) {
  const { data: meta } = useMeta();
  const create = useCreateUseCase();
  const update = useUpdateUseCase();
  const toast = useToast();
  const entitiesId = useId();
  const [tried, setTried] = useState(false);
  const [d, setD] = useState<Draft>(() => ({
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    entity: existing?.entity ?? "",
    domain: existing?.domain ?? null,
    minutes_per_occurrence: existing?.minutes_per_occurrence ?? null,
    occurrences_per_month: existing?.occurrences_per_month ?? null,
    roi_topline: existing?.roi_topline ?? "low",
    roi_bottomline: existing?.roi_bottomline ?? "low",
    roi_speed: existing?.roi_speed ?? "low",
    roi_quality: existing?.roi_quality ?? "low",
  }));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));

  const errors = {
    title: d.title.trim().length < 3 ? "Give it a short name" : "",
    description: d.description.trim().length < 10 ? "Describe the pain point in a sentence or two" : "",
    entity: !d.entity.trim() ? "Which entity is asking?" : "",
    domain: !d.domain ? "Pick a domain" : "",
  };
  const invalid = Object.values(errors).some(Boolean);
  const monthly =
    d.minutes_per_occurrence != null && d.occurrences_per_month != null
      ? (d.minutes_per_occurrence * d.occurrences_per_month) / 60
      : null;
  const busy = create.isPending || update.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (invalid) {
      document.querySelector<HTMLElement>("[data-invalid='true']")?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const body = { ...d, domain: d.domain!, title: d.title.trim(), description: d.description.trim(), entity: d.entity.trim() };
    const options = {
      onSuccess: () => {
        toast(existing ? "Changes saved" : "Use-case submitted — thank you!");
        onClose();
      },
      onError: (err: unknown) => toast(errorMessage(err), "bad"),
    };
    if (existing) update.mutate({ id: existing.id, ...body }, options);
    else create.mutate(body, options);
  };

  const err = (key: keyof typeof errors) =>
    tried && errors[key] ? <span className="font-medium text-bad">{errors[key]}</span> : undefined;

  return (
    <Modal
      title={existing ? "Edit the request" : "Submit a use-case"}
      description={
        existing
          ? undefined
          : "Tell us where AI could help. It takes two minutes — the AI Transformation team will come back to you."
      }
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="use-case-form" loading={busy}>
            {existing ? "Save changes" : "Submit use-case"}
          </Button>
        </>
      }
    >
      <form id="use-case-form" onSubmit={submit} noValidate>
        <Section n={1} title="What is the use-case?">
          <Field label="Name" hint={err("title")}>
            <Input
              value={d.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. First draft of answers to advertiser RFPs"
              maxLength={160}
              data-autofocus
              data-invalid={tried && !!errors.title}
              aria-invalid={tried && !!errors.title}
            />
          </Field>
          <Field
            label="Pain point or current process"
            hint={err("description") ?? "What is done by hand today, by whom, and what makes it slow or painful?"}
          >
            <Textarea
              value={d.description}
              onChange={(e) => set("description", e.target.value)}
              rows={4}
              data-invalid={tried && !!errors.description}
              aria-invalid={tried && !!errors.description}
            />
          </Field>
        </Section>

        <Section n={2} title="Who is asking?">
          <Field label="Entity" hint={err("entity") ?? "The brand, team or company that has the need."}>
            <Input
              value={d.entity}
              onChange={(e) => set("entity", e.target.value)}
              list={entitiesId}
              placeholder="Start typing to pick an existing entity"
              maxLength={120}
              data-invalid={tried && !!errors.entity}
              aria-invalid={tried && !!errors.entity}
            />
            <datalist id={entitiesId}>{meta?.entities.map((e) => <option key={e} value={e} />)}</datalist>
          </Field>
          <div data-invalid={tried && !!errors.domain}>
            <span className="mb-1.5 block text-sm font-semibold text-ink">Domain</span>
            <div role="radiogroup" aria-label="Domain" className="flex flex-wrap gap-2">
              {DOMAINS.map((domain) => (
                <button
                  key={domain}
                  type="button"
                  role="radio"
                  aria-checked={d.domain === domain}
                  onClick={() => set("domain", domain)}
                  className={clsx(
                    "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                    d.domain === domain
                      ? "border-brand bg-brand-softer font-semibold text-navy ring-1 ring-brand"
                      : "border-line-strong bg-white text-ink hover:border-ink-3",
                  )}
                >
                  <span className="size-2 rounded-full" style={{ background: DOMAIN_COLOR[domain] }} aria-hidden />
                  {domain}
                </button>
              ))}
            </div>
            {err("domain") && <span className="mt-1.5 block text-[13px]">{err("domain")}</span>}
          </div>
        </Section>

        <Section n={3} title="How much time does it take today?" hint="A rough estimate is fine. Skip it if you don't know.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Time each time" optional>
              <NumberInput value={d.minutes_per_occurrence} onChange={(v) => set("minutes_per_occurrence", v)} suffix="minutes" />
            </Field>
            <Field label="How often" optional>
              <NumberInput value={d.occurrences_per_month} onChange={(v) => set("occurrences_per_month", v)} suffix="per month" />
            </Field>
          </div>
          {monthly != null && monthly > 0 && (
            <p className="rounded-[10px] bg-brand-softer px-4 py-3 text-sm text-ink">
              That is about <strong className="font-semibold text-navy">{hours(monthly)} a month</strong> spent on this today.
            </p>
          )}
        </Section>

        <Section n={4} title="Where do you expect the return?" hint="Your best guess. It is refined with numbers during qualification.">
          <div className="divide-y divide-line rounded-xl border border-line">
            {ROI_CRITERIA.map((c) => (
              <div key={c.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{c.label}</p>
                  <p className="text-[13px] text-ink-2">{c.help}</p>
                </div>
                <Segmented size="sm" label={c.label} options={LEVELS} value={d[c.key]} onChange={(v) => set(c.key, v)} />
              </div>
            ))}
          </div>
        </Section>
      </form>
    </Modal>
  );
}
