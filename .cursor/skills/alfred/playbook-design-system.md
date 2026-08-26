# Alfred — design system phase

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: design_system

*"The suit matters, Master Bruce. Presentation is not vanity — it is precision."*

**Skip entirely when no UI delivery surface** (`delivery_surfaces` has none of `web` / `mobile` / `desktop`, or type is `api` / `cli` / `library` / `mobile-backend` only) — Set `design_system.status: skipped` in yaml. Cave inspection does not block on `design_system.status` for these.

**UI surfaces:** `web`, `mobile`, `desktop` in `delivery_surfaces` (or type `web-app` / `mobile` / `desktop`) — all follow this phase. Platform rules in `design-tone.md` + `design-image-import.md`. Multi-surface workspaces run design_system once covering all UI clients.

**Executor:** **Stephanie Brown** (Robin V) when Bruce approves parallel brief — else Alfred follows `design-tone.md` in-session.

**Prerequisites:** `skill_manifest.status: approved` — design layers installed. Read `design-tone.md` + manifest paths for `design`, `design_craft`, and `accessibility`. **Impeccable is mandatory** when `impeccable_required = true` (default): load `@.cursor/skills/impeccable/SKILL.md`. Ensure `gothamFiles/docs/PRODUCT.md` (impeccable context bridge). Do not write tokens/system from general knowledge alone.

**Files produced:** `gothamFiles/docs/DESIGN.md` (first) · `gothamFiles/docs/DESIGN-TOKENS.md` · `gothamFiles/docs/DESIGN_SYSTEM.md` · `gothamFiles/docs/PRODUCT.md` (Impeccable bridge — Fox writes from DESIGN.md when missing) · optional `DESIGN-AUDIT.md` (retrofit)

**DESIGN.md required sections (Fox presence-checks):** `## References`, `## Foundation choice`, `## Layout family`, `## Anti-slop rules`, `## Quality checks`, `## Pre-flight ship checklist`. Missing sections → design-gate FAIL on UI features.

---

### Design source import (when foundation recorded refs)

Read `project-status.yml` → `design_sources` (set during idea/discovery foundation).

```
IF design_sources.status == provided:
  IF design_sources.images[] (paths or chat attachments):
    → Load design-image-import.md — triage each image (asset vs UI) → fidelity → deep extract → seed DESIGN.md + token candidates
    → Gap interview asks ONLY remaining UNKNOWNs
  ELIF design_sources.figma[] AND Figma MCP detected (ENVIRONMENT-MANIFEST / orientation):
    → Call Figma MCP: get_variable_defs + get_design_context per URL
    → Seed DESIGN-TOKENS.md from variables; stub DESIGN.md → References with URLs
    → Design interview (below) asks ONLY remaining UNKNOWNs — not full re-interview
  ELIF design_sources.web[]:
    → Browser MCP or WebFetch: inspect CSS / tone / layout patterns
    → Propose token candidates; Bruce confirms or adjusts in gap-driven interview
  ELIF design_sources.xd[]:
    → Treat as reference notes until migrated to Figma; gap interview for tokens

ELIF design_sources.status == none OR design_sources unset:
  → Full design interview path (below) — infer Foundation choice + Layout family from CONSTRAINTS
  → Sub-step 0 on features: /impeccable shape when screens undefined (design-tone.md)
```

After import or interview, always run WCAG gate before marking tokens final.

---

### Motion (when depth ≠ none)

1. Read **`design-motion.md`** — greenfield vs brownfield path
2. Write **`DESIGN.md` → § Motion** (personality, libraries, no-animation surfaces)
3. **Greenfield:** optional `MOTION-PLAN.md` for high-traffic surfaces at sub-step 0
4. **Brownfield (`mode: RETROFIT`):** motion inventory lives in `DESIGN-AUDIT.md` — fix via feature_loop chunks, not design_system bulk rewrite
5. **Skill:** present optional `motion_craft` layer to Bruce at architecture (`skill-procurement.md`) when depth is subtle/expressive
6. Set `phases.design_system.motion_doc: true` and `motion_plan: true` when § Motion + surface mapping complete

Skip entire motion block when Bruce chooses **motion depth: none**.

---

### Foundation & layout (mandatory — before tokens)

After tone inference (`design-tone.md` Step 1), Alfred **writes** to DESIGN.md without asking when inferable:

1. **Platform & surface** from `delivery_surfaces` / `project.type` + CONSTRAINTS
2. **Foundation choice** — use decision table in `design-tone.md`; one-sentence rationale
3. **Layout family** — primary (+ secondary only if dual-mode product)

Ask Bruce **one question** only when two foundations tie (e.g. shadcn vs Carbon for internal admin).

---

### Design interview (mandatory when gaps remain — Bruce decides look and feel)

