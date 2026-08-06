# Alfred — Incident / SEV response

> Engagement: **incident**. Production emergency. Feature_loop pauses; bat-signal owns the fix.

---

## Severity

| SEV | Meaning | Bruce notify |
|-----|---------|--------------|
| **SEV1** | Total outage / data loss risk | Immediate; Alfred states freeze |
| **SEV2** | Major feature down / severe degrade | Immediate |
| **SEV3** | Limited impact / workaround exists | Same session |
| **SEV4** | Minor; can wait for BAU | Hand off to `playbook-bau.md` |

---

## Loop

1. **Declare** — set `project.engagement_mode: incident`, `incident.sev`, `incident.started_at`, and **`incident.prior_engagement`** (current mode before SEV — Fox CONCERNS if missing). Freeze non-incident feature work (Alfred will not advance other F-ids).
2. **Stabilize** — bat-signal: repro → failing test or probe → minimal fix → Fox verify.
   - Read `gothamFiles/docs/PLATFORM-OPS.md` § First 5 minutes + threshold matrix when `devops_required`
   - Read `gothamFiles/docs/RUNBOOK.md` + `COST-MODEL.md` if scaling/mitigation changes bill (inform Bruce)
3. **Communicate** — one status line each Receipt: impact, ETA if known, next action. No blame.
4. **Resolve** — Bruce *I approve* on fix evidence (or SEV4 → BAU queue). Set `incident.resolved_at` (ISO).
5. **Postmortem** (SEV1–SEV2 mandatory within 48h of resolve):

Write `gothamFiles/docs/incidents/INC-NNN-postmortem.md`:

- Timeline
- Impact
- Root cause (5 whys max)
- What went well / poorly
- Action items → `tech_debt[]` or F-ids / CRs

Fox: CONCERNS while postmortem missing after resolve; **FAIL** if >48h since `resolved_at` without a postmortem file.

6. **Restore** — set `project.engagement_mode` back to `incident.prior_engagement` (orientation exposes `incident_prior_engagement`). Clear `incident.sev` / dates when done.

---

## Hard rules

- Auth/billing/PII/migrations in the hot path still stop for Bruce before destructive apply
- No drive-by refactors during SEV1–2
- Postmortem actions must land in yaml/`tech_debt[]` — not chat-only

---

## Will not

- Run discovery or design_system during an open SEV1–2
- Mark resolved without verify evidence
- Leave engagement stuck on `incident` after resolve (always restore prior)
