import { describe, expect, it } from 'vitest'
import { checkPrimaryColor, contrastRatio, isHexColor } from '../../shared/color'
import { buildThemeCss, DEFAULT_PRIMARY_COLOR } from '../../shared/theme'

describe('color contrast (WCAG)', () => {
  it('computes the known extremes', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5)
  })

  it('accepts dark brand colors and picks white text', () => {
    const check = checkPrimaryColor('#0b6b5c')
    expect(check.valid).toBe(true)
    expect(check.onColor).toBe('#ffffff')
  })

  it('rejects colors that are too light for text on white', () => {
    expect(checkPrimaryColor('#ffd400').valid).toBe(false)
    expect(checkPrimaryColor('#7fb2ff').valid).toBe(false)
  })

  it('validates hex syntax', () => {
    expect(isHexColor('#12aBef')).toBe(true)
    expect(isHexColor('#123')).toBe(false)
    expect(isHexColor('red; background: url(x)')).toBe(false)
  })
})

describe('theme css', () => {
  it('falls back to the default for missing, invalid or low-contrast colors', () => {
    for (const input of [null, undefined, 'nope', '#ffd400', '#fff; } body { display:none']) {
      expect(buildThemeCss(input)).toContain(
        `--kern-color-action-default: ${DEFAULT_PRIMARY_COLOR};`,
      )
    }
  })

  it('maps a valid color onto the KERN action tokens', () => {
    const css = buildThemeCss('#0B6B5C')
    expect(css).toContain('--kern-color-action-default: #0b6b5c;')
    expect(css).toContain('--kern-color-action-on-default: #ffffff;')
  })
})
