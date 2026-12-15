import { sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import {
  createdAt,
  currentOrgId,
  currentUserId,
  id,
  tenantIsolation,
  timestamptz,
  updatedAt,
} from './helpers'
import { LOCALES } from '../../shared/locale'

/** Only languages the interface knows (M7); `null` where the column is optional. */
const localeCheck = (name: string, column: AnyPgColumn) =>
  check(
    name,
    sql`${column} in (${sql.join(
      LOCALES.map((locale) => sql.raw(`'${locale}'`)),
      sql`, `,
    )})`,
  )

// ---------------------------------------------------------------------------
// Identity (Better Auth). Global tables without organization_id: a person can
// be a member of several organizations. Field names follow Better Auth.
// ---------------------------------------------------------------------------

export const user = pgTable(
  'user',
  {
    id: id(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    /** Two-factor sign-in (TOTP) is switched on (I5, Better Auth plugin). */
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    /** Chosen language of the interface and e-mails (M7); `null` = the organization's default. */
    locale: text('locale'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [localeCheck('user_locale_check', t.locale)],
)

export const session = pgTable(
  'session',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('session_user_idx').on(t.userId)],
)

export const account = pgTable(
  'account',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamptz('access_token_expires_at'),
    refreshTokenExpiresAt: timestamptz('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('account_user_idx').on(t.userId)],
)

export const verification = pgTable(
  'verification',
  {
    id: id(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

/**
 * Authenticator app of a person (I5). Secret and backup codes are encrypted
 * with BETTER_AUTH_SECRET by Better Auth; one row per person.
 */
export const twoFactor = pgTable(
  'two_factor',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    secret: text('secret').notNull(),
    backupCodes: text('backup_codes').notNull(),
    /** `false` until the first code from the app was confirmed. */
    verified: boolean('verified').notNull().default(true),
    failedVerificationCount: integer('failed_verification_count').notNull().default(0),
    lockedUntil: timestamptz('locked_until'),
  },
  (t) => [uniqueIndex('two_factor_user_unique').on(t.userId)],
)

/**
 * Operators of the platform (I8, ADR 0024): they create, rename and delete
 * organizations. Granted only on the server (`pnpm platform:operator`) as
 * database owner – the runtime role reads its own row and can never write one.
 */
export const platformOperator = pgTable(
  'platform_operator',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    pgPolicy('platform_operator_self', {
      as: 'permissive',
      for: 'select',
      to: 'public',
      using: sql`${t.userId} = ${currentUserId}`,
    }),
  ],
)

// ---------------------------------------------------------------------------
// Tenancy
// ---------------------------------------------------------------------------

export const roleEnum = pgEnum('member_role', ['admin', 'advisor', 'founder'])
export const membershipStatusEnum = pgEnum('membership_status', ['active', 'deactivated'])

/** Tenant: a founding center / university unit with strictly separated data. */
export const organization = pgTable(
  'organization',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    /** Language for members without an own choice and for invitations (M7). */
    defaultLocale: text('default_locale').notNull().default('de'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    localeCheck('organization_default_locale_check', t.defaultLocale),
    pgPolicy('organization_tenant_isolation', {
      as: 'permissive',
      for: 'all',
      to: 'public',
      using: sql`${t.id} = ${currentOrgId}`,
      withCheck: sql`${t.id} = ${currentOrgId}`,
    }),
  ],
)

/** Custom design and legal texts of an organization. */
export const organizationBranding = pgTable(
  'organization_branding',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => organization.id, { onDelete: 'cascade' }),
    /** Hex color, validated for contrast before saving. */
    primaryColor: text('primary_color'),
    /** Key in the file storage, `null` = platform default logo. */
    logoKey: text('logo_key'),
    logoMime: text('logo_mime'),
    imprint: text('imprint').notNull().default(''),
    privacyPolicy: text('privacy_policy').notNull().default(''),
    updatedAt: updatedAt(),
  },
  (t) => [tenantIsolation('organization_branding', t.organizationId)],
)

/** Feature flags: which toggleable modules are switched on per organization. */
export const organizationModule = pgTable(
  'organization_module',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    moduleId: text('module_id').notNull(),
    enabled: boolean('enabled').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('organization_module_unique').on(t.organizationId, t.moduleId),
    tenantIsolation('organization_module', t.organizationId),
  ],
)

export const membership = pgTable(
  'membership',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: roleEnum('role').notNull(),
    status: membershipStatusEnum('status').notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('membership_org_user_unique').on(t.organizationId, t.userId),
    index('membership_user_idx').on(t.userId),
    // A user may always read their own memberships: this is how the request
    // context finds the organization before `app.org_id` is known.
    pgPolicy('membership_tenant_isolation', {
      as: 'permissive',
      for: 'all',
      to: 'public',
      using: sql`${t.organizationId} = ${currentOrgId} or ${t.userId} = ${currentUserId}`,
      withCheck: sql`${t.organizationId} = ${currentOrgId}`,
    }),
  ],
)

export const invitation = pgTable(
  'invitation',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: roleEnum('role').notNull(),
    /** Optional: founders are added to this team when they accept. */
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'set null' }),
    /** SHA-256 of the token; the token itself only exists in the e-mail link. */
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    acceptedAt: timestamptz('accepted_at'),
    revokedAt: timestamptz('revoked_at'),
    invitedBy: uuid('invited_by').references(() => user.id, { onDelete: 'set null' }),
    /** Language of the invitation e-mail and of the new account (M7). */
    locale: text('locale').notNull().default('de'),
    createdAt: createdAt(),
  },
  (t) => [
    index('invitation_org_idx').on(t.organizationId),
    localeCheck('invitation_locale_check', t.locale),
    tenantIsolation('invitation', t.organizationId),
    // Accepting an invitation happens before sign-in: whoever presents the
    // token may read exactly that one invitation (see withInvitationToken).
    pgPolicy('invitation_token_lookup', {
      as: 'permissive',
      for: 'select',
      to: 'public',
      using: sql`${t.tokenHash} = nullif(current_setting('app.invitation_token_hash', true), '')`,
    }),
  ],
)

