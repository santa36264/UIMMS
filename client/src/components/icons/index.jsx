/**
 * Tiny, dependency-free SVG icon set for shared UI components.
 *
 * Icons are decorative by default (`aria-hidden`), so callers must provide an
 * accessible name on the surrounding control when the icon is the only label.
 * No emoji are used anywhere in the system.
 */
function Svg({ children, className = 'h-4 w-4', title, ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : 'true'}
      focusable="false"
      role={title ? 'img' : undefined}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export const XIcon = (props) => (
  <Svg {...props}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
);

export const CheckIcon = (props) => (
  <Svg {...props}>
    <path d="m5 13 4 4L19 7" />
  </Svg>
);

export const ChevronLeftIcon = (props) => (
  <Svg {...props}>
    <path d="m15 18-6-6 6-6" />
  </Svg>
);

export const ChevronRightIcon = (props) => (
  <Svg {...props}>
    <path d="m9 18 6-6-6-6" />
  </Svg>
);

export const ChevronDownIcon = (props) => (
  <Svg {...props}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);

export const SearchIcon = (props) => (
  <Svg {...props}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);

export const AlertCircleIcon = (props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v4.5M12 16h.01" />
  </Svg>
);

export const InfoIcon = (props) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </Svg>
);

export const UploadCloudIcon = (props) => (
  <Svg {...props}>
    <path d="M7 16.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.6 1.46A3.75 3.75 0 0 1 17.5 16.5" />
    <path d="M12 20V11m0 0-3 3m3-3 3 3" />
  </Svg>
);

export const SortIcon = (props) => (
  <Svg {...props}>
    <path d="m8 9 4-4 4 4M16 15l-4 4-4-4" />
  </Svg>
);

export const InboxIcon = (props) => (
  <Svg {...props}>
    <path d="M4 13h4l1.5 2.5h5L16 13h4" />
    <path d="M5.5 5.5h13l1.5 7.5v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4l1.5-7.5Z" />
  </Svg>
);

export default Svg;
