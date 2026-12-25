/**
 * Central feature flags for `apps/web` `(app)` shell & overlays.
 *
 * Unfinished or stubbed overlays, geolocation watchers, and header triggers are
 * disabled by default so core routes (`/search`, `/results`, `/product/[id]`,
 * `/data`) can be tested and wired one by one without unsolicited popups.
 */
export const DAAM_FEATURES = {
	// Overlays & Modals
	onboardingGate: false,
	autoGeolocation: false,
	addressModal: false,
	avatarModal: false,
	qrScanModal: false,
	productModal: false,
	toastNotifications: true,

	// Header / Navigation Chrome
	headerLocationPicker: false,
	headerCartLink: false,
	headerProfileLink: false,
	headerThemeToggle: true,
} as const;
