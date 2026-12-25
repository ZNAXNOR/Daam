export const CART_UPDATED_EVENT = "daam:cart-updated";
export const MAX_CART_ITEMS = 50;
export const MAX_CART_QUANTITY = 20;

export interface CartItemDto {
	id: number;
	productId: number;
	asinOrSku: string;
	title: string;
	brand: string | null;
	marketplace: string;
	marketplaceLabel: string;
	imageUrl: string | null;
	productUrl: string | null;
	quantity: number;
	savedPrice: number | null;
	targetPrice: number | null;
	livePrice: number | null;
	mrp: number | null;
	inStock: boolean;
	priceDelta: number | null;
	createdAt: string;
	updatedAt: string;
}

export function dispatchCartUpdated(): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new Event(CART_UPDATED_EVENT));
}
