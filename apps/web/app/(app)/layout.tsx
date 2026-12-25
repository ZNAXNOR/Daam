import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { DaamProvider } from "@/context/DaamContext";

export default function AppLayout({ children }: { children: ReactNode }) {
	return (
		<DaamProvider>
			<AppShell>{children}</AppShell>
		</DaamProvider>
	);
}
