<script setup lang="ts">
import type { AppointmentDto } from '#layers/crm/shared/schemas'

/** List of appointments; every entry opens the dialog (edit or details). */
defineProps<{
  appointments: ReadonlyArray<AppointmentDto>
  /** Show the team name (lists across teams). */
  showTeam?: boolean
  /** The viewer may edit: changes the accessible name of the action. */
  editable?: boolean
}>()
const emit = defineEmits<{ select: [appointment: AppointmentDto] }>()

const { t } = useI18n()
const { appointmentRange, kindIcon } = useCrmFormat()
</script>

<template>
  <ul class="ui-plain-list crm-appointments">
    <li v-for="appointment in appointments" :key="appointment.id" class="crm-appointment">
      <UiIcon :name="kindIcon(appointment.kind)" class="crm-appointment__icon" />
      <div class="crm-appointment__main">
        <p class="kern-body">
          <strong>{{ appointment.title }}</strong>
        </p>
        <p class="kern-body kern-body--small">
          {{ appointmentRange(appointment) }}
          <template v-if="appointment.location"> · {{ appointment.location }}</template>
        </p>
        <div class="ui-row">
          <UiBadge variant="neutral">{{ t(`crm.appointments.kind.${appointment.kind}`) }}</UiBadge>
          <UiBadge v-if="showTeam" variant="neutral">
            {{ appointment.teamName ?? t('crm.appointments.noTeam') }}
          </UiBadge>
          <UiBadge
            v-if="editable && appointment.teamId && !appointment.visibleToTeam"
            variant="warning"
          >
            {{ t('crm.appointments.internal') }}
          </UiBadge>
        </div>
      </div>
      <UiButton
        variant="tertiary"
        size="small"
        :icon="editable ? 'edit' : 'visibility'"
        icon-only
        @click="emit('select', appointment)"
      >
        {{
          t(editable ? 'crm.appointments.edit' : 'crm.appointments.show', {
            title: appointment.title,
          })
        }}
      </UiButton>
    </li>
  </ul>
</template>
