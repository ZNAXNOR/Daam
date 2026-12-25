export const ADDRESSES_UPDATED_EVENT = "daam:addresses-updated";
export const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
export const MAX_USER_ADDRESSES = 5;

export interface UserAddressDto {
	id: number;
	userId: string;
	label: string | null;
	pincode: string;
	city: string | null;
	addressLine: string | null;
	isDefault: boolean;
	createdAt: string;
	updatedAt: string;
}

export function dispatchAddressesUpdated(): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new Event(ADDRESSES_UPDATED_EVENT));
}

export function formatAddressPillText(
	addr: Pick<UserAddressDto, "label" | "city" | "pincode">,
): string {
	const tag = addr.label?.trim() || addr.city?.trim();
	return tag ? `${tag} · ${addr.pincode}` : addr.pincode;
}
