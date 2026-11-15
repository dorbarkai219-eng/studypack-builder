/**
 * Wordmark lockup — a stack of three "pages" (the three artifacts) with a
 * bolt cutting through them. Replaces the bare ⚡ emoji so the brand mark
 * is consistent across platforms and inherits theme tokens.
 *
 * `size` drives the box; the glyph scales with it. Decorative by default —
 * pair it with visible text, or pass a `title` when it stands alone.
 */
export function LogoMark({
  size = 32,
  title,
  className = "",
}: {
  size?: number;
  title?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-grid flex-none place-items-center rounded-lg border-2 border-ink bg-navy shadow-[2px_2px_0_0_var(--color-ink)] ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 24 24"
        width={size * 0.62}
        height={size * 0.62}
        fill="none"
        role={title ? "img" : "presentation"}
        aria-hidden={title ? undefined : true}
        aria-label={title}
      >
        {title && <title>{title}</title>}
        {/* three stacked sheets */}
        <path
          d="M4 7.5 12 4l8 3.5-8 3.5-8-3.5Z"
          stroke="#fff"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M4 12l8 3.5 8-3.5"
          stroke="#fff"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.75"
        />
        <path
          d="M4 16.5 12 20l8-3.5"
          stroke="#fff"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.45"
        />
      </svg>
    </span>
  );
}

/** Mark + name, as used in the top nav. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={size} />
      <span className="text-lg font-black tracking-tight text-ink">
        סטאדיפאק
      </span>
    </span>
  );
}