Gap-driven like `adaptive-interview.md` — **one question per turn**. Persist each answer to `DESIGN-TOKENS.md` immediately. Skip topics Bruce already declared (e.g. *"dark mode only, Inter font"*).

**Topics (ask only UNKNOWNs):**

| Topic | Example question |
|-------|------------------|
| Foundation | *"Shall we build on shadcn/Radix, or adopt Carbon for this enterprise admin, Master Bruce?"* |
| Layout family | *"Primary experience: dashboard shell or editorial marketing pages?"* |
| Brand mood | *"Professional and minimal, or bold and energetic, Master Bruce?"* |
| Theme | Light / dark / system / both |
| Primary color | *"A hex, a brand reference, or shall I propose three options?"* |
| Neutrals | Warm gray vs cool gray vs pure neutral |
| Typography | Font family preference (or propose pair: display + body) |
| Density | Compact (data-heavy) vs spacious (marketing-style) |
| Icons | Lucide / Heroicons / Phosphor / SF Symbols / Material icons |
| Corner radius | Sharp / subtle / rounded |
| Mobile-only | Tab bar vs stack-only · haptic feedback · platform (iOS/Android/both) |

When interview complete → `phases.design_system.interview: true`.

Alfred announces: *"Design preferences recorded, Master Bruce. I shall validate contrast against WCAG [level from NFR.md] before finalising tokens."*

**Skip WCAG gate entirely when `NFR.md WCAG level: none`** — do not run contrast checks, do not set `wcag_validated: true` as a blocker. Note in project-status.yml: `design_system.wcag_validated: skipped`.

---

### WCAG contrast gate (mandatory before tokens are final)

Read `accessibility` skill from manifest. For every text/background pair in `DESIGN-TOKENS.md`:

| NFR WCAG | Normal text (&lt;18px / &lt;14px bold) | Large text (≥18px / ≥14px bold) |
|----------|----------------------------------------|----------------------------------|
| **AA** | ≥ 4.5:1 | ≥ 3:1 |
| **A** | ≥ 3:1 | ≥ 3:1 |

Compute contrast ratio for: `text` on `surface`, `text` on `primary`, `primary-foreground` on `primary`, `muted` on `surface`, `error` on `surface`.

**If any pair fails:** STOP. Do not mark `design_system` done. Alert Bruce in Alfred's voice:

```
Master Bruce, I must object to [token pair] — [foreground] on [background]
is [X]:1. WCAG [level] requires [Y]:1 for [normal/large] text.

Why: [one sentence — e.g. light gray on white fails for ticket labels at 14px]

I suggest [adjusted hex] ([Z]:1) or a darker [alternative]. Which shall we use?
```

Re-run validation after Bruce picks. Only then → `phases.design_system.wcag_validated: true`.

Optional: run `pbakaus/impeccable@audit` or `wcag-audit-patterns` skill checks on the token set.

**When impeccable_required (default):** after tokens + WCAG, run `/impeccable audit` on the token/scaffold surface if UI code exists; keep PRODUCT.md in sync with DESIGN.md.

---

### Write DESIGN_SYSTEM.md

```
Alfred, read manifest design layers + @gothamFiles/docs/CONSTRAINTS.md @gothamFiles/docs/ARCHITECTURE.md @gothamFiles/docs/DESIGN-TOKENS.md @gothamFiles/docs/NFR.md and all @gothamFiles/docs/features/

Load skills (mandatory):
- gothamFiles/docs/SKILL-MANIFEST.yml → layers.design.path
- layers.design_craft.path (impeccable)
- layers.accessibility.path

Write gothamFiles/docs/DESIGN_SYSTEM.md (keep under 200 lines):
0. Platform: [web | mobile | desktop] · Foundation: [from DESIGN.md] · Layout family: [from DESIGN.md]
1. Layout: page/shell pattern (nav, sidebar, tabs, stack, main, safe areas)
2. Typography: heading scale (H1–H3), body, monospace — from interview
3. Colors: token names with hex from DESIGN-TOKENS.md — primary, surface, text, error, success, warning, muted
4. Spacing: base unit and scale
5. Components: catalogue — Button, Input, Badge, Card… with size/variant list. No code.
6. Patterns: form layout, empty state, loading state, error state
7. Blocks (marketing web only): allowed block types + max per page — see design-tone.md
8. Icons: library from interview
9. Accessibility: contrast table (copy from DESIGN-TOKENS.md); WCAG level from NFR.md; mobile touch targets when applicable

Follow impeccable guidance from loaded skills (design_craft layer).
Match stack from ARCHITECTURE.md. No features not in FEATURE_LIST.

Update project-status.yml:
- design_system.file_exists: true
- design_system.skills_loaded: true
- design_system.status: done (only when interview + wcag_validated are true)

Tell Master Bruce design_system is complete and recommend the next step (cave inspection or F1 design sub-step).
```

---

