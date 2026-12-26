# Daam Design System (`DESIGN.md`)

> Canonical reference extracted directly from `Dev/website` (`apps/web/app/globals.css`, `apps/web/app/layout.tsx`, and `apps/web/src/components/**`).  
> Extension alignment notes are audited against `apps/extension/src/ui/primitives/tokens.ts` and `apps/extension/entrypoints/popup/style.css`.

---

## 1. Core Design Principles

1. **Monochrome Liquid Glass:** Every surface, button, border, input, and backdrop uses cool silver-stone translucent glass in Light Mode (`#d5dce6`) and smoked obsidian glass in Dark Mode (`#09090b`), lit by top specular bevels (`--specular-top`).
2. **Semantic Color Only for Meaning:** Brand chrome stays strictly monochrome. Color is reserved exclusively for objective price-verdict states (`positive`, `warning`, `negative`) and subtle functional status dots—never for branding, decoration, or pay-to-rank emphasis.
3. **True Pill Geometry (`9999px`):** All primary actions, navigation links, inputs, search shells, chips, quantity steppers, toggle switches, and dropdown rows use full capsule radii (`border-radius: 9999px`), framed inside generous rounded glass containers (`20px–28px`).
4. **Origin-Aware Motion:** Quick-view and utility modals expand directly from the clicked card/button's screen center via CSS custom properties (`--origin-dx`, `--origin-dy`, `--origin-scale`). All motion respects `prefers-reduced-motion: reduce`.
5. **No Nested Backdrop Roots:** Persistent translucent containers (such as the floating header dock) isolate `backdrop-filter` on a dedicated sibling `-z-10` layer (`.floating-glass-header-bg`) so child dropdown popovers blur underlying page content cleanly in Chrome.

---

## 2. CSS Tokens (`apps/web/app/globals.css`)

Daam routes its Liquid Glass palette through Tailwind v4 `@theme inline` so utilities (`bg-canvas`, `bg-surface`, `bg-surface-subtle`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `border-hairline`, `border-hairline-strong`, `bg-primary`, `text-on-primary`, `text-positive`, `text-warning`, `text-negative`) automatically adapt between Light (`:root`) and Dark (`html[data-theme="dark"]`).

### 2.1 Liquid Glass & Semantic Tokens

