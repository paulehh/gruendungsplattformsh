<script setup lang="ts">
/** Header button for people in several organizations (I7). */
const { session } = useSession()
const open = ref(false)
const several = computed(() => (session.value?.organizations.length ?? 0) > 1)
</script>

<template>
  <template v-if="several">
    <UiButton
      variant="tertiary"
      size="small"
      icon="swap-horiz"
      class="gp-header__switch"
      @click="open = true"
    >
      {{ $t('ui.account.organizations.headerSwitch') }}
    </UiButton>
    <UiDialog v-model:open="open" :title="$t('ui.account.organizations.dialogTitle')">
      <p class="kern-body">{{ $t('ui.account.organizations.dialogText') }}</p>
      <AccountOrganizationList />
    </UiDialog>
  </template>
</template>
