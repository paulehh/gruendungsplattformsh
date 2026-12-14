import { maintenanceSchema } from '../../../shared/schemas'
import { readMaintenance, setMaintenance } from '../../services/migration'

/** Switches maintenance mode (M14); background jobs pause while it is on. */
export default definePlatformHandler({}, async ({ event, actor }) => {
  const { enabled } = await parseBody(event, maintenanceSchema)
  await setMaintenance(useDb(), actor.id, enabled)
  if (enabled) await pauseJobs()
  else await resumeJobs()
  return readMaintenance(useDb())
})
