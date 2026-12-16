// Custom vector artwork. The optical window scales the middle of a chain.
export function Mark() {
  return (
    <svg width="32" height="32" viewBox="0 0 128 128" aria-hidden="true">
      <rect width="128" height="128" rx="33" fill="#ff642d" />
      <g
        fill="none"
        stroke="#181d1b"
        strokeWidth="12.5"
        strokeLinecap="round"
        transform="rotate(-45 64 64)"
      >
        <path d="M56 40H40a24 24 0 0 0 0 48h16M72 40h16a24 24 0 0 1 0 48H72" />
        <path d="M44 64h40" />
      </g>
    </svg>
  );
}

export function Lens() {
  return (
    <svg className="art" viewBox="0 0 360 128" fill="none" aria-hidden="true">
      <defs>
        <pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse">
          <path stroke="#bfc2b9" strokeWidth=".8" d="M0 14V0H14" />
        </pattern>
        <radialGradient id="fade">
          <stop offset=".35" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="vignette">
          <ellipse cx="180" cy="64" rx="178" ry="66" fill="url(#fade)" />
        </mask>
        <pattern
          id="hatch"
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V3" stroke="#343930" strokeWidth="1.25" />
        </pattern>
        <clipPath id="window">
          <circle cx="171" cy="55" r="38" />
        </clipPath>
        <g id="chain" strokeLinecap="round" strokeWidth="6.8">
          <path d="M-8 -13H-21a13 13 0 0 0 0 26h13M8 -13h13a13 13 0 0 1 0 26H8" />
          <path d="M-14 0h28" />
        </g>
      </defs>
      <g mask="url(#vignette)">
        <path d="M0 0H360V128H0z" fill="url(#grid)" />
        <path d="M0 55H360M171 0V128" stroke="#898d83" strokeDasharray="2 4" />
      </g>
      <g stroke="#73766d" strokeWidth="1.3">
        <path d="M59 55h10m-5-5v10M268 55h10m-5-5v10M112 12h8m-4-4v8M244 25h8m-4-4v8M109 107h8m-4-4v8" />
      </g>
      <g transform="rotate(-18 171 55)">
        <rect x="84" y="46" width="50" height="18" rx="9" stroke="#757a70" strokeWidth="1.6" />
        <rect x="208" y="46" width="50" height="18" rx="9" stroke="#757a70" strokeWidth="1.6" />
        <path d="M116 55h22m66 0h22" stroke="#757a70" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g stroke="#1b201d" strokeLinejoin="round">
        <circle cx="174" cy="59" r="44" fill="url(#hatch)" strokeWidth="1.6" />
        <g transform="translate(171 55) rotate(41)">
          <path d="M40 -5h16V5H40z" fill="#efefe9" strokeWidth="2.6" />
          <rect x="51" y="-8" width="45" height="17" rx="6" fill="#1b201d" strokeWidth="2" />
          <rect x="49" y="-9" width="44" height="15" rx="5" fill="#ff642d" strokeWidth="2.4" />
          <path d="M57 -8V4m3 -12V4" strokeWidth="1.5" />
          <path d="M65 -5h21" stroke="#ffd1a7" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <circle cx="171" cy="55" r="45" fill="#fffdf7" strokeWidth="2.8" />
        <circle cx="171" cy="55" r="39" fill="#fff2db" strokeWidth="1.9" />
      </g>
      <g clipPath="url(#window)">
        <path d="M126 10h90v90h-90z" fill="url(#grid)" opacity=".6" />
        <g transform="translate(171 55) rotate(-35) scale(.93)">
          <use href="#chain" y="2.4" stroke="#1b201d" />
          <use href="#chain" stroke="#ff5c22" />
        </g>
        <path d="M139 50q3-17 19-24M163 24l4-1" stroke="white" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path
        d="M103 35l-11-6m19-3-5-10m-8 30-10-1m140 30 10 5m-8-16 13-1"
        stroke="#ed521b"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <g fill="#e75420">
        <circle cx="84" cy="87" r="2" />
        <circle cx="265" cy="82" r="2" />
        <circle cx="206" cy="111" r="1.8" />
      </g>
    </svg>
  );
}
