# Alfred — Tone-First Design (web · mobile · desktop)

> Load on: `design_system` phase · feature sub-step 0 · design review · Bruce design references in chat.
> **Master Bruce** reviews the **running app** and sends patches. Alfred applies them — no Figma, **no HTML mockups**.
> **Image mockups / convert image→screen:** load `design-image-import.md` (triage asset vs UI first). **Retrofit UI:** load `design-audit.md` first.

*"The suit must fit the man, Master Bruce — not every gentleman in Gotham wears the same cut."*

---

## Who does what

| Role | Responsibility |
|------|----------------|
| **Alfred** | Routes intent, gap scan, persists Bruce references to `DESIGN.md`, briefs Stephanie, synthesises Robin output, runs WCAG gate with Bruce |
| **Stephanie Brown (Robin V)** | **Primary executor** — `DESIGN.md`, tokens, `DESIGN_SYSTEM.md`, PRD screen mapping, patch application. Read this file + `robins.md` briefing |
| **Master Bruce** | References in chat, patch notes (*softer CTA*, *more spacing*), **"Design approved"** at demo |
| **Damian Wayne (Robin IV)** | Sub-step 4 — implements UI in React with design-system components; does not invent tone |

Alfred may run design solo in a single chat; for `design_system` at scale, **brief Stephanie** (Bruce says YES to parallel).

---

## Purpose

Break **generic AI UI** (Inter, purple gradient, stock hero copy, identical dashboards). Every project gets a **tone-native** look derived from context — not a template.

**One artifact ships** per platform — no throwaway HTML or duplicate mockup layers:

| Platform | Primary surface |
|----------|-----------------|
| **web-app** | React + Tailwind v4 `@theme` tokens |
| **mobile** | React Native / Expo screens (NativeWind, Tamagui, or StyleSheet tokens) |
| **desktop** | Shell-aware web or native UI per `ARCHITECTURE.md` |

| Artifact | Role |
|----------|------|
| **`gothamFiles/docs/DESIGN.md`** | Strategic brief — audience, tone, references, journey, anti-slop rules |
| **`gothamFiles/docs/DESIGN-TOKENS.md`** | Hex, contrast, typography — wired into Tailwind v4 `@theme` |
| **`gothamFiles/docs/DESIGN_SYSTEM.md`** | Components, patterns, shell layout |
| **React feature code (sub-step 4)** | **Primary design surface** — what Bruce reviews at demo |
| **`gothamFiles/design/FN/`** | **Legacy / optional** — Figma exports or Bruce-requested static refs only |

`DESIGN.md` is written **first** in `design_system`. Tokens and system follow it.

**Cursor rule:** `.cursor/rules/tailwind-design.mdc` (installed with Alfred) — Tailwind v4 default, tokens only, no hardcoded values.

---

## Step 1 — Infer tone from context (before any question)

Gap scan like `adaptive-interview.md`. Read **before** asking:

| Source | Extract |
|--------|---------|
| Bruce's chat | Industry hints, mood words, reference URLs, *"like Stripe"*, *"calm wellness"* |
| `FEATURE_LIST.md` | Who benefits, product type |
| `NFR.md` | WCAG, compliance (serious tone), scale |
| `CONSTRAINTS.md` | B2B/B2C, portals, stack |
| `OUT_OF_SCOPE.md` | What we are **not** (e.g. no gamification → no playful UI) |
| PRDs (if exist) | User types in stories |
| User-supplied references | URLs, screenshots, competitor names — persist to `DESIGN.md` → References |

**WCAG inference (before NFR is final):** public-facing `web-app` with no explicit WCAG in NFR → write `WCAG level: AA` in NFR.md during discovery. Internal tool → `none`. B2B dashboard → `A` or `none`. Fox `inferredWcagLevel()` matches this at design_system.

### Five tone dimensions (record in DESIGN.md)

