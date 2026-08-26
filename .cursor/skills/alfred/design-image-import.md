# Alfred — Image-to-screen (design references)

> Load when: Bruce attaches images · *convert this to a screen / mobile app / page* · `design_sources.images[]` · sub-step 0 with image refs · retrofit visual target · **any UI project with refs on disk**.
> Works with **web**, **mobile** (React Native / Expo), and **desktop** UI projects.
> Pairs with `design-tone.md` — this file is the **procedure**; tone doc is the **strategy**.

*"A photograph of a bird is not a login screen, Master Bruce — and a login screen is not a photograph. We shall triage before we tailor."*

---

## Hard order (do not skip)

When Bruce uploads an image and asks to convert it to code / screen / app / page:

1. **Persist** — copy attachment to `gothamFiles/design/refs/` + update `design_sources.images[]` + record `ref_hash`
2. **Triage** — content asset vs UI vs sketch vs mood vs **composite**
3. **Clarify** — fidelity once (UI path) + blockers from triage + target platform if ref platform ≠ project
4. **Deep extract** — only for convertible UI (mandatory before code)
5. **Image map** — write `gothamFiles/.gate/FN-image-map.json` (Fox-enforced when PRD cites refs)
6. **Reconcile** — `DESIGN.md` + PRD `screens:`
7. **Convert** — stack-native implementation from `project.type` (**not** HTML/CSS on mobile)
8. **Reference QA** — side-by-side ref vs built for High/Pixel (mandatory before demo)
9. **Iterate** — color/spacing/copy patches on built screen (no full re-import unless Bruce swaps ref)

Never invent a new mock and code *that* instead of Bruce’s upload. Never jump to freeform coding before triage + (for UI) extract + image map.

**Ad-hoc convert (no feature loop yet):** still run steps 1–4 immediately; create stub `DESIGN.md` References if missing; write provisional map to `gothamFiles/.gate/ad-hoc-image-map.json` (same schema) until FN exists — **never** skip map before convert when UI triage applies.

---

## When Alfred loads this

| Trigger | Action |
|---------|--------|
| Bruce pastes or `@`-mentions image files | **Load this file first** → persist → triage → clarify → extract/convert same session |
| *Convert this to mobile app / screen / page / HTML* | Same hard order |
| `design_sources.images[]` or files under `gothamFiles/design/refs/` | Fox preflight auto-includes this shard |
| Figma unavailable; PNG/JPG/WebP/SVG only | Primary import path |
| Retrofit target mockups | `design-audit.md` first, then this |
| Sub-step 0 / 4 / 5 with image refs | Load before screen mapping / frontend / demo |
| `playbook-micro-site` F1 sub-step 0 | Same triage + extract for ≤3 pages |
| Bat-signal / explore quick convert | Same hard order; skip full PRD until Bruce asks |

**Never** pixel-copy third-party logos as owned brand marks. For **content assets**, place Bruce’s file. For **UI refs**, extract structure/rhythm/tone into tokens + components.

---

## Step 0 — Persist uploads (mandatory)

Every image Bruce attaches must survive the session:

1. Copy to `gothamFiles/design/refs/[sanitized-name].[ext]` (create dir if needed)
2. Compute SHA-256 of file → store as `ref_hash` in yaml + image map
3. Update `project-status.yml`:

```yaml
design_sources:
  status: provided
  resolved: true
  images:
    - path: gothamFiles/design/refs/login.png
      ref_hash: "<sha256>"
      platform: mobile          # web | ios | android | desktop | unknown
      screen: login
      triage: app-ui            # content-asset | app-ui | wire | sketch | mood | collage | composite
      fidelity: high            # structural | high | pixel — after Bruce answers
      feature: F2               # when known
```

4. If chat-only attachment with no workspace path yet, save before any analysis

---

## Step 1 — Classify inputs

For each image, record under `DESIGN.md → References`:

```markdown
- [YYYY-MM-DD] **Image:** `[path]` · **Triage:** [class] · **ref_hash:** `[sha256]` · Platform: […] · Screen: [… | n/a]
```

| Input type | Tool |
|------------|------|
| Image in chat | Read with vision — analyze directly |
| Path on disk | Read file from workspace |
| URL | WebFetch only if public; prefer Bruce attach |
| PDF mock deck | Extract key frames; one triage + analysis block per unique screen |
| SVG | Inline only when UI icon/illustration in mock; else `<img>` / asset |

