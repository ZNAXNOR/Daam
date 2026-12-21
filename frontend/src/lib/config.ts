/**
 * Central frontend configuration flags & visual constants for Daam.
 */

/**
 * Single toggle controlling the Chrome extension onboarding gate.
 * Keep `true` so web search, results, cart, and profile work immediately during testing.
 * Set to `false` to enforce the 1st-timer extension install modal gate on load.
 */
export const DEFAULT_EXTENSION_INSTALLED = true;

export const DAAM_STORAGE_KEY = 'daam-app-state-v5';
export const DAAM_THEME_KEY = 'daam-theme';
export const DAAM_FEEDBACK_KEY = 'daam-feedback';

export interface AccentPaletteItem {
  light: string;
  dark: string;
  gradient: string;
  label: string;
}

export const DAAM_ACCENT_PALETTE: readonly AccentPaletteItem[] = [
  {
    light: '#0c0d10',
    dark: '#f5f6f8',
    gradient: 'linear-gradient(125deg, #0c0d10 0%, #2a2d37 100%)',
    label: 'Monochrome Ink',
  },
  {
    light: '#1d4ed8',
    dark: '#60a5fa',
    gradient: 'linear-gradient(125deg, #1d4ed8 0%, #3b82f6 100%)',
    label: 'Cobalt',
  },
  {
    light: '#047857',
    dark: '#34d399',
    gradient: 'linear-gradient(125deg, #047857 0%, #10b981 100%)',
    label: 'Emerald',
  },
  {
    light: '#b45309',
    dark: '#fbbf24',
    gradient: 'linear-gradient(125deg, #b45309 0%, #f59e0b 100%)',
    label: 'Amber',
  },
] as const;

export const POPULAR_SEARCH_CHIPS: readonly string[] = [
  'Samsung Galaxy S24 FE',
  'Apple iPhone 16',
  'OnePlus 12',
  'Aashirvaad Atta',
] as const;

export const DEFAULT_PROFILE = {
  name: 'Aarav Mehta',
  handle: '@aarav.mehta',
  bio: 'Hunting the cleanest tech & everyday deals across stores.',
  accentIndex: 0,
  avatarDataUrl: '',
  presetInitials: 'AM',
  presetBg: '#0c0d10',
};

export interface SavedLocation {
  label: string;
  city: string;
  pincode: string;
  tag: 'Home' | 'Office' | 'Studio' | 'Other' | 'Live';
  area: string;
  isAuto: boolean;
}

export const DEFAULT_LOCATIONS: SavedLocation[] = [
  {
    label: 'Navi Mumbai, 400710',
    city: 'Navi Mumbai',
    pincode: '400710',
    tag: 'Home',
    area: 'MIDC Industrial Area, Rabale, Navi Mumbai',
    isAuto: false,
  },
  {
    label: 'Mumbai, 400051',
    city: 'Mumbai',
    pincode: '400051',
    tag: 'Office',
    area: 'Bandra Kurla Complex, Mumbai',
    isAuto: false,
  },
];

