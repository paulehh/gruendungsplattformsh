import { registerTeamFileSource } from '#layers/core/server/services/team-deletion'
import { teamFileKeys } from '../services/rights'

/** Documents of a team's rights are removed from the storage when the team is deleted. */
export default defineNitroPlugin(() => registerTeamFileSource(teamFileKeys))