**Multi-screen flows:** journey order (onboarding → home → detail). Note nav pattern (tabs, stack, drawer, modal).

**RTL mock:** note `direction: rtl` in platform notes; mirror layout, not blindly flip assets.

---

## Step 2 — Convertibility triage (mandatory)

Label **each** image before fidelity or code. Tell Bruce the class in one breath.

| Class | Cues | Alfred does |
|-------|------|-------------|
| **Content asset** | Photo/illustration/logo; **no** UI chrome. E.g. bird + *convert to code* | **Do not rebuild as UI.** Save asset → `<img>` / `Image` + alt. Stop unless Bruce wants a wrapper page. |
| **App-standard UI** | Forms, CTAs, lists, tabs, nav chrome, login/dashboard | **Convertible.** Fidelity ask → extract → image map → convert. |
| **Composite** | UI chrome **and** dominant photo/illustration (login hero, marketing hero) | **Split:** extract UI structure + list photo paths under `embedded_assets[]`; **do not redraw** the photo as fake UI. |
| **Annotated wire / lo-fi** | Boxes, arrows, “button here” | **Partial.** IA + components; ask visual truth vs placeholder. |
| **Hand sketch / whiteboard** | Rough drawing, unclear controls | **No pixel convert.** IA only; ask invent polish or wait for mock. |
| **Mood / brand board** | Colors, type samples — no screen | **Tokens/tone only**; ask which screens to invent. |
| **Collage / multi-screen dump** | Many tiny screens in one image | **Defer** or region extract (below). Ask per-screen crops or priority order. |

**Ambiguous** (bird on poster vs hero photo): *"Treat as image asset, or rebuild as UI screen?"*

**Whole-app ask** from one image: map **screens in journey order**; confirm scope once.

**Collage follow-through:** if Bruce cannot crop — extract **region-by-region** in journey order; one analysis block per readable screen; mark unreadable regions in assumptions.

Acknowledge: *"This reads as [class], Master Bruce. [Convertible / asset / composite / structure only]."*

---

## Step 3 — Fidelity ask (once, UI path only)

Skip for **content asset**. For convertible / partial / composite UI, ask **once** if Bruce has not named a tier:

*"Fidelity for these references — Structural (IA/rhythm), High (close visual match via tokens), or Pixel (measure tightly)?"*

| Tier | When | Implementation |
|------|------|----------------|
| **Structural** | IA/MVP, wires, Bruce picks it | Hierarchy, spacing rhythm, component types — tokens from `DESIGN-TOKENS.md` |
| **High** | Bruce picks / *match the mockup* | Close spacing/type/components/colors via tokens; **reference QA required at demo** |
| **Pixel** | Bruce picks / *pixel perfect* | Relative measure (see §Pixel appendix); **two visual passes** + reference QA |

Default if Bruce does not answer after one ask: **Structural** — note in image map.

Record in References + yaml + image map.

---

## Step 4 — Deep extract (mandatory before UI code)

Do **not** vibe-only analyse. Treat each convertible screen as a design spec.

Write under References (or `gothamFiles/docs/DESIGN-IMAGE-NOTES.md` if >3 screens):

```markdown
### Image analysis — [screen name]

**Triage:** app-ui | composite | wire | …
**Fidelity:** Structural | High | Pixel
**Layout family:** [auth | dashboard | wizard | feed | split | native-stack | tab-bar | …]
**Hierarchy:** [primary] · [secondary] · [tertiary]
**Density:** [compact | balanced | spacious]
**Visible text:** [quote when readable — source for i18n keys when NFR i18n = Y]
**Typography:** [display vs body contrast, weight, line feel — map to token scale; note font family if Bruce named it]
**Spacing rhythm:** [gutters, section gaps, card padding]
**Components:** [buttons, inputs, lists, sheets, tabs — map to DESIGN_SYSTEM.md primitives]
**Color logic:** [bg / surface / accent / text → token candidates]
**Icons:** [icon library vs inline SVG vs placeholder circle — do not invent branded glyphs]
**Embedded assets:** [paths treated as media, not redrawn]
**Motion hint:** [static | subtle | expressive]
**A11y from mock:** [contrast risks, icon-only buttons needing labels, touch target concerns]
**Responsive signal:** [mobile-only | desktop | both — if single breakpoint, note inferred tablet/desktop behavior]
**Theme:** [light | dark | both — if mock is light-only and theme is both, note dark derivation strategy]

**DESIGN_SYSTEM map:**
| Extracted pattern | Use existing | Create new |
|-------------------|--------------|------------|
| Primary button | `Button` variant primary | — |

**Borrow (max 3):** …
**Avoid (max 3):** …
**Assumptions (hybrid):** …
**Platform notes:** …
```

