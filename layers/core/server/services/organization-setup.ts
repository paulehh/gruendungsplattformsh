import { eq } from 'drizzle-orm'
import type { Locale } from '../../shared/locale'
import { resolveLocale } from '../../shared/locale'
import type { Tx } from '../db/client'
import { organization, organizationBranding, teamPhase } from '../db/schema'

/**
 * Starting data of a new organization (I8, extension point after ADR 0013):
 * the platform creates the organization, every module that needs data to work
 * with registers a step (default readiness model, team phases). Steps run in
 * registration order inside the tenant transaction of the new organization –
 * if one fails, the organization is not created at all.
 */
export type OrganizationSetupStep = (db: Tx, organizationId: string) => Promise<void>

const steps = new Map<string, OrganizationSetupStep>()

/** Registers a step once under a stable name (`<module>.<what>`). */
export function registerOrganizationSetup(name: string, step: OrganizationSetupStep): void {
  steps.set(name, step)
}

/** For tests. */
export function clearOrganizationSetup(): void {
  steps.clear()
}

/** Runs every registered step; returns their names for the protocol. */
export async function runOrganizationSetup(db: Tx, organizationId: string): Promise<string[]> {
  for (const step of steps.values()) await step(db, organizationId)
  return [...steps.keys()]
}

/**
 * Phases a founding team runs through; admins rename and reorder them later.
 * In the organization's default language (M7) – afterwards they are its content.
 */
export const DEFAULT_TEAM_PHASES: Record<Locale, string[]> = {
  de: [
    'Erstkontakt',
    'Ideenschärfung',
    'Konzept & Validierung',
    'Gründungsvorbereitung',
    'Gegründet',
    'Alumni',
  ],
  en: [
    'First contact',
    'Shaping the idea',
    'Concept & validation',
    'Preparing to launch',
    'Launched',
    'Alumni',
  ],
}

/** Default language of the organization being set up (M7). */
export async function organizationLocale(db: Tx, organizationId: string): Promise<Locale> {
  const [row] = await db
    .select({ locale: organization.defaultLocale })
    .from(organization)
    .where(eq(organization.id, organizationId))
  return resolveLocale(row?.locale)
}

/** The core's own step: empty branding and the default team phases. */
export async function setupCoreDefaults(db: Tx, organizationId: string): Promise<void> {
  await db.insert(organizationBranding).values({ organizationId })
  const phases = DEFAULT_TEAM_PHASES[await organizationLocale(db, organizationId)]
  await db
    .insert(teamPhase)
    .values(phases.map((name, position) => ({ organizationId, name, position })))
}
