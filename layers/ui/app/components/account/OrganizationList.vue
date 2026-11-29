<script setup lang="ts">
/** The person's organizations with a button to switch to each one (I7). */
const { session, switchOrganization } = useSession()
const roleLabel = useRoleLabel()
const toast = useToast()
const apiError = useApiError()
const pending = ref<string | null>(null)

const organizations = computed(() => session.value?.organizations ?? [])

async function choose(id: string) {
  pending.value = id
  try {
    await switchOrganization(id)
  } catch (error) {
    toast.error(apiError(error))
    pending.value = null
  }
}
</script>

<template>
  <ul class="ui-plain-list ui-stack ui-stack--sm">
    <li
      v-for="organization in organizations"
      :key="organization.id"
      class="ui-row ui-row--between account-orgs__item"
    >
      <span class="kern-body">
        <strong>{{ organization.name }}</strong>
        <br />
        <span class="ui-muted">{{ roleLabel(organization.role) }}</span>
      </span>
      <UiBadge v-if="organization.id === session?.organization.id" variant="success">
        {{ $t('ui.account.organizations.current') }}
      </UiBadge>
      <UiButton
        v-else
        variant="secondary"
        size="small"
        icon="swap-horiz"
        :loading="pending === organization.id"
        :aria-label="`${$t('ui.account.organizations.switch')}: ${organization.name}`"
        @click="choose(organization.id)"
      >
        {{ $t('ui.account.organizations.switch') }}
      </UiButton>
    </li>
  </ul>
</template>
