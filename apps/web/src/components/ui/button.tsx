import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer",
	{
		variants: {
			variant: {
				default:
					"border border-primary bg-primary text-on-primary shadow-pill-dark hover:-translate-y-px hover:opacity-90 active:scale-[0.98]",
				outline:
					"border border-hairline bg-surface/90 text-ink shadow-pill-light hover:-translate-y-px hover:border-hairline-strong hover:bg-surface",
				ghost: "text-ink hover:bg-surface-subtle",
				link: "text-ink underline-offset-4 hover:underline",
			},
			size: {
				default: "h-10 px-5",
				sm: "h-8 px-3.5 text-xs",
				lg: "h-12 px-7 text-base font-semibold",
				icon: "size-10",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

export interface ButtonProps
	extends React.ButtonHTMLAttributes<HTMLButtonElement>,
		VariantProps<typeof buttonVariants> {
	asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
	({ className, variant, size, asChild = false, ...props }, ref) => {
		const Comp = asChild ? Slot : "button";
		return (
			<Comp
				className={cn(buttonVariants({ variant, size, className }))}
				ref={ref}
				{...props}
			/>
		);
	},
);
Button.displayName = "Button";

export { Button, buttonVariants };
