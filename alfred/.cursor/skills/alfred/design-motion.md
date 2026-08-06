# Alfred — Motion & animation (web · mobile · desktop)

> Load when: `DESIGN.md` motion depth ≠ **none** · sub-steps **0 / 4 / 4.5** · `design_system` · brownfield motion audit.
> **Build:** Impeccable `/impeccable animate` + this shard. **Audit (optional):** procured `motion_craft` skill (`review-animations`).
> Philosophy distilled from [Emil Kowalski — Great Animations](https://emilkowal.ski/ui/great-animations) — Alfred-native procedure, not a third UI framework.

*"Motion should feel inevitable, Master Bruce — not ornamental."*

---

## Role split (avoid doctrine collision)

| Layer | Tool | When |
|-------|------|------|
| **Intent** | `DESIGN.md` → Motion + `design-tone.md` depth/personality | design_system |
| **Procedure** | **This file** | sub-step 0 plan · sub-step 4 implement · 4.5 gate |
| **Implementation** | Impeccable `/impeccable animate` | sub-step 4 polish |
| **Motion audit** | `motion_craft` layer (`review-animations`) if procured | sub-step 4.5 only — never co-primary with Impeccable on same turn |

Skip this entire shard when `DESIGN.md → Visual direction → Motion depth: none`.

---

## Greenfield vs brownfield

| Track | When | Alfred does |
|-------|------|-------------|
| **Greenfield** | `mode: NEW` · no legacy UI | design_system writes `DESIGN.md` § Motion → sub-step 0 **motion plan** per screen → sub-step 4 implement → 4.5 gate |
| **Brownfield** | `mode: RETROFIT` · existing UI | `design-audit.md` **motion inventory** first → tag keep/refactor/remove per animation → fix in feature_loop chunks, not big-bang |
| **L3 reskin** | `design-sweep.json` active | Motion tokens + shared components propagate **with** design tokens — checkpoint per screen group |

**Brownfield rule:** never rewrite every animation in one PR. One feature or one shared component (Toast, Drawer, TabBar) per checkpoint — Bruce *continue* between chunks.

---

## Step 0 — Should it animate? (frequency table)

Before writing animation code, classify **how often** the user sees it:

| Frequency | Examples | Decision |
|-----------|----------|----------|
| **100+/day** | Command palette, search focus, keyboard shortcuts, tab switch via hotkey | **No animation. Ever.** |
| **Tens/day** | List row hover, sidebar toggle, filter chips | Remove or ≤150ms opacity only |
| **Occasional** | Modal, drawer, toast, route change | Standard motion (see duration table) |
| **Rare / first-time** | Onboarding, empty-state delight, success celebration | May add expressive motion |

**Never animate keyboard-initiated actions** — they feel slow when repeated (Raycast: no open animation = correct).

Record per surface in PRD or `gothamFiles/docs/MOTION-PLAN.md` (optional, ≤80 lines):

```markdown
| Surface | Frequency | Animate? | Notes |
|---------|-----------|----------|-------|
| Command palette | 100+/day | no | instant |
| Settings drawer | occasional | yes | 250ms ease-out |
```

Greenfield: write plan at sub-step 0. Brownfield: derive from audit inventory.

---

## DESIGN.md — Motion section (required when depth ≠ none)

```markdown
## Motion
- Depth: [none | subtle | expressive] — from Visual direction
- Personality: [snappy | elegant | playful] — maps to easing/duration below
- Libraries (web): [CSS transitions | WAAPI | Motion | Sonner/Vaul per pick-ui-library] — from CONSTRAINTS
- Libraries (mobile): [Reanimated | LayoutAnimation | Moti] — native driver for transform/opacity
- No-animation surfaces: [command palette, search, …] — from frequency table
- Reduced motion: crossfade or instant; never zero comprehension aids
```

### Personality → defaults

| Personality | Web easing | Typical duration | Mobile |
|-------------|------------|------------------|--------|
| **Snappy** (B2B, tools) | `ease-out` + strong curve | UI ≤300ms | `withTiming` 200ms or light spring |
| **Elegant** (luxury, toasts) | `ease` (not ease-out) | 300–400ms modals | softer spring, low bounce |
| **Playful** (consumer) | springs, subtle bounce 0.1–0.2 | stagger 30–50ms | `withSpring` bounce ≤0.25 |

---

## Web implementation rules

### Easing (never default CSS `ease-in` on UI — feels sluggish)

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
```

| Action | Easing |
|--------|--------|
| Enter / exit | ease-out |
| Move on screen | ease-in-out |
| Hover / color | ease |

### Duration

| Element | ms |
|---------|-----|
| Button press | 100–160 |
| Tooltip / popover | 125–200 |
| Dropdown | 150–250 |
| Modal / drawer | 200–500 |
| **Rule:** most product UI **≤300ms** |

### Physicality

- Never `scale(0)` — use `scale(0.92–0.97)` + `opacity: 0`
- Popovers: `transform-origin` at trigger; **modals** stay `center`
- `:active` on pressables: `scale(0.97)` ~160ms

### Performance

- Prefer **transform + opacity** (composite-only)
- **Route/tab changes under load:** CSS or WAAPI over rAF — main-thread Motion drops frames while fetching
- Framer Motion GPU path: `animate={{ transform: "translateX(100px)" }}` not shorthand `x`/`y` when perf-critical
- Dynamic stacks (toasts): **CSS transitions** or `@starting-style` — **not keyframes** (not interruptible)

### Interruptibility

- Toasts, toggles, rapid open/close → transitions retarget mid-flight
- Gestures (drag dismiss) → springs / Reanimated / Motion with interrupt support

### Accessibility

```css
@media (prefers-reduced-motion: reduce) {
  .element { transition: opacity 150ms ease; } /* drop transform motion */
}
```

Gate hover motion: `@media (hover: hover) and (pointer: fine) { … }`

---

## Mobile implementation rules (React Native / Expo)

| Web mistake | Mobile fix |
|-------------|------------|
| `:hover` animations | **Press** states only — `Pressable` opacity/scale |
| `prefers-reduced-motion` | `AccessibilityInfo.isReduceMotionEnabled()` / Reanimated `ReduceMotion` |
| CSS transitions | **Reanimated** `withTiming` / `withSpring` on UI thread |
| Animate width/height | LayoutAnimation or shared transitions — avoid JS-thread layout every frame |
| Springs everywhere | Snappy product UI: timing often beats bouncy springs |

**Native driver:** only `transform` and `opacity` run on UI thread — same rule as web composite.

**Test gestures on a physical device** — simulators miss swipe velocity and damping.

---

## Greenfield workflow

```
design_system
  → Write DESIGN.md § Motion (depth + personality + no-animation list)
  → Optional: npx skills add emilkowalski/skills --skill find-animation-opportunities (motion_craft layer)
  → Seed MOTION-PLAN.md for high-traffic surfaces

sub-step 0
  → Load this file + MOTION-PLAN
  → Map PRD screens → motion tier (frequency table)
  → /impeccable shape when IA + motion unclear

sub-step 4
  → Implement UI + motion per plan
  → /impeccable animate <target> for polish

sub-step 4.5
  → Self-check motion pre-flight (below)
  → If motion_craft procured: run review-animations skill (audit only)
  → /impeccable critique + Fox stamp (include motion score dimension)
```

Set `phases.design_system.motion_plan: true` when MOTION-PLAN or § Motion surface mapping complete. Also set `motion_doc: true` in yaml.

---

## Brownfield workflow

```
RETROFIT STEP 1.25 (design-audit.md)
  → Add ## Motion inventory to DESIGN-AUDIT.md (file:line, frequency, verdict)
  → Optional: motion_craft → improve-animations skill for prioritized fix list

design_system (if tokens/shell change)
  → Update DESIGN.md § Motion — target personality
  → Do NOT delete working motion tagged "keep" without Bruce approval

feature_loop (per feature or component)
  → Fix only animations touching this feature's routes/components
  → Shared components (Toast, Nav): one L2 checkpoint — update DESIGN_SYSTEM.md first

L3 design-sweep
  → Propagate motion personality to @theme / shared motion tokens (--ease-out, duration-*)
  → Re-verify keyboard paths still have zero animation after sweep
```

### Motion inventory template (brownfield)

```markdown
## Motion inventory
| Location | Trigger | Est. frequency | Issue | Tag |
|----------|---------|----------------|-------|-----|
| `src/App.tsx:42` | Cmd+K open | 100+/day | 400ms fade | **remove** |
| `components/Drawer.tsx` | menu tap | occasional | layout animation | **refactor** → transform |
| Sonner toasts | submit | occasional | ok | **keep** |
```

Tags: **keep** · **refactor** (duration/easing/perf) · **remove** · **replace**

Write `gothamFiles/docs/MOTION-DEBT.md` when refactor/remove count > 5 — prioritized backlog, not blocking feature_loop unless Bruce says motion-first.

---

## Motion pre-flight (sub-step 4.5 — extend design-tone checklist)

- [ ] No animation on 100+/day surfaces (keyboard, palette, search)
- [ ] UI transitions ≤300ms unless DESIGN.md says elegant/marketing
- [ ] Reduced-motion path verified (web + mobile)
- [ ] No content gated on animation-only reveal (Impeccable rule)
- [ ] Toasts/modals interruptible — no keyframe-only stacks
- [ ] Route change: no jank under simulated slow 3G / busy main thread (web)
- [ ] Mobile: gestures tested on device if drawer/swipe present

Fox critique JSON — add dimension:

```json
"motion": { "verdict": "PASS", "evidence": "palette instant; drawer 250ms ease-out; reduce-motion crossfade" }
```

---

## Skill procurement (`motion_craft` layer — optional)

| Project | Recommend | Package |
|---------|-----------|---------|
| Greenfield consumer/marketing UI | find-animation-opportunities | `emilkowalski/skills@find-animation-opportunities` |
| Any UI with motion depth ≠ none | review-animations (4.5 audit) | `emilkowalski/skills@review-animations` |
| Brownfield slop / jank | improve-animations | `emilkowalski/skills@improve-animations` |

**Skip layer** when Bruce sets motion depth **none** or internal admin tool with no motion budget.

Install at **architecture** → `SKILL-MANIFEST.yml` → `sub_step_load["4.5"]` includes `motion_craft` when approved.

Impeccable stays on `design_craft` — **never** replace Impeccable with Emil skills on the same layer.

---

## Library hints (web — from CONSTRAINTS)

| Need | Prefer | Avoid |
|------|--------|-------|
| Toasts | Sonner | hand-rolled |
| Drawer / sheet | Vaul | animating height on busy thread |
| Page transitions | CSS / View Transitions API | heavy Motion on route load |
| Complex gestures | Motion / WAAPI | keyframes for stacks |

Mobile: Reanimated 3 + Expo Router shared transitions when CONSTRAINTS allow.

---

## Intent shortcuts

| Bruce says | Alfred does |
|------------|-------------|
| *Animations feel sluggish* | Brownfield: motion inventory → refactor high-frequency first |
| *Snappier* | Personality → snappy; audit durations >300ms |
| *No motion on search/palette* | Add to no-animation surfaces; remove code |
| *Review animations* | Load motion_craft review-animations OR this pre-flight |
| *Skip motion* | DESIGN.md depth **none**; skip shard + motion_craft layer |

---

## Token load (LEAN)

Load with `design-tone.md` when motion depth ≠ none. Brownfield retrofit: load after `design-audit.md` motion inventory exists.
