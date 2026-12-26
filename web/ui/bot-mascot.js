// Share the same helmet and expression between the picker and the VS banner.
const designs = {
  easy: {
    colors: ["#edff82", "#87ee18", "#009c50", "#baff54"],
    crest: `<path d="M50 26Q48 16 44 13" fill="none"/>
      <path d="M47 18Q27 22 25 4Q46 1 47 18Z M47 18Q50 2 70 6Q65 23 47 18Z"/>
      <path stroke="#fffec5" stroke-width="2.4" d="M31 8l8 3m15 2 8-4"/>`,
    face: `<path d="M29 50q5-13 11 0m20 0q5-13 11 0" stroke-width="5" fill="none"/>
      <path d="M43 52h14q-7 16-14 0" stroke="none"/><path stroke="#ff8f9e" stroke-width="3" d="M29 56h5m32 0h5"/>`,
  },
  normal: {
    colors: ["#b2ffff", "#16caff", "#2350ed", "#4bffff"],
    crest: `<path d="M58 25 68 12" stroke-width="6"/>
      <circle cx="69" cy="11" r="8" fill="#ffc000"/><ellipse cx="67" cy="8" rx="4" ry="2.4" fill="#fff" stroke="none"/>`,
    face: `<path d="M34 42v8m32-8v8" stroke-width="7"/>
      <path d="M43 52q6 8 14 0" fill="none" stroke-width="4"/>`,
  },
  hard: {
    colors: ["#fffa83", "#ff9a06", "#de3602", "#ffdb38"],
    crest: `<path d="M48 22C38 18 26 5 19 4Q20 22 29 27L18 23L25 36L45 32M52 22C62 18 74 5 81 4Q80 22 71 27L82 23L75 36L55 32"/>
      <path stroke="#fffaae" stroke-width="2.5" d="M25 12l12 10m38-10L63 22"/>`,
    face: `<path d="M26 38l18 8q-12 14-18-8M74 38l-18 8q12 14 18-8" stroke-width="2"/>
      <path d="M46 56q4-4 8 0" fill="none" stroke-width="3"/>`,
  },
  expert: {
    colors: ["#ff96ac", "#fa1949", "#90002d", "#ff4964"],
    crest: `<path fill="#ffb600" d="M30 23 23 5 41 14 50 2 59 14 77 5 70 23Z"/>
      <path d="M50 8l6 8-6 6-6-6Z" stroke="#fff5a0" stroke-width="2"/>
      <path d="M21 31Q10 27 6 16Q2 36 14 44M79 31Q90 27 94 16Q98 36 86 44" fill="#ffb600"/>`,
    face: `<path d="M24 38l21 9q-17 12-21-9M76 38l-21 9q17 12 21-9" stroke-width="2"/>
      <path d="M40 53q10 2 20 0l-5 7H45Z" stroke="none" fill="#ffefbf"/>
      <path d="M31 43l8 4m30-4-8 4" stroke="white" stroke-width="2"/>`,
  },
};

const paws = `<g fill="#f5fdff" stroke-width="3">
  <path d="M8 77C9 57 36 58 37 75Q38 86 29 82Q25 87 19 83Q8 86 8 77ZM92 77C91 57 64 58 63 75Q62 86 71 82Q75 87 81 83Q92 86 92 77Z"/>
  <path d="M18 76l1 7m9-9 1 8m53-6-1 7m-9-9-1 8" stroke-width="2"/>
</g>`;

export function mascot(difficulty, banner = false) {
  const {
    colors: [light, main, shadow, led],
    crest,
    face,
  } = designs[difficulty];
  const key = (banner ? "vs-" : "tier-") + difficulty;
  return `<svg aria-hidden="true" class="mascot" viewBox="0 0 100 ${banner ? 87 : 78}" stroke="#071436" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="${key}" x2="0" y2="1">
        <stop stop-color="${light}"/><stop offset=".39" stop-color="${main}"/><stop offset=".85" stop-color="${shadow}"/><stop offset="1" stop-color="${main}"/>
      </linearGradient>
      <linearGradient id="${key}-glass" x2="0" y2="1">
        <stop stop-color="#395489"/><stop offset=".38" stop-color="#071432"/><stop offset="1" stop-color="#03081a"/>
      </linearGradient>
    </defs>
    <g fill="url(#${key})">
      <rect x="4" y="34" width="92" height="28" rx="12" fill="#fff"/>
      <rect x="5" y="40" width="90" height="17" rx="8" stroke-width="2"/>
      <path d="M12 48Q12 18 50 18T88 48Q88 74 50 74T12 48Z"/>
      <path d="M19 39Q25 21 53 23" stroke="#ffffff" stroke-width="4" fill="none"/>
      ${crest}
    </g>
    <path d="M19 48Q19 30 50 30T81 48Q81 66 50 66T19 48Z" fill="url(#${key}-glass)" stroke="#eafaff" stroke-width="3"/>
    <g stroke="${led}" fill="${led}">${face}</g>
    ${banner ? paws : ""}
  </svg>`;
}
