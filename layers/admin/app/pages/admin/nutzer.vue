<script setup lang="ts">
import type { InvitationCreatedDto, InvitationDto, MemberDto } from '#layers/admin/shared/schemas'
import type { Locale } from '#layers/core/shared/locale'
import type { Role } from '#layers/core/shared/policy'
import { ROLES } from '#layers/core/shared/policy'
import type { TeamSummaryDto } from '#layers/core/shared/schemas'

definePageMeta({ module: 'admin', access: 'admin.member.read' })

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const roleLabel = useRoleLabel()
const { session } = useSession()
const { options: languageOptions } = useLanguage()
useHead({ title: () => t('admin.members.title') })

const { data: members, refresh: refreshMembers } = await useFetch<MemberDto[]>(
  '/api/admin/members',
  {
    default: () => [],
  },
)
const { data: invitations, refresh: refreshInvitations } = await useFetch<InvitationDto[]>(
  '/api/admin/invitations',
  { default: () => [] },
)

const roleOptions = ROLES.map((role) => ({ value: role, label: roleLabel(role) }))
const pendingInvitations = computed(() =>
  invitations.value.filter((item) => item.state === 'pending'),
)
const earlierInvitations = computed(() =>
  invitations.value.filter((item) => item.state !== 'pending'),
)
const hasSelf = computed(() => members.value.some((member) => member.isSelf))

// --- members ----------------------------------------------------------------
// Bumped to re-render the role selects when a change was cancelled or failed.
const renderVersion = ref(0)
const busyMember = ref<string | null>(null)

async function patchMember(
  member: MemberDto,
  body: { role?: Role; status?: MemberDto['status'] },
  done: string,
) {
  busyMember.value = member.id
  try {
    await $fetch(`/api/admin/members/${member.id}`, { method: 'PATCH', body })
    toast.success(done)
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busyMember.value = null
    await refreshMembers()
    renderVersion.value++
  }
}

async function changeRole(member: MemberDto, value: unknown) {
  const role = value as Role
  if (role === member.role) return
  if (
    !window.confirm(t('admin.members.confirmRole', { name: member.name, role: roleLabel(role) }))
  ) {
    renderVersion.value++
    return
  }
  await patchMember(member, { role }, t('admin.members.roleChanged'))
}

async function toggleStatus(member: MemberDto) {
  const deactivate = member.status === 'active'
  const question = deactivate
    ? 'admin.members.confirmDeactivate'
    : 'admin.members.confirmReactivate'
  if (!window.confirm(t(question, { name: member.name }))) return
  await patchMember(
    member,
    { status: deactivate ? 'deactivated' : 'active' },
    deactivate ? t('admin.members.deactivated') : t('admin.members.reactivated'),
  )
}

const removing = ref<MemberDto | null>(null)
const removeOpen = ref(false)

function startRemoval(member: MemberDto) {
  removing.value = member
  removeOpen.value = true
}

// --- invitations ------------------------------------------------------------
const dialogOpen = ref(false)
const saving = ref(false)
const defaultLocale = (): Locale => session.value?.organization.defaultLocale ?? 'de'
const form = reactive({ email: '', role: 'founder' as Role, teamId: '', locale: defaultLocale() })
const localeOptions = languageOptions.map((option) => ({
  value: option.code,
  label: option.name,
}))
const formError = ref<string | null>(null)
const emailError = ref<string | null>(null)
const created = ref<InvitationCreatedDto | null>(null)
const linkId = useId()

const { data: teams, execute: loadTeams } = await useFetch<TeamSummaryDto[]>('/api/teams', {
  default: () => [],
  immediate: false,
})
const teamOptions = computed(() =>
  teams.value.map((team) => ({ value: team.id, label: team.name })),
)

async function openDialog() {
  Object.assign(form, { email: '', role: 'founder', teamId: '', locale: defaultLocale() })
  formError.value = null
  emailError.value = null
  dialogOpen.value = true
  if (!teams.value.length) await loadTeams()
}

