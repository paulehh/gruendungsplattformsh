import { removeTeamLink } from '../../../../services/links'

export default defineApiHandler({ access: 'core.team.manage' }, async ({ event, ctx, db }) => {
  await removeTeamLink(db, ctx, uuidParam(event, 'id'), uuidParam(event, 'linkId'))
  return { ok: true }
})
