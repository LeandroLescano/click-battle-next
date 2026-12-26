const paths = {
  chart: "M3 3v18h18 M6 15l5-6 4 4 6-8",
  bolt: "M13 2 4 14h7l-1 8 10-13h-8z",
  closed: "M3 21h18M6 21V4h12v17M14 12h1",
  open: "M3 21h18M6 21V4h12v17M6 4l8-2v20l-8-1M10 12h1",
  game: "M7 6h10c3 0 4 6 5 11 0 3-3 3-6-1H8c-3 4-6 4-6 1C3 12 4 6 7 6ZM6 11h4M8 9v4M15 12h.1M18 10h.1",
  layers: "M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  cursor: "M4 3l6 18 3-7 7-3zM14 15l6 6",
  keyboard:
    "M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"
};

export type MetricSymbol = keyof typeof paths;

export function MetricIcon({
  icon,
  className
}: {
  icon: MetricSymbol;
  className: string;
}) {
  return (
    <svg
      className={className}
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[icon]} />
    </svg>
  );
}
