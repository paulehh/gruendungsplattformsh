<script setup lang="ts">
import type { AppointmentDto } from '#layers/crm/shared/schemas'

/** Team detail tab: appointments and deadlines of one team. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const { can } = usePermissions()

const {
  data: appointments,
  refresh,
  pending,
} = await useFetch<AppointmentDto[]>('/api/crm/appointments', {
  query: computed(() => ({ teamId: props.teamId })),
  default: () => [],
})
const canManage = computed(() => can('crm.appointment.manage', { teamId: props.teamId }))

// Fixed at setup so that server and client split the list at the same instant.
const now = useState('crm:now', () => new Date().toISOString())
const upcoming = computed(() =>
  appointments.value.filter((a) => (a.endsAt ?? a.startsAt) >= now.value),
)
const past = computed(() =>
  appointments.value.filter((a) => (a.endsAt ?? a.startsAt) < now.value).reverse(),
)

const dialogOpen = ref(false)
const selected = ref<AppointmentDto | null>(null)
function openDialog(appointment: AppointmentDto | null) {
  selected.value = appointment
  dialogOpen.value = true
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div v-if="canManage" class="ui-row ui-row--end">
      <UiButton icon="add" @click="openDialog(null)">{{ t('crm.appointments.create') }}</UiButton>
    </div>

    <UiLoader v-if="pending && !appointments.length" />
    <template v-else>
      <section class="ui-stack">
        <h2 class="kern-heading-small">{{ t('crm.appointments.upcoming') }}</h2>
        <CrmAppointmentList
          v-if="upcoming.length"
          :appointments="upcoming"
          :editable="canManage"
          @select="openDialog"
        />
        <UiEmptyState
          v-else
          icon="calendar-month"
          :title="t('crm.appointments.empty.title')"
          :level="3"
        >
          <p>
            {{
              canManage ? t('crm.appointments.empty.advisory') : t('crm.appointments.empty.founder')
            }}
          </p>
        </UiEmptyState>
      </section>

      <details v-if="past.length" class="kern-details">
        <summary class="kern-details__header">
          <span class="kern-title">{{ t('crm.appointments.past', { count: past.length }) }}</span>
        </summary>
        <div class="kern-details__body">
          <CrmAppointmentList :appointments="past" :editable="canManage" @select="openDialog" />
        </div>
      </details>
    </template>

    <CrmAppointmentDialog
      v-model:open="dialogOpen"
      :appointment="selected"
      :team-id="teamId"
      :readonly="!canManage"
      @saved="refresh()"
    />
  </div>
</template>
