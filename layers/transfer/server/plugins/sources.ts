import { registerBuiltinExportSources } from '../services/builtin-sources'

/** Registers the export sources of the core tables at startup. */
export default defineNitroPlugin(() => registerBuiltinExportSources())
