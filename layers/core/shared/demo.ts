import type { Role } from './policy'

/**
 * Demo accounts created by `pnpm db:seed`. Shown on the login page only when
 * DEMO_MODE=true – never enable that in production.
 */
export const DEMO_PASSWORD = 'gruenden-2026'

export interface DemoAccount {
  email: string
  name: string
  role: Role
  organization: string
  note?: string
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'admin@nordstadt.example',
    name: 'Katrin Albers',
    role: 'admin',
    organization: 'Gründungszentrum Nordstadt',
  },
  {
    email: 'beratung@nordstadt.example',
    name: 'Jonas Petersen',
    role: 'advisor',
    organization: 'Gründungszentrum Nordstadt',
  },
  {
    email: 'team@nordstadt.example',
    name: 'Lena Hoffmann',
    role: 'founder',
    organization: 'Gründungszentrum Nordstadt',
    note: 'Team SolarSense',
  },
  {
    email: 'team2@nordstadt.example',
    name: 'Sophie Brandt',
    role: 'founder',
    organization: 'Gründungszentrum Nordstadt',
    note: 'Team MediTrack',
  },
  {
    email: 'jana@verbund.example',
    name: 'Jana Krüger',
    role: 'founder',
    organization: 'Gründungszentrum Nordstadt',
    note: 'Team GreenLoop, auch in Südhafen',
  },
  {
    email: 'admin@suedhafen.example',
    name: 'Henrik Voss',
    role: 'admin',
    organization: 'Startup Service Südhafen',
  },
  {
    email: 'beratung@suedhafen.example',
    name: 'Dilara Kaya',
    role: 'advisor',
    organization: 'Startup Service Südhafen',
  },
  {
    email: 'team@suedhafen.example',
    name: 'Felix Winter',
    role: 'founder',
    organization: 'Startup Service Südhafen',
    note: 'Team HafenLogik',
  },
]
