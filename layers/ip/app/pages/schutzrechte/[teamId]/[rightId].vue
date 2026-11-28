<script setup lang="ts">
import type { IpRightDto } from '#layers/ip/shared/schemas'

definePageMeta({ module: 'ip', access: 'ip.right.read' })

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const apiError = useApiError()
const { can } = usePermissions()

const rightId = computed(() => String(route.params.rightId))
const { data, error, refresh } = await useFetch<IpRightDto>(() => `/api/ip/rights/${rightId.value}`)
if (error.value || !data.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage,
  })
}
// Old links with another team in the path still lead to the right place.
if (data.value.teamId !== route.params.teamId) {
  await navigateTo(`/schutzrechte/${data.value.teamId}/${data.value.id}`, { replace: true })
}
useHead({ title: () => `${data.value?.title ?? ''} – ${t('ip.title')}` })

const canManage = computed(() =>
  data.value ? can('ip.right.manage', { teamId: data.value.teamId }) : false,
)

// --- freedom to operate --------------------------------------------------------
const ftoNotes = ref(data.value.ftoNotes)
watch(
  () => data.value?.ftoNotes,
  (value) => {
    ftoNotes.value = value ?? ''
  },
)
const savingFto = ref(false)
async function saveFto() {
  savingFto.value = true
  try {
    data.value = await $fetch<IpRightDto>(`/api/ip/rights/${rightId.value}`, {
      method: 'PATCH',
      body: { ftoNotes: ftoNotes.value },
    })
    toast.success(t('ip.detail.saved'))
  } catch (err) {
    toast.error(apiError(err))
  } finally {
    savingFto.value = false
  }
}

// --- delete -----------------------------------------------------------------
const deleteOpen = ref(false)
const deleting = ref(false)
async function remove() {
  if (!data.value) return
  deleting.value = true
  const teamId = data.value.teamId
  try {
    await $fetch(`/api/ip/rights/${rightId.value}`, { method: 'DELETE' })
    deleteOpen.value = false
    toast.success(t('ip.detail.delete.deleted'))
    await navigateTo(`/schutzrechte/${teamId}`)
  } catch (err) {
    toast.error(apiError(err))
  } finally {
    deleting.value = false
  }
}

function onSaved(right: IpRightDto) {
  data.value = right
}
</script>

<template>
  <template v-if="data">
    <UiPageHeader
      :title="data.title"
      :lead="
        t('ip.detail.lead', {
          kind: t(`ip.kinds.${data.kind}`),
          team: data.teamName,
          status: t(`ip.statuses.${data.status}`),
        })
      "
      :back-to="`/schutzrechte/${data.teamId}`"
      :back-label="t('ip.detail.back', { team: data.teamName })"
    />

    <UiAlert variant="info" :title="t('ip.detail.confidentialTitle')">
      <p class="kern-body">{{ t('ip.detail.confidential') }}</p>
    </UiAlert>

    <div class="ui-stack ui-stack--lg ip-detail">
      <UiCard :title="t('ip.detail.sections.data')">
        <IpRightForm :right="data" :editable="canManage" @saved="onSaved" />
      </UiCard>

      <UiCard :title="t('ip.detail.sections.deadlines')">
        <IpDeadlinesSection :right="data" :editable="canManage" @changed="refresh()" />
      </UiCard>

      <UiCard :title="t('ip.detail.sections.documents')">
        <IpDocumentsSection :right="data" :editable="canManage" @changed="refresh()" />
      </UiCard>

      <UiCard :title="t('ip.detail.sections.fto')">
        <div class="ui-stack">
          <p class="kern-body">{{ t('ip.detail.fto.lead') }}</p>
          <form v-if="canManage" class="ui-form ui-form--wide" @submit.prevent="saveFto">
            <UiTextarea
              v-model="ftoNotes"
              :label="t('ip.detail.fto.field')"
              :rows="6"
              :maxlength="20000"
            />
            <div>
              <UiButton type="submit" icon="save" :loading="savingFto">
                {{ t('ip.detail.fto.save') }}
              </UiButton>
            </div>
          </form>
          <p v-else class="kern-body ip-prewrap" :class="{ 'ui-muted': !data.ftoNotes }">
            {{ data.ftoNotes || t('ip.detail.fto.empty') }}
          </p>
        </div>
      </UiCard>

      <UiCard v-if="canManage" :title="t('ip.detail.sections.delete')">
        <div class="ui-stack">
          <p class="kern-body">{{ t('ip.detail.delete.text') }}</p>
          <div>
            <UiButton variant="secondary" icon="delete" @click="deleteOpen = true">
              {{ t('ip.detail.delete.button') }}
            </UiButton>
          </div>
        </div>
      </UiCard>
    </div>

    <UiDialog v-if="canManage" v-model:open="deleteOpen" :title="t('ip.detail.delete.dialogTitle')">
      <p class="kern-body">{{ t('ip.detail.delete.dialogText', { title: data.title }) }}</p>
      <template #footer>
        <UiButton variant="secondary" @click="deleteOpen = false">
          {{ t('ui.actions.cancel') }}
        </UiButton>
        <UiButton icon="delete" :loading="deleting" @click="remove">
          {{ t('ip.detail.delete.confirm') }}
        </UiButton>
      </template>
    </UiDialog>
  </template>
</template>
