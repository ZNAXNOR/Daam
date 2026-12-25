import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth/server";
import { CartView } from "@/src/components/cart/CartView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
	title: "Universal Cart — Daam",
	description: "Review your saved products and store-wise price totals.",
};

export default async function CartPage() {
	const user = await getCurrentUser();
	if (!user) {
		redirect("/auth/sign-in?callbackUrl=/cart");
	}

	return <CartView />;
}
