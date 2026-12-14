<script setup lang="ts">
import type {
  AdminInvitedDto,
  OrganizationCreatedDto,
  PlatformAuditEntryDto,
  PlatformOrganizationDto,
} from '#layers/platform/shared/schemas'

/**
 * Platform operation (I8, ADR 0024): the organizations with counts, creating,
 * renaming and deleting them, inviting admins, and the protocol. Only for
 * platform operators with two-factor sign-in – the API checks both.
 */
definePageMeta({ layout: 'platform', platform: true })

const { t, te } = useI18n()
const format = useFormat()
useHead({ title: () => t('platform.title') })

const {
  data: operator,
  error: operatorError,
  refresh: refreshOperator,
} = await usePlatformSession()
if (operatorError.value?.statusCode === 401) {
  await navigateTo({ path: '/login', query: { redirect: '/plattform' } })
} else if (operatorError.value) {
  throw createError({ statusCode: 404, statusMessage: 'not_found', fatal: true })
}

const ready = computed(() => Boolean(operator.value?.twoFactorEnabled))
const {
  data: organizations,
  pending,
  refresh: refreshOrganizations,
} = await useFetch<PlatformOrganizationDto[]>('/api/platform/organizations', {
  immediate: ready.value,
  watch: false,
  default: () => [],
})
const { data: audit, refresh: refreshAudit } = await useFetch<PlatformAuditEntryDto[]>(
  '/api/platform/audit',
  { immediate: ready.value, watch: false, default: () => [] },
)

async function reload() {
  await Promise.all([refreshOrganizations(), refreshAudit()])
}

async function onTwoFactorChanged() {
  await refreshOperator()
  if (ready.value) await reload()
}

type Dialog = 'rename' | 'invite' | 'delete'
const createOpen = ref(false)
const dialog = ref<Dialog | null>(null)
const selected = ref<PlatformOrganizationDto | null>(null)
const dialogOpen = (kind: Dialog) =>
  computed({
    get: () => dialog.value === kind,
    set: (value: boolean) => {
      dialog.value = value ? kind : null
    },
  })
const renameOpen = dialogOpen('rename')
const inviteOpen = dialogOpen('invite')
const deleteOpen = dialogOpen('delete')

function openDialog(kind: Dialog, organization: PlatformOrganizationDto) {
  selected.value = organization
  dialog.value = kind
}

/** The latest invitation link – shown once, like in the member admin. */
const invitation = ref<{ email: string; link: string; mailSent: boolean } | null>(null)

async function onCreated(result: OrganizationCreatedDto, email: string) {
  invitation.value = { email, link: result.invitationLink, mailSent: result.mailSent }
  await reload()
}

async function onInvited(result: AdminInvitedDto, email: string) {
  invitation.value = { email, link: result.invitationLink, mailSent: result.mailSent }
  await reload()
}

function actionLabel(code: string): string {
  const key = `audit.actions.${code}`
  return te(key) ? t(key) : code
}
</script>

