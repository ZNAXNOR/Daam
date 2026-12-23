/**
 * Shared hidden SVG sprite defs providing vector fallback artwork for every catalogue SKU.
 */
export function SvgArtworkDefs() {
  return (
    <svg width="0" height="0" className="hidden" aria-hidden="true">
      <defs>
        <linearGradient id="wallGraphite" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2c3545" />
          <stop offset="50%" stopColor="#56596a" />
          <stop offset="100%" stopColor="#c49480" />
        </linearGradient>
        <linearGradient id="wallBlue" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8ec5fc" />
          <stop offset="100%" stopColor="#c9b6fb" />
        </linearGradient>
        <linearGradient id="wallMint" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#84fab0" />
          <stop offset="100%" stopColor="#8fd3f4" />
        </linearGradient>
        <linearGradient id="wallWhite" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#cfd9df" />
          <stop offset="100%" stopColor="#f5f7fa" />
        </linearGradient>

        <g id="phone-graphite">
          <rect x="18" y="8" width="44" height="86" rx="7" fill="#3a383b" stroke="#68666a" strokeWidth="1.2" />
          <circle cx="27" cy="18" r="3.8" fill="#18181b" stroke="#8c8a8e" strokeWidth="1.1" />
          <circle cx="27" cy="28" r="3.8" fill="#18181b" stroke="#8c8a8e" strokeWidth="1.1" />
          <circle cx="27" cy="38" r="3.8" fill="#18181b" stroke="#8c8a8e" strokeWidth="1.1" />
          <rect x="44" y="8" width="44" height="86" rx="7" fill="#141519" stroke="#52525b" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="5.5" fill="url(#wallGraphite)" />
        </g>
        <g id="phone-blue">
          <rect x="18" y="8" width="44" height="86" rx="7" fill="#d4e3f3" stroke="#9ab5d1" strokeWidth="1.2" />
          <circle cx="27" cy="18" r="3.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <circle cx="27" cy="28" r="3.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <circle cx="27" cy="38" r="3.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <rect x="44" y="8" width="44" height="86" rx="7" fill="#1e293b" stroke="#64748b" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="5.5" fill="url(#wallBlue)" />
        </g>
        <g id="phone-mint">
          <rect x="18" y="8" width="44" height="86" rx="7" fill="#CBE7DF" stroke="#8fbdb0" strokeWidth="1.2" />
          <circle cx="27" cy="18" r="3.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <circle cx="27" cy="28" r="3.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <circle cx="27" cy="38" r="3.8" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
          <rect x="44" y="8" width="44" height="86" rx="7" fill="#1e293b" stroke="#64748b" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="5.5" fill="url(#wallMint)" />
        </g>
        <g id="phone-white">
          <rect x="18" y="8" width="44" height="86" rx="7" fill="#f3f4f6" stroke="#c7cbd1" strokeWidth="1.2" />
          <circle cx="27" cy="18" r="3.8" fill="#1f2937" stroke="#9ca3af" strokeWidth="1.1" />
          <circle cx="27" cy="28" r="3.8" fill="#1f2937" stroke="#9ca3af" strokeWidth="1.1" />
          <circle cx="27" cy="38" r="3.8" fill="#1f2937" stroke="#9ca3af" strokeWidth="1.1" />
          <rect x="44" y="8" width="44" height="86" rx="7" fill="#1f2937" stroke="#6b7280" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="5.5" fill="url(#wallWhite)" />
        </g>
        <g id="buds-fe">
          <ellipse cx="34" cy="58" rx="16" ry="13" fill="#27272a" stroke="#52525b" strokeWidth="1.5" />
          <circle cx="34" cy="58" r="7" fill="#18181b" />
          <ellipse cx="66" cy="46" rx="22" ry="16" fill="#3f3f46" stroke="#52525b" strokeWidth="1.5" />
          <ellipse cx="66" cy="58" rx="22" ry="14" fill="#18181b" stroke="#3f3f46" strokeWidth="1.5" />
          <circle cx="58" cy="55" r="6" fill="#27272a" />
          <circle cx="74" cy="55" r="6" fill="#27272a" />
          <circle cx="66" cy="68" r="2" fill="#22c55e" />
        </g>
        <g id="phone-iphone16">
          <rect x="18" y="8" width="44" height="86" rx="9" fill="#abb8f0" stroke="#7c8ee0" strokeWidth="1.2" />
          <circle cx="29.5" cy="19.5" r="4.5" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1.1" />
          <circle cx="29.5" cy="30.5" r="4.5" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1.1" />
          <rect x="44" y="8" width="44" height="86" rx="9" fill="#141624" stroke="#475569" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="7.5" fill="url(#wallBlue)" />
        </g>
        <g id="phone-oneplus12">
          <rect x="18" y="8" width="44" height="86" rx="7" fill="#a7d7c5" stroke="#68ab95" strokeWidth="1.2" />
          <circle cx="38" cy="29" r="13" fill="#18221f" stroke="#85bca9" strokeWidth="1.4" />
          <rect x="44" y="8" width="44" height="86" rx="7" fill="#111c18" stroke="#4b6b60" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="5.5" fill="url(#wallMint)" />
        </g>
        <g id="phone-xiaomi14">
          <rect x="18" y="8" width="44" height="86" rx="8" fill="#bed9d0" stroke="#7fa99b" strokeWidth="1.2" />
          <rect x="22" y="12" width="22" height="22" rx="5" fill="#18201e" stroke="#8ab0a4" strokeWidth="1.1" />
          <rect x="44" y="8" width="44" height="86" rx="8" fill="#141c1a" stroke="#526660" strokeWidth="1.1" />
          <rect x="46" y="10" width="40" height="82" rx="6" fill="url(#wallMint)" />
        </g>
        <g id="grain-bag">
          <path d="M34 16h37l6 13-4 56H29l-4-56z" fill="#d8c29a" stroke="#9b8052" strokeWidth="2" />
          <path d="M34 16l5-7h27l5 7" fill="#b99a67" stroke="#9b8052" strokeWidth="2" />
          <path d="M29 39h45" stroke="#9b8052" strokeWidth="2" />
          <path d="M39 52c6-8 17-8 27 0M40 60c8-6 16-6 25 0" fill="none" stroke="#876d43" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g id="rice-bag">
          <path d="M34 16h37l6 13-4 56H29l-4-56z" fill="#ece5d2" stroke="#a89c80" strokeWidth="2" />
          <path d="M34 16l5-7h27l5 7" fill="#d7cdb6" stroke="#a89c80" strokeWidth="2" />
          <path d="M29 39h45" stroke="#a89c80" strokeWidth="2" />
          <path d="M43 52q9-9 18 0M43 60q9-9 18 0" fill="none" stroke="#8d856f" strokeWidth="2" />
        </g>
        <g id="sanitizer-bottle">
          <rect x="37" y="26" width="31" height="62" rx="7" fill="#d8ecf3" stroke="#7896a2" strokeWidth="2" />
          <rect x="45" y="14" width="15" height="14" rx="3" fill="#e8f2f6" stroke="#7896a2" strokeWidth="2" />
          <rect x="48" y="8" width="20" height="6" rx="2" fill="#7896a2" />
          <rect x="40" y="47" width="25" height="22" rx="3" fill="#fff" opacity=".9" />
        </g>
        <g id="thermometer-icon">
          <rect x="46" y="13" width="13" height="60" rx="6.5" fill="#eef3f5" stroke="#889ba3" strokeWidth="2" />
          <circle cx="52.5" cy="77" r="13" fill="#e25d5d" stroke="#b64a4a" strokeWidth="2" />
          <rect x="50" y="34" width="5" height="38" rx="2.5" fill="#e25d5d" />
        </g>
        <g id="lab-test-icon">
          <path d="M44 10h17v7l-3 5v41a12 12 0 01-12 12h-2a12 12 0 01-12-12V22l-3-5v-7h15" fill="#eaf2f6" stroke="#7193a2" strokeWidth="2" />
          <path d="M35 49h25v14a10 10 0 01-10 10h-5a10 10 0 01-10-10z" fill="#b6dbe6" />
        </g>
      </defs>
    </svg>
  );
}

