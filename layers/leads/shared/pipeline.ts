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

export interface StagePlan {
  update: Array<{ id: string; name: string; position: number }>
  create: Array<{ name: string; position: number }>
  remove: string[]
  /** Ids in the input that are not stages of this team. */
  unknown: string[]
}

/**
 * What to change so that the stored stages become `wanted` (in this order):
 * entries with a known id are renamed and moved, the others are created,
 * stored stages missing from `wanted` are removed.
 */
export function planStages(
  existing: ReadonlyArray<{ id: string }>,
  wanted: ReadonlyArray<{ id?: string; name: string }>,
): StagePlan {
  const known = new Set(existing.map((stage) => stage.id))
  const plan: StagePlan = { update: [], create: [], remove: [], unknown: [] }
  for (const [position, stage] of wanted.entries()) {
    if (!stage.id) plan.create.push({ name: stage.name, position })
    else if (known.has(stage.id)) plan.update.push({ id: stage.id, name: stage.name, position })
    else plan.unknown.push(stage.id)
  }
  const kept = new Set(plan.update.map((stage) => stage.id))
  plan.remove = existing.map((stage) => stage.id).filter((id) => !kept.has(id))
  return plan
}
