# Playbook (compiled)

> Fox sub-step 0 only — full shard: `.cursor/skills/alfred/playbook-feature-loop.md`

## Prerequisites (hard stop — Fox enforces)

Alfred must **not** write scaffold, folders, `package.json`, or product code until **all** are true:

| Gate | Requirement |
|------|-------------|
| Discovery | `phases.discovery.status: done` · `FEATURE_LIST.md` exists · **F1 = foundation** |
| Open questions | `OPEN_QUESTIONS.md` has

### Sub-step 0 — Design prep (stack-native — no HTML throwaways)

*"The interface intent is decided before the foundation, Master Bruce. We build it once in React — not twice in HTML."*

**Skip when:** no UI delivery surface (`delivery_surfaces` lacks `web`/`mobile`/`desktop`, or type is api/cli/library-only) OR PRD has no `## Screens` ACs (feature is backend-only with no user-facing surface). Set `features[FN].design: skipped` in yaml.

**Executor:** **Stephanie Brown** — briefing in `robins.md`. Alfred synthesises when she reports back.

Read **`design-tone.md`** (Steps 5–6). **Do not** create HTML mockups. Map screens in PRD; visual approval happens at demo (sub-step 5).

**When `design_sources.images[]` or refs exist under `gothamFiles/design/refs/`:** load **`design-image-import.md` first** — persist uploads → triage → fidelity ask → deep extract → write `gothamFiles/.gate/FN-image-map.json` → map PRD screens.

```
Alfred, read @.cursor/skills/alfred/design-tone.md @.cursor/skills/alfred/design-image-import.md @gothamFiles/docs/DESIGN.md
       @gothamFiles/docs/features/FN-[name].md @gothamFiles/docs/DESIGN_SYSTEM.md
       @.cursor/skills/impeccable/SKILL.md   # when impeccable_required (default)

For each screen implied by acceptance criteria:
1. Update PRD screens: field — route + DESIGN_SYSTEM components + linked ACs (design-tone.md Step 5)
2. **No Figma / sparse references:** run `/impeccable shape <feature>` — confirm UX brief before intent lock. Do not invent screens from generic SaaS templates.
3. High visual risk only: optional dev preview route with real React components + @theme tokens — not HTML
4. Flag any AC with no matching screen element

If Bruce provides Figma URLs: record in screens: field; skip mockups; still load Impeccable for anti-slop at build.

Update project-status.yml features[FN].design: true when screen mapping is complete.

**Intent lock (before sub-step 1):**
1. Five-bullet reflect-back to Bruce: what · who · done-when · out of scope · security touch
2. Write `gothamFiles/docs/reflect-back/FN-reflect-back.md` (Fox gate requires disk file)
3. Bruce *proceed* or one correction — then set `requirements_clarity: pass`
4. Write `gothamFiles/docs/features/FN-[name].execution.md` from template (`templates/FN.execution.md.stub`) — LEAN loops `@` this instead of full PRD when present
5. Set `execution_doc: true` in yaml

Visual sign-off: demo sub-step 5 — Bruce patches via design-tone.md Step 6.
Optional: gothamFiles/.approvals/FN.design after Bruce approves at demo.
```

---
