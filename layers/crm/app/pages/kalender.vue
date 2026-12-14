<script setup lang="ts">
import {
  addMonths,
  gridRange,
  groupByDay,
  isMonthKey,
  monthGrid,
  monthRange,
} from '#layers/crm/shared/calendar'
import type { AppointmentDto, CalendarEntryDto } from '#layers/crm/shared/schemas'

definePageMeta({ module: 'crm', access: 'crm.appointment.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const format = useFormat()
const { canAccess, isAdvisoryTeam } = usePermissions()
const { kindIcon } = useCrmFormat()
useHead({ title: () => t('crm.calendar.title') })

const canManage = computed(() => canAccess('crm.appointment.manage'))
const today = useState('crm:today', () => format.today())

// The month lives in the URL (?monat=2026-11).
const month = computed<string>({
  get: () => (isMonthKey(route.query.monat) ? route.query.monat : today.value.slice(0, 7)),
  set: (value) => {
    router.replace({ query: { ...route.query, monat: value } })
  },
})

// Month and weekday names in the language of the interface (M7).
const formats = computed(() => {
  const tag = format.tag()
  return {
    month: new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    day: new Intl.DateTimeFormat(tag, { dateStyle: 'full', timeZone: 'UTC' }),
    weekdayLong: new Intl.DateTimeFormat(tag, { weekday: 'long', timeZone: 'UTC' }),
    weekdayShort: new Intl.DateTimeFormat(tag, { weekday: 'short', timeZone: 'UTC' }),
  }
})
const dayFormat = { format: (date: Date) => formats.value.day.format(date) }
const asDate = (day: string) => new Date(`${day}T00:00:00Z`)
const monthLabel = computed(() => formats.value.month.format(asDate(`${month.value}-01`)))
// 1 January 2024 was a Monday.
const weekdays = computed(() =>
  Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.UTC(2024, 0, 1 + index))
    return {
      long: formats.value.weekdayLong.format(date),
      short: formats.value.weekdayShort.format(date),
    }
  }),
)

const weeks = computed(() => monthGrid(month.value))
const { data: appointments, refresh } = await useFetch<AppointmentDto[]>('/api/crm/appointments', {
  query: computed(() => gridRange(month.value)),
  default: () => [],
})
// Dates of other modules, e.g. deadlines of industrial property rights.
const { data: entries } = await useFetch<CalendarEntryDto[]>('/api/crm/calendar/entries', {
  query: computed(() => gridRange(month.value)),
  default: () => [],
})
const byDay = computed(() => groupByDay(appointments.value))
const entriesByDay = computed(() => {
  const groups = new Map<string, CalendarEntryDto[]>()
  for (const entry of entries.value)
    groups.set(entry.date, [...(groups.get(entry.date) ?? []), entry])
  return groups
})
const entriesInMonth = computed(() =>
  entries.value.filter((entry) => entry.date.startsWith(month.value)),
)
const inMonth = computed(() =>
  weeks.value
    .flat()
    .filter((day) => day.inMonth)
    .flatMap((day) => byDay.value.get(day.key) ?? []),
)

// Teams for the form; founders only ever see the read-only dialog.
const { data: teams } = await useFetch('/api/teams', {
  default: () => [],
  immediate: canManage.value,
})

// Export of the appointments of the month shown (J1).
const exportOpen = ref(false)
const exportHref = computed(
  () => `/api/crm/appointments/export?${new URLSearchParams(monthRange(month.value))}`,
)

const dialogOpen = ref(false)
const selected = ref<AppointmentDto | null>(null)
function openDialog(appointment: AppointmentDto | null) {
  selected.value = appointment
  dialogOpen.value = true
}
</script>

