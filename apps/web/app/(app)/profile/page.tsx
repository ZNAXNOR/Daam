import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getNeonAuth, isNeonAuthConfigured } from "@/src/lib/auth/server";
import {
	ProfileView,
	type ProfileInitialUser,
} from "@/src/components/profile/ProfileView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
	title: "Profile — Daam",
	description: "Manage your Daam account, sign-in methods, and active sessions.",
};

export default async function ProfilePage() {
	if (!isNeonAuthConfigured()) {
		redirect("/auth/sign-in?callbackUrl=/profile");
	}

	let sessionData: Awaited<
		ReturnType<ReturnType<typeof getNeonAuth>["getSession"]>
	>["data"] = null;

	try {
		const { data } = await getNeonAuth().getSession();
		sessionData = data;
	} catch {
		sessionData = null;
	}

	if (!sessionData?.user || !sessionData?.session) {
		redirect("/auth/sign-in?callbackUrl=/profile");
	}

	const initialUser: ProfileInitialUser = {
		id: sessionData.user.id,
		name: sessionData.user.name ?? "",
		email: sessionData.user.email,
		image: sessionData.user.image ?? null,
		emailVerified: Boolean(sessionData.user.emailVerified),
		createdAt: sessionData.user.createdAt
			? new Date(sessionData.user.createdAt).toISOString()
			: null,
	};

	return (
		<ProfileView
			initialUser={initialUser}
			currentSessionId={sessionData.session.id}
		/>
	);
}
