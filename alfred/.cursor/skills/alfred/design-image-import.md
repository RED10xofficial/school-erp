# Alfred — Image-to-code (design references)

> Load when: Bruce attaches screenshots/mockups · `design_sources.images[]` · sub-step 0 with image refs · retrofit visual audit.
> Works with **web**, **mobile** (React Native / Expo), and **desktop** (Electron/Tauri) UI projects.
> Pairs with `design-tone.md` — this file is the **procedure**; tone doc is the **strategy**.

*"A photograph of the suit is not the suit itself, Master Bruce — but it tells us the cut you have in mind."*

---

## When Alfred loads this

| Trigger | Action |
|---------|--------|
| Bruce pastes or `@`-mentions image files in chat | Run full analysis → update `DESIGN.md` same turn |
| `project-status.yml → design_sources.images[]` | Run at `design_system` before tokens |
| Figma unavailable; PNG/JPG/WebP only | Primary import path (below) |
| Retrofit with legacy UI screenshots | Run `design-audit.md` first, then this for target direction |
| Sub-step 0 PRD references mockup paths | Read images → update PRD `screens:` mapping |

**Never** pixel-copy branded assets, logos, or stock photography from references. Extract **structure, rhythm, and tone** only.

---

## Step 1 — Classify inputs

For each image, record in `DESIGN.md → References`:

```markdown
- [YYYY-MM-DD] **Image:** `[filename or path]` · Platform: [web | iOS | Android | responsive] · Screen: [login | dashboard | …]
```

| Input type | Tool |
|------------|------|
| Image in chat | Read with vision — analyze directly |
| Path on disk | Read file from workspace |
| URL | WebFetch only if public; prefer Bruce attach for auth-gated mocks |
| PDF mock deck | Extract key frames; one analysis block per unique screen pattern |

**Multi-screen flows:** analyze in journey order (onboarding → home → detail). Note navigation pattern (tabs, stack, drawer, modal).

---

## Step 2 — Structured analysis (mandatory before code)

Write an **Image analysis** subsection under References (or `gothamFiles/docs/DESIGN-IMAGE-NOTES.md` if >3 screens):