**Hash extract:** SHA-256 of this block → `extract_hash` in image map.

**Persist extract (Fox-enforced):** write the block to `gothamFiles/.gate/FN-extract-[screen].md` (or `ad-hoc-extract-[screen].md` before FN exists). Fox recomputes the file hash and fails if `extract_hash` drifts.

### Step 4b — Interaction extract (when mock implies behavior)

When the mock shows **nav, forms, or tappable chrome**, extend the extract block (or add bullets under **Platform notes**):

| Signal in mock | Record in extract |
|----------------|-------------------|
| Tab bar / bottom nav | Tab targets + default selected tab |
| Stack back / breadcrumb | Back destination or parent route |
| Primary CTA button | Label + intended action (navigate / submit / open modal) |
| Form fields | Field names, types, required vs optional, submit target |
| Links / text buttons | Destination route or external URL pattern |
| Modal / sheet trigger | What opens + dismiss behavior (if visible) |

**Do not invent API contracts** — note *"submit → auth API (OpenAPI TBD)"* until backend exists. Implementation still wires loading/empty/error states from playbook.

### Ambiguity (hybrid)

| Situation | Action |
|-----------|--------|
| Unclear detail changes **layout** or **primary CTA** | Ask Bruce |
| Secondary detail (radius, minor copy) | Infer → **Assumptions** |
| Text too small | Ask crop **or** mark copy as assumption — no marketing filler |

### States not shown in mock (mandatory at build)

Every converted screen still needs (from playbook): **loading**, **empty**, **error** for async surfaces — infer from design language; do not leave placeholder shells.

---

## Step 5 — Image map (Fox-enforced)

After extract, write `gothamFiles/.gate/FN-image-map.json` (template: `templates/FN-image-map.json.stub`):

- One entry per **convertible screen** in `screens[]`
- `content_assets[]` for media-only files
- `composite` screens: `embedded_assets[]` with paths + placement
- `ref_hash` must match on-disk file; Fox fails if hash drift (Bruce swapped file)
- `extract_hash` = full sha256 of the deep extract markdown block for that screen
- Extract file on disk: `gothamFiles/.gate/FN-extract-[screen].md` (Fox verifies hash)
- Convertible triage (`app-ui`, `composite`, `wire`) requires **route** on map entry or PRD `## Screens` line
- `reference_fingerprint` = Fox hash of map content (refs + extract hashes) — **not** UI source code; map stays valid after convert

**Fox requires this file when:** `design_sources.images[]` non-empty **and** PRD `screens:` cites `ref:` for FN **and** `features[FN].design: true` or frontend done.

---

## Step 6 — Cross-platform conversion

When **reference platform ≠ `project.type`** (e.g. iOS screenshot → React web app):

Ask once: *"Reference reads as [ios]. Building for [web-app]. Proceed with platform translation?"*

| Reference signal | Web | Mobile RN | Desktop |
|------------------|-----|-----------|---------|
| Bottom tab bar | Optional bottom nav or hamburger + sidebar | `TabNavigator` | Sidebar or command palette |
| iOS nav bar back | Browser back / breadcrumb | `Stack.Screen` header | Window back / menu |
| Hover dropdown | `DropdownMenu` | Bottom sheet / action sheet | Menu bar |
| Desktop sidebar | Collapsible sidebar | Drawer navigation | Native sidebar |
| Safe area insets | N/A | `SafeAreaView` / insets | Window padding |

Translate chrome — **preserve hierarchy and spacing rhythm**, not pixel-copy platform chrome that violates HIG/Material without intent.

---

## Step 7 — Reconcile with DESIGN.md

After extract (UI path):

1. Update **Layout family**, **Foundation choice**, **Anti-slop rules**, **Motion**
2. Seed **token candidates** → `DESIGN-TOKENS.md` / `@theme`
3. Map components to **DESIGN_SYSTEM.md** — reuse before creating one-offs
4. Conflict with brief → one question: reference vs brief

Content-asset / composite photos: note under References; photos stay assets.

---

## Step 8 — Platform conversion rules

