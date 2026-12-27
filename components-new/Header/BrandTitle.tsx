// Shared with the public test: keep the home title's typography and shadow.
export const BrandTitle = ({compact = false}: {compact?: boolean}) => (
  <span
    className={`${compact ? "text-[clamp(1.25rem,6.7vw,1.875rem)]" : "text-3xl"} md:text-7xl drop-shadow-sm font-tiny5 [text-shadow:2px_0px_0px_var(--color-primary-400)] md:[text-shadow:5px_0px_0px_var(--color-primary-400)]`}
  >
    Click Battle!
  </span>
);
