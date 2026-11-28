import { adminUrl } from './lib/db'
import { seedDatabase } from './lib/seed'

if (process.env.NODE_ENV === 'production' && process.env.SEED_CONFIRM !== 'yes') {
  throw new Error('Refusing to seed demo data in production. Set SEED_CONFIRM=yes to override.')
}

await seedDatabase({
  adminUrl: adminUrl(),
  force: process.argv.includes('--force'),
  log: (message) => console.log(`[seed] ${message}`),
})
console.log('[seed] done')
