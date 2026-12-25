import { Faq } from "@/src/landing/Faq";
import { Footer } from "@/src/landing/Footer";
import { GetStarted } from "@/src/landing/GetStarted";
import { Hero } from "@/src/landing/Hero";
import { HowItWorks } from "@/src/landing/HowItWorks";
import { WhyTrustIt } from "@/src/landing/WhyTrustIt";

export default function HomePage() {
	return (
		<>
			<main>
				<Hero />
				<HowItWorks />
				<WhyTrustIt />
				<Faq />
				<GetStarted />
			</main>
			<Footer />
		</>
	);
}
