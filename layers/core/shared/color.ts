/** Color helpers for per-organization theming (WCAG 2.2 contrast checks). */

export interface Rgb {
  r: number
  g: number
  b: number
}

const HEX = /^#([0-9a-f]{6})$/i

export function isHexColor(value: string): boolean {
  return HEX.test(value)
}

export function parseHex(value: string): Rgb {
  const match = HEX.exec(value)
  if (!match) throw new Error(`Invalid hex color: ${value}`)
  const int = Number.parseInt(match[1]!, 16)
  return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 }
}

export function toHex({ r, g, b }: Rgb): string {
  const part = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

/** Relative luminance as defined by WCAG. */
export function luminance({ r, g, b }: Rgb): number {
  const channel = (value: number) => {
    const s = value / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** Contrast ratio between two colors (1 … 21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(parseHex(a))
  const lb = luminance(parseHex(b))
  const [light, dark] = la > lb ? [la, lb] : [lb, la]
  return (light + 0.05) / (dark + 0.05)
}

/** Mixes `color` with `target` (0 = color, 1 = target). */
export function mix(color: string, target: string, amount: number): string {
  const a = parseHex(color)
  const b = parseHex(target)
  return toHex({
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount,
  })
}

export const WHITE = '#ffffff'
export const BLACK = '#000000'
/** Minimum contrast for normal text (WCAG 2.2 AA, SC 1.4.3). */
export const MIN_TEXT_CONTRAST = 4.5

export interface PrimaryColorCheck {
  valid: boolean
  /** Contrast of the color against the white page background. */
  contrastOnWhite: number
  /** Text color to use on top of the primary color. */
  onColor: string
  contrastOnColor: number
}

/**
 * A primary color is used for links and buttons on a white background, so it
 * needs AA contrast against white; the text on top of it is picked to have
 * the best possible contrast.
 */
export function checkPrimaryColor(color: string): PrimaryColorCheck {
  if (!isHexColor(color)) {
    return { valid: false, contrastOnWhite: 0, onColor: WHITE, contrastOnColor: 0 }
  }
  const contrastOnWhite = contrastRatio(color, WHITE)
  const onWhite = contrastRatio(WHITE, color)
  const onBlack = contrastRatio(BLACK, color)
  const onColor = onWhite >= onBlack ? WHITE : BLACK
  const contrastOnColor = Math.max(onWhite, onBlack)
  return {
    valid: contrastOnWhite >= MIN_TEXT_CONTRAST && contrastOnColor >= MIN_TEXT_CONTRAST,
    contrastOnWhite,
    onColor,
    contrastOnColor,
  }
}