// ---------------------------------------------------------------------------
// Shared kernel of the domain: universities, founding teams, tasks.
// Tables that more than one module references live here.
// ---------------------------------------------------------------------------

/** University a founding team comes from (CRM record, NOT a tenant). */
export const university = pgTable(
  'university',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    city: text('city'),
    /** Marks the organization's own university. */
    isHome: boolean('is_home').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('university_org_idx').on(t.organizationId),
    tenantIsolation('university', t.organizationId),
  ],
)

/** Configurable support phases – the columns of the advisory Kanban board. */
export const teamPhase = pgTable(
  'team_phase',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    position: integer('position').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('team_phase_org_idx').on(t.organizationId, t.position),
    tenantIsolation('team_phase', t.organizationId),
  ],
)

export const teamStatusEnum = pgEnum('team_status', ['active', 'paused', 'archived'])

/** Founding team (Gründungsteam / Gründungsvorhaben). */
export const team = pgTable(
  'team',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** One-line summary of the venture. */
    tagline: text('tagline').notNull().default(''),
    description: text('description').notNull().default(''),
    universityId: uuid('university_id').references(() => university.id, { onDelete: 'set null' }),
    phaseId: uuid('phase_id').references(() => teamPhase.id, { onDelete: 'set null' }),
    /** Order inside the Kanban column. */
    phasePosition: integer('phase_position').notNull().default(0),
    status: teamStatusEnum('status').notNull().default('active'),
    leadAdvisorId: uuid('lead_advisor_id').references(() => user.id, { onDelete: 'set null' }),
    foundedOn: date('founded_on'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('team_org_idx').on(t.organizationId),
    index('team_phase_idx').on(t.phaseId, t.phasePosition),
    tenantIsolation('team', t.organizationId),
  ],
)

export const teamMember = pgTable(
  'team_member',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Role inside the team, e.g. "CEO", "Technik". Free text. */
    position: text('position'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('team_member_unique').on(t.teamId, t.userId),
    index('team_member_user_idx').on(t.userId),
    tenantIsolation('team_member', t.organizationId),
  ],
)

/**
 * Modules switched on for a founding team (M15, ADR 0029). A row means "on";
 * modules marked `teamToggleable` without a row are off for the team's
 * founders. The advisory team always sees every module of the organization.
 */
export const teamModule = pgTable(
  'team_module',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    moduleId: text('module_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('team_module_unique').on(t.teamId, t.moduleId),
    tenantIsolation('team_module', t.organizationId),
  ],
)

export const taskStatusEnum = pgEnum('task_status', ['open', 'in_progress', 'done', 'cancelled'])
export const taskKindEnum = pgEnum('task_kind', ['task', 'milestone', 'consultation'])
/** `team`: assigned to and visible for the team. `advisors`: internal. */
export const taskAudienceEnum = pgEnum('task_audience', ['team', 'advisors'])

/** Work item. Created manually, from readiness suggestions or by the assistant. */
export const task = pgTable(
  'task',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    kind: taskKindEnum('kind').notNull().default('task'),
    audience: taskAudienceEnum('audience').notNull().default('team'),
    status: taskStatusEnum('status').notNull().default('open'),
    dueDate: date('due_date'),
    assigneeId: uuid('assignee_id').references(() => user.id, { onDelete: 'set null' }),
    /** Where the task came from, e.g. `readiness_suggestion`, `assistant_escalation`. */
    sourceType: text('source_type'),
    sourceId: uuid('source_id'),
    createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
    completedAt: timestamptz('completed_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('task_org_team_idx').on(t.organizationId, t.teamId),
    index('task_due_idx').on(t.organizationId, t.dueDate),
    tenantIsolation('task', t.organizationId),
  ],
)

/**
 * Link to a file elsewhere (N1), attached to exactly one team or one task.
 * Only title and address are stored; the platform never fetches the target.
 * Rights follow the object the link is attached to.
 */
export const link = pgTable(
  'link',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id').references(() => task.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('link_team_idx').on(t.teamId),
    index('link_task_idx').on(t.taskId),
    check('link_one_parent', sql`num_nonnulls(${t.teamId}, ${t.taskId}) = 1`),
    check('link_https', sql`${t.url} like 'https://%'`),
    tenantIsolation('link', t.organizationId),
  ],
)

/** Audit trail for security relevant actions (who did what, when). */
export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => user.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_org_created_idx').on(t.organizationId, t.createdAt),
    tenantIsolation('audit_log', t.organizationId),
  ],
)
