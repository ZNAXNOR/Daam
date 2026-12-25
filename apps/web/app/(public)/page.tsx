import { SearchHomeView } from "@/src/components/search/SearchHomeView";
import { Faq } from "@/src/landing/Faq";
import { GetStarted } from "@/src/landing/GetStarted";
import { Hero } from "@/src/landing/Hero";
import { HowItWorks } from "@/src/landing/HowItWorks";
import { WhyTrustIt } from "@/src/landing/WhyTrustIt";
import { getCurrentUser } from "@/src/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
	const user = await getCurrentUser();

	if (user) {
		return <SearchHomeView />;
	}

	return (
		<main>
			<Hero />
			<HowItWorks />
			<WhyTrustIt />
			<Faq />
			<GetStarted />
		</main>
	);
}