| Token | Light Mode (`:root`) | Dark Mode (`html[data-theme="dark"]`) | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#d5dce6` | `#09090b` | Root canvas / viewport `themeColor` |
| `--canvas-glow-image` | `radial-gradient(ellipse 68% 42% at 50% -4%, rgba(255, 255, 255, 0.88), transparent 66%), linear-gradient(180deg, #dfe5ee 0%, #d4dbe6 52%, #d5dce6 100%)` | `radial-gradient(ellipse 68% 42% at 50% 0%, rgba(56, 68, 88, 0.23), transparent 70%)` | Top atmospheric canvas sheen (`@utility bg-canvas-glow`) |
| `--glass-surface` | `rgba(249, 251, 254, 0.72)` | `rgba(22, 23, 27, 0.68)` | Resting `.liquid-glass` cards & trays |
| `--glass-surface-strong` | `rgba(252, 253, 255, 0.90)` | `rgba(26, 27, 32, 0.92)` | `.liquid-glass-strong`, `.search-shell`, modals |
| `--popover-surface` | `rgba(250, 252, 255, 0.97)` | `rgba(22, 23, 28, 0.985)` | Dropdown menus, chart tooltip, overlays |
| `--glass-subtle` | `rgba(203, 211, 224, 0.56)` | `rgba(34, 35, 41, 0.62)` | Recessed `.subtle-glass` wells & inputs |
| `--glass-active` | `#ffffff` | `rgba(42, 44, 52, 0.92)` | Selected cards, hover fill |
| `--glass-border` | `rgba(15, 23, 42, 0.12)` | `rgba(255, 255, 255, 0.11)` | Glass container rim |
| `--border-hairline` | `rgba(15, 23, 42, 0.11)` | `rgba(255, 255, 255, 0.09)` | Hairline dividers & secondary pill borders |
| `--border-strong` | `rgba(15, 23, 42, 0.24)` | `rgba(255, 255, 255, 0.18)` | Hover/focus borders & scrollbar thumb |
| `--specular-top` | `inset 0 1.5px 0 rgba(255, 255, 255, 0.98), inset 0 -1px 0 rgba(15, 23, 42, 0.05)` | `inset 0 1px 0 rgba(255, 255, 255, 0.12)` | Top-edge specular glass highlight |
| `--ink-primary` | `#0d1017` | `#f5f6f8` | Headings, prices, active labels |
| `--ink-secondary` | `#3f4756` | `#a1a5b2` | Body copy, subtitles, secondary nav |
| `--ink-muted` | `#5c6575` | `#848996` | Placeholders, timestamps, footer copy |
| `--btn-primary-bg` | `#111318` | `#f5f6f8` | `.btn-dark-pill`, `.qty-stepper-pill`, active switch |
| `--btn-primary-fg` | `#ffffff` | `#09090b` | Foreground text/icons on primary controls |
| `--btn-secondary-bg` | `rgba(248, 250, 253, 0.72)` | `rgba(28, 29, 34, 0.78)` | `.btn-light-pill` resting fill |
| `--btn-secondary-fg` | `#0d1017` | `#f5f6f8` | `.btn-light-pill` foreground |
| `--shadow-glass` | `0 10px 28px -12px rgba(15, 23, 42, 0.18), 0 2px 6px rgba(15, 23, 42, 0.07)` | `0 14px 40px -8px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.24)` | Resting glass elevation |
| `--shadow-glass-hover` | `0 18px 38px -10px rgba(15, 23, 42, 0.24), 0 4px 12px rgba(15, 23, 42, 0.09)` | `0 22px 54px -10px rgba(0, 0, 0, 0.64), 0 4px 14px rgba(0, 0, 0, 0.32)` | Hover/focus glass elevation |
| `--shadow-modal` | `0 30px 72px -16px rgba(15, 23, 42, 0.30), 0 8px 22px rgba(15, 23, 42, 0.10)` | `0 32px 90px -12px rgba(0, 0, 0, 0.78), 0 4px 18px rgba(0, 0, 0, 0.36)` | Popovers & modals |
| `--overlay-backdrop` | `rgba(15, 23, 42, 0.38)` | `rgba(0, 0, 0, 0.56)` | `.modal-backdrop` tint |
| `--focus-ring` | `rgba(255, 255, 255, 0.85)` | `rgba(255, 255, 255, 0.14)` | `.search-shell:focus-within` halo |
| `--chart-stroke` | `#0d1017` | `#f5f6f8` | Price history line & point marker |
| `--chart-grid` | `rgba(15, 23, 42, 0.11)` | `rgba(255, 255, 255, 0.08)` | Price history dashed gridlines |
| `--verdict-positive` | `#156942` | `#4ade80` | Real / true deal verdict tone |
| `--verdict-warning` | `#8f5300` | `#fbbf24` | Fair / watch verdict tone |
| `--verdict-negative` | `#b42318` | `#f87171` | Inflated list price verdict tone |

### 2.2 Body Surface Gradient & Layered Depth

Light Mode `body` uses a three-stop cool silver-stone gradient:
```css
background-image:
  radial-gradient(ellipse 68% 42% at 50% -4%, rgba(255, 255, 255, 0.88), transparent 66%),
  linear-gradient(180deg, #dfe5ee 0%, #d4dbe6 52%, #c9d2df 100%);
```
Light Mode also defines a 3-step depth hierarchy using `:where(html[data-theme="light"])`:
- **Outer `.liquid-glass` trays:** `linear-gradient(180deg, rgba(247, 249, 253, 0.64) 0%, rgba(229, 235, 244, 0.52) 100%)`
- **Nested `.liquid-glass .liquid-glass` cards:** `linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(244, 247, 252, 0.82) 100%)`
- **Recessed `.subtle-glass` wells & inputs:** `linear-gradient(180deg, rgba(182, 193, 210, 0.48) 0%, rgba(202, 211, 224, 0.40) 100%)` with inset shadow `inset 0 2px 4px rgba(15, 23, 42, 0.09)`
- **Hover glow:** `.btn-light-pill:hover`, `.liquid-glass-interactive:hover`, `.search-shell:hover`, and `.search-shell:focus-within` snap toward pure `#ffffff` with crisp rims (`rgba(15, 23, 42, 0.22–0.34)`) and luminous white outer rings (`0 0 0 3px/4px rgba(255, 255, 255, 0.72–0.92)`).

