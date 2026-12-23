'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  applyExtensionStoreIdsToSources,
  applySettingsStoresToSources,
  buildProductFromDetail,
  categories,
  fetchLocalSettings,
  getExtensionStoreIdsFromSources,
  getOfferMeta,
  getProductDetailFromApi,
  getProducts,
  getSettingsStoreNamesFromSources,
  productsData,
  retailersConfig,
  saveLocalSettings,
  signInWithGoogle,
  signOutGoogle,
  syncUserProfile,
  type GoogleAuthUser,
  type Product,
  type RetailerConfig,
  type ShoppingCategory,
  type StoreOffer,
} from '@/lib/api';
import {
  DAAM_ACCENT_PALETTE,
  DAAM_STORAGE_KEY,
  DAAM_THEME_KEY,
  DEFAULT_LOCATIONS,
  DEFAULT_PROFILE,
  USER_CLASSIFICATIONS,
  formatJoinedSince,
  type SavedLocation,
  type UserClassification,
} from '@/lib/config';
import {
  EXTENSION_READY_EVENT,
  detectDaamExtension,
  hasExtensionDomAttribute,
  isExtensionGateBypassed,
  isGatedRoute,
  isPublicRoute,
  parseExtensionStateMessage,
  postSettingsToExtension,
  requestExtensionState,
} from '@/lib/extension';
import {
  copyToClipboardSafe,
  formatINR,
  getProductStorePrice,
  normaliseSearchText,
  productMatchesCategory,
  productSearchHaystack,
  scoreProductRelevance,
} from '@/lib/format';
import { buildProfilePassUrl, buildRoundedQrSvg } from '@/lib/qr';

export type ThemeMode = 'light' | 'dark';
export type SortMode = 'relevance' | 'price-asc' | 'price-desc' | 'stores-desc' | 'name-asc';
export type OnboardingMode = 'first-time' | 'repeater';
export type DropdownId =
  | 'none'
  | 'location'
  | 'hero-category'
  | 'header-category'
  | 'sort'
  | 'hero-suggestions';

export interface ProfileState {
  name: string;
  handle: string;
  bio: string;
  classification: UserClassification;
  joinedSince: string;
  googleEmail: string;
  emailUpdatesOptIn: boolean;
  accentIndex: number;
  avatarDataUrl: string;
  presetInitials: string;
  presetBg: string;
}

export interface CartStats {
  entries: [string, number][];
  uniqueCount: number;
  totalUnits: number;
}

export interface FilteredProduct extends Product {
  _offers: StoreOffer[];
  _minPrice: number;
  _maxPrice: number;
}

export interface ModalState<T = undefined> {
  isOpen: boolean;
  triggerEl: HTMLElement | null;
  data: T;
}

export interface AddressModalData {
  mode: 'add' | 'edit';
  editIdx: number | null;
}

interface DaamContextValue {
  // Theme
  theme: ThemeMode;
  toggleTheme: () => void;

  // Navigation helpers
  previousRoute: '/' | '/results';
  activeDropdown: DropdownId;
  setActiveDropdown: (id: DropdownId) => void;
  closeAllDropdowns: () => void;

  // Extension & Onboarding
  extensionInstalled: boolean;
  extensionChecked: boolean;
  extensionBypassed: boolean;
  hasVisitedBefore: boolean;
  isOnboardingOpen: boolean;
  onboardingMode: OnboardingMode;
  onboardingStage: 1 | 2 | 3 | 4;
  openWelcomeFlow: (mode?: OnboardingMode) => void;
  handleOnboardingContinue: () => void;
  installExtensionInOnboarding: () => void;
  completeProfileOnboarding: (input: {
    name: string;
    handle: string;
    bio: string;
    classification: UserClassification;
  }) => void;
  installExtensionFromWelcome: () => void;
  completeOnboarding: () => void;

  // Search, Category, Filter & Sort
  activeShoppingCategory: ShoppingCategory;
  selectShoppingCategory: (category: ShoppingCategory, onResults?: boolean) => void;
  activeSearchQuery: string;
  setActiveSearchQuery: (q: string) => void;
  executeSearch: (query: string) => void;
  handleLiveSearchInput: (value: string) => void;
  clearSearchQuery: () => void;
  currentSortMode: SortMode;
  setSortMode: (mode: SortMode) => void;
  scopeProducts: Product[];
  catalogProducts: Product[];
  isCatalogLoading: boolean;
  catalogError: string | null;
  refreshCatalog: (options?: { silent?: boolean }) => Promise<Product[]>;
  upsertCatalogProducts: (items: Product[]) => void;
  storeOptionsForScope: RetailerConfig[];
  selectedBrands: Set<string>;
  activeStoreFilters: Set<string>;
  selectedSpec: string;
  minPriceFilter: number;
  maxPriceFilter: number;
  toggleBrandFilter: (brand: string, checked: boolean) => void;
  toggleStoreFilter: (storeKey: string, checked: boolean) => void;
  updatePriceBounds: (minVal: number, maxVal: number) => void;
  setSelectedSpec: (val: string) => void;
  resetAllFilters: () => void;
  filteredProducts: FilteredProduct[];
  getAvailableStoreOffers: (product: Product) => StoreOffer[];
  applyScopeFromParams: (query: string, category?: string | null) => void;

  // Cart & Wishlist
  cart: Record<string, number>;
  cartStats: CartStats;
  cartPulseTick: number;
  updateCartQuantity: (productId: string, delta: number) => void;
  setCartQuantity: (productId: string, exactQty: number) => void;
  clearEntireCart: () => void;
  wishlist: Set<string>;
  toggleWishlist: (productId: string) => void;

  // Connected Stores
  connectedSources: Record<string, boolean>;
  enabledStoresCount: number;
  toggleShoppingSource: (storeKey: string) => void;

  // Profile & QR
  profile: ProfileState;
  isGoogleSigningIn: boolean;
  connectGoogleAccount: () => Promise<GoogleAuthUser | null>;
  disconnectGoogleAccount: () => Promise<void>;
  toggleEmailUpdatesOptIn: () => void;
  updateProfile: (updates: {
    name: string;
    handle: string;
    bio: string;
    classification?: UserClassification;
  }) => void;
  setProfileAccent: (index: number) => void;
  setAvatarDataUrl: (dataUrl: string) => void;
  selectPresetAvatar: (initials: string, bg: string) => void;
  removeProfileAvatar: () => void;
  qrColors: { fg: string; bg: string; badgeText: string };
  profileQrPayload: string;
  profileQrSvg: string;
  downloadProfileQr: () => void;
  copyProfileQrText: () => void;

  // Locations & Auto-Location
  locations: SavedLocation[];
  locIndex: number;
  activeLocation: SavedLocation | undefined;
  selectSavedLocation: (idx: number) => void;
  saveAddress: (
    entry: Omit<SavedLocation, 'label' | 'isAuto'>,
    editIdx: number,
  ) => void;
  removeAddress: (idx: number) => void;
  autoLocationEnabled: boolean;
  autoLocationStatus: string;
  addressModalStatus: string;
  setAddressModalStatus: (msg: string) => void;
  toggleAutoLocationPreference: () => void;
  enableAndFetchLocationNow: (fillCallback?: (data: { city: string; pincode: string; area: string }) => void) => void;

  // External retailer search
  openExternalStoreSearch: (storeName: string, productQuery: string, directUrl?: string | null) => void;

  // Modals
  productModal: ModalState<Product | null>;
  openProductModal: (productId: string, triggerEl?: HTMLElement | null) => void;
  closeProductModal: () => void;

  addressModal: ModalState<AddressModalData>;
  openAddressModal: (mode?: 'add' | 'edit', editIdx?: number | null, triggerEl?: HTMLElement | null) => void;
  closeAddressModal: () => void;

  avatarModal: ModalState<undefined>;
  openAvatarModal: (triggerEl?: HTMLElement | null) => void;
  closeAvatarModal: () => void;

  qrScanModal: ModalState<undefined>;
  openQrScanModal: (triggerEl?: HTMLElement | null) => void;
  closeQrScanModal: () => void;

  // Toast
  toastMessage: string;
  toastVisible: boolean;
  showToast: (message: string) => void;
}

const DaamContext = createContext<DaamContextValue | null>(null);

function createDefaultSources(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const s of retailersConfig) map[s.key] = true;
  return map;
}

function getScopeKey(category: ShoppingCategory, query: string): string {
  return `${category}|${normaliseSearchText(query)}`;
}

function buildDynamicRetailerConfig(storeKey: string, category: string): RetailerConfig {
  const normalizedGroup: RetailerConfig['group'] =
    category.toLowerCase().includes('lab')
      ? 'Lab Tests'
      : category.toLowerCase().includes('pharma')
        ? 'Pharma'
        : category.toLowerCase().includes('quick')
          ? 'Quick Commerce'
          : 'E-commerce';
  return {
    key: storeKey,
    group: normalizedGroup,
    deliveryCharge: 0,
    searchUrl: `https://www.google.com/search?q=${encodeURIComponent(storeKey + ' ')}`,
    defaultEta: '2 days',
    defaultLastUpdated: 'Updated recently',
    sqliteMarketplace: storeKey,
  };
}

