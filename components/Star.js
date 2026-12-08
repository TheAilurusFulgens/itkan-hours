// The 8-point star from the ITKAN logo, drawn on a 100×100 grid: two overlapping
// squares. Its 8 tips are used as the hours dial on the /tap page.

export const STAR_PATH =
  "M50 2 L64.06 16.06 L83.94 16.06 L83.94 35.94 L98 50 L83.94 64.06 L83.94 83.94 L64.06 83.94 L50 98 L35.94 83.94 L16.06 83.94 L16.06 64.06 L2 50 L16.06 35.94 L16.06 16.06 L35.94 16.06 Z";

/** The 8 tips, clockwise from the top. Each is the triangle past the inner octagon. */
export const STAR_TIPS = [
  "M50 2 L64.06 16.06 L35.94 16.06 Z",
  "M83.94 16.06 L83.94 35.94 L64.06 16.06 Z",
  "M98 50 L83.94 64.06 L83.94 35.94 Z",
  "M83.94 83.94 L64.06 83.94 L83.94 64.06 Z",
  "M50 98 L35.94 83.94 L64.06 83.94 Z",
  "M16.06 83.94 L16.06 64.06 L35.94 83.94 Z",
  "M2 50 L16.06 35.94 L16.06 64.06 Z",
  "M16.06 16.06 L35.94 16.06 L16.06 35.94 Z",
];

/** Gold, silver and bronze for ranks 1 to 3. */
export const MEDAL = { 1: "var(--gold)", 2: "var(--silver)", 3: "var(--bronze)" };

/** A filled star with optional text in the middle (a rank, initials). */
export function StarBadge({ label, fill = "var(--periwinkle)", size = 48, fontSize = Math.round(size * 0.36), color, title }) {
  return (
    <span className="star" style={{ width: size, height: size }} title={title}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        <path d={STAR_PATH} fill={fill} />
      </svg>
      {label != null && <span style={{ fontSize, color }}>{label}</span>}
    </span>
  );
}

/** A large faint star outline for dark panels. */
export function StarWatermark({ size = 460, style }) {
  return (
    <svg className="star-watermark" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={style}>
      <path d={STAR_PATH} fill="none" stroke="var(--periwinkle)" strokeWidth="0.6" />
    </svg>
  );
}
