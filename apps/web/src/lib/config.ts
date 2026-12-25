/**
 * Central frontend configuration constants for Daam.
 *
 * Extension gating is controlled by real detection in `src/lib/extension.ts`
 * with a single dev-only override via `NEXT_PUBLIC_BYPASS_EXTENSION_GATE=true`.
 */

export const DAAM_STORAGE_KEY = 'daam-app-state-v5';
export const DAAM_THEME_KEY = 'daam-theme';
export const DAAM_FEEDBACK_KEY = 'daam-feedback';

export const USER_CLASSIFICATIONS = [
  'Everyday Essentials',
  'Tech & Gadgets',
  'Health & Pharma',
  'All-Round Deal Hunter',
] as const;

export type UserClassification = (typeof USER_CLASSIFICATIONS)[number];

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

export function formatJoinedSince(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export const DEFAULT_PROFILE = {
  name: 'Aarav Mehta',
  handle: '@aarav.mehta',
  bio: 'Hunting the cleanest tech & everyday deals across stores.',
  classification: 'All-Round Deal Hunter' as UserClassification,
  joinedSince: 'December 2026',
  googleEmail: '',
  emailUpdatesOptIn: false,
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
