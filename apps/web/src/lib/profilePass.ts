export const HANDLE_REGEX = /^[a-z0-9_]{3,24}$/;

export const RESERVED_HANDLES = new Set([
	"admin",
	"api",
	"auth",
	"cart",
	"data",
	"ext",
	"help",
	"login",
	"logout",
	"privacy",
	"profile",
	"results",
	"search",
	"settings",
	"signup",
	"support",
	"terms",
	"u",
	"welcome",
]);

export interface PassAccentOption {
	hex: string;
	label: string;
	gradient: string;
}

export const PASS_ACCENTS: readonly PassAccentOption[] = [
	{
		hex: "#15171c",
		label: "Monochrome Ink",
		gradient: "linear-gradient(125deg, #0c0d10 0%, #2a2d37 100%)",
	},
	{
		hex: "#1d4ed8",
		label: "Cobalt",
		gradient: "linear-gradient(125deg, #1e3a8a 0%, #2563eb 100%)",
	},
	{
		hex: "#047857",
		label: "Emerald",
		gradient: "linear-gradient(125deg, #064e3b 0%, #059669 100%)",
	},
	{
		hex: "#b45309",
		label: "Amber",
		gradient: "linear-gradient(125deg, #78350f 0%, #d97706 100%)",
	},
];

export const PASS_ACCENT_HEXES = PASS_ACCENTS.map((a) => a.hex);

export function getPassAccentGradient(hex: string | null | undefined): string {
	return (
		PASS_ACCENTS.find((item) => item.hex === hex)?.gradient ??
		PASS_ACCENTS[0].gradient
	);
}

export interface ProfilePassDto {
	id: number;
	handle: string;
	displayName: string | null;
	avatarUrl: string | null;
	bio: string | null;
	passAccent: string;
	isPublic: boolean;
	createdAt: string;
	updatedAt: string;
}