**Read `project.type` first** — never default to HTML/CSS when Bruce asked for a mobile app or `project.type: mobile`.

| `project.type` | Stack | Never use |
|----------------|-------|-----------|
| `web-app` | React + Tailwind `@theme` / DESIGN_SYSTEM | Throwaway static HTML mockups |
| `mobile` | React Native / Expo + project UI kit (NativeWind · Tamagui · StyleSheet) | HTML, CSS files, `<div>` layouts |
| `desktop` | ARCHITECTURE.md stack (Electron · Tauri · native) | Mobile-only tab bars without translation |

### Content asset

- Persist under project assets; `<img>` (web) · `Image` / `expo-image` (mobile) + alt/accessibilityLabel
- SVG: inline only when mock shows vector UI icon; else file asset

### Web (`web-app`) — UI convert

- React + Tailwind v4 `@theme` tokens
- Map layout → `DESIGN_SYSTEM.md` shell
- Responsive: infer breakpoints; mobile-width ref → mobile-first CSS
- `/impeccable shape` when IA unclear; `/impeccable audit` before frontend done
- Image map `platform: web` · `route: /path`

### Mobile (`mobile`) — UI convert

**No HTML/CSS.** Build native surfaces Alfred can demo on simulator or device.

| Extracted pattern | RN / Expo | Notes |
|-------------------|-----------|-------|
| Screen / route | `Stack.Screen` name or Expo Router `(tabs)/path` | Set `navigator` or `route` in image map |
| Primary button | `Pressable` / DS `Button` | min 44×44 pt touch target |
| Text field | `TextInput` | `accessibilityLabel` from extract |
| Tab bar | `TabNavigator` / Expo Router tabs | Map tab targets in Step 4b |
| List | `FlatList` / `SectionList` | Pull-to-refresh if mock implies |
| Safe area | `SafeAreaView` / `useSafeAreaInsets` | Required for notched devices |
| Hero photo | `Image` / `expo-image` | From `embedded_assets[]` — do not redraw |

- Tokens → NativeWind / Tamagui / StyleSheet per `DESIGN-TOKENS.md`
- Platform nav from `ARCHITECTURE.md` (stack · tabs · drawer)
- Image map: `platform: mobile|ios|android` · `route` or `navigator` (e.g. `Login` or `/auth/login`)
- Demo screenshots: **simulator or device** — not browser MCP alone

**SwiftUI / Flutter projects:** follow `ARCHITECTURE.md` stack; same extract → map → convert order; use native components (`VStack`, `Widget`) not web markup.

### Desktop (`desktop`)

- Follow `ARCHITECTURE.md`; window chrome + keyboard shortcuts when visible
- Image map `platform: desktop` · window route or view id

### Long landing / multi-section single image

Extract **section-by-section** (hero → features → CTA). Build as one route with named sections or multiple routes per Bruce scope confirm.

---

## Step 9 — Anti-drift implementation

Code is **translation** of extract + image map — not “inspired by.”

**Do:** layout logic, section order, spacing generosity, type mood, component family, embedded assets as real files.

**Do not:** generic card grids, compressed spacing, nested-box clutter, redraw photos as CSS shapes.

**Pixel tier:** follow §Pixel appendix; second visual pass before `frontend: true`.

---

## Step 10 — Reference fidelity QA (High / Pixel — mandatory)

Before demo / `frontend: true` when fidelity is High or Pixel:

1. Capture **built screenshot** per screen → `gothamFiles/.gate/demo-FN/[screen]-built.png`
2. Write `reference_pairs` into `gothamFiles/.gate/demo-FN/smoke-checklist.json` (and/or rendered-quality evidence):

```json
{
  "reference_pairs": [
    {
      "screen": "login",
      "ref_path": "gothamFiles/design/refs/login.png",
      "ref_hash": "full-sha256-of-ref-file",
      "built_screenshot": "gothamFiles/.gate/demo-F2/login-built.png",
      "built_hash": "full-sha256-of-built-screenshot",
      "fidelity": "high",
      "reference_match": "PASS",
      "evidence": "layout, hierarchy, primary CTA placement match; colors via tokens within acceptable delta"
    }
  ]
}
```

3. **Vision QA checklist**

**Web** (browser MCP or chat vision):

   - [ ] Open ref and built screenshots side by side (same viewport width as capture)
   - [ ] Primary CTA placement and label match extract
   - [ ] Section order and hierarchy match (hero → form → footer)
   - [ ] Spacing rhythm within acceptable delta for tier
   - [ ] Note deltas in `evidence` — only stamp `reference_match: PASS` when checklist passes

