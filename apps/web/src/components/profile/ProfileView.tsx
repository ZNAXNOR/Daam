"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StorePlatform } from "@daam/contracts";
import QRCode from "qrcode";
import {
	ArrowLeft,
	Camera,
	Check,
	Copy,
	Download,
	ExternalLink,
	KeyRound,
	Laptop,
	LocateFixed,
	LogOut,
	MapPin,
	Pencil,
	Plus,
	QrCode,
	RefreshCw,
	ShieldCheck,
	SlidersHorizontal,
	Trash2,
} from "lucide-react";
import {
	ADDRESSES_UPDATED_EVENT,
	dispatchAddressesUpdated,
	MAX_USER_ADDRESSES,
	PINCODE_REGEX,
	type UserAddressDto,
} from "@/src/lib/addresses";
import { authClient } from "@/src/lib/auth/client";
import { CART_UPDATED_EVENT } from "@/src/lib/cart";
import {
	getExtensionPostPrefs,
	pingExtension,
	setExtensionPostPrefs,
} from "@/src/lib/extension";
import {
	getPassAccentGradient,
	HANDLE_REGEX,
	PASS_ACCENTS,
	type ProfilePassDto,
} from "@/src/lib/profilePass";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";

export interface ProfileInitialUser {
	id: string;
	name: string;
	email: string;
	image: string | null;
	emailVerified: boolean;
	createdAt: string | null;
}

export interface ProfileViewProps {
	initialUser: ProfileInitialUser;
	currentSessionId: string;
}

interface AccountRecord {
	id: string;
	providerId: string;
}

interface SessionRecord {
	id: string;
	token: string;
	userAgent?: string | null;
	expiresAt?: string | Date | null;
	updatedAt?: string | Date | null;
}

const CONNECTED_STORES: ReadonlyArray<{
	platform: StorePlatform;
	label: string;
	category: "E-commerce" | "Quick Commerce" | "Pharma" | "Lab Tests";
}> = [
	{ platform: "amazon_in", label: "Amazon.in", category: "E-commerce" },
	{ platform: "flipkart", label: "Flipkart", category: "E-commerce" },
	{ platform: "snapdeal", label: "Snapdeal", category: "E-commerce" },
	{ platform: "blinkit", label: "Blinkit", category: "Quick Commerce" },
	{ platform: "zepto", label: "Zepto", category: "Quick Commerce" },
	{ platform: "instamart", label: "Swiggy Instamart", category: "Quick Commerce" },
	{ platform: "bigbasket", label: "BigBasket", category: "Quick Commerce" },
	{ platform: "bbnow", label: "BB Now", category: "Quick Commerce" },
	{ platform: "amazon_now", label: "Amazon Now", category: "Quick Commerce" },
	{ platform: "flipkart_minutes", label: "Flipkart Minutes", category: "Quick Commerce" },
	{ platform: "tata_1mg", label: "Tata 1mg", category: "Pharma" },
	{ platform: "tata_1mg_labs", label: "Tata 1mg Labs", category: "Lab Tests" },
	{ platform: "pharmeasy", label: "PharmEasy", category: "Pharma" },
	{ platform: "pharmeasy_labs", label: "PharmEasy Labs", category: "Lab Tests" },
	{ platform: "truemeds", label: "Truemeds", category: "Pharma" },
	{ platform: "truemeds_labs", label: "Truemeds Labs", category: "Lab Tests" },
	{ platform: "netmeds", label: "Netmeds", category: "Pharma" },
	{ platform: "orange_health", label: "Orange Health", category: "Lab Tests" },
];

const TOTAL_STORE_COUNT = CONNECTED_STORES.length;

function getInitials(name: string, email: string): string {
	const source = (name || email || "DA").trim();
	const parts = source.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
	}
	return source.slice(0, 2).toUpperCase();
}

