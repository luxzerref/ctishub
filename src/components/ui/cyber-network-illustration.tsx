/**
 * Decorative, theme-aware cyber topology. Inline vector only: no static
 * cityscape image, remote assets or operational network information.
 */
export function CyberNetworkIllustration() {
  return (
    <svg
      aria-hidden="true"
      className="cyber-network-svg"
      focusable="false"
      viewBox="0 0 260 160"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="ctis-network-link" x1="0%" x2="100%" y1="100%" y2="0%">
          <stop offset="0%" stopColor="var(--purple)" stopOpacity=".7" />
          <stop offset="100%" stopColor="var(--cyan)" stopOpacity=".85" />
        </linearGradient>
        <radialGradient id="ctis-network-halo">
          <stop offset="0%" stopColor="var(--menu-accent)" stopOpacity=".22" />
          <stop offset="100%" stopColor="var(--menu-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="130" cy="82" fill="url(#ctis-network-halo)" r="81" />
      <g fill="none" stroke="url(#ctis-network-link)" strokeOpacity=".72" strokeWidth="1.5">
        <path d="M130 80 64 34 30 78 71 128 130 80 189 37 229 78 193 131 130 80" />
        <path d="M64 34 129 18 189 37M30 78 22 115 71 128 127 147 193 131 234 118 229 78" />
        <path d="M71 128 64 34M189 37 193 131M130 80 129 18M130 80 127 147" />
      </g>
      <g fill="var(--panel)" stroke="var(--cyan)" strokeWidth="1.5">
        <circle cx="64" cy="34" r="6" />
        <circle cx="30" cy="78" r="5" />
        <circle cx="71" cy="128" r="6" />
        <circle cx="129" cy="18" r="5" />
        <circle cx="189" cy="37" r="6" />
        <circle cx="229" cy="78" r="5" />
        <circle cx="193" cy="131" r="6" />
        <circle cx="127" cy="147" r="5" />
        <circle cx="22" cy="115" r="3.5" />
        <circle cx="234" cy="118" r="3.5" />
      </g>
      <g fill="var(--panel2)" stroke="var(--menu-accent)" strokeWidth="2">
        <path d="m130 52 26 14v30l-26 15-26-15V66z" />
      </g>
      <g fill="none" stroke="var(--menu-accent)" strokeLinecap="round" strokeWidth="2">
        <path d="M130 63v26m-11-13h22" />
        <circle cx="130" cy="81" r="14" />
      </g>
      <g fill="var(--menu-accent)">
        <circle cx="64" cy="34" r="2" />
        <circle cx="189" cy="37" r="2" />
        <circle cx="71" cy="128" r="2" />
        <circle cx="193" cy="131" r="2" />
      </g>
    </svg>
  );
}
