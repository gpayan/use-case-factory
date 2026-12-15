import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

export type Role = "member" | "admin";
export type Stage = "identified" | "qualification" | "prioritization" | "development" | "deployed";
export type Level = "low" | "medium" | "high";
export type Domain = "Publishing" | "Sales" | "Production" | "Support" | "Tech";

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface Milestone {
  id: number;
  title: string;
  due_date: string;
  done_at: string | null;
}

export interface StageEvent {
  id: number;
  kind: "created" | "moved" | "declined" | "on_hold" | "reopened";
  from_stage: Stage | null;
  to_stage: Stage | null;
  note: string | null;
  actor: User | null;
  created_at: string;
}

export interface UseCase {
  id: number;
  title: string;
  description: string;
  entity: string;
  domain: Domain;
  minutes_per_occurrence: number | null;
  occurrences_per_month: number | null;
  roi_topline: Level;
  roi_bottomline: Level;
  roi_speed: Level;
  roi_quality: Level;
  stage: Stage;
  status: "open" | "declined" | "on_hold";
  status_reason: string | null;
  submitter: User;
  created_at: string;
  updated_at: string;
  stage_entered_at: string;
  sop_url: string | null;
  contacts: string[];
  expected_hours_month: number | null;
  expected_savings_month: number | null;
  expected_revenue_month: number | null;
  minutes_saved_per_run: number | null;
  quality_indicator: string | null;
  qualification_notes: string | null;
  priority: "P1" | "P2" | "P3" | null;
  rank: number | null;
  target_month: string | null;
  effort: "S" | "M" | "L" | "XL" | null;
  dev_status: "in_development" | "in_testing" | null;
  lead: string | null;
  testers: string[];
  deployed_at: string | null;
  tool_url: string | null;
  api_key_hint: string | null;
  milestones: Milestone[];
  hours_per_month: number | null;
  next_stage: Stage | null;
  blockers: string[];
  events?: StageEvent[];
}

export type UseCasePatch = Partial<
  Omit<UseCase, "id" | "submitter" | "milestones" | "events" | "stage" | "status" | "blockers" | "next_stage">
>;

export interface Meta {
  domains: Domain[];
  stages: Stage[];
  counts: Record<Stage, { open: number; archived: number }>;
  entities: string[];
  hourly_cost: number;
}

export interface Totals {
  runs: number;
  token_cost: number;
  hours_saved: number;
  savings: number;
  revenue: number;
  gains: number;
  net_gain: number;
  unique_users: number;
  projects_live: number;
  roi_multiple: number | null;
}

export interface MonthPoint {
  month: string;
  runs: number;
  token_cost: number;
  hours_saved: number;
  savings: number;
  revenue: number;
  gains: number;
  net_gain: number;
}

export interface ProjectRow {
  id: number;
  title: string;
  entity: string;
  domain: Domain;
  deployed_at: string | null;
  tool_url: string | null;
  unique_users: number;
  runs: number;
  token_cost: number;
  hours_saved: number;
  savings: number;
  revenue: number;
  gains: number;
  net_gain: number;
  expected_gains: number | null;
  months_live: number;
  quality_indicator: string | null;
  quality_value: string | null;
  has_api_key: boolean;
  trend: number[];
}

export interface Summary {
  period: { from: string; to: string; months: string[] };
  hourly_cost: number;
  totals: Totals;
  previous: Totals | null;
  by_month: MonthPoint[];
  by_domain: { domain: Domain; gains: number; net_gain: number; projects: number }[];
  projects: ProjectRow[];
}

export interface MetricMonth {
  month: string;
  unique_users: number;
  runs: number;
  token_cost: number;
  hours_saved: number;
  time_savings: number;
  other_savings: number;
  savings: number;
  revenue: number;
  gains: number;
  net_gain: number;
  quality_value: string | null;
  note: string | null;
  reported: { runs?: number; token_cost?: number; unique_users?: number };
  manual: Partial<{
    unique_users: number;
    runs: number;
    token_cost: number;
    revenue: number;
    other_savings: number;
    quality_value: string;
    note: string;
  }>;
}

export interface ProjectMetrics {
  hourly_cost: number;
  minutes_saved_per_run: number | null;
  months: MetricMonth[];
}

export interface AuthConfig {
  mode: "dev" | "google";
  domains: string[];
  dev_users?: User[];
}

export class ApiError extends Error {
  status: number;
  blockers: string[];
  constructor(status: number, message: string, blockers: string[] = []) {
    super(message);
    this.status = status;
    this.blockers = blockers;
  }
}

