import type { SVGProps } from "react";

export type StoreCategory = "E-commerce" | "Quick Commerce" | "Pharma & Labs";

export interface SupportedStore {
	id: string;
	name: string;
	category: StoreCategory;
	href: string;
	Logo: (props: SVGProps<SVGSVGElement>) => React.JSX.Element;
}

function AmazonLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<path
				d="M15.2 13.4c-.6-.4-.9-.9-.9-1.6V8.9c0-1.9-1.3-3.1-3.5-3.1-1.6 0-3 .6-3.7 1.8l1.6 1c.4-.7 1.1-1 2-1 1 0 1.6.5 1.6 1.3v.4c-2.6.2-4.8 1.1-4.8 3.1 0 1.5 1.1 2.5 2.7 2.5 1.1 0 2-.4 2.6-1.2.3.5.7.9 1.2 1.2l1.2-1.5Zm-2.9-1.6c0 1-.8 1.6-1.8 1.6-.7 0-1.2-.4-1.2-1 0-.9.9-1.3 3-1.4v.8Z"
				fill="currentColor"
			/>
			<path
				d="M4.2 16.7c4.5 2.9 10.6 2.9 15.1.1"
				stroke="currentColor"
				strokeWidth="1.9"
				strokeLinecap="round"
			/>
			<path
				d="M17.2 15.9l2.4.7-.6 2.4"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function FlipkartLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<path
				d="M6.5 7.5h11l1 12a1.5 1.5 0 0 1-1.5 1.6H7a1.5 1.5 0 0 1-1.5-1.6l1-12Z"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinejoin="round"
			/>
			<path
				d="M9.5 7.5V6a2.5 2.5 0 0 1 5 0v1.5"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
			<path
				d="M13.5 11.2h-1.8a1 1 0 0 0-1 1v5.3M9.8 14h3.2"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function BlinkitLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<rect
				x="3.5"
				y="3.5"
				width="17"
				height="17"
				rx="4.5"
				stroke="currentColor"
				strokeWidth="1.8"
			/>
			<path
				d="M13.2 6.8 8.7 12.6h3.2l-1.1 4.6 4.5-5.8h-3.2l1.1-4.6Z"
				fill="currentColor"
			/>
		</svg>
	);
}

function ZeptoLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<rect
				x="3.5"
				y="3.5"
				width="17"
				height="17"
				rx="5"
				stroke="currentColor"
				strokeWidth="1.8"
			/>
			<path
				d="M8.2 8.5h7.6l-7.6 7h7.6"
				stroke="currentColor"
				strokeWidth="2.1"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function InstamartLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<path
				d="M12 3.5c-3.9 0-7 3-7 6.8 0 4.6 5.2 9.4 6.5 10.5a.8.8 0 0 0 1 0c1.3-1.1 6.5-5.9 6.5-10.5 0-3.8-3.1-6.8-7-6.8Z"
				stroke="currentColor"
				strokeWidth="1.8"
			/>
			<path
				d="M9.5 10.2h5l-.6 3.3h-3.8l-.6-3.3Zm1.2-2.2 1.3-1.3 1.3 1.3"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function BigBasketLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<path
				d="M4.5 10.5h15l-1.5 8.2a1.5 1.5 0 0 1-1.5 1.3h-9a1.5 1.5 0 0 1-1.5-1.3l-1.5-8.2Z"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinejoin="round"
			/>
			<path
				d="M8.5 10.5 10.5 5.5M15.5 10.5l-2-5"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
			<path
				d="M10 14v3M14 14v3"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function Tata1mgLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<rect
				x="3.5"
				y="4.5"
				width="17"
				height="15"
				rx="3.5"
				stroke="currentColor"
				strokeWidth="1.8"
			/>
			<path
				d="M7.5 10v5M7.5 10l-1.2 1M12.2 12.5h3.6M14 10.7v3.6"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function PharmEasyLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<path
				d="M12 3.8v16.4M3.8 12h16.4"
				stroke="currentColor"
				strokeWidth="2.4"
				strokeLinecap="round"
			/>
			<circle
				cx="12"
				cy="12"
				r="8.5"
				stroke="currentColor"
				strokeWidth="1.6"
			/>
		</svg>
	);
}

function TruemedsLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<path
				d="M12 3.5 5 6.3v5.4c0 4.4 3 8.1 7 9.3 4-1.2 7-4.9 7-9.3V6.3L12 3.5Z"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinejoin="round"
			/>
			<path
				d="M9 9.5h6M12 9.5v6"
				stroke="currentColor"
				strokeWidth="1.9"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function NetmedsLogo(props: SVGProps<SVGSVGElement>) {
	return (
		<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
			<rect
				x="4"
				y="4"
				width="16"
				height="16"
				rx="4"
				stroke="currentColor"
				strokeWidth="1.8"
			/>
			<path
				d="M8.5 15.5v-7l7 7v-7"
				stroke="currentColor"
				strokeWidth="1.9"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

export const SUPPORTED_STORES: readonly SupportedStore[] = [
	{
		id: "amazon_in",
		name: "Amazon.in",
		category: "E-commerce",
		href: "https://www.amazon.in/gp/bestsellers",
		Logo: AmazonLogo,
	},
	{
		id: "flipkart",
		name: "Flipkart",
		category: "E-commerce",
		href: "https://www.flipkart.com",
		Logo: FlipkartLogo,
	},
	{
		id: "blinkit",
		name: "Blinkit",
		category: "Quick Commerce",
		href: "https://blinkit.com",
		Logo: BlinkitLogo,
	},
	{
		id: "zepto",
		name: "Zepto",
		category: "Quick Commerce",
		href: "https://www.zeptonow.com",
		Logo: ZeptoLogo,
	},
	{
		id: "instamart",
		name: "Swiggy Instamart",
		category: "Quick Commerce",
		href: "https://www.swiggy.com/instamart",
		Logo: InstamartLogo,
	},
	{
		id: "bigbasket",
		name: "BigBasket",
		category: "Quick Commerce",
		href: "https://www.bigbasket.com",
		Logo: BigBasketLogo,
	},
	{
		id: "tata_1mg",
		name: "Tata 1mg",
		category: "Pharma & Labs",
		href: "https://www.1mg.com",
		Logo: Tata1mgLogo,
	},
	{
		id: "pharmeasy",
		name: "PharmEasy",
		category: "Pharma & Labs",
		href: "https://pharmeasy.in",
		Logo: PharmEasyLogo,
	},
	{
		id: "truemeds",
		name: "Truemeds",
		category: "Pharma & Labs",
		href: "https://www.truemeds.in",
		Logo: TruemedsLogo,
	},
	{
		id: "netmeds",
		name: "Netmeds",
		category: "Pharma & Labs",
		href: "https://www.netmeds.com",
		Logo: NetmedsLogo,
	},
];