### 2.3 Verdict Badge Classes (`catalogAdapter.ts`)

| Tone | Classes |
| :--- | :--- |
| `positive` | `border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15` |
| `warning` | `border-warning/30 bg-warning/12 text-warning dark:border-warning/35 dark:bg-warning/15` |
| `negative` | `border-negative/30 bg-negative/12 text-negative dark:border-negative/35 dark:bg-negative/15` |
| `neutral` | `border-hairline bg-surface-subtle text-ink-secondary` |

### 2.4 shadcn/ui Compatibility Tokens

- Light: `--background: #d5dce6`, `--foreground: #0d1017`, `--card: rgba(249, 251, 254, 0.72)`, `--popover: rgba(250, 252, 255, 0.97)`, `--primary: #111318`, `--primary-foreground: #ffffff`, `--secondary` / `--muted` / `--accent: rgba(203, 211, 224, 0.56)`, `--muted-foreground: #3f4756`, `--destructive: #b42318`, `--border: rgba(15, 23, 42, 0.11)`, `--input: rgba(15, 23, 42, 0.24)`, `--ring: rgba(15, 23, 42, 0.25)`, `--radius: 0.75rem`.
- Dark: `--background: #09090b`, `--foreground: #f5f6f8`, `--card: rgba(22, 23, 27, 0.68)`, `--popover: rgba(22, 23, 28, 0.985)`, `--primary: #f5f6f8`, `--primary-foreground: #09090b`, `--secondary` / `--muted` / `--accent: rgba(34, 35, 41, 0.62)`, `--muted-foreground: #a1a5b2`, `--destructive: #f87171`, `--border: rgba(255, 255, 255, 0.09)`, `--input: rgba(255, 255, 255, 0.18)`, `--ring: rgba(255, 255, 255, 0.24)`.

---

## 3. Typography & Brand Lockup

Loaded via `next/font/google` in `apps/web/app/layout.tsx`:

- **UI / Body / Product Titles (`--font-sans`):** `var(--font-open-sans), var(--font-inter), system-ui, sans-serif`  
  - `Open_Sans`: subsets `latin`, `latin-ext`, `display: swap`.
  - `Inter`: weights `400, 500, 600, 700`, `display: swap`.
  - Product titles inside cards, quick-view modals, and `/product/[id]` use crisp sans-serif (`text-[15px] font-semibold` on cards; `font-sans text-[20px] sm:text-[22px] font-bold leading-snug line-clamp-2` on comparison cards)—**never** `Playfair Display`.
- **Logo / Editorial Display (`--font-display`):** `var(--font-playfair), "Playfair Display", Georgia, "Times New Roman", serif`  
  - Weights `600, 700`. Reserved strictly for the `Daam` wordmark and editorial mastheads (e.g., Search hero `h1`, Results heading).

### `.daam-brand-lockup` Specification (`BrandLockup.tsx` + `globals.css`)

- Container: `display: inline-flex; flex-direction: column; align-items: center; text-align: center; width: max-content; line-height: 1;` (hover opacity `0.78`).
- `.daam-logo`: `Playfair Display`, weight `600`, `letter-spacing: -0.025em`, `line-height: 0.88`, `white-space: nowrap`.
  - `size="sm"` (Header): `text-[28px] sm:text-[30px]`
  - `size="lg"` (Large / Hero / Modals): `text-[44px] sm:text-[52px]`
- `.daam-tagline`: Single string `"Your shopping engine"` (never split into flex `space-between` spans), centered beneath `Daam`:
  - `Inter`, `font-weight: 500`, `word-spacing: 0.14em`, `letter-spacing: 0.04em`, `line-height: 1`, `margin-top: 3px`, `white-space: nowrap`, `text-align: center`, color `var(--ink-secondary)`.
  - `size="sm"`: `8.6px`
  - `size="lg"`: `text-[12.5px] sm:text-[15px] mt-1`