<template>
  <UiPageHeader :title="t('platform.organizations.title')" :lead="t('platform.organizations.lead')">
    <template v-if="ready" #actions>
      <UiButton icon="add" @click="createOpen = true">
        {{ t('platform.organizations.create') }}
      </UiButton>
    </template>
  </UiPageHeader>

  <template v-if="operator && !ready">
    <UiAlert variant="warning" :title="t('platform.twoFactor.title')">
      <p class="kern-body">{{ t('platform.twoFactor.text') }}</p>
    </UiAlert>
  </template>

  <template v-else-if="ready">
    <PlatformInvitationLink
      v-if="invitation"
      :email="invitation.email"
      :link="invitation.link"
      :mail-sent="invitation.mailSent"
    />

    <section class="platform-section" aria-labelledby="platform-organizations-heading">
      <h2 id="platform-organizations-heading" class="kern-heading-medium">
        {{ t('platform.organizations.heading') }}
      </h2>
      <UiEmptyState
        v-if="!pending && !organizations.length"
        icon="corporate-fare"
        :title="t('platform.organizations.empty.title')"
        :level="3"
      >
        {{ t('platform.organizations.empty.text') }}
      </UiEmptyState>
      <div v-else class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('platform.organizations.caption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">{{ t('platform.organizations.name') }}</th>
              <th scope="col" class="kern-table__header">
                {{ t('platform.organizations.createdAt') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('platform.organizations.members') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('platform.organizations.teams') }}
              </th>
              <th scope="col" class="kern-table__header">
                {{ t('platform.organizations.admins') }}
              </th>
              <th scope="col" class="kern-table__header">
                <span class="kern-sr-only">{{ t('platform.organizations.actions') }}</span>
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="org in organizations" :key="org.id" class="kern-table__row">
              <th scope="row" class="kern-table__header">
                <span class="kern-body"
                  ><strong>{{ org.name }}</strong></span
                >
                <br />
                <span class="kern-body kern-body--small ui-muted">
                  {{ t('platform.organizations.slug', { slug: org.slug }) }}
                </span>
              </th>
              <td class="kern-table__cell">{{ format.date(org.createdAt) }}</td>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ format.count(org.members) }}
              </td>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ format.count(org.teams) }}
              </td>
              <td class="kern-table__cell">
                <span v-if="org.admins">{{ format.count(org.admins) }}</span>
                <UiBadge v-else-if="org.openAdminInvitations" variant="info">
                  {{ t('platform.organizations.invitationOpen') }}
                </UiBadge>
                <UiBadge v-else variant="warning">{{
                  t('platform.organizations.noAdmin')
                }}</UiBadge>
              </td>
              <td class="kern-table__cell">
                <div class="ui-row platform-table__actions">
                  <UiButton
                    variant="tertiary"
                    size="small"
                    icon="edit"
                    :aria-label="`${t('platform.organizations.rename')}: ${org.name}`"
                    @click="openDialog('rename', org)"
                  >
                    {{ t('platform.organizations.rename') }}
                  </UiButton>
                  <UiButton
                    variant="tertiary"
                    size="small"
                    icon="person-add"
                    :aria-label="`${t('platform.organizations.inviteAdmin')}: ${org.name}`"
                    @click="openDialog('invite', org)"
                  >
                    {{ t('platform.organizations.inviteAdmin') }}
                  </UiButton>
                  <UiButton
                    variant="tertiary"
                    size="small"
                    icon="delete-forever"
                    :aria-label="`${t('platform.organizations.delete')}: ${org.name}`"
                    @click="openDialog('delete', org)"
                  >
                    {{ t('platform.organizations.delete') }}
                  </UiButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="platform-section" aria-labelledby="platform-audit-heading">
      <h2 id="platform-audit-heading" class="kern-heading-medium">
        {{ t('platform.audit.title') }}
      </h2>
      <p class="kern-body kern-body--muted">{{ t('platform.audit.lead') }}</p>
      <p v-if="!audit.length" class="kern-body">{{ t('platform.audit.empty') }}</p>
      <div v-else class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('platform.audit.caption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">{{ t('platform.audit.when') }}</th>
              <th scope="col" class="kern-table__header">{{ t('platform.audit.action') }}</th>
              <th scope="col" class="kern-table__header">{{ t('platform.audit.organization') }}</th>
              <th scope="col" class="kern-table__header">{{ t('platform.audit.actor') }}</th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="entry in audit" :key="entry.id" class="kern-table__row">
              <td class="kern-table__cell">{{ format.dateTime(entry.createdAt) }}</td>
              <td class="kern-table__cell">{{ actionLabel(entry.action) }}</td>
              <td class="kern-table__cell">
                {{
                  entry.organizationName ??
                  (entry.targetOrganizationId ? t('platform.audit.deletedOrganization') : '–')
                }}
              </td>
              <td class="kern-table__cell">{{ entry.actorName ?? t('platform.audit.server') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <PlatformMigrationSection @changed="refreshAudit" />

    <PlatformCreateDialog v-model:open="createOpen" @created="onCreated" />
    <template v-if="selected">
      <PlatformRenameDialog v-model:open="renameOpen" :organization="selected" @renamed="reload" />
      <PlatformInviteDialog
        v-model:open="inviteOpen"
        :organization="selected"
        @invited="onInvited"
      />
      <PlatformDeleteDialog v-model:open="deleteOpen" :organization="selected" @deleted="reload" />
    </template>
  </template>

  <!-- One instance outside the branches: it keeps showing the backup codes after setup. -->
  <AccountTwoFactorCard
    v-if="operator"
    :enabled="operator.twoFactorEnabled"
    :has-password="operator.hasPassword"
    @changed="onTwoFactorChanged"
  />
  <!-- Operators without membership cannot open /konto: change the password here. -->
  <AccountPasswordCard v-if="operator" :has-password="operator.hasPassword" />
</template>
