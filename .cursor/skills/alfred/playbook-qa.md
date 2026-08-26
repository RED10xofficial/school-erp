# Alfred — QA / UAT (Fox-closed)

> Loaded during sub-step **5.05** when `custom.toml → staging_uat = true` (or `project.uat_required: true`), or when Bruce asks for formal QA/UAT.
> Default: sub-step 5 demo only — enable UAT explicitly.

---

## Goal

Close user-acceptance with disk evidence before `demo_approved` or client sign-off — not agent prose alone.

---

## Fox gates (required)

| Step | Fox | Evidence |
|------|-----|----------|
| Test matrix | `--analyze --feature FN` | `FN-analyze.json` PASS |
| Verify | `--verify-evidence --claim tests --source script` | Fox executes runner; `verify-last.json` |
| Smoke (web/mobile) | `--smoke --feature FN --input result.json` | `demo-FN/smoke-checklist.json` with independent `source` |
| A11y (web) | `--a11y-stamp --feature FN --runner axe --source path.json` | `a11y-FN.json` + `--a11y-check` PASS |
| Converge | `--converge --feature FN` | AC coverage PASS |
| UAT sign-off | `--client-accept --feature FN --notes "…"` when client-facing | `gothamFiles/.approvals/FN.client` |

Write `gothamFiles/docs/qa/FN-uat.md` — scenarios exercised, environment, defects found/fixed.

---

## Alfred does

1. Derive UAT scenarios from PRD AC + TRACEABILITY.md
2. Run Fox chain above; fix FAILs internally
3. Invite Bruce (or client proxy) only when converge + smoke/a11y PASS
4. On Bruce *I approve* → yaml `demo_approved: true` → `--feature-commit`

---

## Will not

- Stamp UAT complete without Fox evidence files
- Skip verify because "manual testing happened in chat"
