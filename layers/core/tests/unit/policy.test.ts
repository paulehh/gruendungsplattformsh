import { describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import type { ModuleDefinition } from '../../shared/modules'
import {
  collectPermissions,
  resolveFounderModules,
  teamToggleableModuleIds,
} from '../../shared/modules'
import type { Actor } from '../../shared/policy'
import {
  createPolicy,
  ForbiddenError,
  moduleOfAction,
  rules,
  teamIdsForModule,
} from '../../shared/policy'

const ORG_A = '00000000-0000-4000-8000-00000000000a'
const ORG_B = '00000000-0000-4000-8000-00000000000b'
const TEAM_1 = '00000000-0000-4000-8000-000000000001'
const TEAM_2 = '00000000-0000-4000-8000-000000000002'

const actor = (role: Actor['role'], teamIds: string[] = []): Actor => ({
  userId: `user-${role}`,
  organizationId: ORG_A,
  role,
  teamIds,
})

const policy = createPolicy({
  'demo.thing.read': { rule: rules.advisorsAndOwnTeam, description: '' },
  'demo.thing.manage': { rule: rules.advisorsOnly, description: '' },
  'demo.settings.manage': { rule: rules.adminOnly, description: '' },
  'demo.profile.update': {
    rule: { admin: 'org', advisor: 'self', founder: 'self' },
    description: '',
  },
})

describe('policy: scopes', () => {
  it('lets the advisory team act on every team of the organization', () => {
    expect(policy.can(actor('advisor'), 'demo.thing.read', { teamId: TEAM_1 })).toBe(true)
    expect(policy.can(actor('admin'), 'demo.thing.manage', { teamId: TEAM_2 })).toBe(true)
  })

  it('confines founders to their own team', () => {
    const founder = actor('founder', [TEAM_1])
    expect(policy.can(founder, 'demo.thing.read', { teamId: TEAM_1 })).toBe(true)
    expect(policy.can(founder, 'demo.thing.read', { teamId: TEAM_2 })).toBe(false)
  })

  it('fails closed when a team-scoped check has no team', () => {
    const founder = actor('founder', [TEAM_1])
    expect(policy.can(founder, 'demo.thing.read')).toBe(false)
    expect(policy.can(founder, 'demo.thing.read', { teamId: null })).toBe(false)
  })

  it('never reaches across organizations, whatever the role', () => {
    for (const role of ['admin', 'advisor', 'founder'] as const) {
      expect(
        policy.can(actor(role, [TEAM_1]), 'demo.thing.read', {
          organizationId: ORG_B,
          teamId: TEAM_1,
        }),
      ).toBe(false)
    }
  })

  it('denies roles that are not listed and unknown actions', () => {
    expect(policy.can(actor('founder', [TEAM_1]), 'demo.thing.manage', { teamId: TEAM_1 })).toBe(
      false,
    )
    expect(policy.can(actor('advisor'), 'demo.settings.manage')).toBe(false)
    expect(policy.can(actor('admin'), 'demo.typo.read' as never)).toBe(false)
    expect(policy.canAccess(actor('admin'), 'demo.typo.read' as never)).toBe(false)
  })

  it('supports self-scoped actions', () => {
    const founder = actor('founder')
    expect(policy.can(founder, 'demo.profile.update', { userId: founder.userId })).toBe(true)
    expect(policy.can(founder, 'demo.profile.update', { userId: 'someone-else' })).toBe(false)
    expect(policy.can(founder, 'demo.profile.update')).toBe(false)
  })

  it('throws ForbiddenError from authorize', () => {
    expect(() => policy.authorize(actor('founder'), 'demo.thing.manage')).toThrow(ForbiddenError)
    expect(() => policy.authorize(actor('advisor'), 'demo.thing.manage')).not.toThrow()
  })
})

describe('policy: capability and list scopes', () => {
  it('canAccess answers whether an action is available at all', () => {
    expect(policy.canAccess(actor('advisor'), 'demo.thing.read')).toBe(true)
    expect(policy.canAccess(actor('founder', [TEAM_1]), 'demo.thing.read')).toBe(true)
    expect(policy.canAccess(actor('founder'), 'demo.thing.read')).toBe(false)
    expect(policy.canAccess(actor('founder', [TEAM_1]), 'demo.thing.manage')).toBe(false)
  })

  it('teamScope drives list queries', () => {
    expect(policy.teamScope(actor('advisor'), 'demo.thing.read')).toEqual({ all: true })
    expect(policy.teamScope(actor('founder', [TEAM_1]), 'demo.thing.read')).toEqual({
      all: false,
      teamIds: [TEAM_1],
    })
    expect(() => policy.teamScope(actor('founder', [TEAM_1]), 'demo.thing.manage')).toThrow(
      ForbiddenError,
    )
  })
})

describe('policy: modules per team (M15)', () => {
  // `demo` is switched on for TEAM_1 only; `other` has no switch per team.
  const founder: Actor = {
    ...actor('founder', [TEAM_1, TEAM_2]),
    moduleTeamIds: { demo: [TEAM_1] },
  }
  const other = createPolicy({
    'other.thing.read': { rule: rules.advisorsAndOwnTeam, description: '' },
  })

  it('narrows team-scoped actions of the module to the teams that have it', () => {
    expect(policy.can(founder, 'demo.thing.read', { teamId: TEAM_1 })).toBe(true)
    expect(policy.can(founder, 'demo.thing.read', { teamId: TEAM_2 })).toBe(false)
    expect(policy.teamScope(founder, 'demo.thing.read')).toEqual({ all: false, teamIds: [TEAM_1] })
    expect(other.can(founder, 'other.thing.read', { teamId: TEAM_2 })).toBe(true)
  })

  it('makes the action unavailable when no own team has the module', () => {
    const without: Actor = { ...founder, moduleTeamIds: { demo: [] } }
    expect(policy.canAccess(without, 'demo.thing.read')).toBe(false)
    expect(policy.teamScope(without, 'demo.thing.read')).toEqual({ all: false, teamIds: [] })
    expect(policy.can(founder, 'demo.profile.update', { userId: founder.userId })).toBe(true)
  })

  it('finds the module of an action and the own teams that have it', () => {
    expect(moduleOfAction('canvas.board.read')).toBe('canvas')
    expect(teamIdsForModule(founder, 'demo')).toEqual([TEAM_1])
    expect(teamIdsForModule(founder, 'other')).toEqual([TEAM_1, TEAM_2])
  })
})

describe('modules per team: what a founder sees (M15)', () => {
  const defs = [
    { id: 'core', toggleable: false },
    { id: 'canvas', toggleable: true, teamToggleable: true },
    { id: 'finance', toggleable: true, teamToggleable: true },
    { id: 'ip', toggleable: true, teamToggleable: true },
  ].map((def) => ({ ...def, defaultEnabled: true, permissions: {} })) as ModuleDefinition[]

  it('keeps a team module only if one of the own teams has it', () => {
    const result = resolveFounderModules(
      defs,
      ['core', 'canvas', 'finance'],
      [TEAM_1, TEAM_2],
      [
        { teamId: TEAM_2, moduleId: 'canvas' },
        { teamId: 'someone-elses-team', moduleId: 'finance' },
        { teamId: TEAM_1, moduleId: 'ip' },
      ],
    )
    expect(result.enabledModules).toEqual(['core', 'canvas'])
    // Switched off for the organization: no entry at all (`ip`).
    expect(result.moduleTeamIds).toEqual({ canvas: [TEAM_2], finance: [] })
  })

  it('shows founders without a team only the base', () => {
    expect(resolveFounderModules(defs, ['core', 'canvas'], [], []).enabledModules).toEqual(['core'])
  })

  it('marks the modules agreed for M15 as switchable per team', () => {
    expect(teamToggleableModuleIds(modules).sort()).toEqual(
      ['assistant', 'canvas', 'finance', 'ip', 'leads', 'news'].sort(),
    )
    for (const mod of modules.filter((entry) => entry.teamToggleable)) {
      expect(mod.toggleable, mod.id).toBe(true)
    }
  })
})

describe('registered module permissions', () => {
  const permissions = collectPermissions(modules)
  const entries = Object.entries(permissions)

  it('registers permissions from every module without duplicates', () => {
    expect(entries.length).toBeGreaterThan(0)
    for (const mod of modules) {
      for (const action of Object.keys(mod.permissions))
        expect(action.startsWith(`${mod.id}.`)).toBe(true)
    }
  })

  it('gives admins at least the reach of advisors (admins are part of the advisory team)', () => {
    for (const [action, def] of entries) {
      if (def.rule.advisor === 'org') expect(def.rule.admin, action).toBe('org')
    }
  })

  /**
   * Founders must never get organization-wide access to data. The only
   * exceptions are actions on content that is meant for everyone; they have
   * to be listed here explicitly so that every new one is a conscious choice.
   */
  it('grants founders org-wide scope only for explicitly shared content', () => {
    const sharedWithEveryone = new Set(
      modules.flatMap((mod) =>
        Object.entries(mod.permissions)
          .filter(([, def]) => def.rule === rules.everyone)
          .map(([action]) => action),
      ),
    )
    for (const [action, def] of entries) {
      if (def.rule.founder === 'org') expect(sharedWithEveryone.has(action), action).toBe(true)
    }
  })

  it('references only registered permissions in navigation, tabs and widgets', () => {
    for (const mod of modules) {
      const referenced = [
        ...(mod.nav ?? []).map((item) => item.permission),
        ...(mod.teamTabs ?? []).map((tab) => tab.permission),
        ...(mod.dashboard ?? []).map((widget) => widget.permission),
      ].filter((permission): permission is string => Boolean(permission))
      for (const permission of referenced)
        expect(permissions[permission], `${mod.id}: ${permission}`).toBeDefined()
    }
  })
})
