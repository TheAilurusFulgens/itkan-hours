// The star from the ITKAN logo, on a 100×100 grid. It is the outline of two overlapping
// squares, drawn as a thick band and cut into four pieces that turn like a pinwheel: each
// piece runs clockwise into the next corner and stops short of the corner behind it. In
// the logo the top and right pieces are mint, the bottom and left periwinkle.
// Proportions are measured from public/itkan-logo.png.

const C = 50; // centre of the grid
const LOGO_BAND = 7.9; // band width; the logo's band is about 0.26 of the square's half-side

/**
 * The four pieces of a star with the given band width, clockwise from the top.
 * Each is { d, length, apexAt }: the path along the middle of the band, its length, and
 * how far along it the point's tip is.
 */
export function starPieces(band = LOGO_BAND) {
  const s = 49 / Math.SQRT2 - band / 2; // half the square's side, so the tips end 1 unit from the edge
  const t = s * Math.SQRT2; // centre to a tip
  const d = t - s; // where a tip's sides meet the square's sides
  const gap = band * 0.75;
  // The top piece, relative to the centre (y points down).
  const top = [[-s + band / 2 + gap, -s], [-d, -s], [0, -t], [d, -s], [s + band / 2, -s]];
  return [0, 1, 2, 3].map((quarter) => {
    let pts = top;
    for (let i = 0; i < quarter; i++) pts = pts.map(([x, y]) => [-y, x]); // turn 90° clockwise
    const lengths = pts.slice(1).map(([x, y], i) => Math.hypot(x - pts[i][0], y - pts[i][1]));
    return {
      d: pts.map(([x, y], i) => `${i ? "L" : "M"}${(C + x).toFixed(2)} ${(C + y).toFixed(2)}`).join(" "),
      length: lengths.reduce((a, b) => a + b, 0),
      apexAt: lengths[0] + lengths[1],
    };
  });
}

export const STAR_PIECES = starPieces();

/** The logo's colours for the four pieces, clockwise from the top. */
export const LOGO_TONES = ["var(--star-mint)", "var(--star-mint)", "var(--star-periwinkle)", "var(--star-periwinkle)"];

/** Gold, silver and bronze for ranks 1 to 3. */
export const MEDAL = { 1: "var(--gold)", 2: "var(--silver)", 3: "var(--bronze)" };

const pieceStyle = { fill: "none", strokeLinejoin: "miter", strokeLinecap: "butt" };

/**
 * The star outline. `tone` is one colour, or four (one per piece, clockwise from the top);
 * by default the logo's own colours. Children are drawn inside the same 100×100 grid.
 */
export function StarMark({ size = 48, tone = LOGO_TONES, band = LOGO_BAND, className, style, children }) {
  const tones = Array.isArray(tone) ? tone : [tone, tone, tone, tone];
  const pieces = band === LOGO_BAND ? STAR_PIECES : starPieces(band);
  return (
    <svg className={className} style={style} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {pieces.map((p, i) => <path key={i} d={p.d} stroke={tones[i]} strokeWidth={band} {...pieceStyle} />)}
      {children}
    </svg>
  );
}

/** The star with a short label inside (a rank, initials). */
export function StarBadge({ label, tone, size = 48, fontSize = Math.round(size * 0.3), color, title }) {
  return (
    <span className="star" style={{ width: size, height: size }} title={title}>
      {/* Small stars get a slightly heavier band so the colour still reads. */}
      <StarMark size={size} tone={tone} band={size < 64 ? 10 : LOGO_BAND} />
      {label != null && <span style={{ fontSize, color }}>{label}</span>}
    </span>
  );
}

/** A large faint star for dark panels. */
export function StarWatermark({ size = 460, style }) {
  return <StarMark className="star-watermark" size={size} tone="var(--periwinkle)" style={style} />;
}
