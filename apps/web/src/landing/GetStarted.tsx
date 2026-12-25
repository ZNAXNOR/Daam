import type { ReactNode } from "react";
import { REPO_URL } from "./links";

/*
 * Daam is not on a browser store and has no hosted API yet, so the only honest way
 * to "get" it is to run it from source. These steps follow README.md ("Getting
 * Started") and the root package.json scripts; keep them in step with both.
 */

interface SetupStep {
	title: string;
	/** Shell commands, one per line. Omitted for steps done by hand. */
	commands?: readonly string[];
	note?: ReactNode;
}

function Code({ children }: { children: ReactNode }) {
	return (
		<code className="rounded bg-on-primary/10 px-1.5 py-0.5 font-mono text-[0.9em] text-on-primary">
			{children}
		</code>
	);
}

const SETUP_STEPS: readonly SetupStep[] = [
	{
		title: "Clone and install",
		commands: ["git clone https://github.com/ZNAXNOR/Daam.git", "cd Daam", "pnpm install"],
	},
	{
		title: "Point it at a database",
		note: (
			<>
				Copy <Code>.env.example</Code> to <Code>.env</Code> and set <Code>DATABASE_URL</Code> to
				your Postgres connection string.
			</>
		),
	},
	{
		title: "Create the tables",
		commands: ["pnpm db:migrate"],
	},
	{
		title: "Start it",
		commands: ["pnpm dev"],
		note: "This starts the API and opens Chrome with Daam loaded.",
	},
];

export function GetStarted() {
	return (
		<section id="get-started" aria-labelledby="get-started-title" className="scroll-mt-28 bg-canvas px-6 pb-24 sm:px-10">
			<div className="grid gap-10 rounded-[2rem] bg-primary p-7 text-on-primary shadow-modal sm:p-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:p-14">
				<div className="flex flex-col">
					<p className="text-sm font-semibold uppercase tracking-[0.14em] text-on-primary/60">
						Get started
					</p>
					<h2
						id="get-started-title"
						className="mt-4 text-balance text-4xl font-bold leading-[1.02] tracking-[-0.03em] sm:text-5xl lg:text-6xl"
					>
						Run it from source today
					</h2>
					<p className="mt-6 max-w-md text-lg leading-relaxed text-on-primary/75">
						Daam is in early development and is not on the Chrome Web Store yet. Until it is,
						developers can run the whole thing locally in four steps.
					</p>
					<p className="mt-4 max-w-md text-base leading-relaxed text-on-primary/60">
						You need Node.js 20 or newer, pnpm and a Postgres database.
					</p>
					<div className="mt-8 lg:mt-auto lg:pt-10">
						<a
							href={REPO_URL}
							className="inline-flex h-14 items-center rounded-full bg-on-primary px-8 text-lg font-semibold text-primary transition hover:-translate-y-px hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-primary"
						>
							Get the code on GitHub
						</a>
					</div>
				</div>

				<ol className="space-y-6">
					{SETUP_STEPS.map((step, index) => (
						<li key={step.title} className="grid grid-cols-[2.25rem_1fr] gap-x-4">
							<span className="grid h-9 w-9 place-items-center rounded-full border border-on-primary/25 text-sm font-semibold">
								{index + 1}
							</span>
							<div className="min-w-0">
								<h3 className="pt-1 text-lg font-bold tracking-[-0.01em]">{step.title}</h3>
								{step.commands ? (
									<pre className="mt-3 overflow-x-auto rounded-xl bg-on-primary/[0.07] px-4 py-3 font-mono text-sm leading-relaxed text-on-primary ring-1 ring-on-primary/10">
										<code>{step.commands.join("\n")}</code>
									</pre>
								) : null}
								{step.note ? (
									<p className="mt-3 text-base leading-relaxed text-on-primary/70">{step.note}</p>
								) : null}
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}
