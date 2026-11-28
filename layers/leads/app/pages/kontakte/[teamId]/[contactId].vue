<script setup lang="ts">
import type { LeadsContactDto, LeadsTeamDto } from '#layers/leads/shared/schemas'
import { LEADS_ACTIVITY_KINDS } from '#layers/leads/shared/schemas'

definePageMeta({ module: 'leads', access: 'leads.contact.read' })

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const apiError = useApiError()
const format = useFormat()
const { can } = usePermissions()
const teamId = computed(() => String(route.params.teamId))
const contactId = computed(() => String(route.params.contactId))

const { data, error, refresh } = await useFetch<LeadsContactDto>(
  () => `/api/leads/contacts/${contactId.value}`,
)
if (error.value || !data.value || data.value.teamId !== teamId.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage,
  })
}
useHead({ title: () => `${data.value?.name ?? ''} – ${t('leads.title')}` })

const canManage = computed(() => can('leads.contact.manage', { teamId: teamId.value }))
const { data: team } = await useFetch<LeadsTeamDto>(() => `/api/leads/teams/${teamId.value}`, {
  immediate: canManage.value,
})

const today = format.today()
const facts = computed(() => {
  const contact = data.value!
  return [
    { label: t('leads.contact.fields.kind'), value: t(`leads.kinds.${contact.kind}`) },
    {
      label: t('leads.contact.fields.stage'),
      value: contact.stageName ?? t('leads.contact.fields.noStage'),
    },
    { label: t('leads.contact.fields.company'), value: contact.company },
    { label: t('leads.contact.fields.role'), value: contact.role },
    {
      label: t('leads.contact.fields.email'),
      value: contact.email,
      href: `mailto:${contact.email}`,
    },
    {
      label: t('leads.contact.fields.phone'),
      value: contact.phone,
      href: `tel:${contact.phone.replace(/[^\d+]/g, '')}`,
    },
  ].filter((fact) => fact.value)
})

// --- edit and delete ------------------------------------------------------------
const editOpen = ref(false)
const deleteOpen = ref(false)
const deleting = ref(false)

async function remove() {
  deleting.value = true
  const name = data.value!.name
  try {
    await $fetch(`/api/leads/contacts/${contactId.value}`, { method: 'DELETE' })
    deleteOpen.value = false
    toast.success(t('leads.contact.deleted', { name }))
    await navigateTo(`/kontakte/${teamId.value}`)
  } catch (cause) {
    toast.error(apiError(cause))
  } finally {
    deleting.value = false
  }
}

// --- activities -----------------------------------------------------------------
const activityForm = reactive({ kind: 'call', body: '', happenedOn: today })
const bodyError = ref<string | null>(null)
const savingActivity = ref(false)
const activityKinds = computed(() =>
  LEADS_ACTIVITY_KINDS.map((value) => ({ value, label: t(`leads.activityKinds.${value}`) })),
)

async function addActivity() {
  bodyError.value = activityForm.body.trim() ? null : t('leads.activities.bodyRequired')
  if (bodyError.value) return
  savingActivity.value = true
  try {
    await $fetch(`/api/leads/contacts/${contactId.value}/activities`, {
      method: 'POST',
      body: { ...activityForm },
    })
    activityForm.body = ''
    toast.success(t('leads.activities.saved'))
    await refresh()
  } catch (cause) {
    toast.error(apiError(cause))
  } finally {
    savingActivity.value = false
  }
}

async function removeActivity(id: string) {
  try {
    await $fetch(`/api/leads/activities/${id}`, { method: 'DELETE' })
    toast.success(t('leads.activities.deleted'))
    await refresh()
  } catch (cause) {
    toast.error(apiError(cause))
  }
}
</script>

