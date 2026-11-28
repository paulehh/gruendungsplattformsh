import { registerBuiltinSources } from '../services/builtin-sources'

/** Registers the assistant's own context sources (tasks, CRM) at startup. */
export default defineNitroPlugin(() => registerBuiltinSources())