function formatDate(isoOrDate: string | Date | null | undefined): string {
	if (!isoOrDate) return "—";
	const ms =
		isoOrDate instanceof Date ? isoOrDate.getTime() : Date.parse(String(isoOrDate));
	if (!Number.isFinite(ms)) return "—";
	return new Date(ms).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

function formatUserAgent(ua?: string | null): string {
	if (!ua || !ua.trim()) return "Unknown device";

	let browser = "Browser";
	if (/Edg\//i.test(ua)) browser = "Edge";
	else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = "Opera";
	else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
	else if (/Firefox\//i.test(ua)) browser = "Firefox";
	else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

	let os = "";
	if (/Windows/i.test(ua)) os = "Windows";
	else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
	else if (/Android/i.test(ua)) os = "Android";
	else if (/iPhone|iPad|iOS/i.test(ua)) os = "iOS";
	else if (/Linux/i.test(ua)) os = "Linux";

	return os ? `${browser} · ${os}` : browser;
}

function formatProviderLabel(providerId: string): string {
	const key = providerId.toLowerCase();
	if (key === "google") return "Google";
	if (key === "credential") return "Email & Password";
	return providerId;
}

async function resizeAvatarImage(file: File): Promise<Blob> {
	const bitmap = await createImageBitmap(file);
	try {
		const size = 256;
		const canvas = document.createElement("canvas");
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			throw new Error("Canvas context unavailable.");
		}

		const minSide = Math.min(bitmap.width, bitmap.height);
		const sx = Math.floor((bitmap.width - minSide) / 2);
		const sy = Math.floor((bitmap.height - minSide) / 2);

		ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);

		const toBlob = (type: string, quality: number) =>
			new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

		const webp = await toBlob("image/webp", 0.85);
		if (webp && webp.size > 0 && webp.size <= 100 * 1024) {
			return webp;
		}
		const jpeg = await toBlob("image/jpeg", 0.85);
		if (jpeg && jpeg.size > 0) {
			return jpeg;
		}
		throw new Error("Could not encode avatar image.");
	} finally {
		bitmap.close();
	}
}

function ProfileAvatar({
	imageUrl,
	name,
	email,
}: {
	imageUrl: string | null;
	name: string;
	email: string;
}) {
	const [imgFailed, setImgFailed] = useState(false);

	if (imageUrl && !imgFailed) {
		return (
			<img
				src={imageUrl}
				alt={name || email}
				referrerPolicy="no-referrer"
				onError={() => setImgFailed(true)}
				className="size-16 rounded-full object-cover shrink-0 shadow-md ring-[3px] ring-white dark:ring-[#16171b]"
			/>
		);
	}

	return (
		<div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#0c0d10] text-lg font-semibold tracking-wide text-white shadow-md ring-[3px] ring-white dark:bg-[#272a34] dark:ring-[#16171b]">
			{getInitials(name, email)}
		</div>
	);
}

export function ProfileView({ initialUser, currentSessionId }: ProfileViewProps) {
	const router = useRouter();
	const { refetch: refetchSession } = authClient.useSession();
	const avatarInputRef = useRef<HTMLInputElement>(null);

	const [user, setUser] = useState<ProfileInitialUser>(initialUser);
	const [isEditingProfile, setIsEditingProfile] = useState(false);
	const [nameInput, setNameInput] = useState(initialUser.name);
	const [handleInput, setHandleInput] = useState("");
	const [bioInput, setBioInput] = useState("");
	const [isSavingProfile, setIsSavingProfile] = useState(false);
	const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
	const [profileMessage, setProfileMessage] = useState<{
		type: "success" | "error";
		text: string;
	} | null>(null);

	const [pass, setPass] = useState<ProfilePassDto | null>(null);
	const [passLoading, setPassLoading] = useState(true);
	const [passSaving, setPassSaving] = useState(false);
	const [qrSvg, setQrSvg] = useState("");
	const [copiedPass, setCopiedPass] = useState(false);

	const [cartUnits, setCartUnits] = useState<number | null>(null);

	const [accounts, setAccounts] = useState<AccountRecord[]>([]);
	const [accountsLoading, setAccountsLoading] = useState(true);
	const [accountsError, setAccountsError] = useState<string | null>(null);

	const [sessions, setSessions] = useState<SessionRecord[]>([]);
	const [sessionsLoading, setSessionsLoading] = useState(true);
	const [sessionsError, setSessionsError] = useState<string | null>(null);
	const [revokingId, setRevokingId] = useState<string | null>(null);
	const [isRevokingOthers, setIsRevokingOthers] = useState(false);

	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [isChangingPassword, setIsChangingPassword] = useState(false);
	const [passwordMessage, setPasswordMessage] = useState<{
		type: "success" | "error";
		text: string;
	} | null>(null);

	const [isSigningOut, setIsSigningOut] = useState(false);

	const [addresses, setAddresses] = useState<UserAddressDto[]>([]);
	const [addressesLoading, setAddressesLoading] = useState(true);
	const [addressesError, setAddressesError] = useState<string | null>(null);
	const [showAddressForm, setShowAddressForm] = useState(false);
	const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
	const [addrPincode, setAddrPincode] = useState("");
	const [addrLabel, setAddrLabel] = useState("");
	const [addrCity, setAddrCity] = useState("");
	const [addrLine, setAddrLine] = useState("");
	const [addrIsDefault, setAddrIsDefault] = useState(true);
	const [addrSubmitting, setAddrSubmitting] = useState(false);
	const [detectingAddrPin, setDetectingAddrPin] = useState(false);
	const [addrFormError, setAddrFormError] = useState<string | null>(null);
	const [addrActionId, setAddrActionId] = useState<number | null>(null);

	const [storePrefsLoading, setStorePrefsLoading] = useState(true);
	const [storePrefsConnected, setStorePrefsConnected] = useState(false);
	const [disabledPlatforms, setDisabledPlatforms] = useState<StorePlatform[]>([]);
	const [storePrefsSaving, setStorePrefsSaving] = useState(false);
	const [storePrefsMessage, setStorePrefsMessage] = useState<{
		type: "success" | "error";
		text: string;
	} | null>(null);

	const loadProfilePass = useCallback(async () => {
		setPassLoading(true);
		try {
			const res = await fetch("/api/v1/user/profile-pass", { cache: "no-store" });
			if (!res.ok) return;
			const data = (await res.json()) as { profilePass?: ProfilePassDto };
			if (data.profilePass) {
				setPass(data.profilePass);
				setHandleInput(data.profilePass.handle);
				setBioInput(data.profilePass.bio ?? "");
			}
		} finally {
			setPassLoading(false);
		}
	}, []);

	const loadCartUnits = useCallback(async () => {
		try {
			const res = await fetch("/api/v1/user/cart", { cache: "no-store" });
			if (!res.ok) return;
			const data = (await res.json()) as { totalUnits?: number };
			if (typeof data.totalUnits === "number") {
				setCartUnits(data.totalUnits);
			}
		} catch {
			// Non-fatal.
		}
	}, []);

	const loadAccounts = useCallback(async () => {
		setAccountsLoading(true);
		setAccountsError(null);
		try {
			const res = await authClient.listAccounts();
			if (res?.error) {
				setAccountsError(
					res.error.message || "Could not load connected sign-in methods.",
				);
				return;
			}
			const list = Array.isArray(res?.data) ? (res.data as AccountRecord[]) : [];
			setAccounts(list);
		} catch (err) {
			setAccountsError(
				err instanceof Error
					? err.message
					: "Could not load connected sign-in methods.",
			);
		} finally {
			setAccountsLoading(false);
		}
	}, []);

	const loadSessions = useCallback(async () => {
		setSessionsLoading(true);
		setSessionsError(null);
		try {
			const res = await authClient.listSessions();
			if (res?.error) {
				setSessionsError(res.error.message || "Could not load active sessions.");
				return;
			}
			const list = Array.isArray(res?.data) ? (res.data as SessionRecord[]) : [];
			setSessions(list);
		} catch (err) {
			setSessionsError(
				err instanceof Error ? err.message : "Could not load active sessions.",
			);
		} finally {
			setSessionsLoading(false);
		}
	}, []);

	const loadAddresses = useCallback(async () => {
		setAddressesLoading(true);
		setAddressesError(null);
		try {
			const res = await fetch("/api/v1/user/addresses", { cache: "no-store" });
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setAddressesError(body.error || "Could not load saved addresses.");
				return;
			}
			const data = (await res.json()) as { addresses?: UserAddressDto[] };
			setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
		} catch (err) {
			setAddressesError(
				err instanceof Error ? err.message : "Could not load saved addresses.",
			);
		} finally {
			setAddressesLoading(false);
		}
	}, []);

	const loadExtensionStorePrefs = useCallback(async () => {
		setStorePrefsLoading(true);
		try {
			const ping = await pingExtension(500);
			if (!ping.installed) {
				setStorePrefsConnected(false);
				setDisabledPlatforms([]);
				return;
			}
			const prefs = await getExtensionPostPrefs(1500);
			setStorePrefsConnected(prefs.ok);
			if (prefs.ok) {
				const merged = Array.from(
					new Set([...prefs.disabledPlatforms, ...prefs.disabledChipPlatforms]),
				);
				setDisabledPlatforms(merged);
			}
		} finally {
			setStorePrefsLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadProfilePass();
		void loadCartUnits();
		void loadAccounts();
		void loadSessions();
		void loadAddresses();
		void loadExtensionStorePrefs();

		const onAddrUpdated = () => void loadAddresses();
		const onCartUpdated = () => void loadCartUnits();
		const onFocus = () => void loadExtensionStorePrefs();

		window.addEventListener(ADDRESSES_UPDATED_EVENT, onAddrUpdated);
		window.addEventListener(CART_UPDATED_EVENT, onCartUpdated);
		window.addEventListener("focus", onFocus);
		return () => {
			window.removeEventListener(ADDRESSES_UPDATED_EVENT, onAddrUpdated);
			window.removeEventListener(CART_UPDATED_EVENT, onCartUpdated);
			window.removeEventListener("focus", onFocus);
		};
	}, [
		loadProfilePass,
		loadCartUnits,
		loadAccounts,
		loadSessions,
		loadAddresses,
		loadExtensionStorePrefs,
	]);

	const passUrl = (() => {
		if (!pass) return "";
		const base =
			process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
			(typeof window !== "undefined" ? window.location.origin : "");
		return `${base}/u/${encodeURIComponent(pass.handle)}`;
	})();

	useEffect(() => {
		if (!passUrl) {
			setQrSvg("");
			return;
		}
		let active = true;
		void QRCode.toString(passUrl, {
			type: "svg",
			margin: 1,
			width: 140,
			color: { dark: "#0d1017", light: "#ffffff" },
		})
			.then((svg) => {
				if (active) setQrSvg(svg);
			})
			.catch(() => {
				if (active) setQrSvg("");
			});
		return () => {
			active = false;
		};
	}, [passUrl]);

	const patchPass = async (payload: Record<string, unknown>) => {
		setPassSaving(true);
		setProfileMessage(null);
		try {
			const res = await fetch("/api/v1/user/profile-pass", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(payload),
			});
			const data = (await res.json().catch(() => ({}))) as {
				profilePass?: ProfilePassDto;
				error?: string;
			};
			if (!res.ok || !data.profilePass) {
				setProfileMessage({
					type: "error",
					text: data.error || "Could not update Profile Pass.",
				});
				return false;
			}
			setPass(data.profilePass);
			setHandleInput(data.profilePass.handle);
			setBioInput(data.profilePass.bio ?? "");
			return true;
		} finally {
			setPassSaving(false);
		}
	};

	const handleToggleEdit = () => {
		setProfileMessage(null);
		setNameInput(user.name);
		if (pass) {
			setHandleInput(pass.handle);
			setBioInput(pass.bio ?? "");
		}
		setIsEditingProfile((prev) => !prev);
	};

	const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;

		setIsUploadingAvatar(true);
		setProfileMessage(null);
		try {
			const resizedBlob = await resizeAvatarImage(file);
			const formData = new FormData();
			formData.append(
				"file",
				new File([resizedBlob], "avatar.webp", { type: resizedBlob.type }),
			);

			const res = await fetch("/api/v1/user/avatar", {
				method: "POST",
				body: formData,
			});
			const data = (await res.json().catch(() => ({}))) as {
				avatarUrl?: string;
				error?: string;
			};
			if (!res.ok || !data.avatarUrl) {
				setProfileMessage({
					type: "error",
					text: data.error || "Could not upload profile photo.",
				});
				return;
			}

			await authClient.updateUser({ image: data.avatarUrl });
			setUser((prev) => ({ ...prev, image: data.avatarUrl! }));
			setPass((prev) =>
				prev ? { ...prev, avatarUrl: data.avatarUrl! } : prev,
			);
			setProfileMessage({ type: "success", text: "Profile photo updated." });
			await refetchSession();
			router.refresh();
		} catch (err) {
			setProfileMessage({
				type: "error",
				text:
					err instanceof Error ? err.message : "Could not upload profile photo.",
			});
		} finally {
			setIsUploadingAvatar(false);
		}
	};

	const handleRemoveAvatar = async () => {
		setIsUploadingAvatar(true);
		setProfileMessage(null);
		try {
			const res = await fetch("/api/v1/user/avatar", { method: "DELETE" });
			if (!res.ok) {
				setProfileMessage({
					type: "error",
					text: "Could not remove profile photo.",
				});
				return;
			}

			await authClient.updateUser({ image: "" });
			setUser((prev) => ({ ...prev, image: null }));
			setPass((prev) => (prev ? { ...prev, avatarUrl: null } : prev));
			setProfileMessage({ type: "success", text: "Profile photo removed." });
			await refetchSession();
			router.refresh();
		} finally {
			setIsUploadingAvatar(false);
		}
	};

	const handleProfileSave = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setProfileMessage(null);
		const trimmedName = nameInput.trim();
		const trimmedHandle = handleInput.trim().toLowerCase();

		if (!trimmedName) {
			setProfileMessage({ type: "error", text: "Display name cannot be empty." });
			return;
		}
		if (pass && !HANDLE_REGEX.test(trimmedHandle)) {
			setProfileMessage({
				type: "error",
				text: "Handle must be 3–24 lowercase letters, numbers, or underscores.",
			});
			return;
		}

		setIsSavingProfile(true);
		try {
			const authRes = await authClient.updateUser({ name: trimmedName });
			if (authRes?.error) {
				setProfileMessage({
					type: "error",
					text: authRes.error.message || "Could not update your profile.",
				});
				return;
			}

			if (pass) {
				const passOk = await patchPass({
					displayName: trimmedName,
					handle: trimmedHandle,
					bio: bioInput.trim() || null,
				});
				if (!passOk) return;
			}

			setUser((prev) => ({ ...prev, name: trimmedName }));
			setIsEditingProfile(false);
			setProfileMessage({ type: "success", text: "Profile updated." });
			await refetchSession();
			router.refresh();
		} catch (err) {
			setProfileMessage({
				type: "error",
				text: err instanceof Error ? err.message : "Could not update your profile.",
			});
		} finally {
			setIsSavingProfile(false);
		}
	};

	const handleCopyPassLink = async () => {
		if (!passUrl) return;
		try {
			await navigator.clipboard.writeText(passUrl);
			setCopiedPass(true);
			setTimeout(() => setCopiedPass(false), 1800);
		} catch {
			setProfileMessage({ type: "error", text: "Could not copy link." });
		}
	};

	const handleDownloadPassPng = async () => {
		if (!passUrl || !pass) return;
		try {
			const dataUrl = await QRCode.toDataURL(passUrl, {
				width: 512,
				margin: 2,
				color: { dark: "#0d1017", light: "#ffffff" },
			});
			const link = document.createElement("a");
			link.href = dataUrl;
			link.download = `daam-pass-${pass.handle}.png`;
			link.click();
		} catch {
			setProfileMessage({ type: "error", text: "Could not generate PNG." });
		}
	};

	const handlePasswordChange = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setPasswordMessage(null);

		if (!currentPassword) {
			setPasswordMessage({
				type: "error",
				text: "Please enter your current password.",
			});
			return;
		}
		if (newPassword.length < 8) {
			setPasswordMessage({
				type: "error",
				text: "New password must be at least 8 characters.",
			});
			return;
		}
		if (newPassword !== confirmPassword) {
			setPasswordMessage({
				type: "error",
				text: "New passwords do not match.",
			});
			return;
		}

		setIsChangingPassword(true);
		try {
			const res = await authClient.changePassword({
				currentPassword,
				newPassword,
				revokeOtherSessions: true,
			});

			if (res?.error) {
				setPasswordMessage({
					type: "error",
					text: res.error.message || "Could not change password.",
				});
				return;
			}

			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
			setPasswordMessage({
				type: "success",
				text: "Password updated. Other active devices have been signed out.",
			});
			void loadSessions();
		} catch (err) {
			setPasswordMessage({
				type: "error",
				text: err instanceof Error ? err.message : "Could not change password.",
			});
		} finally {
			setIsChangingPassword(false);
		}
	};

	const handleRevokeSession = async (session: SessionRecord) => {
		setRevokingId(session.id);
		setSessionsError(null);
		try {
			const res = await authClient.revokeSession({ token: session.token });
			if (res?.error) {
				setSessionsError(res.error.message || "Could not revoke session.");
				return;
			}
			setSessions((prev) => prev.filter((item) => item.id !== session.id));
		} catch (err) {
			setSessionsError(
				err instanceof Error ? err.message : "Could not revoke session.",
			);
		} finally {
			setRevokingId(null);
		}
	};

	const handleRevokeOtherSessions = async () => {
		setIsRevokingOthers(true);
		setSessionsError(null);
		try {
			const res = await authClient.revokeOtherSessions();
			if (res?.error) {
				setSessionsError(
					res.error.message || "Could not sign out other devices.",
				);
				return;
			}
			await loadSessions();
		} catch (err) {
			setSessionsError(
				err instanceof Error ? err.message : "Could not sign out other devices.",
			);
		} finally {
			setIsRevokingOthers(false);
		}
	};

	const openAddAddressForm = () => {
		setEditingAddressId(null);
		setAddrPincode("");
		setAddrLabel("");
		setAddrCity("");
		setAddrLine("");
		setAddrIsDefault(addresses.length === 0);
		setAddrFormError(null);
		setShowAddressForm(true);
	};

	const openEditAddressForm = (addr: UserAddressDto) => {
		setEditingAddressId(addr.id);
		setAddrPincode(addr.pincode);
		setAddrLabel(addr.label ?? "");
		setAddrCity(addr.city ?? "");
		setAddrLine(addr.addressLine ?? "");
		setAddrIsDefault(addr.isDefault);
		setAddrFormError(null);
		setShowAddressForm(true);
	};

	const handleDetectAddressPin = () => {
		if (typeof navigator === "undefined" || !navigator.geolocation) {
			setAddrFormError("Location detection is not supported in this browser.");
			return;
		}
		setDetectingAddrPin(true);
		setAddrFormError(null);
		navigator.geolocation.getCurrentPosition(
			async (pos) => {
				try {
					const res = await fetch("/api/v1/user/addresses/locate", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							lat: pos.coords.latitude,
							lon: pos.coords.longitude,
						}),
					});
					const data = (await res.json().catch(() => ({}))) as {
						pincode?: string;
						city?: string | null;
						addressLine?: string | null;
						error?: string;
					};
					if (!res.ok || !data.pincode) {
						setAddrFormError(data.error || "Could not detect PIN code.");
						return;
					}
					setAddrPincode(data.pincode);
					if (data.city && !addrCity.trim()) setAddrCity(data.city);
					if (data.addressLine && !addrLine.trim()) setAddrLine(data.addressLine);
				} catch {
					setAddrFormError("Could not detect PIN code.");
				} finally {
					setDetectingAddrPin(false);
				}
			},
			(err) => {
				setDetectingAddrPin(false);
				setAddrFormError(
					err.code === err.PERMISSION_DENIED
						? "Location permission denied. Enter PIN manually."
						: "Could not read your browser location.",
				);
			},
			{ enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
		);
	};

	const handleAddressSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setAddrFormError(null);
		const trimmedPin = addrPincode.trim();
		if (!PINCODE_REGEX.test(trimmedPin)) {
			setAddrFormError("Enter a valid 6-digit Indian PIN code.");
			return;
		}

		setAddrSubmitting(true);
		try {
			const payload = {
				pincode: trimmedPin,
				label: addrLabel.trim() || undefined,
				city: addrCity.trim() || undefined,
				addressLine: addrLine.trim() || undefined,
				isDefault: addrIsDefault,
			};
			const res = editingAddressId
				? await fetch(`/api/v1/user/addresses/${editingAddressId}`, {
						method: "PATCH",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							...payload,
							label: addrLabel.trim() || null,
							city: addrCity.trim() || null,
							addressLine: addrLine.trim() || null,
						}),
					})
				: await fetch("/api/v1/user/addresses", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(payload),
					});

			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setAddrFormError(body.error || "Could not save address.");
				return;
			}

			setShowAddressForm(false);
			setEditingAddressId(null);
			await loadAddresses();
			dispatchAddressesUpdated();
		} catch (err) {
			setAddrFormError(
				err instanceof Error ? err.message : "Could not save address.",
			);
		} finally {
			setAddrSubmitting(false);
		}
	};

	const handleSetDefaultAddress = async (addr: UserAddressDto) => {
		setAddrActionId(addr.id);
		setAddressesError(null);
		try {
			const res = await fetch(`/api/v1/user/addresses/${addr.id}`, {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ isDefault: true }),
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setAddressesError(body.error || "Could not set default address.");
				return;
			}
			await loadAddresses();
			dispatchAddressesUpdated();
		} finally {
			setAddrActionId(null);
		}
	};

	const handleDeleteAddress = async (addr: UserAddressDto) => {
		setAddrActionId(addr.id);
		setAddressesError(null);
		try {
			const res = await fetch(`/api/v1/user/addresses/${addr.id}`, {
				method: "DELETE",
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setAddressesError(body.error || "Could not delete address.");
				return;
			}
			if (editingAddressId === addr.id) {
				setShowAddressForm(false);
				setEditingAddressId(null);
			}
			await loadAddresses();
			dispatchAddressesUpdated();
		} finally {
			setAddrActionId(null);
		}
	};

	const applyStorePrefs = async (nextDisabled: StorePlatform[]) => {
		if (!storePrefsConnected || storePrefsSaving) return;
		const previous = disabledPlatforms;
		setDisabledPlatforms(nextDisabled);
		setStorePrefsSaving(true);
		setStorePrefsMessage(null);
		try {
			const res = await setExtensionPostPrefs(nextDisabled, nextDisabled, 1500);
			if (!res.ok) {
				setDisabledPlatforms(previous);
				setStorePrefsMessage({
					type: "error",
					text: "Could not sync preferences with the extension.",
				});
				return;
			}
			const merged = Array.from(
				new Set([...res.disabledPlatforms, ...res.disabledChipPlatforms]),
			);
			setDisabledPlatforms(merged);
			setStorePrefsMessage({ type: "success", text: "Saved to extension" });
		} finally {
			setStorePrefsSaving(false);
		}
	};

	const handleTogglePlatform = (platform: StorePlatform) => {
		const isCurrentlyDisabled = disabledPlatforms.includes(platform);
		const next = isCurrentlyDisabled
			? disabledPlatforms.filter((item) => item !== platform)
			: [...disabledPlatforms, platform];
		void applyStorePrefs(next);
	};

	const handleSignOut = async () => {
		setIsSigningOut(true);
		try {
			await authClient.signOut();
			router.push("/");
			router.refresh();
		} finally {
			setIsSigningOut(false);
		}
	};

	const hasCredentialAccount =
		!accountsLoading &&
		!accountsError &&
		accounts.some((acc) => acc.providerId === "credential");
	const otherSessionsCount = sessions.filter((s) => s.id !== currentSessionId).length;
	const enabledStoresCount = TOTAL_STORE_COUNT - disabledPlatforms.length;

	return (
		<main className="mx-auto w-full max-w-[1380px] flex-1 px-5 sm:px-8 pt-2 pb-16">
			<div className="mb-5 flex flex-wrap items-center justify-between gap-4">
				<Link
					href="/"
					className="btn-light-pill h-[38px] px-4 text-[13px] font-medium no-underline"
				>
					<ArrowLeft className="size-4" aria-hidden="true" />
					<span>Back to Search</span>
				</Link>
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
				{/* Left 4 Columns: Unified Profile & Daam Pass + Connected Stores + Sign-in Methods */}
				<div className="lg:col-span-4 space-y-6">
					{/* 1. Unified Profile & Daam Pass Card */}
					<section className="liquid-glass rounded-[28px] p-6 relative overflow-hidden">
						<div
							className="h-20 -mx-6 -mt-6 mb-4 px-6 pt-4 flex items-start justify-between"
							style={{
								background: getPassAccentGradient(pass?.passAccent),
							}}
						>
							<span className="inline-flex items-center gap-1.5 bg-white/15 text-white text-[10.5px] font-semibold tracking-wider px-3 py-1 rounded-full border border-white/20">
								<span className="size-1.5 rounded-full bg-[#4ade80]" />
								DAAM PASS
							</span>
							<button
								type="button"
								onClick={handleToggleEdit}
								className="bg-white text-[#0c0d10] rounded-full px-3.5 py-1 text-[11.5px] font-semibold transition hover:opacity-90 cursor-pointer"
							>
								{isEditingProfile ? "Close" : "Edit Profile"}
							</button>
						</div>

						<div className="flex items-end justify-between -mt-11 mb-3 px-1">
							<div className="relative">
								<input
									ref={avatarInputRef}
									type="file"
									accept="image/webp,image/jpeg,image/png"
									className="hidden"
									onChange={(e) => void handleAvatarFileChange(e)}
								/>
								<ProfileAvatar
									key={user.image ?? user.id}
									imageUrl={user.image}
									name={user.name}
									email={user.email}
								/>
								{isEditingProfile && (
									<button
										type="button"
										onClick={() => avatarInputRef.current?.click()}
										disabled={isUploadingAvatar}
										title="Upload profile photo"
										aria-label="Upload profile photo"
										className="absolute -bottom-0.5 -right-0.5 size-6 rounded-full bg-[#0c0d10] text-white flex items-center justify-center border-2 border-white dark:border-[#16171b] cursor-pointer disabled:opacity-50"
									>
										<Camera className="size-3" aria-hidden="true" />
									</button>
								)}
							</div>
						</div>

						<div className="px-1">
							<h1 className="text-[20px] font-bold ink-primary leading-tight truncate">
								{user.name || "Daam Member"}
							</h1>
							{pass && (
								<p className="text-[13px] font-medium ink-secondary mt-0.5 truncate">
									@{pass.handle}
								</p>
							)}
							<p className="text-[12.5px] ink-muted mt-0.5 truncate">{user.email}</p>
							{pass?.bio && !isEditingProfile && (
								<p className="text-[13px] ink-secondary mt-2 leading-relaxed">
									{pass.bio}
								</p>
							)}
							<div className="mt-2.5 flex flex-wrap items-center gap-2">
								<Badge
									variant={user.emailVerified ? "outline" : "secondary"}
									className={
										user.emailVerified
											? "border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
											: undefined
									}
								>
									{user.emailVerified ? "Verified" : "Unverified"}
								</Badge>
								{user.createdAt && (
									<span className="text-xs ink-muted">
										Joined {formatDate(user.createdAt)}
									</span>
								)}
							</div>
						</div>

						{profileMessage && !isEditingProfile && (
							<p
								role={profileMessage.type === "error" ? "alert" : "status"}
								className={`mt-3 px-1 text-xs font-medium ${
									profileMessage.type === "error" ? "text-negative" : "text-positive"
								}`}
							>
								{profileMessage.text}
							</p>
						)}

						{/* Integrated Inline Edit Mode */}
						{isEditingProfile && (
							<form
								onSubmit={handleProfileSave}
								className="pt-4 mt-4 border-t hairline-border space-y-3"
								noValidate
							>
								<div className="flex flex-wrap items-center gap-2">
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => avatarInputRef.current?.click()}
										disabled={isUploadingAvatar}
									>
										<Camera className="size-3.5" aria-hidden="true" />
										<span>{isUploadingAvatar ? "Uploading…" : "Change photo"}</span>
									</Button>
									{user.image && (
										<Button
											type="button"
											size="sm"
											variant="ghost"
											onClick={() => void handleRemoveAvatar()}
											disabled={isUploadingAvatar}
											className="text-negative hover:text-negative"
										>
											Remove photo
										</Button>
									)}
								</div>

								<div>
									<label
										htmlFor="profile-name"
										className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
									>
										Display Name
									</label>
									<Input
										id="profile-name"
										type="text"
										value={nameInput}
										onChange={(e) => setNameInput(e.target.value)}
										placeholder="Your name"
										disabled={isSavingProfile}
										required
									/>
								</div>

								{pass && (
									<>
										<div>
											<label
												htmlFor="pass-handle"
												className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
											>
												Handle
											</label>
											<Input
												id="pass-handle"
												type="text"
												maxLength={24}
												value={handleInput}
												onChange={(e) =>
													setHandleInput(
														e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
													)
												}
												placeholder="your_handle"
												disabled={isSavingProfile || passSaving}
												required
											/>
										</div>
										<div>
											<label
												htmlFor="pass-bio"
												className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
											>
												Bio (optional)
											</label>
											<Input
												id="pass-bio"
												type="text"
												maxLength={160}
												value={bioInput}
												onChange={(e) => setBioInput(e.target.value)}
												placeholder="Short note for your public card"
												disabled={isSavingProfile || passSaving}
											/>
										</div>
									</>
								)}

								{profileMessage && (
									<p
										role={profileMessage.type === "error" ? "alert" : "status"}
										className={`text-xs font-medium ${
											profileMessage.type === "error"
												? "text-negative"
												: "text-positive"
										}`}
									>
										{profileMessage.text}
									</p>
								)}

								<div className="flex items-center justify-end gap-2 pt-1">
									<button
										type="button"
										onClick={handleToggleEdit}
										className="btn-light-pill h-[34px] px-4 text-[12px]"
									>
										Cancel
									</button>
									<button
										type="submit"
										disabled={isSavingProfile || passSaving}
										className="btn-dark-pill h-[34px] px-4 text-[12px] disabled:opacity-50"
									>
										{isSavingProfile || passSaving ? "Saving…" : "Save"}
									</button>
								</div>
							</form>
						)}

						{/* Integrated Scannable QR Pass */}
						<div className="mt-4 p-4 rounded-[22px] subtle-glass">
							{passLoading || !pass ? (
								<Skeleton className="h-24 w-full rounded-[16px]" />
							) : (
								<>
									<div className="flex items-center gap-4">
										<div
											className="size-[92px] rounded-[18px] bg-white p-1.5 shrink-0 flex items-center justify-center shadow-sm overflow-hidden"
											aria-label={`QR code for @${pass.handle}`}
										>
											{qrSvg ? (
												<div
													className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
													dangerouslySetInnerHTML={{ __html: qrSvg }}
												/>
											) : (
												<QrCode className="size-8 text-[#0d1017]" aria-hidden="true" />
											)}
										</div>

										<div className="min-w-0 flex-1">
											<div className="flex items-center justify-between gap-2">
												<span className="text-[10.5px] font-semibold uppercase tracking-wider ink-muted">
													Profile Pass
												</span>
												<button
													type="button"
													role="switch"
													aria-checked={pass.isPublic}
													aria-label="Toggle public Profile Pass visibility"
													disabled={passSaving}
													onClick={() => void patchPass({ isPublic: !pass.isPublic })}
													className="pill-switch scale-90 disabled:opacity-50"
												>
													<span className="pill-switch-thumb" />
												</button>
											</div>
											<div className="text-[13.5px] font-semibold ink-primary truncate mt-0.5">
												@{pass.handle}
											</div>
											<p className="text-[11px] ink-muted">
												{pass.isPublic ? "Publicly scannable" : "Private pass"}
											</p>

											<div className="flex items-center gap-2 mt-2">
												{PASS_ACCENTS.map((accent) => (
													<button
														key={accent.hex}
														type="button"
														onClick={() => void patchPass({ passAccent: accent.hex })}
														disabled={passSaving}
														title={accent.label}
														aria-label={`Set ${accent.label} pass accent`}
														style={{ background: accent.hex }}
														className={`size-4.5 rounded-full cursor-pointer transition ${
															pass.passAccent === accent.hex
																? "ring-2 ring-offset-2 ring-ink"
																: "opacity-80 hover:opacity-100"
														}`}
													/>
												))}
											</div>
										</div>
									</div>

									<div className="grid grid-cols-3 gap-2 mt-3">
										<button
											type="button"
											onClick={() => void handleCopyPassLink()}
											className="btn-light-pill h-[32px] px-2 text-[11.5px]"
										>
											{copiedPass ? (
												<>
													<Check className="size-3" aria-hidden="true" />
													<span>Copied</span>
												</>
											) : (
												<>
													<Copy className="size-3" aria-hidden="true" />
													<span>Copy</span>
												</>
											)}
										</button>
										<button
											type="button"
											onClick={() => void handleDownloadPassPng()}
											className="btn-light-pill h-[32px] px-2 text-[11.5px]"
										>
											<Download className="size-3" aria-hidden="true" />
											<span>PNG</span>
										</button>
										{pass.isPublic ? (
											<Link
												href={`/u/${encodeURIComponent(pass.handle)}`}
												className="btn-light-pill h-[32px] px-2 text-[11.5px] no-underline"
											>
												<span>View</span>
												<ExternalLink className="size-3" aria-hidden="true" />
											</Link>
										) : (
											<span className="btn-light-pill h-[32px] px-2 text-[11.5px] opacity-45 pointer-events-none">
												Private
											</span>
										)}
									</div>
								</>
							)}
						</div>

						{/* 3-Tile Stats Row */}
						<div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t hairline-border text-center">
							<div className="subtle-glass rounded-[16px] py-2.5 px-2">
								<div className="text-[17px] font-bold ink-primary">
									{sessionsLoading ? "—" : sessions.length}
								</div>
								<div className="text-[11px] font-medium ink-secondary">Sessions</div>
							</div>
							<Link
								href="/cart"
								className="subtle-glass rounded-[16px] py-2.5 px-2 no-underline hover:opacity-85 transition block"
							>
								<div className="text-[17px] font-bold ink-primary">
									{cartUnits === null ? "—" : cartUnits}
								</div>
								<div className="text-[11px] font-medium ink-secondary">Cart</div>
							</Link>
							<div className="subtle-glass rounded-[16px] py-2.5 px-2">
								<div className="text-[17px] font-bold ink-primary">
									{storePrefsLoading
										? "—"
										: storePrefsConnected
											? `${enabledStoresCount}/${TOTAL_STORE_COUNT}`
											: "Off"}
								</div>
								<div className="text-[11px] font-medium ink-secondary">Stores</div>
							</div>
						</div>
					</section>

					{/* 2. Connected Stores (Left Column) */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex flex-wrap items-start justify-between gap-2 pb-4 mb-4 border-b hairline-border">
							<div>
								<div className="flex items-center gap-2">
									<SlidersHorizontal
										className="size-4 shrink-0 ink-secondary"
										aria-hidden="true"
									/>
									<h2 className="text-[16px] font-semibold ink-primary">
										Connected Stores
									</h2>
								</div>
								<p className="text-[12px] ink-secondary mt-0.5 leading-relaxed">
									Choose which stores show Daam chips and share anonymous price snapshots.
								</p>
							</div>

							{!storePrefsLoading && !storePrefsConnected && (
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => void loadExtensionStorePrefs()}
								>
									<RefreshCw className="size-3" aria-hidden="true" />
									<span>Re-check</span>
								</Button>
							)}
						</div>

						{storePrefsMessage && (
							<p
								role={storePrefsMessage.type === "error" ? "alert" : "status"}
								className={`mb-3 text-xs font-medium ${
									storePrefsMessage.type === "error" ? "text-negative" : "text-positive"
								}`}
							>
								{storePrefsMessage.text}
							</p>
						)}

						{!storePrefsLoading && !storePrefsConnected && (
							<div className="mb-3 rounded-2xl subtle-glass px-3.5 py-2.5 text-xs ink-secondary">
								Extension not detected in this browser.
							</div>
						)}

						{storePrefsLoading ? (
							<div className="space-y-2">
								<Skeleton className="h-11 w-full rounded-full" />
								<Skeleton className="h-11 w-full rounded-full" />
								<Skeleton className="h-11 w-full rounded-full" />
							</div>
						) : (
							<div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
								{CONNECTED_STORES.map((store) => {
									const enabled = !disabledPlatforms.includes(store.platform);
									return (
										<div
											key={store.platform}
											className="flex items-center justify-between px-3.5 py-2.5 rounded-full subtle-glass"
										>
											<div className="flex items-center gap-2.5 min-w-0">
												<span
													className={`w-2 h-2 rounded-full shrink-0 ${
														enabled ? "bg-[#16a34a]" : "bg-ink-muted/50"
													}`}
												/>
												<span className="text-[13px] font-medium ink-primary truncate">
													{store.label}
												</span>
												<span className="text-[11px] ink-muted hidden sm:inline">
													{store.category}
												</span>
											</div>
											<button
												type="button"
												role="switch"
												aria-checked={enabled}
												aria-label={`Toggle ${store.label}`}
												disabled={!storePrefsConnected || storePrefsSaving}
												onClick={() => handleTogglePlatform(store.platform)}
												className="pill-switch disabled:opacity-45 disabled:cursor-not-allowed"
											>
												<span className="pill-switch-thumb" />
											</button>
										</div>
									);
								})}
							</div>
						)}
					</section>

					{/* 3. Sign-in Methods & Sign Out */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="pb-3 mb-3 border-b hairline-border">
							<h2 className="text-[16px] font-semibold ink-primary">
								Sign-in Methods
							</h2>
						</div>

						{accountsLoading ? (
							<Skeleton className="h-9 w-full rounded-2xl" />
						) : accountsError ? (
							<div className="flex items-center justify-between gap-2 rounded-2xl border border-negative/30 bg-negative/10 px-3 py-2 text-xs text-negative">
								<span>{accountsError}</span>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => void loadAccounts()}
								>
									Retry
								</Button>
							</div>
						) : (
							<div className="flex flex-wrap gap-2">
								{accounts.map((acc) => (
									<Badge key={acc.id} variant="outline" className="px-3 py-1">
										{formatProviderLabel(acc.providerId)}
									</Badge>
								))}
							</div>
						)}

						<div className="pt-4 mt-4 border-t hairline-border">
							<Button
								type="button"
								variant="outline"
								onClick={() => void handleSignOut()}
								disabled={isSigningOut}
								className="w-full"
							>
								<LogOut className="size-4" aria-hidden="true" />
								<span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
							</Button>
						</div>
					</section>
				</div>

				{/* Right 8 Columns: Delivery Addresses + Active Devices + Password & Security */}
				<div className="lg:col-span-8 space-y-6">
					{/* 1. Delivery Addresses */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b hairline-border">
							<div>
								<div className="flex flex-wrap items-center gap-2.5">
									<MapPin className="size-5 shrink-0 ink-secondary" aria-hidden="true" />
									<h2 className="text-[18px] font-bold ink-primary">
										Delivery Addresses
									</h2>
									{addresses.find((a) => a.isDefault) && (
										<span className="subtle-glass ink-primary px-3 py-0.5 rounded-full text-[11.5px] font-medium">
											Active PIN: {addresses.find((a) => a.isDefault)?.pincode}
										</span>
									)}
								</div>
								<p className="text-[13px] ink-secondary font-normal mt-0.5">
									Optional saved PIN codes for your header selector (up to{" "}
									{MAX_USER_ADDRESSES}).
								</p>
							</div>

							{!showAddressForm && addresses.length < MAX_USER_ADDRESSES && (
								<button
									type="button"
									onClick={openAddAddressForm}
									className="btn-dark-pill h-[36px] px-4 text-[12px]"
								>
									<Plus className="size-3.5" aria-hidden="true" />
									<span>Add address</span>
								</button>
							)}
						</div>

						{showAddressForm && (
							<form
								onSubmit={handleAddressSubmit}
								className="mb-5 rounded-[22px] subtle-glass p-4 space-y-3"
								noValidate
							>
								<div className="flex items-center justify-between">
									<h3 className="text-sm font-semibold ink-primary">
										{editingAddressId ? "Edit address" : "Add address"}
									</h3>
									<div className="flex items-center gap-3">
										<button
											type="button"
											onClick={handleDetectAddressPin}
											disabled={addrSubmitting || detectingAddrPin}
											className="inline-flex items-center gap-1.5 text-xs font-medium ink-primary hover:underline cursor-pointer disabled:opacity-50"
										>
											<LocateFixed
												className={`size-3.5 ${detectingAddrPin ? "animate-pulse" : ""}`}
												aria-hidden="true"
											/>
											<span>{detectingAddrPin ? "Detecting…" : "Detect PIN"}</span>
										</button>
										<button
											type="button"
											onClick={() => setShowAddressForm(false)}
											className="text-xs font-medium ink-muted hover:ink-primary cursor-pointer"
										>
											Cancel
										</button>
									</div>
								</div>

								<div className="grid gap-3 sm:grid-cols-2">
									<div>
										<label
											htmlFor="addr-pincode"
											className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
										>
											6-digit PIN *
										</label>
										<Input
											id="addr-pincode"
											type="text"
											inputMode="numeric"
											maxLength={6}
											value={addrPincode}
											onChange={(e) =>
												setAddrPincode(e.target.value.replace(/\D/g, "").slice(0, 6))
											}
											placeholder="e.g. 400710"
											disabled={addrSubmitting}
											required
										/>
									</div>
									<div>
										<label
											htmlFor="addr-label"
											className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
										>
											Label (optional)
										</label>
										<Input
											id="addr-label"
											type="text"
											maxLength={40}
											value={addrLabel}
											onChange={(e) => setAddrLabel(e.target.value)}
											placeholder="Home, Office…"
											disabled={addrSubmitting}
										/>
									</div>
									<div>
										<label
											htmlFor="addr-city"
											className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
										>
											City (optional)
										</label>
										<Input
											id="addr-city"
											type="text"
											maxLength={60}
											value={addrCity}
											onChange={(e) => setAddrCity(e.target.value)}
											placeholder="Mumbai"
											disabled={addrSubmitting}
										/>
									</div>
									<div>
										<label
											htmlFor="addr-line"
											className="block text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-1"
										>
											Address line (optional)
										</label>
										<Input
											id="addr-line"
											type="text"
											maxLength={160}
											value={addrLine}
											onChange={(e) => setAddrLine(e.target.value)}
											placeholder="Area or street"
											disabled={addrSubmitting}
										/>
									</div>
								</div>

								<label className="inline-flex items-center gap-2 text-xs font-medium ink-secondary cursor-pointer">
									<input
										type="checkbox"
										checked={addrIsDefault}
										onChange={(e) => setAddrIsDefault(e.target.checked)}
										disabled={addrSubmitting}
										className="rounded border-hairline"
									/>
									<span>Set as default PIN in header</span>
								</label>

								{addrFormError && (
									<p role="alert" className="text-xs font-medium text-negative">
										{addrFormError}
									</p>
								)}

								<div className="flex justify-end gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => setShowAddressForm(false)}
										disabled={addrSubmitting}
									>
										Cancel
									</Button>
									<Button type="submit" size="sm" disabled={addrSubmitting}>
										{addrSubmitting ? "Saving…" : "Save address"}
									</Button>
								</div>
							</form>
						)}

						{addressesLoading ? (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								<Skeleton className="h-28 w-full rounded-[22px]" />
								<Skeleton className="h-28 w-full rounded-[22px]" />
							</div>
						) : addressesError ? (
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
								<span>{addressesError}</span>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => void loadAddresses()}
								>
									Retry
								</Button>
							</div>
						) : addresses.length === 0 ? (
							<p className="text-sm ink-secondary">
								No saved addresses yet. Add a 6-digit PIN anytime—completely optional.
							</p>
						) : (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								{addresses.map((addr) => {
									const isBusy = addrActionId === addr.id;
									return (
										<div
											key={addr.id}
											className="subtle-glass rounded-[22px] p-4 flex flex-col justify-between gap-3"
										>
											<div>
												<div className="flex items-start justify-between gap-2">
													<div className="min-w-0">
														<div className="text-sm font-semibold ink-primary truncate">
															{addr.label || "Saved PIN"}
														</div>
														<div className="text-xs font-medium ink-secondary mt-0.5">
															PIN {addr.pincode}
															{addr.city ? ` · ${addr.city}` : ""}
														</div>
													</div>
													{addr.isDefault && (
														<Badge
															variant="outline"
															className="shrink-0 border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
														>
															Default
														</Badge>
													)}
												</div>
												{addr.addressLine && (
													<p className="mt-1.5 text-xs ink-muted line-clamp-2">
														{addr.addressLine}
													</p>
												)}
											</div>

											<div className="flex flex-wrap items-center gap-2 pt-1">
												{!addr.isDefault && (
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => void handleSetDefaultAddress(addr)}
														disabled={isBusy}
													>
														Set default
													</Button>
												)}
												<Button
													type="button"
													size="sm"
													variant="ghost"
													onClick={() => openEditAddressForm(addr)}
													disabled={isBusy}
												>
													<Pencil className="size-3.5" aria-hidden="true" />
													<span>Edit</span>
												</Button>
												<Button
													type="button"
													size="sm"
													variant="ghost"
													onClick={() => void handleDeleteAddress(addr)}
													disabled={isBusy}
													className="text-negative hover:text-negative"
												>
													<Trash2 className="size-3.5" aria-hidden="true" />
													<span>Delete</span>
												</Button>
											</div>
										</div>
									);
								})}
							</div>
						)}
					</section>

					{/* 2. Active Devices */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b hairline-border">
							<div>
								<div className="flex flex-wrap items-center gap-2.5">
									<ShieldCheck
										className="size-5 shrink-0 ink-secondary"
										aria-hidden="true"
									/>
									<h2 className="text-[18px] font-bold ink-primary">Active Devices</h2>
									{!sessionsLoading && !sessionsError && (
										<span className="subtle-glass ink-primary px-3 py-0.5 rounded-full text-[11.5px] font-medium">
											{sessions.length} active
										</span>
									)}
								</div>
								<p className="text-[13px] ink-secondary font-normal mt-0.5">
									Manage browsers currently signed in to your Daam account.
								</p>
							</div>

							<div className="flex items-center gap-2">
								<Button
									type="button"
									size="sm"
									variant="ghost"
									onClick={() => void loadSessions()}
									disabled={sessionsLoading}
								>
									<RefreshCw className="size-3.5" aria-hidden="true" />
									<span>Refresh</span>
								</Button>
								{otherSessionsCount > 0 && (
									<button
										type="button"
										onClick={() => void handleRevokeOtherSessions()}
										disabled={isRevokingOthers}
										className="btn-dark-pill h-[36px] px-4 text-[12px] disabled:opacity-50"
									>
										{isRevokingOthers ? "Signing out…" : "Sign out other devices"}
									</button>
								)}
							</div>
						</div>

						{sessionsLoading ? (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								<Skeleton className="h-24 w-full rounded-[22px]" />
								<Skeleton className="h-24 w-full rounded-[22px]" />
							</div>
						) : sessionsError ? (
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
								<span>{sessionsError}</span>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => void loadSessions()}
								>
									Retry
								</Button>
							</div>
						) : sessions.length === 0 ? (
							<p className="text-sm ink-secondary">No active sessions found.</p>
						) : (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								{sessions.map((item) => {
									const isCurrent = item.id === currentSessionId;
									return (
										<div
											key={item.id}
											className="subtle-glass rounded-[22px] p-4 flex flex-col justify-between gap-3"
										>
											<div className="flex items-start justify-between gap-2">
												<div className="flex items-center gap-2.5 min-w-0">
													<Laptop
														className="size-4 shrink-0 ink-secondary"
														aria-hidden="true"
													/>
													<span className="text-sm font-semibold ink-primary truncate">
														{formatUserAgent(item.userAgent)}
													</span>
												</div>
												{isCurrent && (
													<Badge
														variant="outline"
														className="shrink-0 border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
													>
														Current device
													</Badge>
												)}
											</div>

											<div className="flex items-center justify-between gap-2">
												<span className="text-xs ink-muted">
													Expires {formatDate(item.expiresAt)}
												</span>
												{!isCurrent && (
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => void handleRevokeSession(item)}
														disabled={revokingId === item.id}
													>
														{revokingId === item.id ? "Revoking…" : "Revoke"}
													</Button>
												)}
											</div>
										</div>
									);
								})}
							</div>
						)}
					</section>

					{/* 3. Password & Security */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex items-center gap-2.5 pb-4 mb-4 border-b hairline-border">
							<KeyRound className="size-4 shrink-0 ink-secondary" aria-hidden="true" />
							<div>
								<h2 className="text-[17px] font-bold ink-primary">
									Password &amp; Security
								</h2>
								<p className="text-[13px] ink-secondary font-normal mt-0.5">
									Update your email-and-password credentials.
								</p>
							</div>
						</div>

						{accountsLoading ? (
							<div className="space-y-3">
								<Skeleton className="h-10 w-full rounded-full" />
								<Skeleton className="h-10 w-40 rounded-full" />
							</div>
						) : accountsError ? (
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
								<span>{accountsError}</span>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => void loadAccounts()}
								>
									Retry
								</Button>
							</div>
						) : hasCredentialAccount ? (
							<form onSubmit={handlePasswordChange} className="space-y-4" noValidate>
								<p className="text-xs ink-secondary">
									Other active devices will be signed out when you change your password.
								</p>
								<div className="grid gap-3 sm:grid-cols-3">
									<Input
										type="password"
										value={currentPassword}
										onChange={(e) => setCurrentPassword(e.target.value)}
										placeholder="Current password"
										autoComplete="current-password"
										disabled={isChangingPassword}
										required
									/>
									<Input
										type="password"
										value={newPassword}
										onChange={(e) => setNewPassword(e.target.value)}
										placeholder="New password (8+ chars)"
										autoComplete="new-password"
										minLength={8}
										disabled={isChangingPassword}
										required
									/>
									<Input
										type="password"
										value={confirmPassword}
										onChange={(e) => setConfirmPassword(e.target.value)}
										placeholder="Confirm new password"
										autoComplete="new-password"
										minLength={8}
										disabled={isChangingPassword}
										required
									/>
								</div>
								<div className="flex flex-wrap items-center gap-3">
									<Button type="submit" disabled={isChangingPassword}>
										{isChangingPassword ? "Updating…" : "Update password"}
									</Button>
									{passwordMessage && (
										<span
											role={passwordMessage.type === "error" ? "alert" : "status"}
											className={`text-sm ${
												passwordMessage.type === "error"
													? "text-negative"
													: "text-positive"
											}`}
										>
											{passwordMessage.text}
										</span>
									)}
								</div>
							</form>
						) : (
							<p className="text-sm ink-secondary">
								Password management is handled through Google Sign-In.
							</p>
						)}
					</section>
				</div>
			</div>
		</main>
	);
}