---

## 4. Radii, Blur Layers, Dividers & Motion

### 4.1 Radii

| Surface | Radius |
| :--- | :--- |
| Pills, inputs, search shells, switches, steppers, badges | `9999px` |
| Modals & comparison cards (`.product-modal-panel`) | `28px` |
| Product cards & filter sidebar | `24px` |
| Hero suggestion tray & category menus | `22px` |
| Floating header dock (`.floating-glass-header`) & image well | `20px` |
| Store comparison rows & card thumbnail container | `18px` |
| Empty/mini wells & tooltip chips | `12px–16px` / `9999px` |

### 4.2 Blur Layers

| Layer | Blur / Filter | Notes |
| :--- | :--- | :--- |
| `.floating-glass-header-bg` | `blur(22px) saturate(150%)` | **Must live on sibling `-z-10` div**, never on `.floating-glass-header` itself, so child popovers can blur underlying page content |
| `#header-category-menu`, `#hero-category-menu`, `#hero-search-suggestions` | `blur(24px) saturate(160%)` | Light: `rgba(248, 250, 254, 0.84)`, Dark: `rgba(18, 20, 26, 0.80)` |
| `.liquid-glass-strong` | `blur(16px) saturate(135%)` | Modals and elevated overlays |
| `.search-shell` | `blur(15px) saturate(135%)` | Hero and compact header search bars |
| `.liquid-glass` | `blur(12px) saturate(125%)` | Cards, filter sidebar, trays |
| `.btn-light-pill` / `.modal-backdrop` | `blur(9px) saturate(125% / 115%)` | Secondary pill controls and backdrop |
| `.subtle-glass` | `blur(8px) saturate(120%)` | Recessed wells & inputs |
| Mobile (`max-width: 768px`) | `blur(7px)` | Reduces GPU cost; disables hover `transform` lift |

### 4.3 Subtle Vertical Gradient Hairline Divider

Used inside the 2-column comparison card (`ProductDetailView.tsx` & `ProductQuickModal.tsx`) between the left main area (`minmax(0, 1fr)`) and right `Compare Stores` rail (`310px`):

```tsx
<div className="relative flex flex-col justify-between gap-4 lg:pl-6 min-w-0">
  <span
    aria-hidden="true"
    className="pointer-events-none hidden lg:block absolute left-0 top-2 bottom-2 w-px bg-gradient-to-b from-transparent via-[var(--border-hairline)] to-transparent"
  />
  {/* ...right rail... */}
</div>
```

### 4.4 Animation Timings & Curves

- **Interactive lifts (`.liquid-glass`, `.btn-dark-pill`, `.btn-light-pill`):** `180ms cubic-bezier(0.22, 1, 0.36, 1)` (hover shadow `200ms ease`).
- **Sliding switch (`.pill-switch`, `.pill-switch-thumb`):** `220ms cubic-bezier(0.22, 1, 0.36, 1)` (`44×24px` track, `18×18px` thumb, `translateX(20px)` checked; dark active thumb `#09090b`).
- **Origin-aware modal (`.modal-backdrop` / `.origin-modal-panel`):** backdrop opacity `280ms cubic-bezier(0.22, 1, 0.36, 1)`; panel transform `380ms cubic-bezier(0.16, 1, 0.3, 1)` + opacity `240ms cubic-bezier(0.22, 1, 0.36, 1)`. Resting scale from card origin `0.78` (or `0.94` fallback with `dy: 18px`).
- **Hero search focus elevation:** `300ms cubic-bezier(0.22, 1, 0.36, 1)` — headline scales to `0.92` (`opacity-75`, `-mb-2`), container widens `max-w-[660px] → max-w-[740px]`, hero glides up `-translate-y-10 sm:-translate-y-14`.
- **Dropdown popover (`popoverReveal`):** `200ms cubic-bezier(0.16, 1, 0.3, 1)` from `translateY(-6px) scale(0.97)`.
- **View fade (`viewFadeIn`):** `320ms cubic-bezier(0.22, 1, 0.36, 1)` from `translateY(8px)`.
- **Empty search shake (`emptySearchShake`):** `340ms cubic-bezier(0.36, 0.07, 0.19, 0.97)`.
- **Skeleton shimmer (`daamShimmerSweep`):** `1.5s ease-in-out infinite`.
- **Home wave drift:** `daamWaveDriftA` `28s`, `daamWaveDriftB` `34s`, `ease-in-out infinite alternate`.
- **Quantity stepper button (`.qty-stepper-btn`):** `30×30px` (`32×32px` on `size="lg"`), `hover opacity: 0.82`, `active scale(0.92)`.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` collapses animations/transitions to `0.01ms`.

### 4.5 Z-Index Stacking Layers

- `0`: `HomeWaveBackdrop` (fixed, `pointer-events-none`)
- `10`: View content & `SiteFooter`
- `45`: `#hero-search-container` (`120` when `.dropdown-active`)
- `50`: Sticky floating `SiteHeader`
- `60`: `#header-category-wrapper`, `OriginModal` backdrop
- `130`: `#hero-search-suggestions`
- `140`: `#hero-category-menu`, `#header-category-menu`

