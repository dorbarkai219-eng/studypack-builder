/**
 * The desk icon set — drawn for this product (pen-weight strokes, slightly
 * rounded joins) instead of emoji or a generic icon font. Each glyph is an
 * object from the study desk or an action a student takes on it.
 * Decorative by default (aria-hidden); pass `title` to make it meaningful.
 */
export type IconName =
  | "map"
  | "book"
  | "pencil"
  | "stopwatch"
  | "cards"
  | "formula"
  | "orbit"
  | "calendar"
  | "check"
  | "cross"
  | "arrow"
  | "spark"
  | "target"
  | "layers"
  | "redo"
  | "flag";

const PATHS: Record<IconName, string> = {
  // folded course map with a route
  map: "M3 6.5 8.5 4l7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20zM8.5 4v13.5M15.5 6.5V20",
  // open notebook
  book: "M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5M12 6.5c2-1.5 5-2 8.5-1.5v13c-3.5-.5-6.5 0-8.5 1.5M12 6.5v13",
  // pencil
  pencil: "M15.5 4.5 19.5 8.5 9 19l-5 1 1-5zM13.5 6.5l4 4",
  // stopwatch
  stopwatch: "M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 9.5v4l2.5 1.5M10 3h4M18.5 6.5 20 5",
  // stacked index cards
  cards: "M7 7.5h12v11H7zM4.5 5h12M4.5 5v11",
  // formula: sigma on a card
  formula: "M16.5 6h-9l5 6-5 6h9",
  // a small world with an orbit (the 3D knowledge universe)
  orbit: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM3.5 15c-1.2-2.4 2.8-5.6 8.5-7.4 5.7-1.8 10.3-1.4 11 .9.6 2-2.4 4.6-7 6.4",
  // desk calendar with a torn page
  calendar: "M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4M8 14h2.5M13.5 14H16M8 17h2.5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  // arrow pointing "forward" in reading order (flipped by CSS in RTL)
  arrow: "M19 12H5M11 6l-6 6 6 6",
  // a small spark — "new / insight"
  spark: "M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.6 2.6M15.4 15.4 18 18M18 6l-2.6 2.6M8.6 15.4 6 18",
  target: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  layers: "M12 4 3.5 8.5 12 13l8.5-4.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5",
  redo: "M19.5 9.5A8 8 0 1 0 20 14M19.5 4.5v5h-5",
  flag: "M5.5 21V4M5.5 4.5h11l-2.5 4 2.5 4h-11",
};

export function Icon({
  name,
  size = 18,
  className = "",
  title,
  strokeWidth = 1.8,
}: {
  name: IconName;
  size?: number;
  className?: string;
  title?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block flex-none ${name === "arrow" ? "ltr:-scale-x-100" : ""} ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d={PATHS[name]} />
    </svg>
  );
}