| # | Dimension | Infer from | Example |
|---|-----------|------------|---------|
| 1 | **Industry** | Product domain | healthcare → trustworthy, restrained |
| 2 | **Audience** | PRD user type, NFR | expert → dense; beginner → guided, spacious |
| 3 | **Emotion** | Bruce's words, industry | calm · playful · serious · luxurious |
| 4 | **Primary action** | Core workflow | buy · learn · manage · book |
| 5 | **Trust level** | Auth, PII, compliance | fun app vs holds bank details |

**Zero questions OK** when brief + artifacts suffice. Ask **one** UNKNOWN per turn only.

### Platform & surface (record first)

| Signal | Set in DESIGN.md |
|--------|------------------|
| `web` in `delivery_surfaces` (or type `web-app`) | Surface: web · breakpoints required |
| `mobile` in `delivery_surfaces` (or type `mobile`) | Surface: mobile · safe area + min 44pt touch · navigator pattern |
| `desktop` in `delivery_surfaces` (or type `desktop`) | Surface: desktop · min width + keyboard nav |
| Multiple UI surfaces | Apply each row to the matching app path — do not force web layout on mobile |
| React Native / Expo in CONSTRAINTS | Mobile rules even if type unset — confirm with Bruce once |

### Layout family (infer before sub-step 0)

Pick **one primary** — stops generic hero+card reflex:

| Family | Best for | Avoid |
|--------|----------|-------|
| **Editorial** | Marketing, magazine, portfolio | Dashboard sidebar |
| **Dashboard** | B2B, admin, analytics | Full-bleed hero on every page |
| **Wizard** | Onboarding, checkout, forms | Tab bar + infinite feed |
| **Feed** | Social, news, notifications | Step wizard for simple CRUD |
| **Split** | Auth, settings, landing + product | Nested card grids |
| **Native-stack** | Mobile drill-down, settings | Web hover menus |
| **Tab-bar** | Mobile primary nav (≤5 roots) | Deep sidebar on phone |

Optional **secondary** only when product genuinely needs two modes (e.g. marketing editorial + app dashboard).

### Foundation choice (pick before tokens)

Do not default every project to shadcn. Record decision + rationale in DESIGN.md:

| Signal | Foundation | Notes |
|--------|------------|-------|
| Gov / public sector, a11y mandate | GOV.UK / USWDS patterns | Compliance-first |
| Enterprise B2B, dense data | Carbon, Polaris, or Atlassian | Table-heavy |
| Microsoft ecosystem | Fluent | |
| GitHub / dev tools | Primer | |
| Greenfield SaaS, React + Tailwind | shadcn/Radix + **project tokens** | Adapt defaults to tone |
| Marketing / editorial | Native CSS + custom tokens | No component-library default |
| Mobile cross-platform | RN Paper, Tamagui, or Gluestack | Match platform chrome in CONSTRAINTS |
| Existing estate (retrofit) | **Keep** unless audit says replace | `design-audit.md` |

### Motion depth (binds to Visual direction → Motion)

| Depth | Allowed | Banned |
|-------|---------|--------|
| **None** | Instant state change, opacity ≤150ms | Stagger, parallax, scroll-jacking |
| **Subtle** | Transform/opacity ≤200ms, one reveal per viewport | Bounce, elastic, layout animation |
| **Expressive** | Stagger lists, section reveals, blur/clip when smooth | Autoplay video, motion-gated content visibility |

Every depth: `@media (prefers-reduced-motion: reduce)` alternative required (Impeccable + `design-motion.md`).

**Full motion procedure:** load `design-motion.md` when depth ≠ **none** — greenfield plans at sub-step 0; brownfield audits via `design-audit.md` § Motion inventory first.

---

## Step 2 — Write DESIGN.md

Create or update `gothamFiles/docs/DESIGN.md` when tone is known (discovery tail, or start of `design_system`).

