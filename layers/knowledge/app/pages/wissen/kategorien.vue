<script setup lang="ts">
import type { CategoryDto, CategoryListDto } from '#layers/knowledge/shared/schemas'

definePageMeta({ module: 'knowledge', access: 'knowledge.category.manage' })

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
useHead({ title: () => t('knowledge.categories.title') })

const { data, refresh } = await useFetch<CategoryListDto>('/api/knowledge/categories')
const categories = computed(() => data.value?.categories ?? [])

const dialogOpen = ref(false)
const editing = ref<CategoryDto | null>(null)
const form = reactive({ name: '', description: '' })
const formError = ref<string | null>(null)
const saving = ref(false)

function openDialog(category: CategoryDto | null) {
  editing.value = category
  form.name = category?.name ?? ''
  form.description = category?.description ?? ''
  formError.value = null
  dialogOpen.value = true
}

async function save() {
  if (!form.name.trim()) {
    formError.value = t('knowledge.categories.nameRequired')
    return
  }
  saving.value = true
  formError.value = null
  try {
    if (editing.value) {
      await $fetch(`/api/knowledge/categories/${editing.value.id}`, { method: 'PATCH', body: form })
    } else {
      await $fetch('/api/knowledge/categories', { method: 'POST', body: form })
    }
    dialogOpen.value = false
    toast.success(t('ui.saved'))
    await refresh()
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function move(category: CategoryDto, direction: 'up' | 'down') {
  try {
    await $fetch(`/api/knowledge/categories/${category.id}`, {
      method: 'PATCH',
      body: { move: direction },
    })
    toast.success(t('knowledge.categories.moved'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}

async function remove(category: CategoryDto) {
  if (!window.confirm(t('knowledge.categories.deleteConfirm', { name: category.name }))) return
  try {
    await $fetch(`/api/knowledge/categories/${category.id}`, { method: 'DELETE' })
    toast.success(t('ui.deleted'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}
</script>

<template>
  <UiPageHeader
    :title="t('knowledge.categories.title')"
    :lead="t('knowledge.categories.lead')"
    back-to="/wissen"
    :back-label="t('knowledge.actions.backToList')"
  >
    <template #actions>
      <UiButton icon="add" @click="openDialog(null)">{{
        t('knowledge.categories.create')
      }}</UiButton>
    </template>
  </UiPageHeader>

  <UiEmptyState
    v-if="!categories.length"
    icon="tune"
    :title="t('knowledge.categories.empty.title')"
  >
    <p>{{ t('knowledge.categories.empty.text') }}</p>
    <template #actions>
      <UiButton icon="add" @click="openDialog(null)">{{
        t('knowledge.categories.create')
      }}</UiButton>
    </template>
  </UiEmptyState>

  <ol v-else class="ui-plain-list kb-categories" :aria-label="t('knowledge.categories.listLabel')">
    <li v-for="(category, index) in categories" :key="category.id" class="kb-category">
      <div class="kb-category__main">
        <p class="kern-body">
          <strong>{{ category.name }}</strong>
        </p>
        <p v-if="category.description" class="kern-body kern-body--small ui-muted">
          {{ category.description }}
        </p>
        <p class="kern-body kern-body--small">
          {{
            t(
              'knowledge.categories.articleCount',
              { count: category.articleCount },
              category.articleCount,
            )
          }}
        </p>
      </div>
      <div class="kb-category__actions">
        <UiButton
          variant="tertiary"
          size="small"
          :disabled="index === 0"
          @click="move(category, 'up')"
        >
          <span aria-hidden="true">↑</span>
          <span class="kern-sr-only">{{
            t('knowledge.categories.moveUp', { name: category.name })
          }}</span>
        </UiButton>
        <UiButton
          variant="tertiary"
          size="small"
          :disabled="index === categories.length - 1"
          @click="move(category, 'down')"
        >
          <span aria-hidden="true">↓</span>
          <span class="kern-sr-only">{{
            t('knowledge.categories.moveDown', { name: category.name })
          }}</span>
        </UiButton>
        <UiButton
          variant="tertiary"
          size="small"
          icon="edit"
          icon-only
          @click="openDialog(category)"
        >
          {{ t('knowledge.categories.editAction', { name: category.name }) }}
        </UiButton>
        <UiButton variant="tertiary" size="small" icon="delete" icon-only @click="remove(category)">
          {{ t('knowledge.categories.deleteAction', { name: category.name }) }}
        </UiButton>
      </div>
    </li>
  </ol>

  <UiDialog
    v-model:open="dialogOpen"
    :title="editing ? t('knowledge.categories.editTitle') : t('knowledge.categories.createTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form id="kb-category-form" class="ui-form" novalidate @submit.prevent="save">
      <UiInput
        v-model="form.name"
        :label="t('knowledge.categories.name')"
        :maxlength="80"
        required
      />
      <UiTextarea
        v-model="form.description"
        :label="t('knowledge.categories.description')"
        :rows="3"
        :maxlength="500"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="dialogOpen = false">{{
        t('ui.actions.cancel')
      }}</UiButton>
      <UiButton type="submit" form="kb-category-form" :loading="saving">{{
        t('ui.actions.save')
      }}</UiButton>
    </template>
  </UiDialog>
</template>
