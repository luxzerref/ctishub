export function PreviewChart() {
  const bars = [67, 92, 55, 78, 64, 108, 91, 120, 85, 70, 58, 77];

  return (
    <svg aria-label="Grafik visual preview tanpa data operasional" role="img" viewBox="0 0 880 242">
      <defs>
        <linearGradient id="ctis-bar-a" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#bc8aff" />
          <stop offset="1" stopColor="#6e50ba" />
        </linearGradient>
        <linearGradient id="ctis-bar-b" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#d3ff9d" />
          <stop offset="1" stopColor="#93d980" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((row) => {
        const y = 207 - row * 47.5;
        return <line key={row} opacity=".68" stroke="#36375a" x1="39" x2="858" y1={y} y2={y} />;
      })}
      {bars.map((bar, index) => {
        const x = 58 + index * 67;
        const completed = Math.round(bar * 0.68);
        return (
          <g key={x}>
            <rect fill="url(#ctis-bar-a)" height={bar} width="15" x={x} y={207 - bar} />
            <rect fill="url(#ctis-bar-b)" height={completed} width="15" x={x + 19} y={207 - completed} />
          </g>
        );
      })}
      <polyline
        fill="none"
        points="65,132 132,108 199,142 266,102 333,122 400,81 467,93 534,65 601,83 668,115 735,104 802,71"
        stroke="#79e8ef"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.3"
      />
      {[65, 132, 199, 266, 333, 400, 467, 534, 601, 668, 735, 802].map((x, index) => (
        <circle cx={x} cy={[132, 108, 142, 102, 122, 81, 93, 65, 83, 115, 104, 71][index]} fill="#79e8ef" key={x} r="3.8" stroke="#16203b" strokeWidth="1.2" />
      ))}
    </svg>
  );
}
