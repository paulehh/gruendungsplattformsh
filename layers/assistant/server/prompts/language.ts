import type { Locale } from '#layers/core/shared/locale'

/**
 * Appended to every system prompt by `runAi` (M7). The prompts, the context
 * and the sources are German; the answer follows the language of the person
 * the call acts for. German needs no note.
 */
const NOTES: Record<Locale, string> = {
  de: '',
  en: '\n\nAnswer in British English, even though these instructions, the context and the sources are in German. Keep names, titles and quotations from the sources as they are. Address the person informally and directly.',
}

export function answerLanguageNote(locale: Locale): string {
  return NOTES[locale] ?? ''
}