function getAllRetailersForProduct(product: Product): RetailerConfig[] {
  const knownKeys = new Set(retailersConfig.map((r) => r.key));
  const extras = Object.keys(product.storePriceMap)
    .filter((key) => !knownKeys.has(key))
    .map((key) => buildDynamicRetailerConfig(key, product.category));
  return extras.length ? [...retailersConfig, ...extras] : [...retailersConfig];
}

function computeScopeProducts(
  sourceProducts: readonly Product[],
  category: ShoppingCategory,
  query: string,
): Product[] {
  const terms = normaliseSearchText(query).split(/\s+/).filter(Boolean);
  return sourceProducts.filter(
    (p) =>
      productMatchesCategory(p, category, retailersConfig) &&
      terms.every((term) => productSearchHaystack(p).includes(term)),
  );
}

function computeStoreOptions(scope: Product[]): RetailerConfig[] {
  const keys = new Set<string>();
  const dynamicExtras = new Map<string, RetailerConfig>();
  const knownKeys = new Set(retailersConfig.map((r) => r.key));

  for (const p of scope) {
    for (const s of getAllRetailersForProduct(p)) {
      if (getProductStorePrice(p, s) !== null) {
        keys.add(s.key);
        if (!knownKeys.has(s.key) && !dynamicExtras.has(s.key)) {
          dynamicExtras.set(s.key, s);
        }
      }
    }
  }
  return [...retailersConfig.filter((s) => keys.has(s.key)), ...dynamicExtras.values()];
}

