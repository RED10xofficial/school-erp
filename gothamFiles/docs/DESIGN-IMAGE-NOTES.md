# Design image notes — mobile glass sweep (2026-08-05)

Structural analysis only. Product copy stays **ClassSync**. Do not pixel-copy sample art or “ClassLink”.

## References

- [2026-08-05] **Image:** `gothamFiles/design/refs/mobile-splash-glass.png` · Platform: iOS · Screen: splash
- [2026-08-07] **Image:** `gothamFiles/design/refs/mobile-splash-welcome-glass-v2.png` · **Triage:** composite · **ref_hash:** `8be208cdc68c0edf3a1474d74ca3d27bef930bb69800559aa1033d58e9e3f728` · Platform: mobile · Screen: splash + welcome · **Fidelity:** High
- [2026-08-05] **Image:** `gothamFiles/design/refs/mobile-login-glass.png` · Platform: iOS · Screen: login
- [2026-08-05] **Image:** `gothamFiles/design/refs/mobile-child-select-glass.png` · Platform: iOS · Screen: child switcher
- [2026-08-05] **Image:** `gothamFiles/design/refs/mobile-parent-home-glass.png` · Platform: iOS · Screen: parent home / dashboard

### Image analysis — splash

**Layout family:** wizard (pre-auth brand slab)
**Hierarchy:** emblem + wordmark · tagline · decorative illustration
**Density:** spacious
**Color temperature:** warm cream + cool teal
**Typography signal:** bold display wordmark, regular tagline, high contrast teal on frost
**Component patterns:** single frosted panel, circular logo badge, heart divider
**Motion hint:** static / restrained presence

**Borrow (max 3):**
1. One large frosted slab over calm classroom atmosphere
2. White hairline border + soft shadow + teal tint
3. Centered brand stack with generous padding

**Avoid (max 3):**
1. “ClassLink” wordmark / sample tagline as product copy
2. Pixel-copy cartoon students without Bruce lock
3. Full-screen blur behind the slab

**Token candidates:** primary `#0A7F6B` / `#10BCA0`, bg `#F7F3EA`, radius 18–24, spacing airy
**Platform notes:** 44pt targets N/A on splash; safe-area inset on slab

### Image analysis — login

**Layout family:** split / wizard (auth form in glass)
**Hierarchy:** Login CTA · email/password fields · forgot link
**Density:** balanced
**Color temperature:** warm cream + teal
**Typography signal:** medium labels, lighter placeholders, bold white on CTA
**Component patterns:** glass inputs with leading icons, pill gradient CTA, show-password control
**Motion hint:** static

**Borrow (max 3):**
1. Inputs more opaque than the outer glass panel
2. Left icon + trailing show action; 48px field height
3. Teal→emerald CTA gradient, white label

**Avoid (max 3):**
1. Low-opacity placeholders that vanish on Android
2. Multiple nested blur layers per field
3. Thin font weights on Android

**Token candidates:** `--cta-gradient`, `--glass-tint`, input radius 14, field border `rgba(255,255,255,0.55)`
**Platform notes:** 44×44 trailing eye; keyboard avoidance

### Image analysis — child select

**Layout family:** native-stack / carousel
**Hierarchy:** Continue CTA · selected child card · manage-children link
**Density:** balanced
**Color temperature:** warm cream + teal
**Typography signal:** bold brand, lighter subtitle, caption grade labels
**Component patterns:** horizontal glass child cards, chevron pills, selected glow + check, security caption
**Motion hint:** subtle carousel

**Borrow (max 3):**
1. Selected card = teal glow border + check badge
2. Side cards quieter (white frost, grade caption)
3. Pill Continue under carousel; manage-children as text+icon footer

**Avoid (max 3):**
1. Netflix dark hill chrome
2. Tiny chevrons under 44pt
3. School name hardcoded (“Sams School”) — display-name is config later

**Token candidates:** selected ring `--primary-600`, card radius 18, pill CTA
**Platform notes:** 44pt chevrons; carousel + Continue; browse/search when many accounts

### Image analysis — parent home

**Layout family:** dashboard + tab-bar (floating glass pills)
**Hierarchy:** greeting · stats row · charts · announcements · dock
**Density:** compact-balanced
**Color temperature:** cream + teal landscape wash
**Typography signal:** large greeting, stat numerals, caption labels
**Component patterns:** small stat glass cards, line+bar charts, announcement list, floating pill nav
**Motion hint:** static chrome; chart is data not motion

**Borrow (max 3):**
1. Grouped glass cards (not blur-per-chip)
2. Floating glass dock pills instead of opaque tab bar
3. High-contrast teal text on frost; white-on-teal CTA elsewhere

**Avoid (max 3):**
1. Hollow timetable/homework/fee modules as live data before those F-ids ship
2. Color-only rank/status (need icon + text)
3. Blur-on-blur stacks in the stats row

**Token candidates:** chart `--primary-600`, grid `rgba(15,58,51,0.10)`, glass radius 18
**Platform notes:** parent tabs stay Home / Chat / etc. per FEATURE_LIST — mock Timetable/Homework/Fee pills are **not** IA unless Bruce changes scope

## Direction locks (rev 3 — follow `DESIGN_SYSTEM.md` §12 on every mobile screen)

- Fidelity: **Pixel** — splash / welcome / login = desk wash + live frost panel. Splash cartoons in. ClassSync not ClassLink. Never use a full UI mockup PNG as the live background.
- Surface: **mobile only**
- Fonts: IBM Plex + Noto Malayalam (not Inter-only)
- Name: ClassSync via i18n
- Splash cartoons: **in** (adapt/own assets) — wordmark **ClassSync** (Bruce 2026-08-05)