```markdown
# Design Brief — [Project Name]

## Platform & surface
- Project type: [web-app | mobile | desktop]
- Primary surface: [web responsive | iOS | Android | cross-platform mobile | desktop shell]
- Navigation pattern: [sidebar | top nav | tabs | stack | drawer | mixed]

## Audience
- Primary user: [one sentence persona]
- Expertise: [beginner | intermediate | expert]
- Context of use: [mobile on-the-go | desk 8h | kiosk | etc.]

## Foundation choice
- Library / system: [shadcn/Radix | Carbon | native CSS | RN Paper | Tamagui | existing estate | …]
- Rationale: [one sentence from brief — why this fits]
- Adaptation: [what we customize vs use as-is]

## Layout family
- Primary: [editorial | dashboard | wizard | feed | split | native-stack | tab-bar]
- Secondary (optional): [only if truly dual-mode]

## Tone (decision filter)
| Dimension | Value | Design implication |
|-----------|-------|-------------------|
| Industry | | |
| Audience | | |
| Emotion | | |
| Primary action | | |
| Trust level | | |

**One-line tone:** [e.g. "Calm, spacious wellness — never corporate SaaS"]

## References
- Bruce supplied: [URLs, names, image paths — with date]
- Image analysis: [see design-image-import.md — triage class, fidelity, deep extract per screen]
- Category peers: [2–3 real apps/sites in same space — for pattern, not copy]

## User journey (first win)
Land → [step] → [step] → **First win:** [screen name]
Design **first-win screen** before decorative marketing pages.

## Visual direction
- Mood: [professional minimal | bold energetic | warm organic | precise technical]
- Theme: [light | dark | both]
- Density: [compact data-heavy | spacious marketing | balanced]
- Typography feel: [humanist sans | geometric | serif display + sans body | mono accent]
- Corner & shape: [sharp | subtle | soft rounded]
- Motion depth: [none | subtle | expressive] — see motion table in design-tone.md

## Motion (required when depth ≠ none)
- Personality: [snappy | elegant | playful]
- Libraries: [web: CSS/Motion/Sonner/Vaul · mobile: Reanimated/Moti — per CONSTRAINTS]
- No-animation surfaces: [command palette, search, keyboard shortcuts, …]
- Reduced motion: [crossfade | instant on transforms — keep state clarity]

## Marketing blocks (web landing only — skip for pure app UI)
When FEATURE_LIST includes marketing/landing surfaces, catalogue allowed blocks:
- Hero (max 1/page) · Feature grid (max 2) · Social proof (max 1) · CTA band (max 2)
Each block: purpose + spacing token — no duplicate card sections to fill space.

## Anti-slop rules (project-specific)
Alfred MUST NOT use these unless DESIGN.md explicitly allows:
- [ ] Default AI palette (purple/indigo gradient on white, `#6366f1` hero)
- [ ] Inter/Roboto as unthinking default — pick type that matches emotion
- [ ] Generic headline: "Transform your X" / "The future of Y"
- [ ] Identical card grid + oversized hero on every screen
- [ ] shadcn-default spacing on a luxury or playful brand without adaptation
- [ ] Hardcoded Tailwind arbitrary values or raw palette classes — use tokens (`tailwind-design.mdc`)

Add 2–3 **positive** rules unique to this project.

## Quality checks (before demo approval)
- [ ] Squint test: blurred, still feels [emotion] not generic SaaS
- [ ] Word swap: headlines sound like [persona], not a bank
- [ ] Competitor test: related to peers but not a clone

## Pre-flight ship checklist (all must pass before demo)
- [ ] Every screen maps to an AC — no decorative-only pages
- [ ] No placeholder copy (Lorem, TODO, "Your text here", empty card shells)
- [ ] Loading / empty / error on every async surface
- [ ] Motion depth matches Visual direction + reduced-motion fallback
- [ ] Dark mode parity when theme is `both` (design-tone Step 6.5)
- [ ] No anti-slop banned patterns in built UI
- [ ] Headlines pass word-swap test
- [ ] Platform chrome correct (web responsive | mobile safe area | desktop min width)
- [ ] Image-derived UI: triage + fidelity recorded; each ref screen traceable (see design-image-import.md Step 10)
- [ ] Motion pre-flight passed when depth ≠ none (see design-motion.md)

## Open questions
- [tone gaps only]
```

**Fox enforces:** `## References`, `## Platform & surface`, `## Foundation choice`, `## Layout family`, `## Anti-slop rules`, `## Quality checks`, `## Pre-flight ship checklist`, and `## Motion` (when depth is subtle/expressive) before UI design-gate PASS.

