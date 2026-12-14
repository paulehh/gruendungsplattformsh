import { readMaintenance } from '../../services/migration'

/** Maintenance mode with the time it was switched on (M14). */
export default definePlatformHandler({}, () => readMaintenance(useDb()))
