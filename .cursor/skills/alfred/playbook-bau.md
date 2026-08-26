# Alfred — BAU / maintenance / LTS

> Engagement: **bau**. Steady-state intake — not a greenfield pipeline every week.

---

## Goal

Triage fast; ceremony off by default. Escalate only when blast radius demands it.

---

## Intake

1. Set `project.engagement_mode: bau`. Fox ensures `BAU-QUEUE.md` on orient (`bau_queue_depth` in orientation).
2. Append to `gothamFiles/docs/BAU-QUEUE.md` (create if missing):

```markdown
| ID | Opened | Summary | Priority | Track | Status |
|----|--------|---------|----------|-------|--------|
| BAU-014 | 2026-07-23 | … | P2 | bat-signal | open |
```

3. Priority: P0 prod-block · P1 user-facing broken · P2 degrade · P3 chore/debt.

---

## Route

| Priority / size | Track | Notes |
|-----------------|-------|-------|
| P0 | → `playbook-incident.md` if outage; else bat-signal | Freeze non-P0 work |
| P1–P2 small | nano / bat-signal | Max 5 iters |
| P1–P2 product change | gotham-lite | Thin PRD delta |
| P3 debt | schedule into milestone or CR | Weekly debt budget from `tech_debt[]` |
| Security hardening / CVE / pen-test fix | P0–P1 → bat-signal or gotham-lite | Log CVEs in DEPENDENCY_AUDIT / `tech_debt[]`; demo if user-visible |
| a11y remediation program | gotham-lite | Thin PRD + Fox `--a11y-check` evidence per touched surface |

---

## Cadence (Alfred offers weekly when bau)

1. Drain P0/P1
2. One debt item from triage matrix (impact × effort)
3. Dependency audit if > 30 days since last
4. Receipt: queue depth + oldest P1 age

**Post-ship entry:** when `post_ship.status: done` or Bruce *maintenance mode* → set `engagement_mode: bau` and run this cadence (`workflow-calibration.md` §18–20).

---

## Ceremony

- Skip design_system, Vicki, Harper unless UI product change
- `skip_observability_lite` default on
- Demo still required for user-visible fixes

---

## Fox gates (BAU)

| Trigger | Fox |
|---------|-----|
| Any code change | `--verify-evidence --source script` (Fox executes runner) |
| User-visible fix | `--smoke` + `--converge` before demo |
| Security/CVE | `--dependency-audit` · `--secret-scan` |
| a11y regression | `--a11y-stamp` + `--a11y-check` |
| Skip observability/backend | `--skip-field --field observability --reason "…"` (artifact required) |

---

## Will not

- Run full discovery for a typo fix
- Let P0 sit behind milestone planning