<template>
  <UiPageHeader
    :title="t('crm.calendar.title')"
    :lead="isAdvisoryTeam ? t('crm.calendar.leadAdvisory') : t('crm.calendar.leadFounder')"
  >
    <template #actions>
      <UiButton variant="secondary" icon="download" @click="exportOpen = true">
        {{ t('crm.listExport.button') }}
      </UiButton>
      <UiButton v-if="canManage" icon="add" @click="openDialog(null)">{{
        t('crm.appointments.create')
      }}</UiButton>
    </template>
  </UiPageHeader>

  <nav class="crm-calendar__nav" :aria-label="t('crm.calendar.navLabel')">
    <UiButton
      variant="secondary"
      size="small"
      icon="chevron-left"
      @click="month = addMonths(month, -1)"
    >
      {{ t('crm.calendar.previous') }}
    </UiButton>
    <UiButton variant="secondary" size="small" @click="month = today.slice(0, 7)">
      {{ t('crm.calendar.today') }}
    </UiButton>
    <UiButton
      variant="secondary"
      size="small"
      icon-right="chevron-right"
      @click="month = addMonths(month, 1)"
    >
      {{ t('crm.calendar.next') }}
    </UiButton>
    <h2 class="kern-heading-medium crm-calendar__month" aria-live="polite">{{ monthLabel }}</h2>
  </nav>

  <div class="ui-table-wrap crm-calendar__wrap">
    <table class="crm-calendar">
      <caption class="kern-sr-only">
        {{
          t('crm.calendar.caption', { month: monthLabel })
        }}
      </caption>
      <thead>
        <tr>
          <th
            v-for="weekday in weekdays"
            :key="weekday.long"
            scope="col"
            class="crm-calendar__weekday"
          >
            <span aria-hidden="true">{{ weekday.short }}</span>
            <span class="kern-sr-only">{{ weekday.long }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="week in weeks" :key="week[0]!.key">
          <td
            v-for="day in week"
            :key="day.key"
            class="crm-calendar__day"
            :class="{
              'crm-calendar__day--outside': !day.inMonth,
              'crm-calendar__day--today': day.key === today,
            }"
            :aria-current="day.key === today ? 'date' : undefined"
          >
            <time :datetime="day.key" class="crm-calendar__date">
              <span aria-hidden="true">{{ day.day }}</span>
              <span class="kern-sr-only">
                {{ dayFormat.format(asDate(day.key)) }}
                <template v-if="day.key === today">({{ t('crm.calendar.todayMarker') }})</template>
              </span>
            </time>
            <ul
              v-if="entriesByDay.get(day.key) || byDay.get(day.key)"
              class="ui-plain-list crm-calendar__items"
            >
              <li v-for="entry in entriesByDay.get(day.key) ?? []" :key="entry.id">
                <NuxtLink
                  :to="entry.to"
                  class="crm-calendar__item crm-calendar__item--entry"
                  :class="{ 'crm-calendar__item--done': entry.done }"
                >
                  <UiIcon :name="entry.icon" size="sm" />
                  <span>
                    {{ t(entry.labelKey, { title: entry.title }) }}
                    <template v-if="entry.done"> ({{ t('crm.calendar.entryDone') }})</template>
                  </span>
                </NuxtLink>
              </li>
              <li v-for="appointment in byDay.get(day.key)" :key="appointment.id">
                <button type="button" class="crm-calendar__item" @click="openDialog(appointment)">
                  <UiIcon
                    :name="kindIcon(appointment.kind)"
                    size="sm"
                    :label="t(`crm.appointments.kind.${appointment.kind}`)"
                  />
                  <span>
                    <span class="crm-calendar__time">{{ format.time(appointment.startsAt) }}</span>
                    {{ appointment.title }}
                  </span>
                </button>
              </li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <section class="ui-stack">
    <h2 class="kern-heading-small">{{ t('crm.calendar.agenda', { month: monthLabel }) }}</h2>
    <CrmAppointmentList
      v-if="inMonth.length"
      :appointments="inMonth"
      :editable="canManage"
      show-team
      @select="openDialog"
    />
    <UiEmptyState
      v-else
      icon="calendar-month"
      :title="t('crm.calendar.agendaEmpty.title')"
      :level="3"
    >
      <p>
        {{
          canManage ? t('crm.calendar.agendaEmpty.advisory') : t('crm.calendar.agendaEmpty.founder')
        }}
      </p>
    </UiEmptyState>
  </section>

  <section v-if="entriesInMonth.length" class="ui-stack">
    <h2 class="kern-heading-small">{{ t('crm.calendar.entries', { month: monthLabel }) }}</h2>
    <ul class="ui-plain-list ui-stack ui-stack--sm ui-divided">
      <li v-for="entry in entriesInMonth" :key="entry.id" class="crm-entry">
        <UiIcon :name="entry.icon" class="crm-appointment__icon" />
        <div>
          <p class="kern-body">
            <time :datetime="entry.date">{{ format.day(entry.date) }}</time> ·
            <NuxtLink :to="entry.to" class="kern-link kern-link--no-visited-state">
              {{ t(entry.labelKey, { title: entry.title }) }}
            </NuxtLink>
            <template v-if="entry.done"> ({{ t('crm.calendar.entryDone') }})</template>
          </p>
          <p v-if="entry.teamName" class="kern-body kern-body--small ui-muted">
            {{ entry.teamName }}
          </p>
        </div>
      </li>
    </ul>
  </section>

  <CrmCalendarFeed v-if="canAccess('crm.calendar.subscribe')" />

  <UiExportDialog
    v-model:open="exportOpen"
    :title="t('crm.listExport.appointments.dialogTitle')"
    :hint="t('crm.listExport.appointments.hint', { month: monthLabel })"
    :href="exportHref"
    :count="inMonth.length"
  />

  <CrmAppointmentDialog
    v-model:open="dialogOpen"
    :appointment="selected"
    :teams="teams"
    :readonly="!canManage"
    @saved="refresh()"
  />
</template>
