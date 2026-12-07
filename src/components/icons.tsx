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

const line = (size: P['size'], className?: string) => ({ ...box(size), className, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

/** Sidebar: a window with its left column marked. */
export const SidebarIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M9.5 4v16" />
  </svg>
);

/** Player panel on the right. */
export const PanelRightIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M14.5 4v16" />
  </svg>
);

/** Shrink to the mini player (picture-in-picture). */
export const MiniIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M20 10V6.5A2.5 2.5 0 0 0 17.5 4h-11A2.5 2.5 0 0 0 4 6.5v9A2.5 2.5 0 0 0 6.5 18H9" />
    <rect x="12" y="12.5" width="9" height="7" rx="1.5" fill="currentColor" stroke="none" />
  </svg>
);

/** Full screen. */
export const MaximizeIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M14.5 4H20v5.5M9.5 20H4v-5.5M20 4l-6.5 6.5M4 20l6.5-6.5" />
  </svg>
);

/** Leave full screen. */
export const RestoreIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M13.5 5v5.5H19M10.5 19v-5.5H5M13.5 10.5 20 4M10.5 13.5 4 20" />
  </svg>
);

/** The queue. */
export const QueueIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </svg>
);

export const CloseIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

/** Drag handle: two columns of dots. */
export const GripIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor">
    {[6, 12, 18].map((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} />))}
  </svg>
);

/** More actions: three dots. */
export const MoreIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor">
    <circle cx={5} cy={12} r={1.9} />
    <circle cx={12} cy={12} r={1.9} />
    <circle cx={19} cy={12} r={1.9} />
  </svg>
);

export const CheckIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

/** Play next: a list with a new row slotting in at the top. */
export const PlayNextIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M4 5.5 9 9l-5 3.5z" fill="currentColor" />
    <path d="M13 9h7M4 16h16M4 20h16" />
  </svg>
);

/** Play later: a list with a row added at the bottom. */
export const PlayLaterIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M4 5h16M4 10h16M4 15h9M17 14v6M14 17h6" />
  </svg>
);
