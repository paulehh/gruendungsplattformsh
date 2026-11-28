import { checkPrimaryColor, isHexColor, mix, WHITE } from './color'

/** Platform default (KERN "darkblue-700"-like), used when an org sets nothing. */
export const DEFAULT_PRIMARY_COLOR = '#171a8f'

/**
 * Builds the CSS that maps an organization's primary color onto the KERN UX
 * design tokens. Served as a stylesheet (see /api/branding/theme.css) so the
 * Content Security Policy needs no inline styles.
 */
export function buildThemeCss(primaryColor: string | null | undefined): string {
  const color =
    primaryColor && isHexColor(primaryColor) && checkPrimaryColor(primaryColor).valid
      ? primaryColor.toLowerCase()
      : DEFAULT_PRIMARY_COLOR
  const { onColor } = checkPrimaryColor(color)
  return [
    // `html:root` outranks both KERN's theme selectors and our own `:root`
    // defaults, so the theme wins whatever order the stylesheets load in.
    'html:root {',
    `  --kern-color-action-default: ${color};`,
    `  --kern-color-action-on-default: ${onColor};`,
    `  --gp-color-brand: ${color};`,
    `  --gp-color-on-brand: ${onColor};`,
    `  --gp-color-brand-soft: ${mix(color, WHITE, 0.9)};`,
    `  --gp-color-brand-border: ${mix(color, WHITE, 0.6)};`,
    '}',
    '',
  ].join('\n')
}