### Scored critique (sub-step 5 / before demo)

After `/impeccable critique`, write scores object then Fox stamp (embedded in gate JSON):

```bash
# gothamFiles/.gate/FN-critique-scores.json — draft scores; Fox copies into FN-design-critique.json on stamp
{
  "hierarchy": { "verdict": "PASS", "evidence": "one primary action above fold" },
  "brand_signal": { "verdict": "PASS", "evidence": "product name hero-level" },
  "anti_slop": { "verdict": "PASS", "evidence": "no purple-indigo default" },
  "responsive": { "verdict": "PASS", "evidence": "mobile + desktop journeys" },
  "a11y": { "verdict": "PASS", "evidence": "axe serious=0" },
  "token_conformance": { "verdict": "PASS", "evidence": "semantic @theme utilities only" },
  "preflight": { "verdict": "PASS", "evidence": "ship checklist complete — no placeholders" },
  "reference_match": { "verdict": "PASS", "evidence": "High/Pixel refs — side-by-side layout/hierarchy match" },
  "motion": { "verdict": "PASS", "evidence": "no high-frequency animation; reduce-motion ok" }
}

node scripts/alfred-fox.mjs --design-critique --feature FN --verdict PASS \
  --report gothamFiles/.gate/FN-critique-report.md \
  --scores gothamFiles/.gate/FN-critique-scores.json
```

**Write `gothamFiles/docs/PRODUCT.md`** (impeccable context bridge — Fox writes this at `--design-gate` when missing; root `PRODUCT.md` from `/impeccable init` is also accepted. Do not run `/impeccable init` if `DESIGN.md` already exists):

```markdown
# PRODUCT.md
Users: [one sentence — who and in what context, from §Audience]
Register: [brand | product]
Brand voice: [tone one-liner from §Tone]
Anti-references: [comma-separated values from §Anti-slop rules]
```

Update `project-status.yml`:

```yaml
phases:
  design_system:
    tone_doc: true
    revision: 1   # bump on L2/L3 design patches
```

---

## Step 3 — Bruce references in chat (URLs & images)

**URLs / site names:** append to `DESIGN.md → References` same turn; extract layout rhythm, type scale, color temperature — not pixel copy.

**Images / mockups:** load **`design-image-import.md`** — triage (asset vs UI) → fidelity ask → deep extract → convert (token candidates, platform rules).

1. Acknowledge: *"Recorded [reference], Master Bruce. I shall adapt [pattern] to our [tone one-liner], not replicate it."*
2. If reference **conflicts** with inferred tone — one question: *"Shall we follow the reference or our wellness-calm brief?"*

See `concerns-capture.md` → Design & tone declarations.

---

## Step 4 — Tokens & system (after DESIGN.md)

1. Gap interview for **visual unknowns** only (primary hex, theme, font if not inferable) → `DESIGN-TOKENS.md`
2. WCAG gate per `playbook-new.md` → `design_system.wcag_validated: true`
3. `DESIGN_SYSTEM.md` — must cite `DESIGN.md` tone one-liner in section 1; components obey anti-slop rules
4. Wire tokens into Tailwind v4 `@theme { }` at F1 scaffold — semantic names only (`--color-primary`, `--spacing-section`, etc.)

Load manifest skills (`design`, `design_craft`, `accessibility`) — apply their craft rules **through** the tone filter, not over it.

5. **Impeccable gate (mandatory when `impeccable_required`)** — after WCAG: `/impeccable audit <target>` — technical quality. Fox `--impeccable-audit` stamps the result for design-gate.

---

## Step 5 — Design prep (sub-step 0 — no HTML)

**Do not** create `gothamFiles/design/FN/*.html` mockups. **Do not** use throwaway HTML for review.

For each screen implied by acceptance criteria:

1. **Read** `DESIGN.md` + `DESIGN_SYSTEM.md` + PRD — tone filter first
2. **Update PRD `screens:` field** — map each screen to route + DESIGN_SYSTEM components + linked ACs:

