# Use-Case Factory

One place to collect AI use-cases from every team, take them through qualification,
prioritization and development, and measure what they give back once deployed.

Built for the AI Transformation team, open to everyone in the company.

## The five steps

| Tab | What happens | Who acts |
|---|---|---|
| **Ideas** | Anyone submits a use-case: pain point, entity, domain, time spent today, expected return (top-line, bottom-line, speed, quality). | Everyone |
| **Qualification** | The current process is written down (link to the SOP Google Doc) and the expected return is quantified. | Admins |
| **Prioritization** | Qualified use-cases are ranked by drag and drop, given a priority (P1–P3), an effort and a target month. | Admins |
| **Development** | Projects being built or tested: milestones with dates, lead, testers. | Admins |
| **Deployed** | Dashboard: unique users, runs, token cost and gains per project, against what was expected. | Read by everyone |

Rules enforced by the API:

- A use-case moves forward one step at a time. Moving back is always possible.
- Qualification → Prioritization needs an SOP link and at least one expected figure.
- Prioritization → Development needs a priority and a target month.
- A project needs at least one tester to go to testing, and must be in testing to be deployed.
- A use-case can be declined (a reason is required) or put on hold; it then moves to *Archived* and can be reopened.
- Everyone can read everything and submit. A requester can edit their own idea until the team picks it up. Everything else is admin-only.

## How gains are computed

Per project and per month:

| Criterion | Figure | Source |
|---|---|---|
| Speed | hours saved = runs × *time saved per run* | *time saved per run* is set at qualification |
| Bottom-line | costs saved = hours saved × `HOURLY_COST` + other savings | other savings entered by hand |
| Top-line | revenue generated | entered by hand |
| Quality | value of the project's quality indicator | entered by hand |

Net gains = costs saved + revenue generated − token cost.

Runs, unique users and token cost come from the ingestion API. An admin can correct any month by hand;
a manual value replaces the reported one for that month.

## Run it locally

Requirements: Python 3.11+, Node 20+.

```bash
make install
```

```bash
make api
```

```bash
make web
```

Open http://localhost:5173. In development the sign-in screen lists demo accounts (two admins, eight members)
with fictional data. `make seed` resets it.

```bash
make test
```

## Configuration

Copy `.env.example` to `backend/.env`. The main settings:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | SQLite by default; `postgresql://…` for Postgres. Migrations run at start-up. |
| `SECRET_KEY` | Signs the session cookie. Required with Google sign-in. |
| `AUTH_MODE` | `dev` (account picker, development only) or `google`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | OAuth client of type *Web application*. |
| `ALLOWED_EMAIL_DOMAINS` | Only these Google Workspace domains can sign in. |
| `ADMIN_EMAILS` | Who gets the admin role. |
| `PUBLIC_URL` | Public address of the app. |
| `HOURLY_COST` | Value of one hour saved, in euros. |

### Google sign-in

1. In Google Cloud Console, create an OAuth client (*Web application*).
2. Add the redirect URI `<PUBLIC_URL>/api/auth/google/callback`.
3. Set `AUTH_MODE=google`, the client id and secret, `SECRET_KEY`, `PUBLIC_URL`, `ADMIN_EMAILS`
   and `SESSION_HTTPS_ONLY=true`.

## Reporting usage from a deployed tool

In the drawer of a deployed project, an admin creates an API key (shown once). The tool then calls:

```bash
curl -X POST https://<host>/api/ingest/events \
  -H "X-API-Key: ucf_..." \
  -H "Content-Type: application/json" \
  -d '{"user": "jane.doe@webedia-group.com", "runs": 1, "token_cost": 0.12}'
```

- `user` is only used to count unique users. It is stored as a salted hash.
- Optional fields: `tokens`, `occurred_at` (ISO 8601; defaults to now).
- Send up to 1,000 events at once with `{"events": [...]}`.

The full API is documented at `/api/docs`.

## Deploying

`Dockerfile` builds one image: the API also serves the built frontend.

```bash
docker compose up --build
```

## Project layout

```
backend/app/            FastAPI application
  models.py             tables
  services/stages.py    the five-step pipeline and its rules
  services/metrics.py   usage aggregation and gains
  routers/              auth, use-cases, metrics + ingestion + dashboard
  seed.py               fictional demo data
backend/migrations/     Alembic migrations
backend/tests/          API tests
frontend/src/
  components/           UI kit and charts
  features/pages/       one file per tab
  features/use-case/    detail drawer, submission form, shared actions
e2e/flow.js             browser test of the whole flow
```
