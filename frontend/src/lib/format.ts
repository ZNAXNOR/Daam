import type { Product, RetailerConfig, ShoppingCategory } from './api';

export function formatINR(num: number): string {
  return '₹' + Number(num || 0).toLocaleString('en-IN');
}

export function normaliseSearchText(s: string | null | undefined): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(\d)\s*kg\b/g, '$1 kg')
    .replace(/[^a-z0-9₹.]+/g, ' ')
    .trim();
}

export function productSearchHaystack(p: Product): string {
  return normaliseSearchText(
    [
      p.id,
      p.canonicalId ?? '',
      ...(p.rawGroupAsins ?? []),
      p.name,
      p.brand,
      p.variant,
      p.subtitle,
      p.category,
      ...p.tags,
      ...p.specifications,
    ].join(' '),
  );
}

const CATEGORY_GROUPS: Record<string, string[]> = {
  'e-commerce': ['e-commerce', 'smartphones', 'electronics', 'audio'],
  'quick commerce': ['quick commerce', 'groceries', 'grocery'],
  pharma: ['pharma', 'pharmacy', 'medicines'],
  'lab tests': ['lab tests', 'labs', 'diagnostics'],
};

export function productMatchesCategory(
  product: Product,
  category: ShoppingCategory,
  retailers: readonly RetailerConfig[],
): boolean {
  if (!category || category === 'All Shopping') return true;
  const prodCat = product.category.trim().toLowerCase();
  const targetCat = category.trim().toLowerCase();
  const allowedCats = CATEGORY_GROUPS[targetCat] ?? [targetCat];
  if (allowedCats.includes(prodCat)) return true;

  return retailers.some(
    (store) =>
      store.group === category &&
      Number.isFinite(Number(product.storePriceMap[store.key])),
  );
}

export function getProductStorePrice(
  product: Product | null | undefined,
  store: RetailerConfig | null | undefined,
): number | null {
  if (!product || !store) return null;
  const val = product.storePriceMap[store.key];
  return Number.isFinite(Number(val)) ? Number(val) : null;
}

export async function copyToClipboardSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for non-HTTPS or restricted contexts.
    }
  }
  if (typeof document === 'undefined') return false;
  const field = document.createElement('textarea');
  field.value = text;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  field.remove();
  return ok;
}

