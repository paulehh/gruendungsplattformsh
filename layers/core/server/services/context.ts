import { and, asc, eq, inArray } from 'drizzle-orm'
import type { Locale } from '../../shared/locale'
import { isLocale, resolveLocale } from '../../shared/locale'
import type { ModuleDefinition } from '../../shared/modules'
import {
  collectPermissions,
  resolveEnabledModules,
  resolveFounderModules,
} from '../../shared/modules'
import type { Actor, Policy, ResourceRef, Role, TeamScope } from '../../shared/policy'
import { createPolicy, teamIdsForModule } from '../../shared/policy'
import type { Database, TenantScope } from '../db/client'
import { withTenant, withUser } from '../db/client'
import {
  membership,
  organization,
  organizationModule,
  team,
  teamMember,
  teamModule,
  user as userTable,
} from '../db/schema'

/**
 * Everything a request (or the AI assistant acting for a user) needs to know
 * about "who is asking": identity, organization, role, teams and the policy
 * bound to that actor. Explicit imports only – usable outside Nitro.
 */
export interface RequestContext<A extends string = string> {
  user: { id: string; name: string; email: string }
  organization: { id: string; slug: string; name: string; defaultLocale: Locale }
  /**
   * Language of this person (M7): their own choice, otherwise the
   * organization's default. Texts outside the browser (e-mails, calendar,
   * exports) and the assistant's answers use it.
   */
  locale: Locale
  membershipId: string
  actor: Actor
  /** Every own team – for a module switched on per team see `teamsWithModule`. */
  teams: Array<{ id: string; name: string }>
  /** Modules this person sees; for founders narrowed by the teams' modules (M15). */
  enabledModules: readonly string[]
  /** Pass to `withTenant` to open a transaction for this actor. */
  scope: TenantScope
  canAccess(action: A): boolean
  can(action: A, resource?: ResourceRef): boolean
  authorize(action: A, resource?: ResourceRef): void
  teamScope(action: A): TeamScope
  isModuleEnabled(moduleId: string): boolean
  /** Own teams for which the module is available (M15): all unless switched per team. */
  teamsWithModule(moduleId: string): Array<{ id: string; name: string }>
}

export type ContextFailure = 'no_membership'

export interface ContextUser {
  id: string
  name: string
  email: string
}

let cachedPolicy: { modules: readonly ModuleDefinition[]; policy: Policy } | undefined

export function policyFor(modules: readonly ModuleDefinition[]): Policy {
  if (cachedPolicy?.modules !== modules) {
    cachedPolicy = { modules, policy: createPolicy(collectPermissions(modules)) }
  }
  return cachedPolicy.policy
}

export async function buildContext<A extends string = string>(
  db: Database,
  modules: readonly ModuleDefinition[],
  user: ContextUser,
  preferredOrganizationId?: string | null,
): Promise<RequestContext<A> | ContextFailure> {
  // Step 1: only the user is known. RLS lets a user read their own memberships.
  const { memberships, ownLocale } = await withUser(db, user.id, async (tx) => ({
    memberships: await tx
      .select({
        id: membership.id,
        organizationId: membership.organizationId,
        role: membership.role,
      })
      .from(membership)
      .where(and(eq(membership.userId, user.id), eq(membership.status, 'active')))
      .orderBy(asc(membership.createdAt)),
    ownLocale: (
      await tx.select({ locale: userTable.locale }).from(userTable).where(eq(userTable.id, user.id))
    )[0]?.locale,
  }))
  const active =
    memberships.find((m) => m.organizationId === preferredOrganizationId) ?? memberships[0]
  if (!active) return 'no_membership'

  // Step 2: bind to the organization and load what the policy needs.
  const scope: TenantScope = { organizationId: active.organizationId, userId: user.id }
  const loaded = await withTenant(db, scope, async (tx) => {
    const [org] = await tx
      .select({
        id: organization.id,
        slug: organization.slug,
        name: organization.name,
        defaultLocale: organization.defaultLocale,
      })
      .from(organization)
      .where(eq(organization.id, active.organizationId))
    const teams = await tx
      .select({ id: team.id, name: team.name })
      .from(teamMember)
      .innerJoin(team, eq(team.id, teamMember.teamId))
      .where(eq(teamMember.userId, user.id))
      .orderBy(asc(team.name))
    const flags = await tx
      .select({ moduleId: organizationModule.moduleId, enabled: organizationModule.enabled })
      .from(organizationModule)
    // Modules per team (M15) only narrow what founders see.
    const switchedOn =
      active.role === 'founder' && teams.length
        ? await tx
            .select({ teamId: teamModule.teamId, moduleId: teamModule.moduleId })
            .from(teamModule)
            .where(
              inArray(
                teamModule.teamId,
                teams.map((t) => t.id),
              ),
            )
        : []
    return { org, teams, flags, switchedOn }
  })
  if (!loaded.org) return 'no_membership'

  const role: Role = active.role
  const teamIds = loaded.teams.map((t) => t.id)
  const orgModules = resolveEnabledModules(modules, loaded.flags)
  const founder =
    role === 'founder'
      ? resolveFounderModules(modules, orgModules, teamIds, loaded.switchedOn)
      : null
  const actor: Actor = {
    userId: user.id,
    organizationId: active.organizationId,
    role,
    // Team membership only widens access for founders; advisors and admins
    // work org-wide anyway.
    teamIds,
    ...(founder ? { moduleTeamIds: founder.moduleTeamIds } : {}),
  }
  const policy = policyFor(modules) as Policy<A>
  const enabledModules = founder?.enabledModules ?? orgModules

  const defaultLocale = isLocale(loaded.org.defaultLocale) ? loaded.org.defaultLocale : 'de'

  return {
    user,
    organization: { ...loaded.org, defaultLocale },
    locale: resolveLocale(ownLocale, defaultLocale),
    membershipId: active.id,
    actor,
    teams: loaded.teams,
    enabledModules,
    scope,
    canAccess: (action) => policy.canAccess(actor, action),
    can: (action, resource) => policy.can(actor, action, resource),
    authorize: (action, resource) => policy.authorize(actor, action, resource),
    teamScope: (action) => policy.teamScope(actor, action),
    isModuleEnabled: (moduleId) => enabledModules.includes(moduleId),
    teamsWithModule: (moduleId) => {
      const ids = teamIdsForModule(actor, moduleId)
      return loaded.teams.filter((t) => ids.includes(t.id))
    },
  }
}

/**
 * Context of a person in ONE organization, for background jobs that act on
 * someone's behalf (ADR 0012: jobs carry ids only). `null` when the person no
 * longer exists or has no active membership in that organization.
 */
export async function buildContextForUser<A extends string = string>(
  db: Database,
  modules: readonly ModuleDefinition[],
  userId: string,
  organizationId: string,
): Promise<RequestContext<A> | null> {
  const [found] = await db
    .select({ id: userTable.id, name: userTable.name, email: userTable.email })
    .from(userTable)
    .where(eq(userTable.id, userId))
  if (!found) return null
  const ctx = await buildContext<A>(db, modules, found, organizationId)
  // An inactive membership falls back to another organization – not this one.
  if (ctx === 'no_membership' || ctx.organization.id !== organizationId) return null
  return ctx
}
