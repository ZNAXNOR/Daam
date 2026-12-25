import * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
	return <div className={cn("daam-shimmer rounded-xl bg-surface-subtle", className)} {...props} />;
}

export { Skeleton };
