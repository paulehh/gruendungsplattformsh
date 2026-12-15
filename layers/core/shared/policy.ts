/**
 * Central, declarative policy layer.
 *
 * This is the ONE place where access decisions are made. UI, API handlers and
 * the AI assistant all go through `createPolicy()`; nothing else may decide
 * "who is allowed to do what". Pure functions, no framework imports.
 */

export const ROLES = ['admin', 'advisor', 'founder'] as const
export type Role = (typeof ROLES)[number]

/**
 * How far a role's permission for an action reaches.
 * - `org`:  every resource inside the actor's organization
 * - `team`: only resources that belong to one of the actor's teams
 * - `self`: only resources owned by the actor
 * - `none`: not allowed (default for roles that are not listed)
 */
export type Scope = 'org' | 'team' | 'self' | 'none'

export type Rule = Partial<Record<Role, Scope>>

export interface PermissionDef {
  /** Scope per role. Roles that are not listed have no access. */
  rule: Rule
  /** German description, used to generate docs/permissions.md. */
  description: string
}

export type PermissionMap = Record<string, PermissionDef>

/** The authenticated user in the context of exactly one organization. */
export interface Actor {
  userId: string
  organizationId: string
  role: Role
  teamIds: readonly string[]
  /**
   * Modules switched on per founding team (M15, ADR 0029): for each module id
   * listed here, team-scoped actions of that module reach only these teams
   * (a subset of `teamIds`). Modules without an entry apply to all `teamIds`.
   * Only founders carry it – the advisory team sees everything.
   */
  moduleTeamIds?: Readonly<Record<string, readonly string[]>>
}

/** Module of an action: action names are `<module>.<entity>.<verb>`. */
export function moduleOfAction(action: string): string {
  const dot = action.indexOf('.')
  return dot === -1 ? action : action.slice(0, dot)
}

/**
 * Own teams for which a module is available to the actor (M15): all of them
 * unless the module is switched on per team.
 */
export function teamIdsForModule(actor: Actor, moduleId: string): readonly string[] {
  return actor.moduleTeamIds?.[moduleId] ?? actor.teamIds
}

/** The thing an action is performed on. Omitted fields are "unknown". */
export interface ResourceRef {
  organizationId?: string
  teamId?: string | null
  userId?: string | null
}

export type TeamScope = { all: true } | { all: false; teamIds: readonly string[] }

export class ForbiddenError extends Error {
  readonly action: string
  constructor(action: string) {
    super(`Forbidden: ${action}`)
    this.name = 'ForbiddenError'
    this.action = action
  }
}

export interface Policy<A extends string = string> {
  /** Scope the actor's role has for this action (`none` for unknown actions). */
  scopeOf(actor: Actor, action: A): Scope
  /**
   * Capability check without a concrete resource: "is this action available
   * to the actor at all?" Use for navigation and for hiding UI – never as the
   * only check before touching data.
   */
  canAccess(actor: Actor, action: A): boolean
  /**
   * Decision for a concrete resource. Fails closed: `team`/`self` scoped
   * actions are denied when the resource does not say which team/user it
   * belongs to.
   */
  can(actor: Actor, action: A, resource?: ResourceRef): boolean
  /** Like `can`, but throws `ForbiddenError`. */
  authorize(actor: Actor, action: A, resource?: ResourceRef): void
  /**
   * For list queries: which teams may the actor see for this action?
   * Throws `ForbiddenError` if the action is not available at all.
   */
  teamScope(actor: Actor, action: A): TeamScope
  /** All registered permissions (for docs and admin UI). */
  list(): Array<{ action: A; def: PermissionDef }>
}

export function createPolicy<A extends string = string>(
  permissions: Record<A, PermissionDef>,
): Policy<A> {
  const defs = new Map<string, PermissionDef>(Object.entries(permissions))

  function scopeOf(actor: Actor, action: A): Scope {
    // Unknown actions are denied: a typo must never grant access.
    return defs.get(action)?.rule[actor.role] ?? 'none'
  }

  /** Teams a team-scoped action reaches: own teams, narrowed per module (M15). */
  function teamIdsOf(actor: Actor, action: A): readonly string[] {
    return teamIdsForModule(actor, moduleOfAction(action))
  }

  function canAccess(actor: Actor, action: A): boolean {
    const scope = scopeOf(actor, action)
    if (scope === 'none') return false
    if (scope === 'team') return teamIdsOf(actor, action).length > 0
    return true
  }

  function can(actor: Actor, action: A, resource: ResourceRef = {}): boolean {
    // Tenant boundary first: nothing reaches across organizations.
    if (resource.organizationId && resource.organizationId !== actor.organizationId) return false
    switch (scopeOf(actor, action)) {
      case 'org':
        return true
      case 'team':
        return (
          typeof resource.teamId === 'string' && teamIdsOf(actor, action).includes(resource.teamId)
        )
      case 'self':
        return typeof resource.userId === 'string' && resource.userId === actor.userId
      default:
        return false
    }
  }

  function authorize(actor: Actor, action: A, resource?: ResourceRef): void {
    if (!can(actor, action, resource)) throw new ForbiddenError(action)
  }

  function teamScope(actor: Actor, action: A): TeamScope {
    switch (scopeOf(actor, action)) {
      case 'org':
        return { all: true }
      case 'team':
        return { all: false, teamIds: teamIdsOf(actor, action) }
      default:
        throw new ForbiddenError(action)
    }
  }

  function list() {
    return [...defs.entries()].map(([action, def]) => ({ action: action as A, def }))
  }

  return { scopeOf, canAccess, can, authorize, teamScope, list }
}

/** Shorthand rules used by most modules. */
export const rules = {
  /** Advisory team (incl. admins) org-wide, founders for their own team. */
  advisorsAndOwnTeam: { admin: 'org', advisor: 'org', founder: 'team' },
  /** Advisory team only – founders never see this. */
  advisorsOnly: { admin: 'org', advisor: 'org' },
  /** Organization admins only. */
  adminOnly: { admin: 'org' },
  /** Everyone who is a member of the organization. */
  everyone: { admin: 'org', advisor: 'org', founder: 'org' },
  /** Founders for their own team only (e.g. submitting a self-assessment). */
  ownTeamOnly: { founder: 'team' },
} as const satisfies Record<string, Rule>
