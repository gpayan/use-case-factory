"""Fictional demo data so the app is useful the first time it is opened.

Every person and figure here is invented. Run `python -m app.seed --reset`
to wipe the database and load it again.
"""

from __future__ import annotations

import hashlib
import random
import sys
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import Base, SessionLocal, engine
from .models import Milestone, MonthlyMetric, StageEvent, UsageEvent, UseCase, User
from .services.metrics import month_of, shift_month

PEOPLE = [
    ("Camille Laurent", "admin"),
    ("Hugo Martin", "admin"),
    ("Inès Dubois", "member"),
    ("Lucas Moreau", "member"),
    ("Sofia Alvarez", "member"),
    ("Jonas Weber", "member"),
    ("Beatriz Costa", "member"),
    ("Chloé Bernard", "member"),
    ("Marco Rossi", "member"),
    ("Anna Kowalska", "member"),
]


def _email(name: str) -> str:
    ascii_name = name.lower().translate(str.maketrans("èéêëïîôöç", "eeeeiiooc"))
    return ascii_name.replace(" ", ".") + "@example.com"


def seed_if_empty(db: Session) -> bool:
    if db.scalar(select(User.id).limit(1)) is not None:
        return False
    seed(db)
    return True


def seed(db: Session) -> None:
    rng = random.Random(7)
    today = date.today()
    now = datetime.combine(today, datetime.min.time()) + timedelta(hours=9)
    this_month = month_of(today)

    users = {name: User(email=_email(name), name=name, role=role) for name, role in PEOPLE}
    db.add_all(users.values())
    db.flush()
    admin = users["Camille Laurent"]

    def days_ago(n: int) -> datetime:
        return now - timedelta(days=n)

    def add(
        title, description, entity, domain, by, minutes, per_month, roi, *, stage="identified", created=10, **extra
    ) -> UseCase:
        top, bottom, speed, quality = roi
        uc = UseCase(
            title=title,
            description=description,
            entity=entity,
            domain=domain,
            submitter_id=users[by].id,
            minutes_per_occurrence=minutes,
            occurrences_per_month=per_month,
            roi_topline=top,
            roi_bottomline=bottom,
            roi_speed=speed,
            roi_quality=quality,
            stage=stage,
            created_at=days_ago(created),
            stage_entered_at=days_ago(extra.pop("entered", max(created - 6, 0))),
            contacts=extra.pop("contacts", []),
            testers=extra.pop("testers", []),
            **extra,
        )
        db.add(uc)
        db.flush()
        db.add(
            StageEvent(
                use_case_id=uc.id, kind="created", to_stage="identified", actor_id=users[by].id, created_at=uc.created_at
            )
        )
        order = ["identified", "qualification", "prioritization", "development", "deployed"]
        steps = order.index(stage)
        for i in range(steps):
            when = uc.created_at + (uc.stage_entered_at - uc.created_at) * ((i + 1) / steps)
            db.add(
                StageEvent(
                    use_case_id=uc.id,
                    kind="moved",
                    from_stage=order[i],
                    to_stage=order[i + 1],
                    actor_id=admin.id,
                    created_at=when,
                )
            )
        return uc

    L, M, H = "low", "medium", "high"

    # --- Step 1: ideas -------------------------------------------------------
    add(
        "SEO meta descriptions for film and series pages",
        "Editors write a meta description by hand for every new film or series page. It is repetitive, often skipped "
        "under deadline, and pages go live with an empty or duplicated description.",
        "AlloCiné", "Publishing", "Inès Dubois", 4, 1200, (M, M, H, M), created=2,
    )
    add(
        "First draft of answers to advertiser RFPs",
        "Each RFP answer starts from a blank deck. Sales planners copy past proposals, audience figures and case "
        "studies by hand before tailoring the pitch. A first draft built from the brief would save days.",
        "Webedia Brand Solutions", "Sales", "Lucas Moreau", 180, 25, (H, L, H, M), created=3,
    )
    add(
        "Logging rushes with scene-by-scene descriptions",
        "Assistant editors watch every hour of rushes to log shots, speakers and usable moments before the edit "
        "can start. On a documentary this is several weeks of work.",
        "Elephant", "Production", "Marco Rossi", 240, 30, (L, H, H, M), created=5,
    )
    add(
        "Triage of incoming IT helpdesk tickets",
        "Tickets arrive in one shared inbox and are categorised and routed by hand. Simple requests (password, "
        "access, licence) wait behind complex ones.",
        "Group IT", "Support", "Anna Kowalska", 6, 900, (L, M, H, M), created=6,
    )
    add(
        "Weekly audience report narrative",
        "Every Monday an analyst turns the audience dashboards into a written summary for the editorial meeting: "
        "what moved, why, and what to do about it.",
        "Jeuxvideo.com", "Publishing", "Jonas Weber", 90, 4, (L, L, M, H), created=9,
    )
    add(
        "Localising articles from French to Spanish and Portuguese",
        "Evergreen articles are translated and adapted by freelancers. Turnaround is slow and only a small share "
        "of the catalogue gets localised.",
        "Webedia Spain", "Publishing", "Sofia Alvarez", 35, 300, (H, M, M, L), created=12,
    )
    add(
        "Matching supplier invoices with purchase orders",
        "Accounts payable checks each invoice against its purchase order and delivery note before approval. "
        "Mismatches are found late and delay the monthly close.",
        "Group Finance", "Support", "Chloé Bernard", 5, 2000, (L, H, M, M), created=15,
    )
    add(
        "Unit tests for legacy PHP services",
        "Several back-office services have almost no test coverage, which makes every release risky. "
        "Writing the missing tests by hand never makes it to the top of the backlog.",
        "Tech Platform", "Tech", "Jonas Weber", None, None, (L, M, M, H), created=20,
    )

    # --- Step 2: qualification ------------------------------------------------
    add(
        "Media plan builder from a campaign brief",
        "Planners assemble media plans in spreadsheets from the brief, the rate card and inventory forecasts. "
        "Building three options for a client takes most of a day.",
        "Webedia Brand Solutions", "Sales", "Lucas Moreau", 300, 40, (H, M, H, M),
        stage="qualification", created=30, entered=12,
        sop_url="https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit",
        contacts=["Lucas Moreau", "Beatriz Costa"],
        expected_hours_month=140, expected_savings_month=6300, expected_revenue_month=12000,
        minutes_saved_per_run=210, quality_indicator="Share of plans accepted without rework",
        qualification_notes="Rate card and inventory forecast are available through the ad server export.",
    )
    add(
        "Brief-to-storyboard assistant for branded content",
        "Creative teams turn a client brief into a storyboard with references and a shot list. The first version "
        "takes two days and is often redone after the first client call.",
        "Webedia Creators", "Production", "Beatriz Costa", 480, 12, (M, L, H, H),
        stage="qualification", created=26, entered=9,
        sop_url="https://docs.google.com/document/d/1ZyXwVuTsRqPoNmLkJiHgFeDcBa987654/edit",
        contacts=["Beatriz Costa"],
    )
    add(
        "Subtitle generation and quality check for documentaries",
        "Subtitles are produced by an external vendor, then proofread internally against the final cut.",
        "Elephant", "Production", "Marco Rossi", 360, 8, (L, H, M, M),
        stage="qualification", created=22, entered=4,
    )
    add(
        "Clause review for talent agreements",
        "Legal reviews each talent agreement against our standard terms and flags deviations for negotiation.",
        "Group Legal", "Support", "Chloé Bernard", 75, 60, (L, M, H, H),
        stage="qualification", created=19, entered=3,
        contacts=["Chloé Bernard", "Anna Kowalska"],
        expected_hours_month=50,
    )

    # --- Step 3: prioritization -----------------------------------------------
    def in_months(n: int) -> str:
        return shift_month(this_month, n)

    prio = [
        ("Sales call summaries pushed to the CRM",
         "Account managers write up each client call and update the CRM by hand, usually days later.",
         "Webedia Brand Solutions", "Sales", "Lucas Moreau", 20, 400, (M, M, H, M), "P1", in_months(1), "M", 110, 4950, 3000, 15),
        ("Recipe tagging and nutrition data",
         "Recipes are tagged (diet, season, allergens) and enriched with nutrition values manually.",
         "750g", "Publishing", "Inès Dubois", 8, 1500, (M, M, H, H), "P1", in_months(1), "S", 160, 7200, 1500, 6),
        ("Thumbnail variants for video publishing",
         "Designers produce three thumbnail variants per video for A/B testing on the platforms.",
         "Webedia Creators", "Production", "Beatriz Costa", 25, 350, (H, L, M, M), "P2", in_months(2), "M", 95, 4275, 5000, 16),
        ("HR policy assistant for employees",
         "HR answers the same questions about leave, expenses and remote work by email every day.",
         "Group HR", "Support", "Anna Kowalska", 7, 600, (L, M, M, M), "P2", in_months(2), "S", 55, 2475, 0, 5),
        ("Review assistant for merge requests",
         "Reviewers spend a large part of each review on style, naming and missing tests.",
         "Tech Platform", "Tech", "Jonas Weber", 15, 500, (L, M, H, H), "P3", in_months(3), "L", 80, 3600, 0, 10),
    ]
    for rank, (title, desc, entity, domain, by, minutes, per_month, roi, p, target, effort, h, s, r, per_run) in enumerate(prio, 1):
        add(
            title, desc, entity, domain, by, minutes, per_month, roi,
            stage="prioritization", created=60 - rank * 4, entered=18 - rank * 2,
            sop_url=f"https://docs.google.com/document/d/1SeedDoc{rank:02d}ExampleExampleExample/edit",
            contacts=[by], expected_hours_month=h, expected_savings_month=s, expected_revenue_month=r,
            minutes_saved_per_run=per_run, priority=p, target_month=target, effort=effort, rank=rank,
        )
    add(
        "Press review digest for the editorial meeting",
        "A junior editor reads the morning press and writes a digest for the 9:30 editorial meeting.",
        "Purepeople", "Publishing", "Inès Dubois", 60, 22, (L, L, H, M),
        stage="prioritization", created=24, entered=1,
        sop_url="https://docs.google.com/document/d/1SeedDoc06ExampleExampleExample/edit",
        contacts=["Inès Dubois"], expected_hours_month=20, expected_savings_month=900, minutes_saved_per_run=50, rank=6,
    )

    # --- Step 4: development ----------------------------------------------------
    def milestones(uc: UseCase, items: list[tuple[str, int, bool]]) -> None:
        for title, offset, done in items:
            due = today + timedelta(days=offset)
            db.add(Milestone(use_case_id=uc.id, title=title, due_date=due, done_at=due if done else None))

    uc = add(
        "Interview transcription and quote extraction",
        "Journalists transcribe recorded interviews by hand and search them for usable quotes.",
        "AlloCiné", "Publishing", "Inès Dubois", 120, 45, (L, M, H, H),
        stage="development", created=95, entered=28, dev_status="in_development", lead="Hugo Martin",
        sop_url="https://docs.google.com/document/d/1SeedDoc10ExampleExampleExample/edit",
        expected_hours_month=75, expected_savings_month=3375, minutes_saved_per_run=100,
        priority="P1", target_month=in_months(1), effort="M",
    )
    milestones(uc, [("Prototype on 20 interviews", -14, True), ("Speaker identification", 9, False),
                    ("Pilot with the culture desk", 27, False), ("Go-live", 44, False)])
    uc = add(
        "Quality check of programmatic campaigns before launch",
        "Traffickers check each campaign set-up against the insertion order: dates, budgets, targeting, creatives.",
        "Webedia Brand Solutions", "Sales", "Lucas Moreau", 30, 260, (M, H, M, H),
        stage="development", created=80, entered=21, dev_status="in_development", lead="Camille Laurent",
        sop_url="https://docs.google.com/document/d/1SeedDoc11ExampleExampleExample/edit",
        expected_hours_month=100, expected_savings_month=4500, minutes_saved_per_run=22,
        priority="P1", target_month=this_month, effort="L",
    )
    milestones(uc, [("Insertion order parser", -20, True), ("Ad server connector", -4, False),
                    ("Rules validated with ad ops", 12, False)])
    uc = add(
        "Push notification rewriter for breaking news",
        "Editors rewrite each headline into a push notification that fits the character limit and the brand tone.",
        "Jeuxvideo.com", "Publishing", "Jonas Weber", 5, 700, (M, L, H, M),
        stage="development", created=110, entered=40, dev_status="in_testing", lead="Hugo Martin",
        testers=["Jonas Weber", "Inès Dubois", "Sofia Alvarez"],
        sop_url="https://docs.google.com/document/d/1SeedDoc12ExampleExampleExample/edit",
        expected_hours_month=45, expected_savings_month=2025, expected_revenue_month=1500, minutes_saved_per_run=4,
        priority="P2", target_month=this_month, effort="S",
    )
    milestones(uc, [("Tone guide and examples", -35, True), ("CMS plug-in", -12, True),
                    ("Two-week test with the news desk", 6, False), ("Go-live", 13, False)])
    uc = add(
        "Casting sheet extraction from scripts",
        "Production assistants read each script to list characters, ages, scenes and shooting days.",
        "Elephant", "Production", "Marco Rossi", 150, 14, (L, M, H, M),
        stage="development", created=100, entered=33, dev_status="in_testing", lead="Camille Laurent",
        testers=["Marco Rossi", "Beatriz Costa"],
        sop_url="https://docs.google.com/document/d/1SeedDoc13ExampleExampleExample/edit",
        expected_hours_month=30, expected_savings_month=1350, minutes_saved_per_run=130,
        priority="P2", target_month=in_months(1), effort="M",
    )
    milestones(uc, [("Script parser", -25, True), ("Export to the production sheet", -6, True),
                    ("Test on two series in pre-production", 15, False)])

    # --- Step 5: deployed ------------------------------------------------------
    deployed = [
        # title, description, entity, domain, by, minutes, per_month, roi, months live, min saved/run,
        # active users, runs per user per month, cost per run, expected savings, expected revenue, quality indicator
        ("Article summaries for newsletters",
         "Newsletter editors summarised each selected article by hand before sending.",
         "Purepeople", "Publishing", "Inès Dubois", 12, 900, (M, M, H, M), 7, 10, 22, 38, 0.11, 5200, 800,
         "Newsletter click-through rate"),
        ("Advertiser proposal generator",
         "Sales planners built every proposal deck from scratch out of past decks and audience data.",
         "Webedia Brand Solutions", "Sales", "Lucas Moreau", 150, 35, (H, M, H, M), 5, 95, 14, 3.2, 2.9, 2400, 15000,
         "Win rate on proposals"),
        ("Rushes logging assistant",
         "Assistant editors logged every hour of rushes before the edit could start.",
         "Elephant", "Production", "Marco Rossi", 240, 30, (L, H, H, M), 4, 150, 9, 4.5, 6.4, 4200, 0,
         "Days from wrap to first cut"),
        ("Draft replies for helpdesk tickets",
         "Support agents wrote every answer by hand, including the most common requests.",
         "Group IT", "Support", "Anna Kowalska", 6, 1100, (L, M, H, M), 6, 4, 11, 92, 0.04, 2900, 0,
         "First-response time"),
        ("SQL assistant for the data team",
         "Analysts wrote and debugged recurring queries by hand for every ad-hoc request.",
         "Data Office", "Tech", "Jonas Weber", 25, 320, (L, M, H, M), 3, 14, 17, 21, 0.18, 3100, 0,
         "Ad-hoc requests answered within a day"),
    ]
    quality_samples = {
        "Article summaries for newsletters": ["3.8%", "4.0%", "4.1%", "4.3%"],
        "Advertiser proposal generator": ["24%", "27%", "29%"],
        "Rushes logging assistant": ["11 days", "9 days"],
        "Draft replies for helpdesk tickets": ["3h10", "2h25", "1h50"],
        "SQL assistant for the data team": ["71%", "78%"],
    }
    for (title, desc, entity, domain, by, minutes, per_month, roi, live, per_run, n_users, runs_per_user,
         cost_per_run, exp_savings, exp_revenue, quality) in deployed:
        first_month = shift_month(this_month, -live)
        deployed_at = date(int(first_month[:4]), int(first_month[5:]), rng.randint(3, 20))
        uc = add(
            title, desc, entity, domain, by, minutes, per_month, roi,
            stage="deployed", created=(today - deployed_at).days + 120, entered=(today - deployed_at).days,
            dev_status="in_testing", lead=rng.choice(["Hugo Martin", "Camille Laurent"]), testers=[by],
            sop_url="https://docs.google.com/document/d/1SeedDocLiveExampleExampleExample/edit",
            expected_hours_month=round(exp_savings / 45), expected_savings_month=exp_savings,
            expected_revenue_month=exp_revenue or None, minutes_saved_per_run=per_run,
            quality_indicator=quality, priority="P1", target_month=first_month, effort="M",
            deployed_at=deployed_at, tool_url="https://tools.example.com/" + title.lower().split()[0],
        )
        for i in range(live + 1):
            month = shift_month(first_month, i)
            # Adoption ramps up over the first months, then settles.
            ramp = min(1.0, 0.35 + 0.22 * i)
            partial = today.day / 30 if month == this_month else 1.0
            active = max(1, round(n_users * ramp))
            for u in range(active):
                total_runs = max(1, round(runs_per_user * ramp * partial * rng.uniform(0.5, 1.5)))
                chunks = min(total_runs, 4)
                for c in range(chunks):
                    runs = total_runs // chunks + (1 if c < total_runs % chunks else 0)
                    last_day = today.day if month == this_month else 28
                    when = datetime(int(month[:4]), int(month[5:]), rng.randint(1, last_day), rng.randint(8, 18))
                    db.add(
                        UsageEvent(
                            use_case_id=uc.id,
                            user_hash=hashlib.sha256(f"seed:{uc.id}:{u}".encode()).hexdigest(),
                            occurred_at=when,
                            month=month,
                            runs=runs,
                            token_cost=round(runs * cost_per_run * rng.uniform(0.8, 1.25), 4),
                        )
                    )
            samples = quality_samples[title]
            q_value = samples[min(i * len(samples) // (live + 1), len(samples) - 1)]
            revenue = round(exp_revenue * ramp * partial * rng.uniform(0.7, 1.2), -2) if exp_revenue else None
            db.add(MonthlyMetric(use_case_id=uc.id, month=month, revenue=revenue, quality_value=q_value))

    # --- Archived ----------------------------------------------------------------
    uc = add(
        "Automatic moderation of forum posts",
        "Moderators review reported posts one by one. Volume peaks during big game releases.",
        "Jeuxvideo.com", "Publishing", "Jonas Weber", 2, 9000, (L, M, H, M), created=70, entered=50,
        status="declined",
        status_reason="Already covered by the moderation vendor contract renewed this year. Redirected to the community team.",
    )
    db.add(StageEvent(use_case_id=uc.id, kind="declined", from_stage="identified", to_stage="identified",
                      note=uc.status_reason, actor_id=admin.id, created_at=days_ago(50)))
    uc = add(
        "Voice-over generation for social clips",
        "Short clips are voiced by freelancers; booking and retakes slow down publishing.",
        "Webedia Creators", "Production", "Beatriz Costa", 45, 80, (M, M, H, L),
        stage="qualification", created=55, entered=30, status="on_hold",
        status_reason="Waiting for the legal position on synthetic voices.",
    )
    db.add(StageEvent(use_case_id=uc.id, kind="on_hold", from_stage="qualification", to_stage="qualification",
                      note=uc.status_reason, actor_id=admin.id, created_at=days_ago(30)))

    db.commit()


if __name__ == "__main__":
    from sqlalchemy import text

    from .main import run_migrations

    reset = "--reset" in sys.argv
    if reset:
        Base.metadata.drop_all(engine)
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    run_migrations()
    with SessionLocal() as session:
        if reset:
            seed(session)
            print("Demo data loaded.")
        else:
            print("Demo data loaded." if seed_if_empty(session) else "Database is not empty, nothing done.")
