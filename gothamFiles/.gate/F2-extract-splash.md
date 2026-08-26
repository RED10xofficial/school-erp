### Image analysis — splash

**Triage:** composite
**Fidelity:** High
**Layout family:** native-stack / wizard (pre-auth brand slab)
**Hierarchy:** teal book+heart badge · **classsync** wordmark (40) · heart divider · two-line tagline · cartoon kids + soft school doodle
**Density:** spacious
**Visible text:** "classsync" · "Bridging classrooms and homes." · "Together, we hear each other."
**Typography:** hero wordmark `type.wordmark` · tagline 15/22 · IBM Plex + Noto Malayalam via tokens
**Spacing rhythm:** airy vertical stack inside one frost slab; kids anchored bottom (~30% screen)
**Components:** `LiquidGlassSplashBase` hero · `ClassSyncMark` (ring + hero) · `SplashKids` · subtle `ActivityIndicator` (no CTA)
**Color logic:** desk-wash photo bg · frost panel `glass.panelFill` · badge/wordmark `primaryBrand` · tagline `text`
**Icons:** open book + heart SVG in badge · paper-plane doodle upper right · heart divider
**Embedded assets:** `login-desk-wash.png` (atmosphere) · `splash-kids-mock-v4.png` (illustration sticker)
**Motion hint:** static presence; timed advance ~2.2s
**A11y from mock:** badge labeled with wordmark; loader decorative opacity
**Responsive signal:** mobile-only
**Theme:** light only (P001)

**DESIGN_SYSTEM map:**
| Extracted pattern | Use existing | Create new |
|-------------------|--------------|------------|
| Frost hero slab | `LiquidGlassSplashBase` size=hero | — |
| Brand stack | `ClassSyncMark` ring hero | — |
| Kids sticker | `SplashKids` | — |

**Borrow (max 3):** one live frost slab over desk wash · lowercase classsync · soft school doodle
**Avoid (max 3):** ClassLink · bold black school icon · inventing CTA on splash
**Assumptions (hybrid):** `auth.mobile.wordmark` for splash/welcome; shell/login keep `app.name` ClassSync
**Platform notes:** Expo RN stack; splash → welcome; no primary button
