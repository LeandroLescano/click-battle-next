// Keep the label separate from the decorative outline so a protected room
// is also recognizable when its long name is truncated.
export function Lock({label}: {label: string}) {
  return (
    <svg
      className="mx-1 inline-block shrink-0 align-middle"
      width="1em"
      height="1em"
      viewBox="0 0 20 20"
      role="img"
      aria-label={label}
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        d="M5 8V6a5 5 0 0 1 10 0v2h2v10H3V8h2Zm2 0h6V6a3 3 0 0 0-6 0v2Zm2 3v4h2v-4H9Z"
      />
    </svg>
  );
}