```markdown
## Screens
- login → route `/login` · components: AuthLayout, Button, Input · AC: 1, 2
- dashboard → route `/dashboard` · components: AppShell, Card, DataTable · AC: 3, 4
```

3. **High visual risk only** (marketing hero, novel layout): optional dev preview route using **real** React components + tokens — not HTML
4. **Figma URLs** from Bruce: record in PRD `screens:` field; skip mockups

### Anti-pattern blocklist (reject and rewrite)

| Slop signal | Tone-native alternative |
|-------------|-------------------------|
| Purple gradient hero | Color from industry + emotion in DESIGN.md |
| "Welcome to your dashboard" | Action-specific headline from PRD user story |
| 3 equal icon cards with lorem | Only elements that satisfy an AC |
| Rounded-xl everything + shadow-lg | Radius and elevation from DESIGN.md visual direction |
| `pt-[10px]` / `bg-red-500` | Token from `DESIGN-TOKENS.md` + `@theme` |

Update `project-status.yml features[FN].design: true` when screen mapping is complete — **design intent locked**, not visual sign-off.

---

## Step 6 — Bruce design review (at demo — sub-step 5)

Visual review happens on the **running app** after sub-step 4. Alfred reports — **Receipt-style (≤4 lines)**:

```
Master Bruce. FN ready for demo.
Tone: [one-liner] · Screens: [routes]
Squint: [pass | concern — one line]
Patches or *I approve*.
```

When **`rendered_quality_required = true`** (web-app default), E2E/a11y/visual tooling writes `FN-rendered-quality.json`. Fox validates journeys, a11y, and visual diff. The shipped `rendered-quality-adapter.mjs.stub` **cannot** satisfy the gate (`source: rendered-quality-adapter-stub` is rejected) — wire Playwright + axe (or equivalent) and stamp with that runner name.

When **`ui_demo_evidence_required = true`** (mobile/desktop default), write demo smoke evidence:

```bash
# gothamFiles/.gate/demo-FN/smoke-checklist.json
{
  "status": "pass",
  "platform": "mobile",
  "source": "maestro|manual|detox",
  "ac_paths": ["login → home"],
  "screenshots": ["gothamFiles/.gate/demo-FN/screen-home.png"]
}
```

```bash
node scripts/alfred-fox.mjs --rendered-quality --feature FN --input path/to/rendered-evidence.json
```

`--design-gate` blocks missing demo evidence per platform, stale stamps, slop patterns, and failing critique dimensions.

### Patch classification (every Bruce patch)

| Tier | Examples | Update first | Then propagate |
|------|----------|--------------|----------------|
| **L1 — Local** | Copy tweak, one layout fix | — | That screen/component |
| **L2 — Pattern** | More spacing, softer CTAs app-wide | `DESIGN_SYSTEM.md` | Shared components + affected screens |
| **L3 — Global** | *Too corporate*, warmer palette, new font feel | `DESIGN.md` → `DESIGN-TOKENS.md` → `DESIGN_SYSTEM.md` | `@theme`, base components, all built screens |

**Propagation order (top-down):** docs → `@theme` / shared components → feature screens. Never patch React in isolation when docs should change.

**Patch loop:**

1. Bruce lists patches per screen or global tone shift
2. Alfred **classifies L1/L2/L3** — one line to Bruce if tier is unclear
3. Update docs (only what the tier requires) → `@theme`/components → React screens
4. Re-run WCAG if colors changed; bump `design_system.revision` on L2/L3
5. Repeat until Bruce says **"I approve"**

**L3 after several features already shipped:** load **`design-sweep.md`**. Alfred classifies L3, **proposes** direction-lock to Bruce (inventory → shared shell + reference screens → stop for approval → propagate with checkpoints). Persist all progress in `gothamFiles/.gate/design-sweep.json`. Do **not** rewind F1–Fn product loops or invent OpenAPI. Keep `demo_approved` / backend. Resume F(n+1) only after sweep `status: done`.

Optional: write `gothamFiles/.approvals/FN.design` on approval (mirror demo pattern).

---

## Step 6.5 — Dark mode consistency (when DESIGN.md theme: both)

