import clsx from "clsx";
import { Loader2 } from "lucide-react";
import { useMemo } from "react";
import { NavLink, Navigate, Route, Routes, useSearchParams } from "react-router-dom";

import { api, useAuthConfig, useMe, useMeta, type User } from "./api";
import { Avatar, Button, Pill } from "./components/ui";
import { DeployedPage } from "./features/pages/DeployedPage";
import { DevelopmentPage } from "./features/pages/DevelopmentPage";
import { IdeasPage } from "./features/pages/IdeasPage";
import { PrioritizationPage } from "./features/pages/PrioritizationPage";
import { QualificationPage } from "./features/pages/QualificationPage";
import { STAGES, SessionContext } from "./features/use-case/shared";
import { UseCaseDrawer } from "./features/use-case/UseCaseDrawer";

function Wordmark() {
  return (
    <span className="flex items-baseline whitespace-nowrap text-lg font-bold lowercase leading-none tracking-tight text-brand sm:text-[22px]">
      use-case&nbsp;factory
      <span className="ml-1 inline-block size-[7px] rounded-[2px] bg-brand" aria-hidden />
    </span>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-[18px]" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const { data: config } = useAuthConfig(true);
  const [params] = useSearchParams();
  const error = params.get("auth_error");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-card sm:p-10">
        <Wordmark />
        <h1 className="mt-8 text-2xl font-semibold text-ink">Where AI use-cases become products</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
          Submit an idea, follow it from qualification to deployment, and see what it gives back.
        </p>
        {error && (
          <p role="alert" className="mt-6 rounded-xl bg-bad-soft px-4 py-3 text-sm text-[#8f1f23]">
            {error === "domain"
              ? `Sign in with your work account (${config?.domains.join(", ") ?? "company domain"}).`
              : "Sign-in did not complete. Try again."}
          </p>
        )}
        {config?.mode === "google" && (
          <a
            href="/api/auth/google/login"
            className="mt-8 flex h-12 w-full items-center justify-center gap-3 rounded-[10px] border border-line-strong bg-white text-sm font-semibold text-ink transition-colors hover:border-ink-3 hover:bg-wash"
          >
            <GoogleMark /> Continue with Google
          </a>
        )}
        {config?.mode === "dev" && (
          <div className="mt-8">
            <p className="eyebrow mb-3">Demo accounts</p>
            {config.dev_users?.length ? (
              <ul className="max-h-80 space-y-2 overflow-y-auto">
                {config.dev_users.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => api("/auth/dev-login", { method: "POST", body: { email: u.email } }).then(onDone)}
                      className="flex w-full items-center gap-3 rounded-xl border border-line px-4 py-3 text-left transition-colors hover:border-brand hover:bg-brand-softer"
                    >
                      <Avatar name={u.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{u.name}</span>
                        <span className="block truncate text-[13px] text-ink-2">{u.email}</span>
                      </span>
                      <Pill tone={u.role === "admin" ? "brand" : "neutral"}>{u.role === "admin" ? "Admin" : "Member"}</Pill>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-2">No account yet. Start the API with SEED_DEMO_DATA=true to load demo data.</p>
            )}
            <p className="mt-4 text-[13px] leading-relaxed text-ink-3">Local sign-in for development. Production uses Google SSO.</p>
          </div>
        )}
      </div>
    </main>
  );
}

function Shell({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const { data: meta } = useMeta();
  const [params, setParams] = useSearchParams();
  const openId = Number(params.get("uc")) || null;
  const session = useMemo(
    () => ({
      user,
      isAdmin: user.role === "admin",
      openUseCase: (id: number) =>
        setParams((p) => {
          p.set("uc", String(id));
          return p;
        }),
    }),
    [user, setParams],
  );
  const close = () =>
    setParams((p) => {
      p.delete("uc");
      return p;
    });

  return (
    <SessionContext.Provider value={session}>
      <header className="border-b border-line bg-white">
        <div className="flex h-16 items-center justify-between gap-3 px-5 sm:h-[76px] sm:px-7">
          <div className="flex items-center gap-3">
            <Wordmark />
            {session.isAdmin && (
              <span className="rounded-full bg-navy px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white">Admin</span>
            )}
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-ink-2 md:block">{user.email}</span>
            <Button onClick={onSignOut} className="max-sm:h-9 max-sm:px-3.5 max-sm:text-[13px]">Sign out</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-7">
        <nav aria-label="Steps" className="relative -mx-5 overflow-x-auto px-5 sm:-mx-7 sm:px-7">
          <ul className="flex min-w-max gap-1 pt-3">
            {STAGES.map((s, i) => (
              <li key={s.key}>
                <NavLink
                  to={s.path}
                  className={({ isActive }) =>
                    clsx(
                      "flex h-12 items-center gap-2.5 border-b-2 px-4 text-[13px] font-semibold uppercase tracking-[0.14em] transition-colors",
                      isActive ? "border-brand text-navy" : "border-transparent text-ink-2 hover:text-ink",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="sr-only">Step {i + 1}:</span>
                      {s.label}
                      <span
                        className={clsx(
                          "tnum rounded-full px-2 py-0.5 text-[11px] tracking-normal",
                          isActive ? "bg-brand-soft text-navy" : "bg-ink/[0.06] text-ink-2",
                        )}
                      >
                        {meta?.counts[s.key].open ?? "–"}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <main className="pt-8">
          <Routes>
            <Route path="/ideas" element={<IdeasPage />} />
            <Route path="/qualification" element={<QualificationPage />} />
            <Route path="/prioritization" element={<PrioritizationPage />} />
            <Route path="/development" element={<DevelopmentPage />} />
            <Route path="/deployed" element={<DeployedPage />} />
            <Route path="*" element={<Navigate to="/ideas" replace />} />
          </Routes>
        </main>
      </div>

      {openId && <UseCaseDrawer key={openId} id={openId} onClose={close} />}
    </SessionContext.Provider>
  );
}

export default function App() {
  const me = useMe();
  if (me.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center text-ink-3">
        <Loader2 className="size-6 animate-spin" aria-label="Loading" />
      </div>
    );
  }
  if (!me.data) return <Login onDone={() => me.refetch()} />;
  return (
    <Shell
      user={me.data}
      onSignOut={() => api("/auth/logout", { method: "POST" }).then(() => window.location.assign("/"))}
    />
  );
}
