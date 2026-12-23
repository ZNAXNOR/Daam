/**
 * Daam Monochrome Liquid-Glass Design Tokens
 * Matched to reference-ui/inline-price-widget.html and globals.css.
 * Scoped to :host and :host([data-daam-theme="dark"]) for Shadow DOM isolation.
 */
export const DAAM_TOKENS = `
	:host {
		color-scheme: light;
		--daam-glass-surface: rgba(255, 255, 255, 0.88);
		--daam-glass-surface-strong: rgba(255, 255, 255, 0.97);
		--daam-popover-surface: rgba(255, 255, 255, 0.985);
		--daam-glass-subtle: rgba(239, 241, 244, 0.88);
		--daam-glass-active: #ffffff;
		--daam-glass-border: rgba(255, 255, 255, 0.96);
		--daam-border-hairline: rgba(20, 24, 32, 0.085);
		--daam-border-strong: rgba(20, 24, 32, 0.17);
		--daam-active-box-border: rgba(20, 24, 32, 0.28);
		--daam-specular-top: inset 0 1px 0 rgba(255, 255, 255, 0.96),
			inset 0 -1px 0 rgba(20, 24, 32, 0.025);
		--daam-ink-primary: #15171c;
		--daam-ink-secondary: #555c67;
		--daam-ink-muted: #7c838e;
		--daam-btn-primary-bg: #111318;
		--daam-btn-primary-fg: #ffffff;
		--daam-btn-secondary-bg: rgba(255, 255, 255, 0.88);
		--daam-btn-secondary-fg: #15171c;
		--daam-chart-stroke: #15171c;
		--daam-chart-fill-top: rgba(21, 23, 28, 0.12);
		--daam-chart-fill-bottom: rgba(21, 23, 28, 0);
		--daam-chart-grid: rgba(20, 24, 32, 0.085);
		--daam-shadow-glass: 0 8px 26px -14px rgba(17, 24, 39, 0.19),
			0 2px 6px rgba(17, 24, 39, 0.045),
			0 0 0 1px rgba(17, 24, 39, 0.035);
		--daam-shadow-glass-hover: 0 13px 30px -14px rgba(17, 24, 39, 0.22),
			0 3px 9px rgba(17, 24, 39, 0.06),
			0 0 0 1px rgba(17, 24, 39, 0.055);
		--daam-shadow-modal: 0 24px 64px -22px rgba(17, 24, 39, 0.25),
			0 5px 16px rgba(17, 24, 39, 0.075),
			0 0 0 1px rgba(17, 24, 39, 0.05);
		--daam-focus-ring: rgba(20, 24, 32, 0.1);
		--daam-blur-surface: blur(12px) saturate(125%);
		--daam-blur-strong: blur(16px) saturate(135%);
		--daam-blur-subtle: blur(8px) saturate(120%);
		--daam-font-display: "Playfair Display", Georgia, "Times New Roman", serif;
		--daam-font-ui: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI",
			Roboto, sans-serif;
		--daam-radius-pill: 9999px;
		--daam-radius-popover: 20px;
		--daam-ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
		--daam-ease-popover: cubic-bezier(0.16, 1, 0.3, 1);
		font-family: var(--daam-font-ui);
		color: var(--daam-ink-primary);
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
	}

	:host([data-daam-theme="dark"]) {
		color-scheme: dark;
		--daam-glass-surface: rgba(22, 23, 27, 0.68);
		--daam-glass-surface-strong: rgba(26, 27, 32, 0.92);
		--daam-popover-surface: rgba(22, 23, 28, 0.985);
		--daam-glass-subtle: rgba(34, 35, 41, 0.62);
		--daam-glass-active: rgba(42, 44, 52, 0.92);
		--daam-glass-border: rgba(255, 255, 255, 0.11);
		--daam-border-hairline: rgba(255, 255, 255, 0.09);
		--daam-border-strong: rgba(255, 255, 255, 0.18);
		--daam-active-box-border: rgba(255, 255, 255, 0.3);
		--daam-specular-top: inset 0 1px 0 rgba(255, 255, 255, 0.12);
		--daam-ink-primary: #f5f6f8;
		--daam-ink-secondary: #a1a5b2;
		--daam-ink-muted: #6c707d;
		--daam-btn-primary-bg: #f5f6f8;
		--daam-btn-primary-fg: #09090b;
		--daam-btn-secondary-bg: rgba(28, 29, 34, 0.78);
		--daam-btn-secondary-fg: #f5f6f8;
		--daam-chart-stroke: #f5f6f8;
		--daam-chart-fill-top: rgba(245, 246, 248, 0.14);
		--daam-chart-fill-bottom: rgba(245, 246, 248, 0);
		--daam-chart-grid: rgba(255, 255, 255, 0.08);
		--daam-shadow-glass: 0 14px 40px -8px rgba(0, 0, 0, 0.48),
			0 2px 8px rgba(0, 0, 0, 0.24);
		--daam-shadow-glass-hover: 0 22px 54px -10px rgba(0, 0, 0, 0.64),
			0 4px 14px rgba(0, 0, 0, 0.32);
		--daam-shadow-modal: 0 32px 90px -12px rgba(0, 0, 0, 0.78),
			0 4px 18px rgba(0, 0, 0, 0.36);
		--daam-focus-ring: rgba(255, 255, 255, 0.14);
	}

	*,
	*::before,
	*::after {
		box-sizing: border-box;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
	}
`;