async function invite() {
  emailError.value = null
  formError.value = null
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
    emailError.value = t('errors.validation_failed')
    return
  }
  saving.value = true
  try {
    created.value = await $fetch<InvitationCreatedDto>('/api/admin/invitations', {
      method: 'POST',
      body: {
        email: form.email,
        role: form.role,
        teamId: form.role === 'founder' && form.teamId ? form.teamId : null,
        locale: form.locale,
      },
    })
    dialogOpen.value = false
    await refreshInvitations()
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function copyLink() {
  if (!created.value) return
  try {
    await navigator.clipboard.writeText(created.value.link)
    toast.success(t('admin.invitations.created.copied'))
  } catch {
    toast.error(t('admin.invitations.created.copyFailed'))
  }
}

async function revoke(invitation: InvitationDto) {
  if (!window.confirm(t('admin.invitations.confirmRevoke', { email: invitation.email }))) return
  try {
    await $fetch(`/api/admin/invitations/${invitation.id}`, { method: 'DELETE' })
    toast.success(t('admin.invitations.revoked'))
    if (created.value?.invitation.id === invitation.id) created.value = null
  } catch (error) {
    toast.error(apiError(error))
  }
  await refreshInvitations()
}

const resending = ref<string | null>(null)

async function resend(invitation: InvitationDto) {
  resending.value = invitation.id
  try {
    const result = await $fetch<InvitationCreatedDto>(
      `/api/admin/invitations/${invitation.id}/resend`,
      { method: 'POST' },
    )
    created.value = result
    if (result.mailSent) toast.success(t('admin.invitations.resent', { email: invitation.email }))
    else toast.error(t('admin.invitations.resentNoMail', { email: invitation.email }))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    resending.value = null
  }
  await refreshInvitations()
}

const stateVariant = {
  pending: 'info',
  accepted: 'success',
  expired: 'neutral',
  revoked: 'neutral',
} as const
</script>

<template>
  <UiPageHeader :title="t('admin.members.title')" :lead="t('admin.members.lead')">
    <template #actions>
      <UiButton icon="person-add" @click="openDialog">{{ t('admin.members.invite') }}</UiButton>
    </template>
  </UiPageHeader>

  <UiAlert
    v-if="created"
    variant="success"
    :title="t('admin.invitations.created.title')"
    live="status"
  >
    <div class="ui-stack">
      <p class="kern-body">
        {{
          created.mailSent
            ? t('admin.invitations.created.mailSent', { email: created.invitation.email })
            : t('admin.invitations.created.mailNotSent', { email: created.invitation.email })
        }}
      </p>
      <div class="admin-link">
        <div class="kern-form-input">
          <label class="kern-label" :for="linkId">{{
            t('admin.invitations.created.linkLabel')
          }}</label>
          <div :id="`${linkId}-hint`" class="kern-hint">
            {{ t('admin.invitations.created.linkHint') }}
          </div>
          <input
            :id="linkId"
            class="kern-form-input__input"
            type="text"
            readonly
            :value="created.link"
            :aria-describedby="`${linkId}-hint`"
            @focus="($event.target as HTMLInputElement).select()"
          />
        </div>
        <UiButton variant="secondary" icon="content-copy" @click="copyLink">
          {{ t('admin.invitations.created.copy') }}
        </UiButton>
      </div>
    </div>
  </UiAlert>

  <section class="admin-section" aria-labelledby="admin-members-heading">
    <h2 id="admin-members-heading" class="kern-heading-medium">{{ t('admin.members.heading') }}</h2>
    <div class="ui-table-wrap">
      <table class="kern-table admin-table">
        <caption class="kern-sr-only">
          {{
            t('admin.members.caption')
          }}
        </caption>
        <thead class="kern-table__head">
          <tr class="kern-table__row">
            <th scope="col" class="kern-table__header">{{ t('admin.members.columns.name') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.members.columns.role') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.members.columns.status') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.members.columns.teams') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.members.columns.joined') }}</th>
            <th scope="col" class="kern-table__header kern-table__header--action">
              {{ t('admin.members.columns.actions') }}
            </th>
          </tr>
        </thead>
        <tbody class="kern-table__body">
          <tr v-for="member in members" :key="member.id" class="kern-table__row">
            <th scope="row" class="kern-table__cell">
              <p class="kern-body admin-table__name">
                <strong>{{ member.name }}</strong>
                <UiBadge v-if="member.isSelf" variant="neutral">{{
                  t('admin.members.you')
                }}</UiBadge>
              </p>
              <p class="kern-body kern-body--small ui-muted">{{ member.email }}</p>
            </th>
            <td class="kern-table__cell">
              <span v-if="member.isSelf" class="kern-body">{{ roleLabel(member.role) }}</span>
              <UiSelect
                v-else
                :key="`${member.id}-${renderVersion}`"
                :model-value="member.role"
                :label="t('admin.members.roleOf', { name: member.name })"
                :options="roleOptions"
                :disabled="busyMember === member.id"
                hide-label
                required
                @update:model-value="changeRole(member, $event)"
              />
            </td>
            <td class="kern-table__cell">
              <UiBadge :variant="member.status === 'active' ? 'success' : 'warning'">
                {{ t(`admin.members.status.${member.status}`) }}
              </UiBadge>
            </td>
            <td class="kern-table__cell">
              <span v-if="member.teams.length" class="admin-table__teams">
                <UiBadge v-for="team in member.teams" :key="team.id" variant="neutral">{{
                  team.name
                }}</UiBadge>
              </span>
              <span v-else class="kern-body kern-body--small ui-muted">{{
                t('admin.members.noTeams')
              }}</span>
            </td>
            <td class="kern-table__cell ui-nowrap">{{ format.date(member.joinedAt) }}</td>
            <td class="kern-table__cell kern-table__cell--action">
              <div v-if="!member.isSelf" class="ui-row admin-table__actions">
                <UiButton
                  variant="secondary"
                  size="small"
                  :icon="member.status === 'active' ? 'block' : 'refresh'"
                  :disabled="busyMember === member.id"
                  :aria-label="`${member.status === 'active' ? t('admin.members.deactivate') : t('admin.members.reactivate')}: ${member.name}`"
                  @click="toggleStatus(member)"
                >
                  {{
                    member.status === 'active'
                      ? t('admin.members.deactivate')
                      : t('admin.members.reactivate')
                  }}
                </UiButton>
                <UiButton
                  variant="secondary"
                  size="small"
                  icon="delete"
                  :disabled="busyMember === member.id"
                  :aria-label="`${t('admin.members.remove')}: ${member.name}`"
                  @click="startRemoval(member)"
                >
                  {{ t('admin.members.remove') }}
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="hasSelf" class="kern-body kern-body--small ui-muted">
      {{ t('admin.members.selfHint') }}
    </p>
  </section>

  <section class="admin-section" aria-labelledby="admin-invitations-heading">
    <h2 id="admin-invitations-heading" class="kern-heading-medium">
      {{ t('admin.invitations.heading') }}
    </h2>

    <UiEmptyState
      v-if="!pendingInvitations.length"
      icon="mail"
      :title="t('admin.invitations.empty.title')"
      :level="3"
    >
      <p>{{ t('admin.invitations.empty.text') }}</p>
      <template #actions>
        <UiButton icon="person-add" @click="openDialog">{{ t('admin.members.invite') }}</UiButton>
      </template>
    </UiEmptyState>

    <div v-else class="ui-table-wrap">
      <table class="kern-table admin-table">
        <caption class="kern-sr-only">
          {{
            t('admin.invitations.caption')
          }}
        </caption>
        <thead class="kern-table__head">
          <tr class="kern-table__row">
            <th scope="col" class="kern-table__header">
              {{ t('admin.invitations.columns.email') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('admin.invitations.columns.role') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('admin.invitations.columns.team') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('admin.invitations.columns.expires') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('admin.invitations.columns.invitedBy') }}
            </th>
            <th scope="col" class="kern-table__header kern-table__header--action">
              {{ t('admin.invitations.columns.actions') }}
            </th>
          </tr>
        </thead>
        <tbody class="kern-table__body">
          <tr v-for="item in pendingInvitations" :key="item.id" class="kern-table__row">
            <th scope="row" class="kern-table__cell">{{ item.email }}</th>
            <td class="kern-table__cell">{{ roleLabel(item.role) }}</td>
            <td class="kern-table__cell">{{ item.teamName ?? '–' }}</td>
            <td class="kern-table__cell ui-nowrap">{{ format.dateTime(item.expiresAt) }}</td>
            <td class="kern-table__cell">{{ item.invitedByName ?? '–' }}</td>
            <td class="kern-table__cell kern-table__cell--action">
              <div class="ui-row admin-table__actions">
                <UiButton
                  variant="secondary"
                  size="small"
                  icon="send"
                  :loading="resending === item.id"
                  :aria-label="`${t('admin.invitations.resend')}: ${item.email}`"
                  @click="resend(item)"
                >
                  {{ t('admin.invitations.resend') }}
                </UiButton>
                <UiButton
                  variant="secondary"
                  size="small"
                  icon="close"
                  :aria-label="`${t('admin.invitations.revoke')}: ${item.email}`"
                  @click="revoke(item)"
                >
                  {{ t('admin.invitations.revoke') }}
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <details v-if="earlierInvitations.length" class="kern-details">
      <summary class="kern-details__header">
        <span class="kern-title">
          {{ t('admin.invitations.earlier', { count: earlierInvitations.length }) }}
        </span>
      </summary>
      <div class="kern-details__body">
        <div class="ui-table-wrap">
          <table class="kern-table admin-table">
            <caption class="kern-sr-only">
              {{
                t('admin.invitations.caption')
              }}
            </caption>
            <thead class="kern-table__head">
              <tr class="kern-table__row">
                <th scope="col" class="kern-table__header">
                  {{ t('admin.invitations.columns.email') }}
                </th>
                <th scope="col" class="kern-table__header">
                  {{ t('admin.invitations.columns.role') }}
                </th>
                <th scope="col" class="kern-table__header">
                  {{ t('admin.invitations.columns.state') }}
                </th>
                <th scope="col" class="kern-table__header">
                  {{ t('admin.invitations.columns.invitedBy') }}
                </th>
                <th scope="col" class="kern-table__header kern-table__header--action">
                  {{ t('admin.invitations.columns.actions') }}
                </th>
              </tr>
            </thead>
            <tbody class="kern-table__body">
              <tr v-for="item in earlierInvitations" :key="item.id" class="kern-table__row">
                <th scope="row" class="kern-table__cell">{{ item.email }}</th>
                <td class="kern-table__cell">{{ roleLabel(item.role) }}</td>
                <td class="kern-table__cell">
                  <UiBadge :variant="stateVariant[item.state]">
                    {{ t(`admin.invitations.state.${item.state}`) }}
                  </UiBadge>
                </td>
                <td class="kern-table__cell">{{ item.invitedByName ?? '–' }}</td>
                <td class="kern-table__cell kern-table__cell--action">
                  <UiButton
                    v-if="item.state === 'expired'"
                    variant="secondary"
                    size="small"
                    icon="send"
                    :loading="resending === item.id"
                    :aria-label="`${t('admin.invitations.resend')}: ${item.email}`"
                    @click="resend(item)"
                  >
                    {{ t('admin.invitations.resend') }}
                  </UiButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </details>
  </section>

  <AdminMemberRemoveDialog
    v-if="removing"
    v-model:open="removeOpen"
    :member="removing"
    @removed="refreshMembers()"
  />

  <UiDialog v-model:open="dialogOpen" :title="t('admin.invitations.dialog.title')">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form id="invite-form" class="ui-form" novalidate @submit.prevent="invite">
      <UiInput
        v-model="form.email"
        type="email"
        :label="t('admin.invitations.dialog.email')"
        :hint="t('admin.invitations.dialog.emailHint')"
        :error="emailError"
        autocomplete="off"
        required
      />
      <UiSelect
        v-model="form.role"
        :label="t('admin.invitations.dialog.role')"
        :options="roleOptions"
        required
      />
      <UiSelect
        v-if="form.role === 'founder'"
        v-model="form.teamId"
        :label="t('admin.invitations.dialog.team')"
        :hint="t('admin.invitations.dialog.teamHint')"
        :options="teamOptions"
        :placeholder="t('admin.invitations.dialog.noTeam')"
      />
      <UiSelect
        v-model="form.locale"
        :label="t('admin.invitations.dialog.locale')"
        :hint="t('admin.invitations.dialog.localeHint')"
        :options="localeOptions"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="dialogOpen = false">{{
        t('ui.actions.cancel')
      }}</UiButton>
      <UiButton type="submit" form="invite-form" icon="mail" :loading="saving">
        {{ t('admin.invitations.dialog.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
