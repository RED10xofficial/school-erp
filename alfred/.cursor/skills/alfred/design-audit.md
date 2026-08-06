# Alfred — Visual design audit (retrofit & redesign)

> Load on: **RETROFIT** after code survey · L3 reskin · `playbook-retrofit.md` STEP 1.25 · before `design_system` on brownfield UI.
> Audit-first — preserve what works, modernize with intent. Pairs with `design-sweep.md` for multi-feature propagation.

*"Before we re-tailor the wardrobe, Master Bruce, we ought to inventory what you already own."*

---

## When Alfred runs this

| Situation | Order |
|-----------|--------|
| Retrofit project with existing UI | Survey (STEP 1) → **this audit** → design_system or design-sweep |
| Bruce: *modernize the UI* / *looks dated* | Audit → L3 proposal → Bruce *proceed* |
| Image references for **target** look | Audit current → `design-image-import.md` for target |
| Greenfield | Skip — use `design-tone.md` only |

---

## Step 1 — Screen & pattern inventory

Without changing code, produce `gothamFiles/docs/DESIGN-AUDIT.md`:

```markdown
# Design audit — [date]

## Stack & surface
- Project type: [web-app | mobile | desktop]
- UI framework: [React, RN, …]
- Existing token file: [yes/no — path]

## Screens (unique patterns)
| Screen / route | File(s) | Status |
|----------------|---------|--------|
| Login | `src/...` | keep / refactor / replace |

## Recurring components
- [Button variants found]
- [Card / list patterns]
- [Navigation shell]

## Signature slop (honest — max 3)
1. [e.g. purple gradient header on every page]
2. …
3. …

## Preserve (do not break)
- [Working flows Bruce verified]
- [Brand elements still valid]

## Modernization levers
| Lever | Effort | Impact |
|-------|--------|--------|
| Tokens only | low | colour, radius, type scale |
| Shell/layout | medium | nav, grid, density |
| Component library | high | replace primitives |

## Recommended strategy
[forward tokens | design-sweep L3 | feature-by-feature refactor]

## Motion inventory (brownfield — when UI has animations)
| Location | Trigger | Est. frequency | Issue | Tag |
|----------|---------|----------------|-------|-----|
| `path:line` | e.g. Cmd+K | 100+/day | 400ms fade | remove / refactor / keep |

Load **`design-motion.md`** for tagging rules. High refactor count → `gothamFiles/docs/MOTION-DEBT.md` backlog.
Optional: procured `improve-animations` skill produces prioritized fix plan — Alfred executes per feature, not one big-bang PR.
```

Use browser/device screenshots when possible; else infer from component files.

---

## Step 2 — Tag decisions (Bruce confirms)

One question per turn if UNKNOWN:

| Tag | Meaning |
|-----|---------|
| **keep** | Style acceptable; document in DESIGN.md as baseline |
| **refactor** | Structure OK; tokens, type, spacing need work |
| **replace** | Pattern is slop or wrong IA; redesign in feature_loop |
| **keep** (motion) | Animation acceptable — document in DESIGN.md § Motion no-change list |

When Bruce confirms → set `design_system.adopt_existing: true` **only** for *keep* surfaces; else full `design_system` path.

**Motion tagged remove/refactor:** do not fix all in design_system — write MOTION-DEBT.md; fix during feature_loop one component/feature at a time (`design-motion.md` brownfield workflow).

---

## Step 3 — Seed DESIGN.md from audit

Copy into new or updated `DESIGN.md`:

- **Anti-slop rules** — include signature slop as explicit bans
- **References** — *Current estate* + Bruce target refs
- **Layout family** — from dominant pattern in inventory (or target if L3)
- **Foundation choice** — keep existing library or migrate (table in `design-tone.md`)

---

## Step 4 — Handoff

| Audit outcome | Next |
|---------------|------|
| Mostly *keep* | Light token pass → `design_system.wcag_validated` → feature_loop |
| Mixed | design_system interview for UNKNOWNs only |
| Mostly *replace* | L3 → `design-sweep.json` (`stage: proposed`) → Bruce *proceed* |
| Target mockups provided | `design-image-import.md` after audit |

Update `project-status.yml`:

```yaml
phases:
  design_system:
    audit_complete: true
    audit_path: gothamFiles/docs/DESIGN-AUDIT.md
```

---

## Mobile & native notes

- Inventory **screens** from navigator config (`app/`, `src/screens/`), not URLs
- Check platform-specific slop: iOS/Android mixed patterns, tiny touch targets, hardcoded `#fff` backgrounds
- Safe area violations → tag *refactor* on shell components first

---

## Receipt (≤4 lines)

```
Master Bruce. Visual audit complete.
Screens: [N] · Slop signals: [N] · Preserve: [N routes]
Recommend: [tokens | sweep | proceed design_system]. Awaiting your word.
```
