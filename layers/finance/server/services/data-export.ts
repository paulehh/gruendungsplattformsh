import type { ExportSource } from '../../../transfer/server/services/sources'
import { asc, eq } from 'drizzle-orm'
import { team } from '../../../core/server/db/schema'
import { localized } from '../../../core/shared/locale'
import { todayKey } from '../../../core/shared/time'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { calculatePrice } from '../../shared/pricing'
import { financePlan, financePriceModel } from '../db/schema'
import { buildWorkbook } from './export'
import { getTeamFinance } from './plan'

/**
 * Finances in the subject access and the team package (ADR 0021). The team
 * package lists price models and lines and adds the full workbook of the
 * plan (all scenarios, monthly values) as a file. Texts in the language of
 * the caller (M7).
 */
const messages = localized({ de, en })

export const financeExportSource: ExportSource = {
  id: 'finance',
  moduleId: 'finance',
  subjectColumns: ['finance_price_model.created_by', 'finance_plan.updated_by'],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    const models = await db
      .select({ model: financePriceModel, teamName: team.name })
      .from(financePriceModel)
      .innerJoin(team, eq(team.id, financePriceModel.teamId))
      .where(eq(financePriceModel.createdBy, subject.userId))
      .orderBy(asc(financePriceModel.createdAt), asc(financePriceModel.id))
    const plans = await db
      .select({ updatedAt: financePlan.updatedAt, teamName: team.name })
      .from(financePlan)
      .innerJoin(team, eq(team.id, financePlan.teamId))
      .where(eq(financePlan.updatedBy, subject.userId))
      .orderBy(asc(team.name), asc(financePlan.id))
    const text = messages(ctx.locale).finance.dataExport
    const p = text.priceModels
    return {
      tables: [
        {
          id: 'finance.price_models',
          title: p.titleCreated,
          columns: [
            { key: 'team', label: p.team },
            { key: 'name', label: p.name },
            { key: 'createdAt', label: p.createdAt, type: 'datetime' },
          ],
          rows: models.map(({ model, teamName }) => ({
            team: teamName,
            name: model.name,
            createdAt: model.createdAt.toISOString(),
          })),
        },
        {
          id: 'finance.plan',
          title: text.plan.title,
          columns: [
            { key: 'team', label: text.plan.team },
            { key: 'updatedAt', label: text.plan.updatedAt, type: 'datetime' },
          ],
          rows: plans.map((row) => ({
            team: row.teamName,
            updatedAt: row.updatedAt.toISOString(),
          })),
        },
      ],
    }
  },
  async team(db, ctx, teamId) {
    if (!ctx.can('finance.plan.read', { teamId })) return { tables: [] }
    const data = await getTeamFinance(db, ctx, teamId)
    const f = messages(ctx.locale).finance
    const p = f.dataExport.priceModels
    const l = f.dataExport.lines
    const workbook = data.plan ? buildWorkbook(data, todayKey(), ctx.locale) : null
    return {
      tables: [
        {
          id: 'finance.price_models',
          title: p.title,
          columns: [
            { key: 'name', label: p.name },
            { key: 'unit', label: p.unit },
            { key: 'method', label: p.method },
            { key: 'netPrice', label: p.netPrice, type: 'money' },
            { key: 'assumptions', label: p.assumptions },
            { key: 'updatedAt', label: p.updatedAt, type: 'datetime' },
          ],
          rows: data.priceModels.map((model) => ({
            name: model.name,
            unit: model.unit,
            method: f.prices.methods[model.method],
            netPrice: calculatePrice(model).netPriceCents,
            assumptions: model.assumptions.join('; '),
            updatedAt: model.updatedAt,
          })),
        },
        {
          id: 'finance.lines',
          title: l.title,
          columns: [
            { key: 'kind', label: l.kind },
            { key: 'label', label: l.label },
            { key: 'note', label: l.note },
          ],
          rows: data.lines.map((line) => ({
            kind: f.kinds[line.kind],
            label: line.label,
            note: line.note,
          })),
        },
      ],
      attachments: workbook
        ? [{ path: `${f.dataExport.folder}/${workbook.fileName}`, data: workbook.body }]
        : [],
    }
  },
}
