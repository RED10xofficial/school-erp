### Image analysis — welcome

**Triage:** composite
**Fidelity:** High
**Layout family:** native-stack / wizard (pre-auth brand slab + CTA)
**Hierarchy:** teal book+heart badge · **classsync** wordmark · heart divider · two-line tagline · **Get started** CTA · cartoon kids + soft school doodle
**Density:** spacious
**Visible text:** "classsync" · splash tagline (same two lines) · "Get started"
**Typography:** same as splash; CTA label semibold white on teal
**Spacing rhythm:** brand stack top · CTA under tagline · kids grow to bottom of frost slab
**Components:** `LiquidGlassSplashBase` hero · `ClassSyncMark` (ring + hero) · `GlassPrimaryButton` · `SplashKids`
**Color logic:** same glass + desk wash · CTA `primaryCta*` tokens
**Icons:** same as splash
**Embedded assets:** same desk wash + splash-kids-mock-v4.png
**Motion hint:** static; CTA navigates to login
**A11y from mock:** CTA min ~44pt · accessibilityLabel on button
**Responsive signal:** mobile-only
**Theme:** light only (P001)

**DESIGN_SYSTEM map:**
| Extracted pattern | Use existing | Create new |
|-------------------|--------------|------------|
| Frost hero slab | `LiquidGlassSplashBase` size=hero | — |
| Brand stack | `ClassSyncMark` ring hero | — |
| Primary CTA | `GlassPrimaryButton` | — |
| Kids sticker | `SplashKids` | — |

**Borrow (max 3):** splash composition · Get started under tagline before kids · classsync via wordmark key
**Avoid (max 3):** ClassLink · nesting kids in a second card · skipping CTA
**Assumptions (hybrid):** CTA sits between tagline and kids so action is above the illustration
**Platform notes:** Expo RN; welcome → login on press
