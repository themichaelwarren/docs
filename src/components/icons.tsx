/** Small SVG icons for the glyphs Plex Mono draws off-centre (⌕ ▶ ❚❚). */
type P = { size?: number | string; className?: string };
const box = (size: number | string = '1em') => ({ width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true as const, focusable: false as const });

export const SearchIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5 21 21" />
  </svg>
);

/** Triangle nudged right of centre so it looks centred in a circle. */
export const PlayIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor">
    <path d="M8 4.8v14.4a1 1 0 0 0 1.5.86l11.2-7.2a1 1 0 0 0 0-1.72L9.5 3.94A1 1 0 0 0 8 4.8Z" />
  </svg>
);

export const PauseIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor">
    <rect x="6" y="4.5" width="4" height="15" rx="1" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" />
  </svg>
);

/** Right-pointing chevron; rotate it to open. */
export const ChevronIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 5.5 15.5 12 9 18.5" />
  </svg>
);

export const PrevIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor">
    <rect x="4.5" y="5" width="2.6" height="14" rx="1" />
    <path d="M19.5 6.2v11.6a1 1 0 0 1-1.55.83L9.6 12.83a1 1 0 0 1 0-1.66l8.35-5.8a1 1 0 0 1 1.55.83Z" />
  </svg>
);

export const NextIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor">
    <rect x="16.9" y="5" width="2.6" height="14" rx="1" />
    <path d="M4.5 6.2v11.6a1 1 0 0 0 1.55.83l8.35-5.8a1 1 0 0 0 0-1.66l-8.35-5.8A1 1 0 0 0 4.5 6.2Z" />
  </svg>
);

/** Crossed arrows: shuffle. */
export const ShuffleIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 7h3.5c2 0 3.2.9 4.3 2.6l2.4 4.8c1.1 1.7 2.3 2.6 4.3 2.6H21" />
    <path d="M3 17h3.5c1.6 0 2.7-.6 3.6-1.7M13.9 8.7C14.8 7.6 15.9 7 17.5 7H21" />
    <path d="m18 4 3 3-3 3M18 14l3 3-3 3" />
  </svg>
);