function computeScopeBounds(scope: Product[]): { min: number; max: number } {
  const allPrices = scope.flatMap((p) =>
    Object.values(p.storePriceMap).filter((v): v is number => Number.isFinite(Number(v))),
  );
  return {
    min: allPrices.length ? Math.floor(Math.min(...allPrices)) : 0,
    max: allPrices.length ? Math.ceil(Math.max(...allPrices)) : 150000,
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

interface ResolvedGeo {
  city: string;
  pincode: string;
  area: string;
  sourceLabel: string;
}

async function reverseGeocodeCoords(lat: number, lon: number): Promise<ResolvedGeo | null> {
  // Primary: OpenStreetMap Nominatim
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&accept-language=en`;
    const data = await fetchJsonWithTimeout(url, 7000);
    const addr = (data.address as Record<string, string | undefined> | undefined) ?? {};
    const city =
      addr.city ||
      addr.town ||
      addr.municipality ||
      addr.city_district ||
      addr.state_district ||
      addr.county ||
      '';
    const pincode = String(addr.postcode || '').replace(/\D/g, '').slice(0, 6);
    const area =
      [addr.road, addr.neighbourhood, addr.suburb, city].filter(Boolean).join(', ') ||
      String(data.display_name || '');
    if (city || pincode) return { city, pincode, area, sourceLabel: 'GPS' };
  } catch {
    // Fall through to BigDataCloud.
  }

  // Secondary: BigDataCloud client reverse geocoding (CORS-friendly fallback)
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
    const data = await fetchJsonWithTimeout(url, 6500);
    const city = String(data.city || data.locality || data.principalSubdivision || '');
    const pincode = String(data.postcode || '').replace(/\D/g, '').slice(0, 6);
    const area = [data.locality, data.city, data.principalSubdivision]
      .filter((v): v is string => typeof v === 'string' && Boolean(v))
      .join(', ');
    if (city || pincode) return { city, pincode, area, sourceLabel: 'GPS' };
  } catch {
    // Fall through to network lookup.
  }

  return null;
}

async function detectLocationViaNetwork(): Promise<ResolvedGeo | null> {
  const providers = [
    'https://ipwho.is/',
    'https://ipapi.co/json/',
    'https://get.geojs.io/v1/ip/geo.json',
  ];
  for (const url of providers) {
    try {
      const data = await fetchJsonWithTimeout(url, 6000);
      if (!data || data.success === false || data.error) continue;
      const city = String(data.city || data.town || '');
      if (!city) continue;
      const region = String(data.region || data.region_name || data.state || '');
      const pincode = String(data.postal || data.postal_code || '').replace(/\D/g, '').slice(0, 6);
      const country = String(data.country || data.country_name || '');
      const area = [city, region, country].filter(Boolean).join(', ');
      return { city, pincode, area, sourceLabel: 'Auto' };
    } catch {
      // Try next provider.
    }
  }
  return null;
}

function coordsMovedSignificantly(
  prev: { lat: number; lon: number } | null,
  next: { lat: number; lon: number },
): boolean {
  if (!prev) return true;
  // ~0.003 deg is roughly 300 meters.
  return Math.abs(prev.lat - next.lat) > 0.003 || Math.abs(prev.lon - next.lon) > 0.003;
}

export function DaamProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [hydrated, setHydrated] = useState(false);
  const autoLocInitializedRef = useRef(false);
  const geoWatchIdRef = useRef<number | null>(null);
  const lastGeoCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  const isLocationFetchingRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fillModalCallbackRef = useRef<((data: { city: string; pincode: string; area: string }) => void) | null>(null);
  const scopeKeyRef = useRef<string>('');
  const sqlSettingsLoadedRef = useRef(false);
  const lastSqlThemeRef = useRef<ThemeMode | null>(null);
  const lastSqlStoresJsonRef = useRef<string | null>(null);
  const lastSqlPinRef = useRef<string | null>(null);
  const lastExtThemeRef = useRef<ThemeMode | null>(null);
  const lastExtStoresJsonRef = useRef<string | null>(null);
  const extStateReceivedRef = useRef(false);
  const pushedDefaultsToExtRef = useRef(false);
  const connectedSourcesRef = useRef<Record<string, boolean>>(createDefaultSources());
  const themeRef = useRef<ThemeMode>('light');
  const lastCatalogFetchAtRef = useRef<number>(0);
  const catalogFetchInFlightRef = useRef<boolean>(false);

  const [theme, setTheme] = useState<ThemeMode>('light');
  const [previousRoute, setPreviousRoute] = useState<'/' | '/results'>('/');
  const [activeDropdown, setActiveDropdown] = useState<DropdownId>('none');

  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [extensionBypassed] = useState<boolean>(() => isExtensionGateBypassed());
  const [extensionInstalled, setExtensionInstalled] = useState<boolean>(false);
  const [extensionChecked, setExtensionChecked] = useState<boolean>(false);
  const [appOrigin, setAppOrigin] = useState<string>('https://daam.shop');
  const [hasVisitedBefore, setHasVisitedBefore] = useState<boolean>(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [onboardingMode, setOnboardingMode] = useState<OnboardingMode>('first-time');
  const [onboardingStage, setOnboardingStage] = useState<1 | 2 | 3 | 4>(1);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartPulseTick, setCartPulseTick] = useState<number>(0);
  const [wishlist, setWishlist] = useState<Set<string>>(() => new Set());
  const [connectedSources, setConnectedSources] = useState<Record<string, boolean>>(createDefaultSources);

  const [profile, setProfile] = useState<ProfileState>(DEFAULT_PROFILE);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState<boolean>(false);
  const [locations, setLocations] = useState<SavedLocation[]>(DEFAULT_LOCATIONS);
  const [locIndex, setLocIndex] = useState<number>(0);

  const [autoLocationEnabled, setAutoLocationEnabled] = useState<boolean>(false);
  const [autoLocationAsked, setAutoLocationAsked] = useState<boolean>(false);
  const [autoLocationStatus, setAutoLocationStatus] = useState<string>(
    'Ask once, then stay updated automatically',
  );
  const [addressModalStatus, setAddressModalStatus] = useState<string>(
    'Asks once, then auto-updates live location',
  );

  const [activeShoppingCategory, setActiveShoppingCategory] = useState<ShoppingCategory>('All Shopping');
  const [activeSearchQuery, setActiveSearchQuery] = useState<string>('');
  const [currentSortMode, setSortMode] = useState<SortMode>('relevance');
  const [selectedBrands, setSelectedBrands] = useState<Set<string>>(() => new Set());
  const [activeStoreFilters, setActiveStoreFilters] = useState<Set<string>>(
    () => new Set(retailersConfig.map((s) => s.key)),
  );
  const [selectedSpec, setSelectedSpec] = useState<string>('All specifications');
  const [minPriceFilter, setMinPriceFilter] = useState<number>(0);
  const [maxPriceFilter, setMaxPriceFilter] = useState<number>(150000);

  const [productModal, setProductModal] = useState<ModalState<Product | null>>({
    isOpen: false,
    triggerEl: null,
    data: null,
  });
  const [addressModal, setAddressModal] = useState<ModalState<AddressModalData>>({
    isOpen: false,
    triggerEl: null,
    data: { mode: 'add', editIdx: null },
  });
  const [avatarModal, setAvatarModal] = useState<ModalState<undefined>>({
    isOpen: false,
    triggerEl: null,
    data: undefined,
  });
  const [qrScanModal, setQrScanModal] = useState<ModalState<undefined>>({
    isOpen: false,
    triggerEl: null,
    data: undefined,
  });

  const [toastMessage, setToastMessage] = useState<string>('Updated');
  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastVisible(false);
    }, 2200);
  }, []);

  const closeAllDropdowns = useCallback(() => {
    setActiveDropdown('none');
  }, []);

  useEffect(() => {
    connectedSourcesRef.current = connectedSources;
  }, [connectedSources]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  const applyThemeToDom = useCallback((next: ThemeMode) => {
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#09090b' : '#f4f5f7');
  }, []);

  const persistPinToSettings = useCallback((rawPin: string | undefined) => {
    const cleanPin = String(rawPin ?? '').replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanPin) || cleanPin === lastSqlPinRef.current) return;
    lastSqlPinRef.current = cleanPin;
    void saveLocalSettings({ active_pincode: cleanPin }).catch(() => {
      // Keep UI responsive even if the local API is temporarily unreachable.
    });
  }, []);

  const applyPinFromSettings = useCallback((rawPin: string) => {
    const cleanPin = String(rawPin ?? '').replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanPin)) return;
    lastSqlPinRef.current = cleanPin;
    setLocations((prev) => {
      const existingIdx = prev.findIndex((loc) => loc.pincode === cleanPin);
      if (existingIdx >= 0) {
        setLocIndex(existingIdx);
        return prev;
      }
      const nextEntry: SavedLocation = {
        label: `PIN ${cleanPin}`,
        city: `PIN ${cleanPin}`,
        pincode: cleanPin,
        tag: 'Other',
        area: `Synced delivery PIN ${cleanPin}`,
        isAuto: false,
      };
      setLocIndex(0);
      return [nextEntry, ...prev];
    });
  }, []);

  const mergeBrandAndStoreBounds = useCallback((items: readonly Product[]) => {
    if (!items.length) return;
    setSelectedBrands((prev) => {
      const next = new Set(prev);
      for (const p of items) next.add(p.brand);
      return next;
    });
    setActiveStoreFilters((prev) => {
      const next = new Set(prev);
      for (const p of items) {
        for (const storeKey of Object.keys(p.storePriceMap)) {
          if (connectedSourcesRef.current[storeKey] !== false) {
            next.add(storeKey);
          }
        }
      }
      return next;
    });
    const bounds = computeScopeBounds([...items]);
    setMinPriceFilter((prev) => (prev > bounds.min ? bounds.min : prev));
    setMaxPriceFilter((prev) => (prev < bounds.max ? bounds.max : prev));
  }, []);

  const upsertCatalogProducts = useCallback(
    (items: Product[]) => {
      if (!items.length) return;
      setCatalogProducts((prev) => {
        const byId = new Map<string, Product>();
        for (const existing of prev) byId.set(existing.id.toLowerCase(), existing);
        for (const incoming of items) {
          // Drop stale duplicate cards that share an ASIN/SKU with the freshly fetched group.
          const incomingIds = new Set(
            [incoming.id, incoming.canonicalId ?? '', ...(incoming.rawGroupAsins ?? [])]
              .map((s) => s.toLowerCase())
              .filter(Boolean),
          );
          for (const [key, existing] of [...byId.entries()]) {
            const existingIds = [existing.id, existing.canonicalId ?? '', ...(existing.rawGroupAsins ?? [])]
              .map((s) => s.toLowerCase())
              .filter(Boolean);
            if (existingIds.some((id) => incomingIds.has(id))) {
              byId.delete(key);
            }
          }
          byId.set(incoming.id.toLowerCase(), incoming);
        }
        return [...byId.values()];
      });
      mergeBrandAndStoreBounds(items);
    },
    [mergeBrandAndStoreBounds],
  );

  const refreshCatalog = useCallback(
    async (options?: { silent?: boolean }): Promise<Product[]> => {
      const silent = Boolean(options?.silent);
      if (silent) {
        if (catalogFetchInFlightRef.current) return [];
        if (Date.now() - lastCatalogFetchAtRef.current < 5000) return [];
      }

      catalogFetchInFlightRef.current = true;
      lastCatalogFetchAtRef.current = Date.now();
      if (!silent) {
        setIsCatalogLoading(true);
        setCatalogError(null);
      }

      try {
        const liveProducts = await getProducts();
        setCatalogProducts(liveProducts);
        setCatalogError(null);
        if (silent) {
          mergeBrandAndStoreBounds(liveProducts);
        } else {
          setSelectedBrands(new Set(liveProducts.map((p) => p.brand)));
          const bounds = computeScopeBounds(liveProducts);
          setMinPriceFilter(bounds.min);
          setMaxPriceFilter(bounds.max);
        }
        return liveProducts;
      } catch {
        if (!silent) {
          setCatalogError(
            'Unable to reach local SQLite catalog API. Check that localhost:3000 is running.',
          );
        }
        return [];
      } finally {
        catalogFetchInFlightRef.current = false;
        if (!silent) setIsCatalogLoading(false);
      }
    },
    [mergeBrandAndStoreBounds],
  );

  // Track previous route for "Back to Home" / "Back to Search Results" button labels.
  useEffect(() => {
    if (pathname === '/' || pathname === '/results') {
      setPreviousRoute(pathname);
    }
    setActiveDropdown('none');
  }, [pathname]);

  // Restore persisted state once on client mount.
  useEffect(() => {
    let initialTheme: ThemeMode = 'light';
    try {
      const savedTheme = localStorage.getItem(DAAM_THEME_KEY);
      if (savedTheme === 'dark') initialTheme = 'dark';
    } catch {
      // Ignore storage access errors.
    }

    let saved: Record<string, unknown> | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(DAAM_STORAGE_KEY) || 'null');
    } catch {
      saved = null;
    }

    if (saved && typeof saved === 'object') {
      if (saved.theme === 'dark' || saved.theme === 'light') {
        initialTheme = saved.theme;
      }

      if (saved.cart && typeof saved.cart === 'object') {
        const nextCart: Record<string, number> = {};
        for (const [id, qty] of Object.entries(saved.cart as Record<string, unknown>)) {
          if (id.trim()) {
            const val = Math.max(0, Math.min(99, Math.floor(Number(qty) || 0)));
            if (val > 0) nextCart[id] = val;
          }
        }
        setCart(nextCart);
      }

      if (Array.isArray(saved.wishlist)) {
        setWishlist(
          new Set(
            saved.wishlist.filter(
              (id): id is string => typeof id === 'string' && Boolean(id.trim()),
            ),
          ),
        );
      }

      if (saved.profile && typeof saved.profile === 'object') {
        const p = saved.profile as Record<string, unknown>;
        const rawClass = p.classification;
        const validClass = USER_CLASSIFICATIONS.includes(rawClass as UserClassification)
          ? (rawClass as UserClassification)
          : undefined;
        setProfile((prev) => ({
          name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 300) : prev.name,
          handle: typeof p.handle === 'string' && p.handle.trim() ? p.handle.slice(0, 300) : prev.handle,
          bio: typeof p.bio === 'string' ? p.bio.slice(0, 300) : prev.bio,
          classification: validClass ?? prev.classification,
          joinedSince:
            typeof p.joinedSince === 'string' && p.joinedSince.trim()
              ? p.joinedSince.slice(0, 60)
              : prev.joinedSince,
          googleEmail: typeof p.googleEmail === 'string' ? p.googleEmail.slice(0, 120) : prev.googleEmail,
          emailUpdatesOptIn:
            typeof p.emailUpdatesOptIn === 'boolean'
              ? p.emailUpdatesOptIn
              : prev.emailUpdatesOptIn,
          presetInitials:
            typeof p.presetInitials === 'string' && p.presetInitials.trim()
              ? p.presetInitials.slice(0, 300)
              : prev.presetInitials,
          presetBg:
            typeof p.presetBg === 'string' && p.presetBg.trim()
              ? p.presetBg.slice(0, 300)
              : prev.presetBg,
          accentIndex:
            typeof p.accentIndex === 'number' && Number.isInteger(p.accentIndex)
              ? Math.max(0, Math.min(3, p.accentIndex))
              : prev.accentIndex,
          avatarDataUrl:
            typeof p.avatarDataUrl === 'string' && p.avatarDataUrl.length < 1_500_000
              ? p.avatarDataUrl
              : prev.avatarDataUrl,
        }));
      }

      if (Array.isArray(saved.locations)) {
        const validLocs: SavedLocation[] = saved.locations
          .slice(0, 20)
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item && typeof item === 'object' && (item as Record<string, unknown>).city && (item as Record<string, unknown>).area),
          )
          .map((item) => {
            const city = String(item.city).slice(0, 80);
            const pincode = String(item.pincode || '');
            const tagRaw = String(item.tag || 'Other');
            const tag: SavedLocation['tag'] =
              tagRaw === 'Home' || tagRaw === 'Office' || tagRaw === 'Studio' || tagRaw === 'Other' || tagRaw === 'Live'
                ? tagRaw
                : 'Other';
            return {
              label: pincode ? `${city}, ${pincode}` : city,
              city,
              pincode,
              tag,
              area: String(item.area).slice(0, 220),
              isAuto: Boolean(item.isAuto),
            };
          });
        // Preserve an intentionally empty saved list so deleting all addresses persists across reloads.
        if (saved.locations.length === 0 || validLocs.length > 0) {
          setLocations(validLocs);
          const idx =
            validLocs.length > 0 &&
            typeof saved.activeLocation === 'number' &&
            Number.isInteger(saved.activeLocation) &&
            saved.activeLocation >= 0 &&
            saved.activeLocation < validLocs.length
              ? saved.activeLocation
              : 0;
          setLocIndex(idx);
        }
      }

      if (saved.sources && typeof saved.sources === 'object') {
        const srcMap = saved.sources as Record<string, unknown>;
        const nextSources = createDefaultSources();
        for (const store of retailersConfig) {
          if (typeof srcMap[store.key] === 'boolean') {
            nextSources[store.key] = srcMap[store.key] as boolean;
          }
        }
        setConnectedSources(nextSources);
        setActiveStoreFilters(
          new Set(retailersConfig.filter((s) => nextSources[s.key]).map((s) => s.key)),
        );
      }

      // Only trust persisted extension state written under strict gate (version >= 6) so legacy v5 defaults do not bypass.
      const savedVersion = typeof saved.version === 'number' ? saved.version : 0;
      if (savedVersion >= 6 && typeof saved.strictExtensionInstalled === 'boolean') {
        setExtensionInstalled(saved.strictExtensionInstalled);
      }
      if (typeof saved.hasVisitedBefore === 'boolean') {
        setHasVisitedBefore(saved.hasVisitedBefore);
      }
      if (typeof saved.autoLocationEnabled === 'boolean') {
        setAutoLocationEnabled(saved.autoLocationEnabled);
      }
      if (typeof saved.autoLocationAsked === 'boolean') {
        setAutoLocationAsked(saved.autoLocationAsked);
      }
    }

    if (typeof window !== 'undefined' && window.location?.origin) {
      setAppOrigin(window.location.origin);
    }

    // Apply document theme (also covers inline script sync).
    const domTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : initialTheme;
    setTheme(domTheme);
    themeRef.current = domTheme;
    applyThemeToDom(domTheme);

    // Check DOM marker synchronously so OnboardingOverlay never flashes when the extension bridge ran at document_start.
    if (hasExtensionDomAttribute()) {
      setExtensionInstalled(true);
      setExtensionChecked(true);
    }

    setHydrated(true);
  }, [applyThemeToDom]);

  // Load live SQLite catalog & persisted settings once hydrated.
  useEffect(() => {
    if (!hydrated) return;
    let active = true;

    void refreshCatalog();

    void fetchLocalSettings()
      .then((settings) => {
        if (!active || !settings) return;
        sqlSettingsLoadedRef.current = true;
        lastSqlThemeRef.current = settings.theme;
        lastSqlPinRef.current = settings.active_pincode;

        const mappedSources = applySettingsStoresToSources(settings.enabled_stores);
        const mappedStoreNames = getSettingsStoreNamesFromSources(mappedSources);
        const mappedJson = JSON.stringify(mappedStoreNames);
        lastSqlStoresJsonRef.current = mappedJson;

        // Only overwrite theme/stores from SQLite if the extension hasn't already supplied live overrides.
        if (lastExtThemeRef.current === null) {
          setTheme(settings.theme);
          themeRef.current = settings.theme;
          applyThemeToDom(settings.theme);
          try {
            localStorage.setItem(DAAM_THEME_KEY, settings.theme);
          } catch {
            // Ignore storage errors.
          }
        }

        if (lastExtStoresJsonRef.current === null) {
          setConnectedSources(mappedSources);
          connectedSourcesRef.current = mappedSources;
          setActiveStoreFilters(
            new Set(retailersConfig.filter((s) => mappedSources[s.key]).map((s) => s.key)),
          );
        }

        applyPinFromSettings(settings.active_pincode);

        // If the bridge answered earlier without stored keys, seed chrome.storage.local from SQLite once.
        if (
          extStateReceivedRef.current &&
          !pushedDefaultsToExtRef.current &&
          (lastExtThemeRef.current === null || lastExtStoresJsonRef.current === null)
        ) {
          pushedDefaultsToExtRef.current = true;
          postSettingsToExtension({
            ...(lastExtThemeRef.current === null ? { theme: settings.theme } : {}),
            ...(lastExtStoresJsonRef.current === null
              ? { enabledStores: getExtensionStoreIdsFromSources(mappedSources) }
              : {}),
          });
        }
      })
      .catch(() => {
        // Keep localStorage fallback smoothly if API is unavailable.
      });

    return () => {
      active = false;
    };
  }, [applyPinFromSettings, applyThemeToDom, hydrated, refreshCatalog]);

  // Listen persistently for WXT bridge ready events & live `DAAM_EXTENSION_STATE` updates.
  useEffect(() => {
    if (!hydrated) return;
    let active = true;

    const unlockFromExtension = () => {
      setExtensionInstalled(true);
      setExtensionChecked(true);
      setIsOnboardingOpen(false);
    };

    const onExtensionReady = () => {
      if (!active) return;
      unlockFromExtension();
      requestExtensionState();
    };

    const onBridgeMessage = (event: MessageEvent) => {
      if (!active || event.source !== window || event.origin !== window.location.origin) return;
      const msg = parseExtensionStateMessage(event.data);
      if (!msg) return;

      extStateReceivedRef.current = true;
      unlockFromExtension();

      if (msg.theme !== undefined) {
        lastExtThemeRef.current = msg.theme;
        if (msg.theme !== themeRef.current) {
          setTheme(msg.theme);
          themeRef.current = msg.theme;
          applyThemeToDom(msg.theme);
          try {
            localStorage.setItem(DAAM_THEME_KEY, msg.theme);
          } catch {
            // Ignore storage errors.
          }
        }
        if (msg.theme !== lastSqlThemeRef.current) {
          lastSqlThemeRef.current = msg.theme;
          void saveLocalSettings({ theme: msg.theme }).catch(() => undefined);
        }
      }

      if (msg.enabledStores !== undefined) {
        const nextExtJson = JSON.stringify(msg.enabledStores);
        lastExtStoresJsonRef.current = nextExtJson;
        const mergedSources = applyExtensionStoreIdsToSources(
          connectedSourcesRef.current,
          msg.enabledStores,
        );
        const mergedNames = getSettingsStoreNamesFromSources(mergedSources);
        const mergedNamesJson = JSON.stringify(mergedNames);
        const currentNamesJson = JSON.stringify(
          getSettingsStoreNamesFromSources(connectedSourcesRef.current),
        );

        if (mergedNamesJson !== currentNamesJson) {
          setConnectedSources(mergedSources);
          connectedSourcesRef.current = mergedSources;
          setActiveStoreFilters(
            new Set(retailersConfig.filter((s) => mergedSources[s.key]).map((s) => s.key)),
          );
        }
        if (mergedNamesJson !== lastSqlStoresJsonRef.current) {
          lastSqlStoresJsonRef.current = mergedNamesJson;
          void saveLocalSettings({ enabled_stores: mergedNames }).catch(() => undefined);
        }
      }

      // If the extension hasn't persisted keys yet and SQLite is loaded, push SQLite defaults once.
      if (
        sqlSettingsLoadedRef.current &&
        !pushedDefaultsToExtRef.current &&
        (msg.theme === undefined || msg.enabledStores === undefined)
      ) {
        pushedDefaultsToExtRef.current = true;
        postSettingsToExtension({
          ...(msg.theme === undefined ? { theme: themeRef.current } : {}),
          ...(msg.enabledStores === undefined
            ? { enabledStores: getExtensionStoreIdsFromSources(connectedSourcesRef.current) }
            : {}),
        });
      }
    };

    window.addEventListener(EXTENSION_READY_EVENT, onExtensionReady);
    window.addEventListener('message', onBridgeMessage);

    void detectDaamExtension().then((result) => {
      if (!active) return;
      if (result.installed) {
        unlockFromExtension();
        // Ask bridge for current chrome.storage.local values even when detected via DOM attribute.
        requestExtensionState();
      } else {
        setExtensionChecked(true);
      }
    });

    return () => {
      active = false;
      window.removeEventListener(EXTENSION_READY_EVENT, onExtensionReady);
      window.removeEventListener('message', onBridgeMessage);
    };
  }, [applyThemeToDom, hydrated]);

  // Persist app state whenever client state changes post-hydration.
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload = {
        version: 6,
        theme,
        cart,
        wishlist: [...wishlist],
        profile,
        locations,
        activeLocation: locIndex,
        sources: connectedSources,
        strictExtensionInstalled: extensionInstalled,
        hasVisitedBefore,
        autoLocationEnabled,
        autoLocationAsked,
      };
      localStorage.setItem(DAAM_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / privacy errors.
    }
  }, [
    hydrated,
    theme,
    cart,
    wishlist,
    profile,
    locations,
    locIndex,
    connectedSources,
    extensionInstalled,
    hasVisitedBefore,
    autoLocationEnabled,
    autoLocationAsked,
  ]);

  const stopLocationWatcher = useCallback(() => {
    if (geoWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
      } catch {
        // Ignore clearWatch errors.
      }
      geoWatchIdRef.current = null;
    }
  }, []);

  const applyResolvedLocation = useCallback(
    (resolved: ResolvedGeo, fillModal = false, silent = false): boolean => {
      const cleanCity = String(resolved.city || '').trim();
      const cleanPin = String(resolved.pincode || '').replace(/\D/g, '').slice(0, 6);
      const cleanArea = String(resolved.area || cleanCity || 'Current Location').trim();
      if (!cleanCity && !cleanPin) return false;

      const displayCity = cleanCity || `PIN ${cleanPin}`;
      const label = cleanPin ? `${displayCity}, ${cleanPin}` : displayCity;

      if (fillModal && fillModalCallbackRef.current) {
        fillModalCallbackRef.current({ city: cleanCity, pincode: cleanPin, area: cleanArea });
      }

      const liveEntry: SavedLocation = {
        label,
        city: displayCity,
        pincode: cleanPin,
        tag: 'Live',
        area: cleanArea,
        isAuto: true,
      };

      setLocations((prev) => {
        const next = prev.slice();
        const existingLiveIdx = next.findIndex((item) => item.isAuto);
        if (existingLiveIdx >= 0) {
          next[existingLiveIdx] = liveEntry;
          if (existingLiveIdx !== 0) {
            next.splice(existingLiveIdx, 1);
            next.unshift(liveEntry);
          }
        } else {
          next.unshift(liveEntry);
        }
        return next;
      });
      setLocIndex(0);
      persistPinToSettings(cleanPin);

      const syncMsg = `Synced (${resolved.sourceLabel}): ${label}`;
      setAutoLocationStatus(syncMsg);
      setAddressModalStatus(syncMsg);
      if (!silent) showToast(`Location synced: ${label}`);
      return true;
    },
    [persistPinToSettings, showToast],
  );

  const handleCoordsUpdate = useCallback(
    async (coords: GeolocationCoordinates, fillModal = false, silent = false) => {
      const next = { lat: coords.latitude, lon: coords.longitude };
      if (!fillModal && !coordsMovedSignificantly(lastGeoCoordsRef.current, next)) return;
      lastGeoCoordsRef.current = next;

      const resolved = await reverseGeocodeCoords(next.lat, next.lon);
      if (resolved) {
        applyResolvedLocation(resolved, fillModal, silent);
      } else {
        const net = await detectLocationViaNetwork();
        if (net) applyResolvedLocation(net, fillModal, silent);
      }
    },
    [applyResolvedLocation],
  );

  const startContinuousLocationWatch = useCallback(
    (fillModal = false, silent = false) => {
      stopLocationWatcher();
      const canUseGps = Boolean(
        typeof window !== 'undefined' && window.isSecureContext && navigator.geolocation,
      );

      if (!canUseGps) {
        void detectLocationViaNetwork().then((net) => {
          if (net) {
            applyResolvedLocation(net, fillModal, silent);
          } else {
            const msg = 'Enter 6-digit PIN manually to set location';
            setAutoLocationStatus(msg);
            setAddressModalStatus(msg);
          }
        });
        return;
      }

      if (isLocationFetchingRef.current) return;
      isLocationFetchingRef.current = true;
      setAutoLocationStatus('Syncing live location…');
      setAddressModalStatus('Syncing live location…');

      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          isLocationFetchingRef.current = false;
          const isFirstFix = !lastGeoCoordsRef.current;
          await handleCoordsUpdate(pos.coords, fillModal && isFirstFix, silent || !isFirstFix);
        },
        async (err) => {
          isLocationFetchingRef.current = false;
          stopLocationWatcher();
          if (err?.code === 1) {
            const net = await detectLocationViaNetwork();
            if (net) {
              applyResolvedLocation(net, fillModal, silent);
            } else {
              setAutoLocationEnabled(false);
              const msg = 'Location permission denied — set PIN manually';
              setAutoLocationStatus(msg);
              setAddressModalStatus(msg);
            }
          } else {
            const net = await detectLocationViaNetwork();
            if (net) {
              applyResolvedLocation(net, fillModal, silent);
            } else {
              const msg = 'GPS unavailable — set PIN manually';
              setAutoLocationStatus(msg);
              setAddressModalStatus(msg);
            }
          }
        },
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 },
      );
    },
    [applyResolvedLocation, handleCoordsUpdate, stopLocationWatcher],
  );

  const initializePersistentAutoLocation = useCallback(async () => {
    let permState: PermissionState | 'unknown' = 'unknown';
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        permState = status.state;
      } catch {
        // Ignore unsupported permissions query.
      }
    }

    if (permState === 'granted') {
      setAutoLocationEnabled(true);
      setAutoLocationAsked(true);
      startContinuousLocationWatch(false, true);
      return;
    }

    if (autoLocationEnabled) {
      startContinuousLocationWatch(false, true);
      return;
    }

    if (!autoLocationAsked) {
      setAutoLocationAsked(true);
      setAutoLocationEnabled(true);
      startContinuousLocationWatch(false, true);
    }
  }, [autoLocationAsked, autoLocationEnabled, startContinuousLocationWatch]);

  // Enforce strict extension gate on main shopping routes (/, /results, /cart, /profile).
  // Public routes (/welcome, /feedback, /about, /data, /privacy, /terms, /product/[id], /u/[handle]) stay accessible.
  useEffect(() => {
    if (!hydrated || !extensionChecked) return;

    const canAccessApp = extensionInstalled || extensionBypassed;
    if (canAccessApp) {
      if (!autoLocInitializedRef.current && !isPublicRoute(pathname)) {
        autoLocInitializedRef.current = true;
        void initializePersistentAutoLocation();
      }
      return;
    }

    if (isGatedRoute(pathname)) {
      if (pathname !== '/') router.replace('/');
      if (!isOnboardingOpen) {
        setOnboardingMode(hasVisitedBefore ? 'repeater' : 'first-time');
        setOnboardingStage(1);
        setIsOnboardingOpen(true);
      }
    } else if (isOnboardingOpen) {
      // Never block public or 404 routes with the onboarding lock overlay.
      setIsOnboardingOpen(false);
    }
  }, [
    hydrated,
    extensionChecked,
    extensionInstalled,
    extensionBypassed,
    hasVisitedBefore,
    initializePersistentAutoLocation,
    isOnboardingOpen,
    pathname,
    router,
  ]);

  // Re-attach watcher & silently refresh live SQLite catalog when returning to this tab.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (autoLocationEnabled && geoWatchIdRef.current === null) {
        startContinuousLocationWatch(false, true);
      }
      if (hydrated) {
        void refreshCatalog({ silent: true });
      }
    };
    const onFocus = () => {
      if (hydrated) {
        void refreshCatalog({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [autoLocationEnabled, hydrated, refreshCatalog, startContinuousLocationWatch]);

  // Global Escape key handler for modals & dropdowns.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProductModal((prev) => ({ ...prev, isOpen: false }));
        setAddressModal((prev) => ({ ...prev, isOpen: false }));
        setAvatarModal((prev) => ({ ...prev, isOpen: false }));
        setQrScanModal((prev) => ({ ...prev, isOpen: false }));
        setActiveDropdown('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Cleanup geolocation & toast timer on unmount.
  useEffect(() => {
    return () => {
      stopLocationWatcher();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [stopLocationWatcher]);

  // Theme toggle (persists to localStorage, SQLite PUT /api/settings, and WXT bridge)
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      themeRef.current = next;
      lastSqlThemeRef.current = next;
      lastExtThemeRef.current = next;
      applyThemeToDom(next);
      try {
        localStorage.setItem(DAAM_THEME_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      void saveLocalSettings({ theme: next }).catch(() => undefined);
      postSettingsToExtension({ theme: next });
      showToast(`${next === 'dark' ? 'Dark' : 'Light'} mode`);
      return next;
    });
  }, [applyThemeToDom, showToast]);

  // Onboarding actions
  const openWelcomeFlow = useCallback(
    (mode: OnboardingMode = 'first-time') => {
      setOnboardingMode(mode === 'repeater' ? 'repeater' : 'first-time');
      setOnboardingStage(1);
      setIsOnboardingOpen(true);
      setActiveDropdown('none');
      if (pathname !== '/') router.push('/');
    },
    [pathname, router],
  );

  const completeOnboarding = useCallback(() => {
    if (!extensionInstalled && !extensionBypassed) {
      setIsOnboardingOpen(true);
      setOnboardingStage(2);
      showToast('Install Daam before entering the shopping engine');
      return;
    }
    setHasVisitedBefore(true);
    setIsOnboardingOpen(false);
    void initializePersistentAutoLocation();
  }, [extensionBypassed, extensionInstalled, initializePersistentAutoLocation, showToast]);

  const handleOnboardingContinue = useCallback(() => {
    if (onboardingMode === 'repeater') {
      setExtensionInstalled(true);
      setHasVisitedBefore(true);
      setIsOnboardingOpen(false);
      void initializePersistentAutoLocation();
      return;
    }
    setOnboardingStage(2);
  }, [initializePersistentAutoLocation, onboardingMode]);

  const installExtensionInOnboarding = useCallback(() => {
    setExtensionInstalled(true);
    // Advance to Stage 3: identity & classification onboarding before entering the homepage.
    setOnboardingStage(3);
    showToast('Daam extension installed');
  }, [showToast]);

  const completeProfileOnboarding = useCallback(
    (input: {
      name: string;
      handle: string;
      bio: string;
      classification: UserClassification;
    }) => {
      const cleanName = input.name.trim();
      const rawHandle = input.handle.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
      const formattedHandle = `@${rawHandle || 'shopper'}`;
      const cleanBio = input.bio.trim();
      const joinedSince = formatJoinedSince(new Date());
      const initials =
        cleanName
          .split(/\s+/)
          .map((s) => s[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'DA';

      setProfile((prev) => ({
        ...prev,
        name: cleanName || prev.name,
        handle: formattedHandle,
        bio: cleanBio,
        classification: input.classification,
        joinedSince,
        presetInitials: prev.avatarDataUrl ? prev.presetInitials : initials,
      }));
      setHasVisitedBefore(true);
      void syncUserProfile({
        name: cleanName || 'Daam Shopper',
        handle: formattedHandle,
        bio: cleanBio,
        classification: input.classification,
        joinedSince,
        accentIndex: profile.accentIndex,
        googleEmail: profile.googleEmail || null,
        emailUpdatesOptIn: profile.emailUpdatesOptIn,
      });
      setOnboardingStage(4);
      showToast(`Profile ready (${formattedHandle})`);
    },
    [profile.accentIndex, profile.emailUpdatesOptIn, profile.googleEmail, showToast],
  );

  const installExtensionFromWelcome = useCallback(() => {
    setExtensionInstalled(true);
    setHasVisitedBefore(true);
    showToast('Daam extension installed');
  }, [showToast]);

  // Search, filter & sort
  const setScopeDefaults = useCallback(
    (category: ShoppingCategory, query: string, reset = true, overrideProducts?: readonly Product[]) => {
      const key = getScopeKey(category, query);
      if (!reset && key === scopeKeyRef.current) return;
      scopeKeyRef.current = key;
      const scope = computeScopeProducts(overrideProducts ?? catalogProducts, category, query);
      setSelectedBrands(new Set(scope.map((p) => p.brand)));
      const stores = computeStoreOptions(scope);
      setActiveStoreFilters(
        new Set(
          stores
            .filter((s) => connectedSourcesRef.current[s.key] !== false)
            .map((s) => s.key),
        ),
      );
      const { min, max } = computeScopeBounds(scope);
      setMinPriceFilter(min);
      setMaxPriceFilter(max);
      setSelectedSpec('All specifications');
    },
    [catalogProducts],
  );

  const applyScopeFromParams = useCallback(
    (query: string, category?: string | null) => {
      const validCat = categories.find((c) => c === category) ?? activeShoppingCategory;
      const cleanQ = String(query || '').trim();
      setActiveShoppingCategory(validCat);
      setActiveSearchQuery(cleanQ);
      setScopeDefaults(validCat, cleanQ, false);
    },
    [activeShoppingCategory, setScopeDefaults],
  );

  const executeSearch = useCallback(
    (queryText: string) => {
      const q = String(queryText || '').trim();
      if (!q) return;
      setActiveSearchQuery(q);
      setActiveDropdown('none');
      setScopeDefaults(activeShoppingCategory, q, true);
      void refreshCatalog({ silent: true });
      const params = new URLSearchParams({ q });
      if (activeShoppingCategory !== 'All Shopping') {
        params.set('category', activeShoppingCategory);
      }
      router.push(`/results?${params.toString()}`);
    },
    [activeShoppingCategory, refreshCatalog, router, setScopeDefaults],
  );

  const handleLiveSearchInput = useCallback(
    (val: string) => {
      const trimmed = String(val || '').trim();
      setActiveSearchQuery(val);
      if (!trimmed) return;
      setScopeDefaults(activeShoppingCategory, trimmed, true);
      if (pathname !== '/results') {
        router.push(`/results?q=${encodeURIComponent(trimmed)}`);
      }
    },
    [activeShoppingCategory, pathname, router, setScopeDefaults],
  );

  const clearSearchQuery = useCallback(() => {
    setActiveSearchQuery('');
    if (pathname === '/results') {
      setScopeDefaults(activeShoppingCategory, '', true);
      router.replace('/results');
    }
  }, [activeShoppingCategory, pathname, router, setScopeDefaults]);

  const selectShoppingCategory = useCallback(
    (category: ShoppingCategory, onResults?: boolean) => {
      if (!categories.includes(category)) return;
      setActiveShoppingCategory(category);
      setActiveDropdown('none');
      if (onResults || pathname === '/results') {
        setScopeDefaults(category, activeSearchQuery, true);
      }
    },
    [activeSearchQuery, pathname, setScopeDefaults],
  );

  const scopeProducts = useMemo(
    () => computeScopeProducts(catalogProducts, activeShoppingCategory, activeSearchQuery),
    [activeSearchQuery, activeShoppingCategory, catalogProducts],
  );

  const storeOptionsForScope = useMemo(
    () => computeStoreOptions(scopeProducts),
    [scopeProducts],
  );

  const getAvailableStoreOffers = useCallback(
    (product: Product): StoreOffer[] =>
      getAllRetailersForProduct(product)
        .filter(
          (store) =>
            connectedSources[store.key] !== false &&
            (activeStoreFilters.has(store.key) || !retailersConfig.some((r) => r.key === store.key)) &&
            getProductStorePrice(product, store) !== null,
        )
        .map((store) => {
          const price = getProductStorePrice(product, store) ?? 0;
          const meta = getOfferMeta(product, store);
          return {
            ...store,
            ...meta,
            price,
            formattedPrice: formatINR(price),
          };
        }),
    [activeStoreFilters, connectedSources],
  );

  const filteredProducts = useMemo<FilteredProduct[]>(() => {
    return scopeProducts
      .map((p) => {
        const offers = getAvailableStoreOffers(p);
        const inStockPrices = offers.filter((o) => o.inStock).map((o) => o.price);
        const prices = inStockPrices.length ? inStockPrices : offers.map((o) => o.price);
        return {
          ...p,
          _offers: offers,
          _minPrice: prices.length ? Math.min(...prices) : Infinity,
          _maxPrice: prices.length ? Math.max(...prices) : Infinity,
        };
      })
      .filter((p) => {
        const specText = normaliseSearchText(p.specifications.join(' '));
        const matchBrand = selectedBrands.size === 0 || selectedBrands.has(p.brand);
        const matchSpec =
          selectedSpec === 'All specifications' ||
          specText.includes(normaliseSearchText(selectedSpec));
        const matchPrice =
          p._offers.length > 0 && p._minPrice >= minPriceFilter && p._minPrice <= maxPriceFilter;
        return matchBrand && matchSpec && matchPrice;
      })
      .sort((a, b) => {
        if (currentSortMode === 'relevance') {
          const scoreDiff =
            scoreProductRelevance(b, activeSearchQuery) -
            scoreProductRelevance(a, activeSearchQuery);
          if (scoreDiff !== 0) return scoreDiff;
          const storeDiff = b._offers.length - a._offers.length;
          if (storeDiff !== 0) return storeDiff;
          if (a._minPrice !== b._minPrice) return a._minPrice - b._minPrice;
          return a.name.localeCompare(b.name);
        }
        if (currentSortMode === 'price-desc') return b._minPrice - a._minPrice;
        if (currentSortMode === 'stores-desc') return b._offers.length - a._offers.length;
        if (currentSortMode === 'name-asc') return a.name.localeCompare(b.name);
        return a._minPrice - b._minPrice;
      });
  }, [
    activeSearchQuery,
    currentSortMode,
    getAvailableStoreOffers,
    maxPriceFilter,
    minPriceFilter,
    scopeProducts,
    selectedBrands,
    selectedSpec,
  ]);

  const toggleBrandFilter = useCallback((brand: string, checked: boolean) => {
    setSelectedBrands((prev) => {
      const next = new Set(prev);
      if (checked) next.add(brand);
      else next.delete(brand);
      return next;
    });
  }, []);

  const persistConnectedSources = useCallback((nextSources: Record<string, boolean>) => {
    connectedSourcesRef.current = nextSources;
    const enabledNames = getSettingsStoreNamesFromSources(nextSources);
    const extIds = getExtensionStoreIdsFromSources(nextSources);
    lastSqlStoresJsonRef.current = JSON.stringify(enabledNames);
    lastExtStoresJsonRef.current = JSON.stringify(extIds);
    void saveLocalSettings({ enabled_stores: enabledNames }).catch(() => undefined);
    postSettingsToExtension({ enabledStores: extIds });
  }, []);

  const toggleStoreFilter = useCallback(
    (storeKey: string, checked: boolean) => {
      setActiveStoreFilters((prev) => {
        const next = new Set(prev);
        if (checked) next.add(storeKey);
        else next.delete(storeKey);
        return next;
      });
      if (checked && !connectedSourcesRef.current[storeKey]) {
        const nextSources = { ...connectedSourcesRef.current, [storeKey]: true };
        setConnectedSources(nextSources);
        persistConnectedSources(nextSources);
      }
    },
    [persistConnectedSources],
  );

  const updatePriceBounds = useCallback(
    (minVal: number, maxVal: number) => {
      let lo = Math.max(0, Number(minVal || 0));
      let hi = Math.max(0, Number(maxVal || 150000));
      if (lo > hi) {
        [lo, hi] = [hi, lo];
        showToast('Minimum and maximum prices swapped');
      }
      setMinPriceFilter(lo);
      setMaxPriceFilter(hi);
    },
    [showToast],
  );

  const resetAllFilters = useCallback(() => {
    setScopeDefaults(activeShoppingCategory, activeSearchQuery, true);
    showToast('Filters reset');
  }, [activeSearchQuery, activeShoppingCategory, setScopeDefaults, showToast]);

  // Cart & Wishlist
  const cartStats = useMemo<CartStats>(() => {
    const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
    let totalUnits = 0;
    for (const [, qty] of entries) totalUnits += qty;
    return { entries, uniqueCount: entries.length, totalUnits };
  }, [cart]);

  const updateCartQuantity = useCallback((productId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(
        0,
        Math.min(99, Math.floor((prev[productId] || 0) + Number(delta || 0))),
      );
      const next = { ...prev };
      if (nextQty === 0) delete next[productId];
      else next[productId] = nextQty;
      return next;
    });
    setCartPulseTick((t) => t + 1);
  }, []);

  const setCartQuantity = useCallback((productId: string, exactQty: number) => {
    const qty = Math.max(0, Math.min(99, Math.floor(Number(exactQty) || 0)));
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[productId];
      else next[productId] = qty;
      return next;
    });
    setCartPulseTick((t) => t + 1);
  }, []);

  const clearEntireCart = useCallback(() => {
    setCart({});
    setCartPulseTick((t) => t + 1);
  }, []);

  const toggleWishlist = useCallback((productId: string) => {
    if (!productId.trim()) return;
    setWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }, []);

  // Connected stores
  const enabledStoresCount = useMemo(
    () => retailersConfig.filter((s) => connectedSources[s.key]).length,
    [connectedSources],
  );

  const toggleShoppingSource = useCallback(
    (storeKey: string) => {
      if (!Object.prototype.hasOwnProperty.call(connectedSourcesRef.current, storeKey)) return;
      const nextState = !connectedSourcesRef.current[storeKey];
      const nextSources = { ...connectedSourcesRef.current, [storeKey]: nextState };
      setConnectedSources(nextSources);
      setActiveStoreFilters((prev) => {
        const next = new Set(prev);
        if (nextState) next.add(storeKey);
        else next.delete(storeKey);
        return next;
      });
      persistConnectedSources(nextSources);
      showToast(`${storeKey} ${nextState ? 'enabled' : 'disabled'}`);
    },
    [persistConnectedSources, showToast],
  );

  // Profile & QR
  const updateProfile = useCallback(
    (updates: {
      name: string;
      handle: string;
      bio: string;
      classification?: UserClassification;
    }) => {
      const nameVal = updates.name.trim() || 'Guest';
      let handleVal = updates.handle
        .trim()
        .replace(/^@+/, '')
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');
      handleVal = `@${handleVal || 'guest'}`;
      setProfile((prev) => {
        const next: ProfileState = {
          ...prev,
          name: nameVal,
          handle: handleVal,
          bio: updates.bio.trim(),
          classification: updates.classification ?? prev.classification,
          presetInitials: prev.avatarDataUrl
            ? prev.presetInitials
            : nameVal
                .split(/\s+/)
                .map((s) => s[0])
                .join('')
                .slice(0, 2)
                .toUpperCase() || 'DA',
        };
        void syncUserProfile({
          name: next.name,
          handle: next.handle,
          bio: next.bio,
          classification: next.classification,
          joinedSince: next.joinedSince,
          accentIndex: next.accentIndex,
          googleEmail: next.googleEmail || null,
          emailUpdatesOptIn: next.emailUpdatesOptIn,
        });
        return next;
      });
      showToast(`Profile updated (${handleVal})`);
    },
    [showToast],
  );

  const connectGoogleAccount = useCallback(async (): Promise<GoogleAuthUser | null> => {
    setIsGoogleSigningIn(true);
    try {
      const user = await signInWithGoogle();
      setProfile((prev) => {
        const next: ProfileState = {
          ...prev,
          googleEmail: user.email,
          avatarDataUrl: user.avatarUrl || prev.avatarDataUrl,
        };
        void syncUserProfile({
          name: next.name,
          handle: next.handle,
          bio: next.bio,
          classification: next.classification,
          joinedSince: next.joinedSince,
          accentIndex: next.accentIndex,
          googleEmail: next.googleEmail,
          emailUpdatesOptIn: next.emailUpdatesOptIn,
        });
        return next;
      });
      showToast(`Connected ${user.email}`);
      return user;
    } catch {
      showToast('Google sign-in failed. Please try again.');
      return null;
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, [showToast]);

  const disconnectGoogleAccount = useCallback(async () => {
    await signOutGoogle();
    setProfile((prev) => {
      const next: ProfileState = {
        ...prev,
        googleEmail: '',
        emailUpdatesOptIn: false,
      };
      void syncUserProfile({
        name: next.name,
        handle: next.handle,
        bio: next.bio,
        classification: next.classification,
        joinedSince: next.joinedSince,
        accentIndex: next.accentIndex,
        googleEmail: null,
        emailUpdatesOptIn: false,
      });
      return next;
    });
    showToast('Signed out of Google');
  }, [showToast]);

  const toggleEmailUpdatesOptIn = useCallback(() => {
    setProfile((prev) => {
      const optIn = !prev.emailUpdatesOptIn;
      const next: ProfileState = { ...prev, emailUpdatesOptIn: optIn };
      void syncUserProfile({
        name: next.name,
        handle: next.handle,
        bio: next.bio,
        classification: next.classification,
        joinedSince: next.joinedSince,
        accentIndex: next.accentIndex,
        googleEmail: next.googleEmail || null,
        emailUpdatesOptIn: optIn,
      });
      showToast(optIn ? 'Email updates enabled' : 'Email updates turned off');
      return next;
    });
  }, [showToast]);

  const setProfileAccent = useCallback((index: number) => {
    const safeIdx = Math.max(0, Math.min(3, Number(index) || 0));
    setProfile((prev) => ({ ...prev, accentIndex: safeIdx }));
  }, []);

  const setAvatarDataUrl = useCallback(
    (dataUrl: string) => {
      setProfile((prev) => ({ ...prev, avatarDataUrl: dataUrl }));
      setAvatarModal((prev) => ({ ...prev, isOpen: false }));
      showToast('Profile photo updated');
    },
    [showToast],
  );

  const selectPresetAvatar = useCallback(
    (initials: string, bg: string) => {
      setProfile((prev) => ({
        ...prev,
        avatarDataUrl: '',
        presetInitials: initials,
        presetBg: bg,
      }));
      setAvatarModal((prev) => ({ ...prev, isOpen: false }));
      showToast('Badge updated');
    },
    [showToast],
  );

  const removeProfileAvatar = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      avatarDataUrl: '',
      presetInitials:
        prev.name
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'AM',
      presetBg: '#0c0d10',
    }));
    setAvatarModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const qrColors = useMemo(() => {
    const isDark = theme === 'dark';
    const accent = DAAM_ACCENT_PALETTE[profile.accentIndex] || DAAM_ACCENT_PALETTE[0];
    return {
      fg: isDark ? accent.dark : accent.light,
      bg: isDark ? '#18191e' : '#ffffff',
      badgeText: isDark ? '#09090b' : '#ffffff',
    };
  }, [profile.accentIndex, theme]);

  const profileQrPayload = useMemo(
    () =>
      buildProfilePassUrl(appOrigin, {
        handle: profile.handle,
        name: profile.name,
        bio: profile.bio,
        joinedSince: profile.joinedSince,
        classification: profile.classification,
      }),
    [appOrigin, profile.bio, profile.classification, profile.handle, profile.joinedSince, profile.name],
  );

  const profileQrSvg = useMemo(
    () => buildRoundedQrSvg(profileQrPayload, qrColors.fg, qrColors.badgeText),
    [profileQrPayload, qrColors.badgeText, qrColors.fg],
  );

  const downloadProfileQr = useCallback(() => {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    const svgBlob = new Blob([profileQrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      ctx.fillStyle = qrColors.bg;
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, 120);
      ctx.fill();
      ctx.drawImage(img, 64, 64, size - 128, size - 128);
      URL.revokeObjectURL(url);

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `daam-pass-${profile.handle.replace('@', '')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('QR card PNG downloaded');
    };
    img.src = url;
  }, [profile.handle, profileQrSvg, qrColors.bg, showToast]);

  const copyProfileQrText = useCallback(async () => {
    const ok = await copyToClipboardSafe(profileQrPayload);
    showToast(ok ? 'Profile pass link copied' : 'Could not copy to clipboard');
  }, [profileQrPayload, showToast]);

  // Locations
  const activeLocation = locations[locIndex];

  const selectSavedLocation = useCallback(
    (idx: number) => {
      const target = locations[idx];
      if (!target) return;
      setLocIndex(idx);
      if (!target.isAuto && autoLocationEnabled) {
        setAutoLocationEnabled(false);
        stopLocationWatcher();
      }
      persistPinToSettings(target.pincode);
      showToast(`Delivering to ${target.label}`);
    },
    [autoLocationEnabled, locations, persistPinToSettings, showToast, stopLocationWatcher],
  );

  const saveAddress = useCallback(
    (entry: Omit<SavedLocation, 'label' | 'isAuto'>, editIdx: number) => {
      const label = `${entry.city}, ${entry.pincode}`;
      const record: SavedLocation = { ...entry, label, isAuto: false };
      setLocations((prev) => {
        const next = prev.slice();
        if (editIdx >= 0 && next[editIdx]) {
          next[editIdx] = record;
          setLocIndex(editIdx);
        } else {
          next.unshift(record);
          setLocIndex(0);
        }
        return next;
      });
      persistPinToSettings(entry.pincode);
      setAddressModal((prev) => ({ ...prev, isOpen: false }));
      showToast(`Delivering to ${label}`);
    },
    [persistPinToSettings, showToast],
  );

  const removeAddress = useCallback(
    (idx: number) => {
      const removed = locations[idx];
      if (!removed) return;

      const next = locations.filter((_, i) => i !== idx);
      setLocations(next);

      let nextIdx = locIndex;
      if (next.length === 0) {
        nextIdx = 0;
      } else if (idx < locIndex) {
        nextIdx = locIndex - 1;
      } else if (idx === locIndex) {
        // Switch active selection to the next remaining address (or previous if removing the last item).
        nextIdx = Math.min(idx, next.length - 1);
      }
      setLocIndex(nextIdx);

      // Keep any open edit modal index aligned with the shortened list.
      setAddressModal((prev) => {
        if (!prev.isOpen || prev.data.mode !== 'edit' || prev.data.editIdx === null) return prev;
        if (prev.data.editIdx === idx) return { ...prev, isOpen: false };
        if (prev.data.editIdx > idx) {
          return { ...prev, data: { ...prev.data, editIdx: prev.data.editIdx - 1 } };
        }
        return prev;
      });

      // Stop auto-sync if the user explicitly deletes the live auto-fetched address.
      if (removed.isAuto && autoLocationEnabled) {
        setAutoLocationEnabled(false);
        stopLocationWatcher();
        const msg = 'Auto-update paused — live address removed';
        setAutoLocationStatus(msg);
        setAddressModalStatus(msg);
      }

      if (next.length === 0) {
        showToast('All addresses removed');
      } else if (idx === locIndex) {
        showToast(`Switched active address to ${next[nextIdx].label}`);
      } else {
        showToast(`Removed ${removed.label}`);
      }
    },
    [autoLocationEnabled, locIndex, locations, showToast, stopLocationWatcher],
  );

  const toggleAutoLocationPreference = useCallback(() => {
    setAutoLocationAsked(true);
    setAutoLocationEnabled((prev) => {
      const next = !prev;
      if (next) {
        lastGeoCoordsRef.current = null;
        startContinuousLocationWatch(false, false);
      } else {
        stopLocationWatcher();
        const msg = 'Auto-update paused — manual address active';
        setAutoLocationStatus(msg);
        setAddressModalStatus(msg);
        showToast('Auto-update location turned off');
      }
      return next;
    });
  }, [showToast, startContinuousLocationWatch, stopLocationWatcher]);

  const enableAndFetchLocationNow = useCallback(
    (fillCallback?: (data: { city: string; pincode: string; area: string }) => void) => {
      fillModalCallbackRef.current = fillCallback ?? null;
      setAutoLocationEnabled(true);
      setAutoLocationAsked(true);
      lastGeoCoordsRef.current = null;
      setAutoLocationStatus('Fetching live location…');
      setAddressModalStatus('Fetching live location…');
      startContinuousLocationWatch(Boolean(fillCallback), false);
    },
    [startContinuousLocationWatch],
  );

  // External retailer search (prefers direct scraped productUrl when available)
  const openExternalStoreSearch = useCallback(
    (storeName: string, productQuery: string, directUrl?: string | null) => {
      if (directUrl && /^https?:\/\//i.test(directUrl.trim())) {
        window.open(directUrl.trim(), '_blank', 'noopener,noreferrer');
        return;
      }
      const retailer = retailersConfig.find((item) => item.key === storeName);
      if (!retailer) return;
      window.open(
        retailer.searchUrl + encodeURIComponent(String(productQuery || '').trim()),
        '_blank',
        'noopener,noreferrer',
      );
    },
    [],
  );

  // Modals
  const openProductModal = useCallback(
    (productId: string, triggerEl?: HTMLElement | null) => {
      const lowerId = productId.toLowerCase();
      const match =
        catalogProducts.find(
          (p) =>
            p.id.toLowerCase() === lowerId ||
            p.canonicalId?.toLowerCase() === lowerId ||
            p.rawGroupAsins?.some((id) => id.toLowerCase() === lowerId),
        ) ?? productsData.find((p) => p.id.toLowerCase() === lowerId);

      if (match) {
        setProductModal({ isOpen: true, triggerEl: triggerEl ?? null, data: match });
        return;
      }

      void getProductDetailFromApi(productId)
        .then((detail) => {
          if (!detail) {
            showToast('Product details not found');
            return;
          }
          const built = buildProductFromDetail(detail);
          upsertCatalogProducts([built]);
          setProductModal({ isOpen: true, triggerEl: triggerEl ?? null, data: built });
        })
        .catch(() => {
          showToast('Unable to load product details');
        });
    },
    [catalogProducts, showToast, upsertCatalogProducts],
  );

  const closeProductModal = useCallback(() => {
    setProductModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const openAddressModal = useCallback(
    (mode: 'add' | 'edit' = 'add', editIdx: number | null = null, triggerEl?: HTMLElement | null) => {
      setAddressModalStatus(
        autoLocationEnabled
          ? 'Auto-update is active (live sync enabled)'
          : 'Asks once, then auto-updates live location',
      );
      setAddressModal({ isOpen: true, triggerEl: triggerEl ?? null, data: { mode, editIdx } });
    },
    [autoLocationEnabled],
  );

  const closeAddressModal = useCallback(() => {
    fillModalCallbackRef.current = null;
    setAddressModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const openAvatarModal = useCallback((triggerEl?: HTMLElement | null) => {
    setAvatarModal({ isOpen: true, triggerEl: triggerEl ?? null, data: undefined });
  }, []);

  const closeAvatarModal = useCallback(() => {
    setAvatarModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const openQrScanModal = useCallback((triggerEl?: HTMLElement | null) => {
    setQrScanModal({ isOpen: true, triggerEl: triggerEl ?? null, data: undefined });
  }, []);

  const closeQrScanModal = useCallback(() => {
    setQrScanModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const value: DaamContextValue = {
    theme,
    toggleTheme,
    previousRoute,
    activeDropdown,
    setActiveDropdown,
    closeAllDropdowns,
    extensionInstalled,
    extensionChecked,
    extensionBypassed,
    hasVisitedBefore,
    isOnboardingOpen,
    onboardingMode,
    onboardingStage,
    openWelcomeFlow,
    handleOnboardingContinue,
    installExtensionInOnboarding,
    completeProfileOnboarding,
    installExtensionFromWelcome,
    completeOnboarding,
    activeShoppingCategory,
    selectShoppingCategory,
    activeSearchQuery,
    setActiveSearchQuery,
    executeSearch,
    handleLiveSearchInput,
    clearSearchQuery,
    currentSortMode,
    setSortMode,
    scopeProducts,
    catalogProducts,
    isCatalogLoading,
    catalogError,
    refreshCatalog,
    upsertCatalogProducts,
    storeOptionsForScope,
    selectedBrands,
    activeStoreFilters,
    selectedSpec,
    minPriceFilter,
    maxPriceFilter,
    toggleBrandFilter,
    toggleStoreFilter,
    updatePriceBounds,
    setSelectedSpec,
    resetAllFilters,
    filteredProducts,
    getAvailableStoreOffers,
    applyScopeFromParams,
    cart,
    cartStats,
    cartPulseTick,
    updateCartQuantity,
    setCartQuantity,
    clearEntireCart,
    wishlist,
    toggleWishlist,
    connectedSources,
    enabledStoresCount,
    toggleShoppingSource,
    profile,
    isGoogleSigningIn,
    connectGoogleAccount,
    disconnectGoogleAccount,
    toggleEmailUpdatesOptIn,
    updateProfile,
    setProfileAccent,
    setAvatarDataUrl,
    selectPresetAvatar,
    removeProfileAvatar,
    qrColors,
    profileQrPayload,
    profileQrSvg,
    downloadProfileQr,
    copyProfileQrText,
    locations,
    locIndex,
    activeLocation,
    selectSavedLocation,
    saveAddress,
    removeAddress,
    autoLocationEnabled,
    autoLocationStatus,
    addressModalStatus,
    setAddressModalStatus,
    toggleAutoLocationPreference,
    enableAndFetchLocationNow,
    openExternalStoreSearch,
    productModal,
    openProductModal,
    closeProductModal,
    addressModal,
    openAddressModal,
    closeAddressModal,
    avatarModal,
    openAvatarModal,
    closeAvatarModal,
    qrScanModal,
    openQrScanModal,
    closeQrScanModal,
    toastMessage,
    toastVisible,
    showToast,
  };

  return <DaamContext.Provider value={value}>{children}</DaamContext.Provider>;
}

export function useDaam(): DaamContextValue {
  const ctx = useContext(DaamContext);
  if (!ctx) throw new Error('useDaam must be used inside DaamProvider');
  return ctx;
}

