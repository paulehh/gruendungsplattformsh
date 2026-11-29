<script setup lang="ts">
import type { PackageSummaryDto, SubjectOptionDto } from '#layers/transfer/shared/schemas'

definePageMeta({ module: 'transfer', access: 'transfer.subject_access.run' })

const { t } = useI18n()
const toast = useToast()
const roleLabel = useRoleLabel()
useHead({ title: () => t('transfer.subjectAccess.title') })

const { data: subjects } = await useFetch<SubjectOptionDto[]>('/api/transfer/subjects', {
  default: () => [],
})
const userId = ref<string>('')
const selected = computed(() => subjects.value.find((person) => person.id === userId.value) ?? null)
const options = computed(() =>
  subjects.value.map((person) => ({
    value: person.id,
    label: `${person.status === 'deactivated' ? t('transfer.subjectAccess.deactivated', { name: person.name }) : person.name} – ${roleLabel(person.role)}, ${person.email}`,
  })),
)

const { data: summary, status } = await useFetch<PackageSummaryDto | null>(
  () => `/api/transfer/subjects/${userId.value}`,
  { default: () => null, immediate: false, watch: [userId] },
)

function started() {
  if (selected.value)
    toast.success(t('transfer.subjectAccess.started', { name: selected.value.name }))
}
</script>

<template>
  <UiPageHeader
    :title="t('transfer.subjectAccess.title')"
    :lead="t('transfer.subjectAccess.lead')"
  />

  <div class="ui-stack ui-stack--lg">
    <div class="ui-form">
      <UiSelect
        v-model="userId"
        :label="t('transfer.subjectAccess.person')"
        :options="options"
        :placeholder="t('transfer.subjectAccess.choose')"
        :hint="t('transfer.subjectAccess.outOfScope')"
        required
      />
    </div>

    <UiEmptyState
      v-if="!selected"
      icon="person-search"
      :title="t('transfer.subjectAccess.empty.title')"
    >
      <p>{{ t('transfer.subjectAccess.empty.text') }}</p>
    </UiEmptyState>

    <UiCard
      v-else
      :title="t('transfer.subjectAccess.preview.title', { name: selected.name })"
      as="section"
    >
      <div class="ui-stack">
        <UiLoader v-if="status === 'pending'" />
        <TransferSummaryTable
          v-else-if="summary"
          :summary="summary"
          :caption="t('transfer.subjectAccess.preview.caption')"
        />
        <UiAlert variant="warning" :title="t('transfer.subjectAccess.review.title')">
          <p>{{ t('transfer.subjectAccess.review.text') }}</p>
        </UiAlert>
        <div class="ui-row">
          <a
            class="kern-btn kern-btn--primary"
            :href="`/api/transfer/subjects/${selected.id}/package`"
            download
            @click="started"
          >
            <UiIcon name="download" />
            <span class="kern-label">{{ t('transfer.subjectAccess.download') }}</span>
          </a>
        </div>
      </div>
    </UiCard>
  </div>
</template>
