# BrandForge Design System (`DESIGN.md`)

## Direction
- **Product:** BrandForge turns a small business website into ready-to-approve social posts, calendar schedules, and published content across Instagram and TikTok.
- **Character:** Calm, editorial, exact, warm.
- **World:** Editorial print studio meets a calm desk calendar — warm paper, dark graphite ink, crisp 1px rules, and real business photography.
- **Moments:** The live website preview output, the 7-day interactive content calendar, and the real business photography inside the audience showcase. Chrome stays quiet so the customer's brand creative carries the colour.
- **Signature:** Hairline warm-paper surfaces (`1px solid rgba(24, 24, 27, 0.09)`) paired with one restrained BrandForge vermilion accent (`#EA5837`) for primary actions and active indicators.

## Colour Tokens (70 / 20 / 10)
- **Canvas (70%):** `#FAF9F7` (warm paper)
- **Elevated Surface (20%):** `#FFFFFF` (cards, controls) and `#F3F1EC` (subtle alternating bands, sidebar)
- **Hairline Borders:** `rgba(24, 24, 27, 0.09)` default, `rgba(24, 24, 27, 0.16)` hover/focus
- **Text Roles:**
  - Primary ink: `#18181B`
  - Secondary: `#52525B`
  - Muted: `#71717A`
- **Brand Accent (10%):** `#EA5837` (hover `#D44828`, subtle tint `#FFF3EF`)
- **Banned:** Rainbow pastel section bands, frosted-glass blur on cards, coloured glow shadows, gradient text, decorative `✦` / `Sparkles` badges.

## Typography
- **Interface & Body:** `Plus Jakarta Sans` (weights `400`, `500`, `600`; tabular numerals `tabular-nums` on all prices, credits, dates, and counts).
- **Display (Hero H1 only):** `Instrument Serif` (regular, sparing — never repeated on every `<h2>` or card).
- **Hierarchy:**
  - Hero H1: `clamp(2.4rem, 5.5vw, 4rem)`, tight leading `1.04`
  - Section H2: `clamp(1.65rem, 3vw, 2.25rem)`, `Plus Jakarta Sans` `600`, tracking `-0.025em`
  - Eyebrows & sidebar section headers: Sentence case, `12px`, `500`, muted `#71717A` (no wide-tracked all-caps pills).
  - Body: `15px–16px`, leading `1.6`.

## Icons & Controls
- **Icon Set:** `@phosphor-icons/react` (`regular` weight for default UI, `duotone` for active navigation states) at consistent `17px–18px`.
- **Radii:** Nested scale — controls `8px–10px`, cards `12px–16px`, containers `16px–20px`. Avoid forcing every button and input into full pills.
- **Spacing:** Strict `4px` grid. Sidebar nav rows `36px` height with `2px` gap; section labels `20px` above / `6px` below.