---

## 5. Route Chrome & Layout Rules

| Route | Header Chrome | Body Layout | Footer |
| :--- | :--- | :--- | :--- |
| `/search` & signed-in `/` (`#view-home`) | `BrandLockup` + nav pills (`Search`, `Data`, `About`) + PIN + Cart + Theme + Account | Locked `100svh` (`body:has(#view-home) overflow: hidden`), `HomeWaveBackdrop`, centered hero with coordinated 3-part focus elevation | Slim muted 1-line footer pinned inside viewport |
| `/results` | `BrandLockup` + unified compact `SearchBar` (hides marketing links) + PIN + Cart + Theme + Account | Sticky left `FilterSidebar` (`w-[252px]`, `lg:top-[96px]`, `lg:max-h-[calc(100svh-116px)]`) + right `ProductCard` grid + origin-aware `ProductQuickModal` | Slim muted 1-line footer |
| `/cart` & `/profile` | `BrandLockup` + unified compact `SearchBar` (hides marketing links) + utilities | Universal Cart → Store-wise Comparison / Profile Pass | Slim muted 1-line footer |
| `/product/[id]` (`#view-product`) | `BrandLockup` + landing/info links (`How it works`, `FAQ`, `Data`, `About`) — **no** compact search bar; minimal right utilities (Theme + Sign in / Cart, **no** PIN pill) | Right-aligned `Open Daam →` pill (`href="/search"`) directly above the 2-column `.product-modal-panel` card (`max-w-[1080px]`, fits desktop `100svh` without unnecessary scroll) | Slim muted 1-line footer |

### Component Contracts
- **Floating Header (`SiteHeader.tsx`):** `sticky top-3 sm:top-4 z-50 max-w-[1380px]`, dock `rounded-[20px] px-5 sm:px-7 py-3 sm:py-3.5`, `overflow-visible`, sibling `.floating-glass-header-bg`.
- **Muted Footer (`SiteFooter.tsx`):** `bg-transparent border-t hairline-border px-6 py-3 sm:px-10`, `text-[11.5px] ink-muted opacity-65`, hover `opacity-100 ink-secondary`. Single horizontal row: `© 2026 Daam. Independent shopping search engine — not affiliated with listed stores.` | `Privacy` · `Terms` · `support.daam@gmail.com`.
- **Product Card (`ProductCard.tsx`):** No Heart-for-Cart icon inside the thumbnail container; bottom pill `QuantityStepper` (`+ Add to Cart` → `− X in cart +`). Verdict badge top-left, store count pill bottom-left.
- **Comparison Card / Quick Modal (`ProductDetailView.tsx`, `ProductQuickModal.tsx`):** `width: min(1040px, calc(100vw - 32px))`, desktop 2-column outer grid `lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-stretch`:
  - Left (`1fr`): top sub-row (`160×160px` artwork + centered verdict pill | sans-serif title + subtitle + store count pill + Lowest/Highest price split) and bottom sub-row (`PriceHistoryChart` spanning only the left area).
  - Right (`310px`): subtle vertical gradient hairline divider, tall scrollable `Compare Stores` list (`max-h-[320px]`), bottom pinned `ShareMenu` + `QuantityStepper` (`size="lg"`, `dark`) + `Cart →`.
