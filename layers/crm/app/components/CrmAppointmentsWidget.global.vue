<script setup lang="ts">
import type { AppointmentDto } from '#layers/crm/shared/schemas'

/** Start page card: the next appointments (all teams or the founder's own). */
const { t } = useI18n()
const format = useFormat()
const { appointmentRange, kindIcon } = useCrmFormat()

const today = useState('crm:today', () => format.today())
const { data: appointments } = await useFetch<AppointmentDto[]>('/api/crm/appointments', {
  query: { from: today.value, limit: 5 },
  default: () => [],
})
</script>

<template>
  <UiCard :title="t('crm.appointments.widget.title')">
    <ul v-if="appointments.length" class="ui-plain-list ui-stack ui-stack--sm ui-divided">
      <li v-for="appointment in appointments" :key="appointment.id" class="crm-widget-appointment">
        <UiIcon
          :name="kindIcon(appointment.kind)"
          size="sm"
          :label="t(`crm.appointments.kind.${appointment.kind}`)"
        />
        <div>
          <p class="kern-body">
            <strong>{{ appointment.title }}</strong>
          </p>
          <p class="kern-body kern-body--small ui-muted">
            {{ appointmentRange(appointment) }}
            <template v-if="appointment.teamName"> · {{ appointment.teamName }}</template>
          </p>
        </div>
      </li>
    </ul>
    <p v-else class="kern-body ui-muted">{{ t('crm.appointments.widget.empty') }}</p>
    <template #footer>
      <UiButton variant="secondary" to="/kalender" icon-right="arrow-forward">
        {{ t('crm.appointments.widget.all') }}
      </UiButton>
    </template>
  </UiCard>
</template>
