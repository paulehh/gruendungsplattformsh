/**
 * Fills `{name}` placeholders (vue-i18n syntax) in texts that are used outside
 * the browser – e-mails, calendar feeds. The texts themselves live in the
 * layer's de.json like every other text; unknown placeholders stay as they are.
 */
export function fill(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  )
}