<template>
  <template v-if="data">
    <UiPageHeader
      :title="data.name"
      :lead="[data.company, data.role].filter(Boolean).join(' · ') || undefined"
      :back-to="`/kontakte/${teamId}`"
      :back-label="t('leads.contact.back')"
    >
      <template v-if="canManage" #actions>
        <UiButton icon="edit" @click="editOpen = true">{{ t('leads.contact.edit') }}</UiButton>
        <UiButton variant="secondary" icon="delete" @click="deleteOpen = true">
          {{ t('leads.contact.delete') }}
        </UiButton>
      </template>
    </UiPageHeader>

    <div class="leads-detail">
      <div class="ui-stack ui-stack--lg">
        <UiCard :title="t('leads.contact.details')">
          <dl class="leads-facts">
            <template v-for="fact in facts" :key="fact.label">
              <dt>{{ fact.label }}</dt>
              <dd>
                <a v-if="fact.href" :href="fact.href" class="kern-link">{{ fact.value }}</a>
                <template v-else>{{ fact.value }}</template>
              </dd>
            </template>
          </dl>
          <p class="kern-body kern-body--small ui-muted">
            {{ t('leads.contact.createdOn', { date: format.date(data.createdAt) }) }}
          </p>
        </UiCard>

        <UiCard :title="t('leads.contact.nextStep')">
          <template v-if="data.nextStep || data.nextStepOn">
            <p v-if="data.nextStep" class="kern-body">{{ data.nextStep }}</p>
            <p v-if="data.nextStepOn">
              <UiBadge v-if="data.nextStepOn < today" variant="warning">
                {{ t('leads.list.overdue', { date: format.day(data.nextStepOn) }) }}
              </UiBadge>
              <span v-else class="kern-body">
                {{ t('leads.list.due', { date: format.day(data.nextStepOn) }) }}
              </span>
            </p>
          </template>
          <p v-else class="kern-body ui-muted">{{ t('leads.contact.noNextStep') }}</p>
        </UiCard>

        <UiCard :title="t('leads.contact.notes')">
          <p v-if="data.notes" class="kern-body leads-notes">{{ data.notes }}</p>
          <p v-else class="kern-body ui-muted">{{ t('leads.contact.noNotes') }}</p>
        </UiCard>
      </div>

      <section class="ui-stack" aria-labelledby="leads-activities">
        <h2 id="leads-activities" class="kern-heading-small">{{ t('leads.activities.title') }}</h2>

        <form v-if="canManage" class="ui-form" novalidate @submit.prevent="addActivity">
          <div class="leads-filters">
            <UiSelect
              v-model="activityForm.kind"
              :label="t('leads.activities.kind')"
              :options="activityKinds"
              required
            />
            <UiInput
              v-model="activityForm.happenedOn"
              type="date"
              :label="t('leads.activities.happenedOn')"
              required
            />
          </div>
          <UiTextarea
            v-model="activityForm.body"
            :label="t('leads.activities.body')"
            :error="bodyError"
            :rows="3"
            :maxlength="5000"
            required
          />
          <div>
            <UiButton type="submit" icon="add" :loading="savingActivity">
              {{ t('leads.activities.save') }}
            </UiButton>
          </div>
        </form>

        <ul v-if="data.activities.length" class="ui-plain-list">
          <li v-for="activity in data.activities" :key="activity.id" class="leads-activity">
            <div class="ui-row ui-row--between">
              <UiBadge variant="info">{{ t(`leads.activityKinds.${activity.kind}`) }}</UiBadge>
              <span class="kern-body kern-body--small ui-muted">
                {{
                  activity.createdByName
                    ? t('leads.activities.by', {
                        date: format.day(activity.happenedOn),
                        name: activity.createdByName,
                      })
                    : format.day(activity.happenedOn)
                }}
              </span>
            </div>
            <p class="kern-body leads-notes">{{ activity.body }}</p>
            <div v-if="canManage" class="ui-row">
              <UiButton
                variant="tertiary"
                size="small"
                icon="delete"
                :aria-label="
                  t('leads.activities.deleteLabel', {
                    kind: t(`leads.activityKinds.${activity.kind}`),
                    date: format.day(activity.happenedOn),
                  })
                "
                @click="removeActivity(activity.id)"
              >
                {{ t('leads.activities.delete') }}
              </UiButton>
            </div>
          </li>
        </ul>
        <p v-else class="kern-body ui-muted">{{ t('leads.activities.empty') }}</p>
      </section>
    </div>

    <template v-if="canManage">
      <LeadsContactDialog
        v-model:open="editOpen"
        :team-id="teamId"
        :stages="team?.stages ?? []"
        :contact="data"
        @saved="refresh()"
      />
      <UiDialog v-model:open="deleteOpen" :title="t('leads.contact.deleteTitle')">
        <p class="kern-body">{{ t('leads.contact.deleteText', { name: data.name }) }}</p>
        <template #footer>
          <UiButton variant="secondary" @click="deleteOpen = false">
            {{ t('ui.actions.cancel') }}
          </UiButton>
          <UiButton icon="delete" :loading="deleting" @click="remove">
            {{ t('leads.contact.delete') }}
          </UiButton>
        </template>
      </UiDialog>
    </template>
  </template>
</template>
