/** Pure helpers for a team's pipeline (client and server). */

/** Stages a new pipeline starts with; names under `leads.stages.defaults.<key>`. */
export const DEFAULT_STAGE_KEYS = [
  'research',
  'contacted',
  'talking',
  'offer',
  'won',
  'lost',
] as const
