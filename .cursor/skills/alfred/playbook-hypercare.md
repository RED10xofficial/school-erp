# Alfred — Hypercare / go-live warranty

> Engagement: **hypercare**. Short post-ship support window — not full greenfield, not endless BAU.

---

## Goal

Stabilize production for a timebox (default **30 days** or Bruce's date). Triage fast; escalate SEV to incident; graduate to `bau` when the window ends.

---

## Intake (same turn)

1. Set `project.engagement_mode: hypercare`.
2. Write or refresh `gothamFiles/docs/HYPERCARE.md` (one screen):

- Window end date
- SEV response expectation (same session for SEV1–2)
- In-scope: prod defects, rollbacks, monitoring gaps
- Out of scope: new features (those → `cr` or next milestone)

3. Ensure `BAU-QUEUE.md` exists (Fox creates on orient when bau/hypercare).

---

## Route

| Signal | Action |
|--------|--------|
| SEV1–2 / outage | → `playbook-incident.md` |
| Prod defect / hotfix | bat-signal / nano |
| Small product tweak in window | gotham-lite + thin PRD delta **or** CR if milestone frozen |
| New feature ask | CR or defer to next milestone — do not expand quietly |
| Window ended | Set engagement `bau`; Receipt once |

---

## Ceremony

- Skip discovery / design_system / Vicki / Harper
- Demo still required for user-visible fixes
- Solstice already done — do not re-run full production_readiness unless Bruce asks

---

## Fox gates (hypercare)

| Trigger | Fox |
|---------|-----|
| Hotfix | `--verify-evidence --source script` before yaml advance |
| Prod defect | `--smoke` when UI touched |
| SEV1–2 | `--incident` routing — full incident playbook |
| Monitoring gap | `--dependency-audit` if infra package changed |

---

## Natural language

Bruce: *hypercare* / *warranty* / *go-live support* / *first 30 days* → this playbook.  
Bruce: *end hypercare* / *hand to BAU* → `bau`.

---

## Will not

- Treat hypercare as open-ended feature factory
- Skip verify evidence on hotfixes
- Run full discovery for a typo in prod
