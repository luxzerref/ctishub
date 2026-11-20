/**
 * Pure decorative circuit tree. No remote assets, real endpoints or sensitive
 * network topology. Stroke colors follow the current workspace theme.
 */
export function CyberNetworkIllustration() {
  return (
    <svg
      aria-hidden="true"
      className="cyber-network-svg"
      focusable="false"
      viewBox="0 0 260 290"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g fill="none" stroke="var(--circuit-ink)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.25">
        <path d="M127 294V252L95 219V178L70 153V107" />
        <path d="M95 204V172L47 125V83" />
        <path d="M70 145L91 124V98" />
        <path d="M127 252V222L150 200V146L180 115V59" />
        <path d="M150 189L128 167V121" />
        <path d="M180 115L205 93V57" />
        <path d="M150 163L162 149V104" />
        <path d="M127 269L112 253V207" />
        <path d="M47 125L26 107V80" />
        <path d="M180 99L167 87V45" />
      </g>
      <g fill="none" stroke="var(--circuit-blue)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.3">
        <path d="M153 294V249L190 212V167L219 138V94" />
        <path d="M190 205L211 183V151" />
        <path d="M153 258L125 230V188L105 168V121" />
        <path d="M125 192L147 170V115" />
        <path d="M105 168L85 147V120" />
        <path d="M219 138L241 115V75" />
        <path d="M147 142L174 115V72" />
        <path d="M190 181L170 158V133" />
        <path d="M153 274L177 251V230" />
      </g>
      <g fill="var(--circuit-surface)" stroke="var(--circuit-ink)" strokeWidth="3.2">
        <circle cx="70" cy="107" r="5" />
        <circle cx="47" cy="83" r="5" />
        <circle cx="91" cy="98" r="5" />
        <circle cx="180" cy="59" r="5" />
        <circle cx="205" cy="57" r="5" />
        <circle cx="162" cy="104" r="5" />
        <circle cx="128" cy="121" r="5" />
        <circle cx="26" cy="80" r="5" />
        <circle cx="167" cy="45" r="5" />
      </g>
      <g fill="var(--circuit-surface)" stroke="var(--circuit-blue)" strokeWidth="3.2">
        <circle cx="219" cy="94" r="5" />
        <circle cx="211" cy="151" r="5" />
        <circle cx="105" cy="121" r="5" />
        <circle cx="147" cy="115" r="5" />
        <circle cx="85" cy="120" r="5" />
        <circle cx="241" cy="75" r="5" />
        <circle cx="174" cy="72" r="5" />
        <circle cx="170" cy="133" r="5" />
      </g>
    </svg>
  );
}