- **Price History Chart (`PriceHistoryChart.tsx`):** Clean header (store label on left, `1M 3M 6M 1Y` pills on right — no snapshot count or hover helper copy), compact `h-[135px]` SVG (`viewBox="0 0 640 150"`), floating pill tooltip (`₹Price · Date`) positioned directly over the hovered/active point and clamped horizontally (`clamp(72px, X%, calc(100% - 72px))`).

---

## 6. Extension Alignment Checklist

Audited read-only against `apps/extension/src/ui/primitives/tokens.ts` (`DAAM_TOKENS`) and `apps/extension/entrypoints/popup/style.css`:

| Area | Current Extension Value | Canonical Web Value | Alignment Action |
| :--- | :--- | :--- | :--- |
| **Theme Support / Dark Mode** | Light-only (`--daam-bg: #fff`, popup `background: #fff`) | `:root` Light + `html[data-theme="dark"]` (`#09090b`) | Add `prefers-color-scheme: dark` (and optional `data-theme="dark"`) token overrides to `DAAM_TOKENS` and popup CSS |
| **Neutral / Surface Palette** | Green-tinted grays (`--daam-fg: #202522`, `--daam-muted: #68716b`, `--daam-border: #d7ddd8`, `--daam-neutral: #52615a`); popup `#111`, `#555`, `#ededed` | Cool silver-slate monochrome (`#0d1017`, `#3f4756`, `#5c6575`, `rgba(15, 23, 42, 0.11)`, canvas `#d5dce6`) | Replace green-tinted hexes with Web cool slate ink/border tokens |
| **Semantic Verdict Colors** | `tokens.ts`: `#187047` / `#9a5c00` / `#b42318`; popup: `#18864b` / `#9a5b00` | Light: `#156942` / `#8f5300` / `#b42318`; Dark: `#4ade80` / `#fbbf24` / `#f87171` | Unify verdict hexes across `tokens.ts`, popup `.status-line.*`, and Web |
| **Wordmark Typography** | Popup `.wordmark`: `system-ui`, `37px`, `font-weight: 300`, `letter-spacing: -1.5px` | `.daam-logo`: `Playfair Display`, `font-weight: 600`, `letter-spacing: -0.025em`, `line-height: 0.88` | Bundle/load `Playfair Display` in popup and match `.daam-brand-lockup` + `"Your shopping engine"` tagline (per comment in `globals.css`) |
| **Geometry / Border Radius** | `tokens.ts`: `--daam-radius: 8px`; popup buttons: `border-radius: 6px` | Pills: `9999px`; panels/cards: `20px–28px` | Update action buttons and status chips to `9999px` pill geometry and outer surfaces to `16px–20px` |
| **Primary Button Style** | Flat `#111` solid (`hover: #333`) | `linear-gradient(180deg, #1b1e26 0%, #0d0f14 100%)` + top specular inset bevel + lift shadow | Apply matching specular top highlight and pill border |
| **Glass & Depth** | Flat solid `#fff` backgrounds, `1px solid #ededed` lines, zero shadows/blur | Layered translucent glass, `--specular-top`, soft contact shadows | Add subtle layered surface contrast and specular bevels (respecting Shadow DOM isolation) |
| **Motion & Accessibility** | Popup uses `120ms ease`; no `prefers-reduced-motion` guard | `180ms cubic-bezier(0.22, 1, 0.36, 1)` + global `@media (prefers-reduced-motion: reduce)` | Align hover/transition curves and add `prefers-reduced-motion` block to popup CSS |
| **Focus Ring** | Popup: `outline: 2px solid #111; outline-offset: 2px` | Search shell halo + `--focus-ring` subtle ring (keep visible focus indicator for keyboard a11y) | Pair subtle ring with crisp `var(--ink-primary)` high-contrast keyboard focus |
