import { linkCreateSchema } from '../../../../../shared/links'
import { addTeamLink } from '../../../../services/links'

export default defineApiHandler({ access: 'core.team.manage' }, async ({ event, ctx, db }) => {
  const input = await parseBody(event, linkCreateSchema)
  return addTeamLink(db, ctx, uuidParam(event, 'id'), input)
})
