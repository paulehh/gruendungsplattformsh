import { useEnv } from '#layers/core/server/env'
import { getAiSettings } from '../../../services/settings'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.settings.manage' },
  ({ ctx, db }) => getAiSettings(db, ctx, useEnv()),
)
