import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicProfileCard } from '@/components/PublicProfileCard';

interface PublicProfileRouteProps {
  params: Promise<{ handle: string }>;
}

export async function generateMetadata({ params }: PublicProfileRouteProps): Promise<Metadata> {
  const { handle } = await params;
  const clean = decodeURIComponent(handle).replace(/^@+/, '');
  return {
    title: `@${clean} — Daam Pass`,
    description: `View @${clean}'s public Daam Pass profile.`,
  };
}

export default async function PublicProfilePage({ params }: PublicProfileRouteProps) {
  const { handle } = await params;
  return (
    <Suspense
      fallback={
        <main className="flex-1 min-h-screen flex items-center justify-center p-5">
          <div className="liquid-glass-strong w-full max-w-[380px] rounded-[30px] p-8 flex flex-col items-center gap-4">
            <div className="daam-shimmer w-20 h-20 rounded-full" />
            <div className="daam-shimmer h-5 w-40 rounded-full" />
            <div className="daam-shimmer w-[196px] h-[196px] rounded-[24px]" />
          </div>
        </main>
      }
    >
      <PublicProfileCard rawHandle={handle} />
    </Suspense>
  );
}

