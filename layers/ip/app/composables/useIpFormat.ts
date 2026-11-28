import { daysBetween } from '#layers/core/shared/time'
import type { DeadlineState, IpRightStatus } from '#layers/ip/shared/rights'
import { deadlineState } from '#layers/ip/shared/rights'

type BadgeVariant = 'info' | 'success' | 'warning' | 'danger' | 'neutral'

const STATUS_VARIANTS: Record<IpRightStatus, BadgeVariant> = {
  idea: 'neutral',
  in_preparation: 'info',
  filed: 'info',
  published: 'info',
  granted: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
  lapsed: 'neutral',
}

const STATE_VARIANTS: Record<DeadlineState, BadgeVariant> = {
  done: 'success',
  overdue: 'danger',
  due_soon: 'warning',
  upcoming: 'neutral',
}

/** Display helpers of the IP module. */
export function useIpFormat() {
  const { t } = useI18n()
  const format = useFormat()
  const today = useState('ip:today', () => format.today())

  /** "heute", "in 12 Tagen", "seit 3 Tagen überfällig". */
  function relative(dueDate: string): string {
    const left = daysBetween(today.value, dueDate)
    if (left < 0) return t('ip.deadlines.overdueBy', { n: -left }, -left)
    return t('ip.deadlines.relative', { n: left }, left)
  }

  function state(deadline: { dueDate: string; done: boolean }) {
    const value = deadlineState(deadline, today.value)
    return { value, variant: STATE_VARIANTS[value], label: t(`ip.deadlineStates.${value}`) }
  }

  function reminderLabel(days: number): string {
    return t('ip.deadlines.reminderOption', { n: days }, days)
  }

  return {
    today,
    relative,
    state,
    reminderLabel,
    statusVariant: (status: IpRightStatus) => STATUS_VARIANTS[status],
  }
}
