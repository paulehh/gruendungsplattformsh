import { and, asc, eq, inArray } from 'drizzle-orm'
import type { Queryable, Tx } from '#layers/core/server/db/client'
import type { RequestContext } from '#layers/core/server/services/context'
import { organizationLocale } from '#layers/core/server/services/organization-setup'
import { invalid, notFound } from '#layers/core/shared/errors'
import { DEFAULT_LOCALE, type Locale } from '#layers/core/shared/locale'
import type { DefaultDimension } from '../../shared/default-model'
import {
  DEFAULT_DIMENSIONS,
  DEFAULT_MODEL_DESCRIPTION,
  DEFAULT_MODEL_NAME,
} from '../../shared/default-model'
import {
  DEFAULT_DIMENSIONS_EN,
  DEFAULT_MODEL_DESCRIPTION_EN,
  DEFAULT_MODEL_NAME_EN,
} from '../../shared/default-model-en'
import type { ModelDto, ModelUpdateInput } from '../../shared/types'
import { readinessDimension, readinessLevel, readinessModel } from '../db/schema'

/** Active readiness model of an organization with dimensions and levels (3 queries). */
export async function getActiveModel(
  db: Queryable,
  organizationId: string,
): Promise<ModelDto | null> {
  const [model] = await db
    .select()
    .from(readinessModel)
    .where(
      and(eq(readinessModel.organizationId, organizationId), eq(readinessModel.isActive, true)),
    )
    .limit(1)
  if (!model) return null

  const dimensions = await db
    .select()
    .from(readinessDimension)
    .where(eq(readinessDimension.modelId, model.id))
    .orderBy(asc(readinessDimension.position))
  const levels = dimensions.length
    ? await db
        .select()
        .from(readinessLevel)
        .where(
          inArray(
            readinessLevel.dimensionId,
            dimensions.map((dimension) => dimension.id),
          ),
        )
        .orderBy(asc(readinessLevel.level))
    : []

  return {
    id: model.id,
    name: model.name,
    description: model.description,
    dimensions: dimensions.map((dimension) => ({
      id: dimension.id,
      key: dimension.key,
      name: dimension.name,
      shortName: dimension.shortName,
      description: dimension.description,
      position: dimension.position,
      levels: levels
        .filter((entry) => entry.dimensionId === dimension.id)
        .map((entry) => ({
          level: entry.level,
          title: entry.title,
          description: entry.description,
          criteria: entry.criteria,
        })),
    })),
  }
}

export async function requireActiveModel(db: Queryable, organizationId: string): Promise<ModelDto> {
  const model = await getActiveModel(db, organizationId)
  if (!model) throw notFound('readiness_model_missing')
  return model
}

/** The default model in each language; the structure is the same (unit test). */
export const DEFAULT_MODELS: Record<
  Locale,
  { name: string; description: string; dimensions: DefaultDimension[] }
> = {
  de: {
    name: DEFAULT_MODEL_NAME,
    description: DEFAULT_MODEL_DESCRIPTION,
    dimensions: DEFAULT_DIMENSIONS,
  },
  en: {
    name: DEFAULT_MODEL_NAME_EN,
    description: DEFAULT_MODEL_DESCRIPTION_EN,
    dimensions: DEFAULT_DIMENSIONS_EN,
  },
}

/**
 * Gives an organization its own copy of the default model (seed, new
 * organizations), in the default language of the organization (M16).
 */
export async function createDefaultModel(
  db: Queryable,
  organizationId: string,
  options: { name?: string; dimensions?: DefaultDimension[]; locale?: Locale } = {},
): Promise<string> {
  const defaults = DEFAULT_MODELS[options.locale ?? DEFAULT_LOCALE]
  const [model] = await db
    .insert(readinessModel)
    .values({
      organizationId,
      name: options.name ?? defaults.name,
      description: defaults.description,
    })
    .returning({ id: readinessModel.id })
  for (const [position, dimension] of (options.dimensions ?? defaults.dimensions).entries()) {
    const [created] = await db
      .insert(readinessDimension)
      .values({
        organizationId,
        modelId: model!.id,
        key: dimension.key,
        name: dimension.name,
        shortName: dimension.shortName,
        description: dimension.description,
        position,
      })
      .returning({ id: readinessDimension.id })
    await db.insert(readinessLevel).values(
      dimension.levels.map((entry, index) => ({
        organizationId,
        dimensionId: created!.id,
        level: index + 1,
        title: entry.title,
        description: entry.description,
        criteria: entry.criteria,
      })),
    )
  }
  return model!.id
}

/** Setup step of a new organization: the default model in its default language. */
export async function setupDefaultModel(db: Tx, organizationId: string): Promise<void> {
  await createDefaultModel(db, organizationId, {
    locale: await organizationLocale(db, organizationId),
  })
}

/**
 * Updates the texts of the active model. The structure (which dimensions
 * exist, nine levels each) stays as it is so that existing assessments remain
 * comparable; structural changes need a new model version (see BACKLOG).
 */
export async function updateModel(
  db: Tx,
  ctx: RequestContext,
  input: ModelUpdateInput,
): Promise<ModelDto> {
  ctx.authorize('readiness.model.manage')
  const current = await requireActiveModel(db, ctx.organization.id)
  const known = new Set(current.dimensions.map((dimension) => dimension.id))
  if (
    input.dimensions.length !== known.size ||
    input.dimensions.some((dimension) => !known.has(dimension.id))
  ) {
    throw invalid('readiness_model_structure')
  }

  await db
    .update(readinessModel)
    .set({ name: input.name, description: input.description })
    .where(eq(readinessModel.id, current.id))
  for (const dimension of input.dimensions) {
    await db
      .update(readinessDimension)
      .set({
        name: dimension.name,
        shortName: dimension.shortName,
        description: dimension.description,
      })
      .where(eq(readinessDimension.id, dimension.id))
    for (const entry of dimension.levels) {
      await db
        .update(readinessLevel)
        .set({ title: entry.title, description: entry.description, criteria: entry.criteria })
        .where(
          and(eq(readinessLevel.dimensionId, dimension.id), eq(readinessLevel.level, entry.level)),
        )
    }
  }
  return requireActiveModel(db, ctx.organization.id)
}