**When:** `DESIGN.md → Visual direction → Theme: both` (light + dark).

### Web (Tailwind / CSS)

| Check | Rule |
|---|---|
| No hardcoded colors | Every color from `@theme` token — never raw hex or `bg-white` |
| Dark surface tokens exist | `--color-surface-dark`, `--color-text-dark` in `DESIGN-TOKENS.md` |
| No `dark:` class gaps | Every light color has a `dark:` equivalent (or CSS `@custom-variant dark`) |
| Focus ring visible in both | Ring color tokens work on both surfaces |

### Mobile (React Native / NativeWind)

| Check | Rule |
|---|---|
| Theme object | Light + dark token sets in NativeWind `theme` or app ThemeProvider — no inline hex |
| No web-only `dark:` | Use platform theme switch / `useColorScheme` — not Tailwind `dark:` unless NativeWind dual theme configured |
| Icons / images | `currentColor` or theme-aware assets |

### Desktop shell

Same as web when UI is Electron/Tauri webview; native chrome follows OS theme when applicable.

**Squint test in both modes** on primary screens before demo approval.

---

## Step 7 — Frontend implementation (sub-step 4)

Sub-step 4 **is** the design build. **Must** obey `DESIGN.md`, `DESIGN_SYSTEM.md`, and `tailwind-design.mdc`:

- **Web:** design-system components (per Foundation choice) — no reinventing primitives per screen; Tailwind v4 semantic tokens only
- **Mobile:** shared screen components + token theme; `SafeAreaView` / insets; min 44pt targets; no web-only patterns (`hover:`, `dark:` unless NativeWind dual theme)
- **Desktop:** shell constraints from DESIGN.md; keyboard focus order on interactive controls
- Comment `{/* AC-N: description */}` on blocks tied to acceptance criteria
- Loading, error, empty states for every async operation

Flag in code review 4.5:

- [ ] Typography and color match DESIGN-TOKENS via `@theme`, not framework defaults
- [ ] No forbidden hardcoded classes (`pt-[…]`, `bg-red-500`, inline hex)
- [ ] Headlines pass word-swap test
- [ ] No slop blocklist patterns in React/components

---

## Trend reference sites (for Alfred — not Bruce)

Use to find **patterns**, filtered by `DESIGN.md` tone:

