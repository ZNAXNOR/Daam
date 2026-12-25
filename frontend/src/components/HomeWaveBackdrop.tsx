/**
 * Home-only monochrome Liquid Glass wave backdrop.
 * Renders four subtle sweeping silk ribbons with hairline specular highlights
 * adapted to both Light and Dark themes via CSS classes in `globals.css`.
 */
export function HomeWaveBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
    >
      <svg
        className="w-[108%] h-full -ml-[4%] block"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g className="daam-wave-layer daam-wave-drift-a">
          <path
            className="daam-wave-fill-4"
            d="M-80 510 C 220 430, 520 620, 840 520 C 1120 430, 1320 480, 1520 420 L1520 920 L-80 920 Z"
          />
          <path
            className="daam-wave-edge-4"
            fill="none"
            strokeWidth="1.2"
            d="M-80 510 C 220 430, 520 620, 840 520 C 1120 430, 1320 480, 1520 420"
          />
        </g>

        <g className="daam-wave-layer daam-wave-drift-b">
          <path
            className="daam-wave-fill-2"
            d="M-80 610 C 260 520, 560 700, 910 590 C 1180 505, 1340 570, 1520 510 L1520 920 L-80 920 Z"
          />
          <path
            className="daam-wave-edge-2"
            fill="none"
            strokeWidth="1.2"
            d="M-80 610 C 260 520, 560 700, 910 590 C 1180 505, 1340 570, 1520 510"
          />
        </g>

        <g className="daam-wave-layer daam-wave-drift-a">
          <path
            className="daam-wave-fill-1"
            d="M-80 700 C 240 625, 580 770, 940 660 C 1200 580, 1360 645, 1520 600 L1520 920 L-80 920 Z"
          />
          <path
            className="daam-wave-edge-1"
            fill="none"
            strokeWidth="1.2"
            d="M-80 700 C 240 625, 580 770, 940 660 C 1200 580, 1360 645, 1520 600"
          />
        </g>

        <g className="daam-wave-layer daam-wave-drift-b">
          <path
            className="daam-wave-fill-3"
            d="M-80 790 C 310 730, 620 835, 980 755 C 1220 702, 1380 745, 1520 710 L1520 920 L-80 920 Z"
          />
          <path
            className="daam-wave-edge-3"
            fill="none"
            strokeWidth="1.2"
            d="M-80 790 C 310 730, 620 835, 980 755 C 1220 702, 1380 745, 1520 710"
          />
        </g>
      </svg>
    </div>
  );
}
