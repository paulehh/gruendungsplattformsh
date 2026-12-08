import { describe, expect, it } from 'vitest'
import type { RequestContext } from '#layers/core/server/services/context'
import type { Role } from '#layers/core/shared/policy'
import { isRecipient } from '../../server/services/conversation-shares'
import type { ContextItem } from '../../shared/data-policy'
import {
  ADVISORY_ONLY,
  commonAudiences,
  EVERYONE,
  legacyAudiences,
  visibleToAll,
} from '../../shared/data-policy'

const item = (visibleTo?: ContextItem['visibleTo']): ContextItem => ({
  dataClass: 'team_internal',
  ref: { type: 'test', id: '1' },
  title: 'Angabe',
  text: 'Text',
  visibleTo,
})

describe('who may see what an answer used (H18)', () => {
  it('needs every audience to see an item', () => {
    expect(visibleToAll(item(EVERYONE), ['team', 'advisory'])).toBe(true)
    expect(visibleToAll(item(ADVISORY_ONLY), ['advisory'])).toBe(true)
    expect(visibleToAll(item(ADVISORY_ONLY), ['team'])).toBe(false)
    expect(visibleToAll(item(ADVISORY_ONLY), ['team', 'advisory'])).toBe(false)
  })

  it('treats an item without a declaration as visible to nobody else (fail closed)', () => {
    expect(visibleToAll(item(), ['advisory'])).toBe(false)
    expect(commonAudiences([item(EVERYONE), item()])).toEqual([])
  })

  it('intersects the audiences of all items – both for an answer without context', () => {
    expect(commonAudiences([])).toEqual(['team', 'advisory'])
    expect(commonAudiences([item(EVERYONE), item(EVERYONE)])).toEqual(['team', 'advisory'])
    expect(commonAudiences([item(EVERYONE), item(ADVISORY_ONLY)])).toEqual(['advisory'])
    expect(commonAudiences([item(['team']), item(ADVISORY_ONLY)])).toEqual([])
  })

  it('assumes answers from before H18 were seen by the owner side only', () => {
    expect(legacyAudiences('founder')).toEqual(['team', 'advisory'])
    expect(legacyAudiences('advisor')).toEqual(['advisory'])
    expect(legacyAudiences('admin')).toEqual(['advisory'])
  })
})

describe('who receives a shared conversation (H18)', () => {
  const viewer = (role: Role, teamIds: string[] = []) =>
    ({ user: { id: 'viewer' }, actor: { role, teamIds } }) as unknown as RequestContext
  const conversation = { userId: 'owner', teamId: 'team-a' }

  it('gives the team share to the founders of that team only', () => {
    expect(isRecipient(viewer('founder', ['team-a']), conversation, ['team'])).toBe(true)
    expect(isRecipient(viewer('founder', ['team-b']), conversation, ['team'])).toBe(false)
    // Someone still listed in the team but now advising belongs to the advisory team.
    expect(isRecipient(viewer('advisor', ['team-a']), conversation, ['team'])).toBe(false)
    expect(
      isRecipient(viewer('founder', ['team-a']), { ...conversation, teamId: null }, ['team']),
    ).toBe(false)
  })

  it('gives the advisory share to advisors and admins', () => {
    expect(isRecipient(viewer('advisor'), conversation, ['advisory'])).toBe(true)
    expect(isRecipient(viewer('admin'), conversation, ['advisory'])).toBe(true)
    expect(isRecipient(viewer('founder', ['team-a']), conversation, ['advisory'])).toBe(false)
  })

  it('never counts the owner as a recipient', () => {
    const own = { ...conversation, userId: 'viewer' }
    expect(isRecipient(viewer('founder', ['team-a']), own, ['team', 'advisory'])).toBe(false)
  })
})