function describe(detail: unknown): { message: string; blockers: string[] } {
  if (typeof detail === "string") return { message: detail, blockers: [] };
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc: [...], msg: "..."}]
    const parts = detail.map((d) => {
      const field = Array.isArray(d?.loc) ? String(d.loc[d.loc.length - 1]).replace(/_/g, " ") : "";
      const msg = String(d?.msg ?? "is invalid").replace(/^Value error, /, "");
      return field ? `${field}: ${msg}` : msg;
    });
    return { message: parts.join(" · "), blockers: [] };
  }
  if (detail && typeof detail === "object") {
    const d = detail as { message?: string; blockers?: string[] };
    return { message: d.message ?? "Something went wrong", blockers: d.blockers ?? [] };
  }
  return { message: "Something went wrong", blockers: [] };
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const { message, blockers } = describe(data?.detail);
    throw new ApiError(res.status, message, blockers);
  }
  return data as T;
}

// --- Queries ---------------------------------------------------------------

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: () => api<User>("/auth/me"), retry: false, staleTime: Infinity });

export const useAuthConfig = (enabled: boolean) =>
  useQuery({ queryKey: ["auth-config"], queryFn: () => api<AuthConfig>("/auth/config"), enabled });

export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: () => api<Meta>("/meta") });

export const useUsers = () =>
  useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users"), staleTime: 60_000 });

export const useUseCases = (stage: Stage, status: "open" | "archived") =>
  useQuery({
    queryKey: ["use-cases", stage, status],
    queryFn: () => api<UseCase[]>(`/use-cases?stage=${stage}&status=${status}`),
    placeholderData: (prev) => prev,
  });

export const useUseCase = (id: number | null) =>
  useQuery({
    queryKey: ["use-case", id],
    queryFn: () => api<UseCase>(`/use-cases/${id}`),
    enabled: id != null,
  });

export const useSummary = (from: string | null, to: string) =>
  useQuery({
    queryKey: ["summary", from, to],
    queryFn: () => api<Summary>(`/dashboard/summary?to=${to}${from ? `&from=${from}` : ""}`),
    placeholderData: (prev) => prev,
  });

export const useProjectMetrics = (id: number, enabled: boolean) =>
  useQuery({
    queryKey: ["project-metrics", id],
    queryFn: () => api<ProjectMetrics>(`/use-cases/${id}/metrics`),
    enabled,
  });

// --- Mutations ---------------------------------------------------------------

/** Every write can change counts, lists and the dashboard, so refresh everything except the session. */
function useWrite<TVars, TOut>(fn: (vars: TVars) => Promise<TOut>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // Not awaited on purpose: per-call callbacks (toasts, closing a dialog) must run
    // before the refetch removes the row that triggered the write.
    onSuccess: () => {
      void qc.invalidateQueries({ predicate: (q) => !isSessionKey(q.queryKey) });
    },
  });
}
const isSessionKey = (key: QueryKey) => key[0] === "me" || key[0] === "auth-config";

export const useCreateUseCase = () =>
  useWrite((body: UseCasePatch) => api<UseCase>("/use-cases", { method: "POST", body }));

export const useUpdateUseCase = () =>
  useWrite(({ id, ...body }: UseCasePatch & { id: number }) =>
    api<UseCase>(`/use-cases/${id}`, { method: "PATCH", body }),
  );

export function useDeleteUseCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/use-cases/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => {
      // Refresh lists and counts, but do not refetch the record that no longer exists.
      const gone = (key: QueryKey) => (key[0] === "use-case" || key[0] === "project-metrics") && key[1] === id;
      void qc.invalidateQueries({ predicate: (q) => !isSessionKey(q.queryKey) && !gone(q.queryKey) });
    },
  });
}

export const useTransition = () =>
  useWrite(({ id, to_stage, note }: { id: number; to_stage: Stage; note?: string }) =>
    api<UseCase>(`/use-cases/${id}/transition`, { method: "POST", body: { to_stage, note } }),
  );

export const useSetStatus = () =>
  useWrite(({ id, status, reason }: { id: number; status: UseCase["status"]; reason?: string }) =>
    api<UseCase>(`/use-cases/${id}/status`, { method: "POST", body: { status, reason } }),
  );

export const useReorder = () =>
  useWrite((ids: number[]) => api<void>("/prioritization/order", { method: "PUT", body: { ids } }));

export const useAddMilestone = () =>
  useWrite(({ id, ...body }: { id: number; title: string; due_date: string }) =>
    api<Milestone>(`/use-cases/${id}/milestones`, { method: "POST", body }),
  );

export const useUpdateMilestone = () =>
  useWrite(({ id, ...body }: { id: number; title?: string; due_date?: string; done?: boolean }) =>
    api<Milestone>(`/milestones/${id}`, { method: "PATCH", body }),
  );

export const useDeleteMilestone = () => useWrite((id: number) => api<void>(`/milestones/${id}`, { method: "DELETE" }));

export const useSetMonth = () =>
  useWrite(({ id, month, ...body }: { id: number; month: string } & MetricMonth["manual"]) =>
    api<void>(`/use-cases/${id}/metrics/${month}`, { method: "PUT", body }),
  );

export const useRotateKey = () =>
  useWrite((id: number) => api<{ api_key: string; hint: string }>(`/use-cases/${id}/api-key`, { method: "POST" }));