```markdown
### Image analysis — [screen name]

**Layout family:** [editorial | dashboard | wizard | feed | split | native-stack | tab-bar]
**Hierarchy:** [primary action] · [secondary] · [tertiary]
**Density:** [compact | balanced | spacious]
**Color temperature:** [warm | cool | neutral | saturated brand]
**Typography signal:** [display scale, weight contrast, mono usage]
**Component patterns:** [list rows, cards, chips, bottom sheet, FAB, …]
**Motion hint:** [static | subtle transitions | expressive — from UI chrome only]

**Borrow (max 3):**
1. …
2. …
3. …

**Avoid (max 3):**
1. …
2. …
3. …

**Token candidates:** primary `#…`, surface `#…`, radius [value], spacing rhythm [tight|normal|airy]
**Platform notes:** [safe areas, tab bar height, min touch target 44pt, desktop min width, …]
```

Acknowledge Bruce: *"I've analysed [N] reference(s), Master Bruce. I shall adapt [layout family] and [tone one-liner] — not replicate pixels."*

---

## Step 3 — Reconcile with DESIGN.md

After analysis:

1. Update **Layout family** (pick one primary + optional secondary)
2. Update **Foundation choice** if reference implies a system (e.g. Material bottom nav → note in foundation)
3. Append **Anti-slop rules** — anything in the reference that must **not** be copied blindly (e.g. low-contrast gray text)
4. Set **Visual direction → Motion** from motion hint
5. If reference **conflicts** with inferred tone → one question: *"Reference suggests [X]; brief says [Y]. Which wins?"*

---

## Step 4 — Fidelity tier (ask once if unclear)

| Tier | When | Implementation |
|------|------|------------------|
| **Structural** (default) | Product UI, MVP, most Alfred loops | Match IA, hierarchy, spacing rhythm, component types — tokens from `DESIGN-TOKENS.md` |
| **High** | Bruce says *match the mockup* / marketing launch | Closer spacing/type scale; still token-based; no copied assets |
| **Pixel** (rare) | Explicit Bruce request only | Measure relative spacing; document deltas in PRD; Bruce approves at demo |

Default to **Structural** unless Bruce specifies otherwise.

---

## Step 5 — Platform implementation rules

### Web (`project.type: web-app`)

- React components + Tailwind v4 `@theme` tokens only
- Map reference layout → `DESIGN_SYSTEM.md` shell (sidebar, top nav, etc.)
- Responsive: infer breakpoints from reference; mobile-first if reference is mobile-width
- `/impeccable shape` when IA unclear; `/impeccable audit` before frontend done

### Mobile — React Native / Expo (`project.type: mobile`)

- **No HTML.** Screens = React Native components (`View`, `Text`, `Pressable`, …) or project UI kit
- Tokens: `DESIGN-TOKENS.md` → NativeWind `theme` / Tamagui tokens / StyleSheet constants — one source, no inline hex
- **Touch targets:** min 44×44 pt; respect safe area (`SafeAreaView` / `useSafeAreaInsets`)
- **Navigation:** match reference pattern — stack, tabs, drawer — from `ARCHITECTURE.md`; don't invent web patterns (hover states, `dark:` classes)
- Platform-specific: iOS Human Interface Guidelines / Material for Android when `CONSTRAINTS.md` names a platform
- Store reference crops in `gothamFiles/design/refs/` (optional); link from PRD `screens:`

### Desktop (`project.type: desktop`)

- Electron/Tauri/Wails: web stack inside shell **or** native — follow `ARCHITECTURE.md`
- Window chrome, menu bar, and keyboard shortcuts are first-class — note from reference
- Min window width + density from reference; don't shrink touch targets below web a11y norms

### Cross-platform

When one reference set covers web + mobile: write **shared tokens** in `DESIGN-TOKENS.md`, **platform overrides** section for nav shell and density only.

---

## Step 6 — Sub-step 0 screen mapping (with images)

For each analysed screen:

```markdown
## Screens
- login → route `/login` · ref: `mock-login.png` · components: AuthLayout, Button, Input · AC: 1, 2
- home → route `/home` · ref: `mock-home.png` · tab: Home · AC: 3
```

Mobile: use route/screen name from navigator config, not web URLs, when stack is native.

Set `features[FN].design: true` when mapping complete.

---

## Step 7 — Pre-flight before demo (image-derived UI)

Extra checks when implementation came from images:

- [ ] Every reference screen maps to a built route/screen
- [ ] Primary action placement matches analysis (not drifted to generic hero)
- [ ] No placeholder regions where reference showed real content patterns
- [ ] Token conformance — colours from `@theme` / token file, not eyedropper hex in components
- [ ] Platform chrome correct (tab bar vs sidebar vs none)
- [ ] Bruce can tell which reference each screen came from without squinting

Record in critique scores → `preflight` dimension (`design-tone.md`).

---

## design_sources.yml shape (discovery)

When Bruce provides mockups at foundation:

```yaml
design_sources:
  status: provided
  resolved: true
  images:
    - path: gothamFiles/design/refs/onboarding.png
      platform: mobile
      screen: onboarding
    - path: gothamFiles/design/refs/dashboard.png
      platform: web
      screen: dashboard
  figma: []
  web: []
```

Fox treats `images[]` like Figma — gap interview skips what analysis already resolved.

---

## Intent shortcuts

| Bruce says | Alfred does |
|------------|-------------|
| *Match this mockup* / *image attached* | Load this file → Steps 1–3 |
| *Implement from screenshot* | Structural tier → sub-step 4 |
| *Pixel perfect* | High/Pixel tier → confirm once → implement + demo diff |
| *Only the layout* | Analysis → Layout family + PRD screens; defer colour to interview |

---

## Token load (LEAN)

Load with `design-tone.md` when motion depth is subtle/expressive. Also loads when `design_sources.images[]` in yaml **or** files exist under `gothamFiles/design/refs/`. Brownfield: after `design-audit.md` motion inventory.
