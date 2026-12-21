/** Small SVG icons for the glyphs Plex Mono draws off-centre (⌕ ▶ ❚❚). */
type P = { size?: number | string; className?: string };
const box = (size: number | string = '1em') => ({ width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true as const, focusable: false as const });

export const SearchIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5 21 21" />
  </svg>
);

const corners = (d: string, { size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
export const ScreenIcon = (p: P) => corners('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', p);
export const ScreenExitIcon = (p: P) => corners('M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5', p);

const draw = (children: React.ReactNode, { size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
export const NoteIcon = (p: P) => draw(<><path d="M9 18V6l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>, p);
/** A record: a mix. */
export const DiscIcon = (p: P) => draw(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.6" /><path d="M12 3.2a8.8 8.8 0 0 1 6.2 2.6" /></>, p);
/** Bars of different heights: the tracks in a mix. */
export const TracksIcon = (p: P) => draw(<path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 9v6" />, p);
export const PenIcon = (p: P) => draw(<><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="m14 7 3 3" /></>, p);
export const TicketIcon = (p: P) => draw(<path d="M4 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h16v-2a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V6H4v2ZM14 6v12" />, p);
export const LayoutIcon = (p: P) => draw(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10" /></>, p);
export const ChartIcon = (p: P) => draw(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />, p);
export const HomeIcon = (p: P) => draw(<path d="m3 11 9-7 9 7M5 10v10h14V10" />, p);

export const EditIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20h4.2L19.4 8.8a2.1 2.1 0 0 0 0-3L18.2 4.6a2.1 2.1 0 0 0-3 0L4 15.8V20Z" />
    <path d="m13.8 6 4.2 4.2" />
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

/** A filled crescent moon: switch to dark. */
export const MoonIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round">
    <path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z" />
  </svg>
);

/** A sun with short thick rays: switch to light. */
export const SunIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="currentColor" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
    <circle cx="12" cy="12" r="4.2" stroke="none" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" fill="none" />
  </svg>
);

/** A globe: language. */
export const GlobeIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3Z" />
  </svg>
);

/** An eye with a slash: listen blind. */
export const BlindIcon = ({ size, className }: P) => (
  <svg {...box(size)} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    <path d="m4 4 16 16" />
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
    {/* the small window sits bottom-left, where the mini player docks */}
    <path d="M4 10V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v9A2.5 2.5 0 0 1 17.5 18H15" />
    <rect x="3" y="12.5" width="9" height="7" rx="1.5" fill="currentColor" stroke="none" />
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

/** Share: a box with an arrow out of the top (Apple-style). */
export const ShareIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16" />
  </svg>
);

/** Speaker; level 0 shows it muted, -1 bare, 1 a single wave, 2 two. */
export const VolumeIcon = ({ size, className, level = 2 }: P & { level?: -1 | 0 | 1 | 2 }) => (
  <svg {...line(size, className)}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" strokeWidth={1.6} />
    {level === -1 ? null : level === 0 ? (
      <path d="m16 9.5 5 5m0-5-5 5" />
    ) : (
      <>
        <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />
        {level === 2 && <path d="M18.3 6.8a7.5 7.5 0 0 1 0 10.4" />}
      </>
    )}
  </svg>
);

/** Podcast: a mic with signal arcs. */
export const PodcastIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <circle cx="12" cy="10" r="2.2" />
    <path d="M12 14v7" />
    <path d="M7.5 14.5a6 6 0 1 1 9 0M4.8 17a9.5 9.5 0 1 1 14.4 0" />
  </svg>
);

/** Link: two chain loops. */
export const LinkIcon = ({ size, className }: P) => (
  <svg {...line(size, className)}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
