import { closeRound } from '../../../../services/rounds'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.round.manage' },
  async ({ event, ctx, db }) => {
    await closeRound(db, ctx, uuidParam(event, 'id'))
    return { ok: true }
  },
)
