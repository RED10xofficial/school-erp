# Alfred — design system phase

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: design_system

*"The suit matters, Master Bruce. Presentation is not vanity — it is precision."*

**Skip entirely when `project.type` is `api` / `cli` / `library`** — no UI means no design system. Set `design_system.status: skipped` in yaml. Cave inspection does not block on `design_system.status` for these types.

**Executor:** **Stephanie Brown** (Robin V) when Bruce approves parallel brief — else Alfred follows `design-tone.md` in-session.

**Prerequisites:** `skill_manifest.status: approved` — design layers installed. Read `design-tone.md` + manifest paths for `design`, `design_craft`, and `accessibility`. **Impeccable is mandatory** when `impeccable_required = true` (default): load `@.cursor/skills/impeccable/SKILL.md`. Ensure `PRODUCT.md` at project root (impeccable context bridge). Do not write tokens/system from general knowledge alone.

**Files produced:** `gothamFiles/docs/DESIGN.md` (first) · `gothamFiles/docs/DESIGN-TOKENS.md` · `gothamFiles/docs/DESIGN_SYSTEM.md`

**DESIGN.md required sections (Fox presence-checks):** `## References`, `## Anti-slop rules`, `## Quality checks` (squint / word-swap / competitor). Missing sections → design-gate FAIL on UI features.

---

### Design source import (when foundation recorded refs)

Read `project-status.yml` → `design_sources` (set during idea/discovery foundation).

```
IF design_sources.status == provided:
  IF design_sources.figma[] AND Figma MCP detected (ENVIRONMENT-MANIFEST / orientation):
    → Call Figma MCP: get_variable_defs + get_design_context per URL
    → Seed DESIGN-TOKENS.md from variables; stub DESIGN.md → References with URLs
    → Design interview (below) asks ONLY remaining UNKNOWNs — not full re-interview
  ELIF design_sources.web[]:
    → Browser MCP or WebFetch: inspect CSS / tone / layout patterns
    → Propose token candidates; Bruce confirms or adjusts in gap-driven interview
  ELIF design_sources.xd[]:
    → Treat as reference notes until migrated to Figma; gap interview for tokens

ELIF design_sources.status == none OR design_sources unset:
  → Full design interview path (below) — same as pre-import Alfred
  → Sub-step 0 on features: /impeccable shape when screens undefined (design-tone.md)
```

After import or interview, always run WCAG gate before marking tokens final.

---

### Design interview (mandatory when gaps remain — Bruce decides look and feel)

Gap-driven like `adaptive-interview.md` — **one question per turn**. Persist each answer to `DESIGN-TOKENS.md` immediately. Skip topics Bruce already declared (e.g. *"dark mode only, Inter font"*).

**Topics (ask only UNKNOWNs):**

| Topic | Example question |
|-------|------------------|
| Brand mood | *"Professional and minimal, or bold and energetic, Master Bruce?"* |
| Theme | Light / dark / system / both |
| Primary color | *"A hex, a brand reference, or shall I propose three options?"* |
| Neutrals | Warm gray vs cool gray vs pure neutral |
| Typography | Font family preference (or propose pair: display + body) |
| Density | Compact (data-heavy) vs spacious (marketing-style) |
| Icons | Lucide / Heroicons / Phosphor / other |
| Corner radius | Sharp / subtle / rounded |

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
1. Layout: page shell pattern (nav, sidebar, main, footer)
2. Typography: heading scale (H1–H3), body, monospace — from interview
3. Colors: token names with hex from DESIGN-TOKENS.md — primary, surface, text, error, success, warning, muted
4. Spacing: base unit and scale
5. Components: catalogue — Button, Input, Badge, Card… with size/variant list. No code.
6. Patterns: form layout, empty state, loading state, error state
7. Icons: library from interview
8. Accessibility: contrast table (copy from DESIGN-TOKENS.md); WCAG level from NFR.md

Follow ui-ux-pro-max + impeccable guidance from loaded skills.
Match stack from ARCHITECTURE.md. No features not in FEATURE_LIST.

Update project-status.yml:
- design_system.file_exists: true
- design_system.skills_loaded: true
- design_system.status: done (only when interview + wcag_validated are true)

Tell Master Bruce design_system is complete and recommend the next step (cave inspection or F1 design sub-step).
```

---

