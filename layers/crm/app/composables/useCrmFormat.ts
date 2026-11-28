import type { TeamStatus } from '#layers/core/shared/schemas'
import { zonedDayKey } from '#layers/crm/shared/calendar'
import type {
  AppointmentDto,
  AppointmentKind,
  ConsultationStatus,
} from '#layers/crm/shared/schemas'

type BadgeVariant = 'info' | 'success' | 'warning' | 'danger' | 'neutral'

const KIND_ICONS: Record<AppointmentKind, string> = {
  consultation: 'forum',
  deadline: 'flag',
  event: 'calendar-month',
}

const TEAM_STATUS_VARIANTS: Record<TeamStatus, BadgeVariant> = {
  active: 'success',
  paused: 'warning',
  archived: 'neutral',
}

const CONSULTATION_VARIANTS: Record<ConsultationStatus, BadgeVariant> = {
  open: 'warning',
  scheduled: 'info',
  done: 'success',
  dismissed: 'neutral',
}

/** Display helpers shared by the CRM components. */
export function useCrmFormat() {
  const { t, te } = useI18n()
  const format = useFormat()

  /** "27.11.2026, 10:00 bis 11:00" – the date is not repeated on the same day. */
  function appointmentRange(appointment: Pick<AppointmentDto, 'startsAt' | 'endsAt'>): string {
    const start = format.dateTime(appointment.startsAt)
    if (!appointment.endsAt) return start
    const sameDay = zonedDayKey(appointment.startsAt) === zonedDayKey(appointment.endsAt)
    const end = sameDay ? format.time(appointment.endsAt) : format.dateTime(appointment.endsAt)
    return `${start} ${t('crm.appointments.until')} ${end}`
  }

  /** Known topic codes are translated, codes from other modules shown as is. */
  function reasonLabel(reason: string): string {
    const key = `crm.consultations.reasons.${reason}`
    return te(key) ? t(key) : reason
  }

  return {
    appointmentRange,
    reasonLabel,
    kindIcon: (kind: AppointmentKind) => KIND_ICONS[kind],
    teamStatusVariant: (status: TeamStatus) => TEAM_STATUS_VARIANTS[status],
    consultationVariant: (status: ConsultationStatus) => CONSULTATION_VARIANTS[status],
  }
}
