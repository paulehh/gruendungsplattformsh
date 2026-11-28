import { adminUrl, appUrl } from './lib/db'
import { migrateDatabase } from './lib/migrate'

await migrateDatabase({
  adminUrl: adminUrl(),
  appUrl: appUrl(),
  log: (m) => console.log(`[db] ${m}`),
})
console.log('[db] ready')
