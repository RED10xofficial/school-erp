# Playbook (compiled)

> Fox sub-step 4 only — full shard: `.cursor/skills/alfred/playbook-feature-loop.md`

## Prerequisites (hard stop — Fox enforces)

Alfred must **not** write scaffold, folders, `package.json`, or product code until **all** are true:

| Gate | Requirement |
|------|-------------|
| Discovery | `phases.discovery.status: done` · `FEATURE_LIST.md` exists · **F1 = foundation** |
| Open questions | `OPEN_QUESTIONS.md` has

### Sub-step 4 — Frontend loop

*"The interface is what Master Bruce shows the world. Make it count."*

**Skip when:** `project.type: api / cli / library` OR this specific feature has no screen ACs (pure backend endpoint, background job, webhook handler). Set `features[FN].frontend: skipped` in yaml — not false.

**Patrol mode** (same as sub-step 2): `sequential_dispatch: true` → implement pending frontend tasks in this chat one at a time (no Task fan-out); `Fox --tasks --pass Tn` after each. Else when `wave_opportunity` set → one fresh Task per pending entry → `--pass` → `--wave-barrier` (auto on last pass).

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml @gothamFiles/docs/DESIGN_SYSTEM.md @gothamFiles/docs/DESIGN-TOKENS.md @gothamFiles/docs/CONSTRAINTS.md
(After architecture: use @.agents/skills/[project]/SKILL.md)

Before implementing: read `context7.md` → query Context7 MCP for the selected UI framework, styling system, router, state library, etc. if MCP available.
When the selected stack uses Tailwind, read `.cursor/rules/tailwind-design.mdc` — Tailwind v4 default, semantic tokens only.

Implement FN frontend — **primary design surface** (selected project stack; no throwaway mockups):
- Screens and UI units for FN only — per PRD screens: mapping
- Keep handwritten source files at or below 300 lines; split by responsibility before the limit
- One primary UI unit per file using the selected framework's native convention (component, view, widget, screen, page, or equivalent), including private helpers
- **Follow CONSTRAINTS.md:** feature-sliced structure, state library, Tailwind v4 CSS-first + `@theme` tokens
- Use DESIGN_SYSTEM components throughout — no one-off primitives per screen
- **No hardcoded styling:** no arbitrary values (`pt-[10px]`), no raw palette (`bg-red-500`), no inline hex — tokens only
- API calls matching gothamFiles/openapi/fN.yaml exactly — no invented endpoints
- Follow DESIGN_SYSTEM.md: layout, components, spacing, patterns
- `{/* AC-N: description */}` comments on blocks tied to acceptance criteria
- Loading, error, and empty states for every async operation
- WCAG level from NFR.md — apply to all interactive elements
- If NFR.md i18n = Y: all user-visible strings must use the i18n library — no hardcoded text

Alfred, flag any API call not in gothamFiles/openapi/fN.yaml.
Alfred, flag any hardcoded Tailwind value or missing token.
Alfred, flag any hardcoded string if i18n = Y.
No screens for other features.
Stop when: build passes and smoke test for FN is green.

**Impeccable audit (mandatory when impeccable_required — default):**
1. Load @.cursor/skills/impeccable/SKILL.md → `/impeccable audit` on FN screens/routes
2. Fix P0/P1 findings (or rework via polish/typeset/colorize/layout)
3. Stamp: `node scripts/alfred-fox.mjs --impeccable-audit --feature FN --verdict PASS --summary "one line"`
Do not set frontend: true without the audit stamp when impeccable_required — Fox design-gate blocks demo.

Update project-status.yml features[FN].frontend: true
```

---
