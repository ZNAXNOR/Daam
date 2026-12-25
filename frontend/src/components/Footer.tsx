import Link from 'next/link';

export function Footer() {
  return (
    <footer className="relative z-10 w-full max-w-[1380px] mx-auto px-6 sm:px-8 py-5 flex flex-wrap items-center justify-end gap-3 text-[12px] ink-muted border-t hairline-border mt-auto">
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/terms" className="hover:underline">
          Terms
        </Link>
        <a
          href="https://github.com/ZNAXNOR/Daam"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
}
