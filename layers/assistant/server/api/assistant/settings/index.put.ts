import { useEnv } from '#layers/core/server/env'
import { settingsUpdateSchema } from '../../../../shared/types'
import { updateAiSettings } from '../../../services/settings'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.settings.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, settingsUpdateSchema)
    const settings = await updateAiSettings(db, ctx, useEnv(), input)
    await writeAudit(db, ctx, {
      action: 'assistant.settings.updated',
      entityType: 'ai_settings',
      meta: { providerId: settings.providerId },
    })
    return settings
  },
)