**Mobile** (simulator/device screenshot — set `platform: mobile` on smoke checklist):

   - [ ] Capture from iOS Simulator / Android emulator / Expo Go — same device class as ref when possible
   - [ ] Safe area respected (notch, home indicator)
   - [ ] Tab bar / stack header matches extract nav (Step 4b)
   - [ ] Touch targets ≥ 44pt on primary actions
   - [ ] Status bar / platform chrome appropriate (not web browser chrome)
   - [ ] Set `capture_platform: ios|android|mobile` on each reference_pair when useful

4. Critique dimension **`reference_match`** must PASS before Fox design-gate

**Fox requires:** `ref_hash`, `built_hash` (full sha256), paths under refs/ and demo-FN/, `reference_match: PASS`, evidence note citing layout/hierarchy/spacing/CTA/nav findings.

**Structural tier:** reference_pairs optional; hierarchy + IA match still required in preflight.

---

## Step 11 — Iterate after convert

| Bruce says | Alfred does |
|------------|-------------|
| *Change the color* / *make it blue* / *dark mode* | Update tokens + surfaces — keep structure |
| *Bigger CTA* / spacing / copy | Patch built screen; refresh assumptions |
| *New reference image* | Re-run triage → extract → update image map + ref_hash |
| *Only the layout* | Structural; defer colour |

Theme-wide change (light → dark): update `@theme` / token pairs — do not re-triage.

---

## Step 12 — Sub-step 0 screen mapping

```markdown
## Screens
- login → route `/login` · ref: `login.png` · triage: app-ui · fidelity: High · components: AuthLayout, Button, Input · AC: 1, 2
```

Mobile: navigator screen names when native stack. Set `features[FN].design: true` when mapping + image map complete.

---

## Step 13 — Pre-flight (image-derived UI)

- [ ] Uploads persisted under `gothamFiles/design/refs/` with `ref_hash`
- [ ] Triage + fidelity recorded per image
- [ ] Deep extract persisted at `FN-extract-[screen].md` with matching `extract_hash`
- [ ] `FN-image-map.json` valid (when PRD cites refs) or `ad-hoc-image-map.json` before FN
- [ ] Convertible screens have route (map or PRD)
- [ ] Content assets placed as media — not fake UI
- [ ] Composite photos in `embedded_assets` — not redrawn
- [ ] Every convertible ref maps to built route/screen
- [ ] Primary action placement matches extract
- [ ] Loading / empty / error on async surfaces (even if not in mock)
- [ ] Colors via tokens — no stray raw hex
- [ ] Platform chrome correct
- [ ] High/Pixel: `reference_pairs` with `reference_match: PASS`
- [ ] Assumptions listed
- [ ] i18n: visible strings use i18n keys when NFR requires

---

## Pixel appendix — relative measure

When fidelity = **Pixel**:

1. Treat mock width as **360** (mobile) or **1280** (desktop) logical baseline unless known
2. Measure key distances as **ratios** → convert to rem/spacing tokens (e.g. hero padding 8% → `--spacing-hero`)
3. Type scale: map headline/body ratio to token steps — do not default to `text-4xl` + `text-sm`
4. **Pass 1:** implement from extract
5. **Pass 2:** re-read built screenshot vs ref; fix drift in spacing, type, component radius
6. Document remaining deltas in PRD + reference_pair `evidence`
7. Colors still via tokens — document closest token names in evidence

---

## Intent shortcuts

| Bruce says | Alfred does |
|------------|-------------|
| Image + *convert to code/screen/app/page* | This file → hard order (persist → triage first) |
| Bird/photo + *convert to code* | **content-asset** → `<img>` / `Image` |
| Login mock + *convert* | **app-ui** → fidelity → extract → map → convert |
| UI with hero photo | **composite** → UI + embedded asset |
| *Match mockup* / *pixel perfect* | High / Pixel + reference QA |
| *Change the color* | Step 11 iterate |

---

## Token load (LEAN)

Load with `design-tone.md` when motion depth ≠ none. **Always load when** `design_sources.images[]` **or** `gothamFiles/design/refs/*` exists. Brownfield: after `design-audit.md`.

Fox `designSupplementalSkillPaths` includes this shard whenever images exist on UI projects — not only `design_system` phase.
