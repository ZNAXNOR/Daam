'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getPublicProfile, type PublicProfile } from '@/lib/api';
import { DAAM_ACCENT_PALETTE } from '@/lib/config';
import { buildProfilePassUrl, buildRoundedQrSvg } from '@/lib/qr';
import { useDaam } from '@/context/DaamContext';

interface PublicProfileCardProps {
  rawHandle: string;
}

export function PublicProfileCard({ rawHandle }: PublicProfileCardProps) {
  const searchParams = useSearchParams();
  const { profile: localProfile, theme } = useDaam();

  const [origin, setOrigin] = useState('https://daam.shop');
  const [publicProfile, setPublicProfile] = useState<PublicProfile | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const qn = searchParams.get('n');
  const qb = searchParams.get('b');
  const qj = searchParams.get('j');
  const qt = searchParams.get('t');

  useEffect(() => {
    let active = true;
    void getPublicProfile(
      rawHandle,
      { n: qn, b: qb, j: qj, t: qt },
      {
        name: localProfile.name,
        handle: localProfile.handle,
        bio: localProfile.bio,
        joinedSince: localProfile.joinedSince,
        classification: localProfile.classification,
        avatarDataUrl: localProfile.avatarDataUrl,
        presetInitials: localProfile.presetInitials,
        presetBg: localProfile.presetBg,
        accentIndex: localProfile.accentIndex,
      },
    ).then((resolved) => {
      if (active) setPublicProfile(resolved);
    });
    return () => {
      active = false;
    };
  }, [
    localProfile.accentIndex,
    localProfile.avatarDataUrl,
    localProfile.bio,
    localProfile.classification,
    localProfile.handle,
    localProfile.joinedSince,
    localProfile.name,
    localProfile.presetBg,
    localProfile.presetInitials,
    qb,
    qj,
    qn,
    qt,
    rawHandle,
  ]);

  const qrSvg = useMemo(() => {
    if (!publicProfile) return '';
    const isDark = theme === 'dark';
    const accent = DAAM_ACCENT_PALETTE[publicProfile.accentIndex] || DAAM_ACCENT_PALETTE[0];
    const fg = isDark ? accent.dark : accent.light;
    const badgeText = isDark ? '#09090b' : '#ffffff';
    const qrUrl = buildProfilePassUrl(origin, {
      handle: publicProfile.handle,
      name: publicProfile.name,
      bio: publicProfile.bio,
      joinedSince: publicProfile.joinedSince,
      classification: publicProfile.classification,
    });
    return buildRoundedQrSvg(qrUrl, fg, badgeText);
  }, [origin, publicProfile, theme]);

  if (!publicProfile) {
    return (
      <main className="flex-1 min-h-screen flex items-center justify-center p-5">
        <div className="liquid-glass-strong w-full max-w-[380px] rounded-[30px] p-8 flex flex-col items-center gap-4">
          <div className="daam-shimmer w-20 h-20 rounded-full" />
          <div className="daam-shimmer h-5 w-40 rounded-full" />
          <div className="daam-shimmer h-4 w-28 rounded-full" />
          <div className="daam-shimmer h-4 w-56 rounded-full" />
          <div className="daam-shimmer w-[196px] h-[196px] rounded-[24px] mt-2" />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 min-h-screen flex items-center justify-center p-5">
      <article className="liquid-glass-strong w-full max-w-[380px] rounded-[30px] p-8 text-center flex flex-col items-center">
        {/* Avatar / Initials */}
        <div
          style={{ backgroundColor: publicProfile.presetBg }}
          className="w-20 h-20 rounded-full text-white font-semibold text-[24px] flex items-center justify-center overflow-hidden shadow-md border-[3px] border-white mb-4"
        >
          {publicProfile.avatarDataUrl ? (
            <img
              src={publicProfile.avatarDataUrl}
              alt={publicProfile.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{publicProfile.presetInitials}</span>
          )}
        </div>

        {/* Display Name */}
        <h1 className="text-[22px] font-bold ink-primary tracking-[-0.025em] leading-tight">
          {publicProfile.name}
        </h1>

        {/* @username */}
        <p className="text-[13.5px] font-medium ink-secondary mt-1">{publicProfile.handle}</p>

        {/* Joined since <Month Year> */}
        <p className="text-[12px] ink-muted mt-1.5">Joined since {publicProfile.joinedSince}</p>

        {/* Bio */}
        {publicProfile.bio && (
          <p className="text-[13.5px] ink-secondary leading-relaxed mt-3 max-w-[300px]">
            {publicProfile.bio}
          </p>
        )}

        {/* Themed Rounded Vector QR Code */}
        <div className="w-[196px] h-[196px] rounded-[24px] liquid-glass p-3 mt-6 flex items-center justify-center">
          <div
            className="w-full h-full flex items-center justify-center"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        </div>
      </article>
    </main>
  );
}

