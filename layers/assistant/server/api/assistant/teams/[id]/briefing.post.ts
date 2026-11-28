import { useEnv } from '#layers/core/server/env'
import { createTeamBriefing } from '../../../../services/briefing'
import { sendAiStream } from '../../../../utils/ai-stream'

/**
 * Creates the briefing of a team as server-sent events (`delta`, then `done`
 * with the briefing or `error`). Closing the connection cancels it.
 */
export default defineContextHandler(
  { module: 'assistant', access: 'assistant.briefing.use' },
  ({ event, ctx }) => {
    const env = useEnv()
    assertRateLimit(`ai:${ctx.user.id}`, env.AI_RATE_LIMIT_MAX)
    const teamId = uuidParam(event, 'id')
    return sendAiStream(event, ctx, ({ signal, send }) =>
      createTeamBriefing(useDb(), ctx, env, teamId, {
        signal,
        onText: (text) => send('delta', { text }),
      }),
    )
  },
)
