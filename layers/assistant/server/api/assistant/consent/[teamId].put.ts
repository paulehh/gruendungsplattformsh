import { consentUpdateSchema } from '../../../../shared/types'
import { updateTeamConsent } from '../../../services/settings'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.consent.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, consentUpdateSchema)
    const teamId = uuidParam(event, 'teamId')
    const consent = await updateTeamConsent(db, ctx, teamId, input)
    await writeAudit(db, ctx, {
      action: 'assistant.consent.updated',
      entityType: 'team',
      entityId: teamId,
      meta: consent,
    })
    return consent
  },
)