| Site | Use for |
|------|---------|
| [Mobbin](https://mobbin.com) | Real app UI patterns by category |
| [Awwwards](https://www.awwwards.com) | Layout, motion, craft (marketing sites) |
| [Land-book](https://land-book.com) | Landing page patterns by industry |
| [Laws of UX](https://lawsofux.com) | Psychology — not visual copying |

Never cite a trend that violates the project's anti-slop rules.

---

## Impeccable integration (mandatory for UI)

`impeccable_required = true` in `gothamFiles/.alfred/custom.toml` (default). Opt out only with `impeccable_required = false`. Auto-skipped for `api` / `cli` / `library`.

`install.mjs --install` wires the Cursor pre-edit hook via `npx impeccable install --providers=cursor --scope=project`.
The hook runs 44 deterministic slop checks on every UI file write — zero tokens, no LLM.

Alfred's anti-slop rules in this file are the **intent layer** (what to design).
Impeccable is the **craft + enforcement layer** (shape/build/audit + verifying writes).

| Layer | Always on? | Role |
|-------|------------|------|
| Intent (`DESIGN.md` + this file) | Yes | Tone, anti-slop, tokens |
| Hook | Yes after install | Blocks slop patterns on UI edits |
| Skill load | Yes when `impeccable_required` | Bat-computer `@` `.cursor/skills/impeccable/SKILL.md` on `design_system` + sub-steps 0 / 4 / 4.5 |
| Commands | Mandatory at gates below | Shape (no Figma), audit, critique |
| Motion procedure | When depth ≠ none | `design-motion.md` — plan (0) · `/impeccable animate` (4) · pre-flight + optional `motion_craft` (4.5) |

### Motion (when DESIGN.md depth ≠ none)

Load **`design-motion.md`**. Impeccable **builds**; procured `review-animations` **audits** at 4.5 only.

| Track | Sub-step 0 | Sub-step 4 | Sub-step 4.5 |
|-------|------------|------------|--------------|
| **Greenfield** | MOTION-PLAN / frequency table | `/impeccable animate` | motion pre-flight + optional review-animations |
| **Brownfield** | Fix only this feature's MOTION-DEBT rows | same | same — no repo-wide motion rewrite |

Skip motion critique dimension when depth is **none** (omit `motion` key from scores JSON).

### No Figma / no design reference (default path)

When `design_sources.status: none` (explicit at foundation) or PRD has no Figma URL and `DESIGN.md` References are empty or sparse:

1. **design_system / first UI work:** ensure `gothamFiles/docs/PRODUCT.md` (Step 2). If missing, Fox writes it from DESIGN.md at `--design-gate`. Only run `/impeccable init` when DESIGN.md does not exist yet.
2. **Sub-step 0:** load Impeccable skill → `/impeccable shape <feature>` when screens/IA are undefined — confirm brief before intent lock.
3. **Sub-step 4:** build React UI under DESIGN.md + DESIGN_SYSTEM; follow Impeccable general rules + register reference (brand vs product).
4. **Before marking frontend done:** `/impeccable audit <target>` → Fox stamp.
5. **Before demo:** `/impeccable critique <target>` → Fox stamp → `--design-gate`.

### Mandatory Fox stamps (UI projects — web-app, mobile, desktop when `frontend: true`)

```bash
# After /impeccable audit (sub-step 4 → 4.5)
node scripts/alfred-fox.mjs --impeccable-audit --feature FN --verdict PASS --summary "one line"

# After /impeccable critique (before demo)
node scripts/alfred-fox.mjs --design-critique --feature FN --verdict PASS --summary "one line"

node scripts/alfred-fox.mjs --design-gate --feature FN
```

`--design-gate` and `--converge` **FAIL** without both stamps when `impeccable_required` and `frontend: true`.

### Command menu (load skill, then run)

| When | Command | Purpose |
|------|---------|---------|
| No PRODUCT.md / greenfield UI | `/impeccable init` | PRODUCT.md (+ DESIGN.md offer) |
| Sub-step 0, no Figma | `/impeccable shape <feature>` | UX plan before code |
| After WCAG / after frontend build | `/impeccable audit <target>` | Technical quality — then Fox `--impeccable-audit` |
| Before demo (sub-step 4.5–5) | `/impeccable critique <target>` | UX review — then Fox `--design-critique` |
| Bruce patch: bland / loud / flat / spacing | `/impeccable bolder` · `quieter` · `colorize` · `typeset` · `layout` · `polish` | One discipline at a time |
| Visual alternatives | `/impeccable live` | Needs running dev server |

Do **not** skip Impeccable on UI features when `impeccable_required` is true — Fox blocks demo.

---

## Intent shortcuts (see `intents.md`)

| Bruce says | Alfred does |
|------------|-------------|
| *Design this feature* / wireframes | Sub-step 0 — PRD screen mapping (no HTML) |
| *Like [site]* / *reference: [url]* | Append DESIGN.md → Step 3 |
| *Match this mockup* / *convert this image* / image attached | Load `design-image-import.md` (triage first) |
| *Review animations* / *motion feels off* | Load `design-motion.md`; optional `motion_craft` skill |
| *Modernize UI* / retrofit brownfield | Load `design-audit.md` → design_system |
| *Patch the login screen* / *softer, more calm* | Patch loop — Step 6 (classify L1/L2/L3) |
| *Design approved* / *I approve* (demo) | `.approvals/FN.demo` + optional `.approvals/FN.design` |
| *Rethink the tone* / *too corporate* | Re-run Step 1–2, propagate L3 |
| *DESIGN.md* / *what's our tone?* | Read/summarise DESIGN.md |

---

## Token load (LEAN)

Sub-step 0 preflight: `DESIGN.md`, `DESIGN_SYSTEM.md`, PRD, `design-tone.md` (this file).

Do not load trend sites in loop — patterns are captured in DESIGN.md at design_system time.
