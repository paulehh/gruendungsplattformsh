<script setup lang="ts">
import type { ModelDto } from '#layers/readiness/shared/types'

definePageMeta({ module: 'readiness', access: 'readiness.model.manage' })

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
useHead({ title: () => t('readiness.model.title') })

const { data: model } = await useFetch<ModelDto>('/api/readiness/model')
if (!model.value) throw createError({ statusCode: 404, fatal: true })

/** Criteria are edited as text, one per line. */
function toForm(source: ModelDto) {
  return {
    name: source.name,
    description: source.description,
    dimensions: source.dimensions.map((dimension) => ({
      id: dimension.id,
      key: dimension.key,
      name: dimension.name,
      shortName: dimension.shortName,
      description: dimension.description,
      levels: dimension.levels.map((level) => ({
        level: level.level,
        title: level.title,
        description: level.description,
        criteriaText: level.criteria.join('\n'),
      })),
    })),
  }
}
const form = reactive(toForm(model.value))
const saving = ref(false)
const failure = ref<string | null>(null)

async function save() {
  saving.value = true
  failure.value = null
  try {
    const updated = await $fetch<ModelDto>('/api/readiness/model', {
      method: 'PUT',
      body: {
        name: form.name,
        description: form.description,
        dimensions: form.dimensions.map((dimension) => ({
          id: dimension.id,
          name: dimension.name,
          shortName: dimension.shortName,
          description: dimension.description,
          levels: dimension.levels.map((level) => ({
            level: level.level,
            title: level.title,
            description: level.description,
            criteria: level.criteriaText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
          })),
        })),
      },
    })
    Object.assign(form, toForm(updated))
    toast.success(t('ui.saved'))
  } catch (error) {
    failure.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiPageHeader :title="t('readiness.model.title')" :lead="t('readiness.model.lead')">
    <template #actions>
      <UiButton icon="save" :loading="saving" @click="save">{{ t('ui.actions.save') }}</UiButton>
    </template>
  </UiPageHeader>

  <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />
  <UiAlert variant="info" :title="t('readiness.model.structure.title')">
    <p class="kern-body">{{ t('readiness.model.structure.text') }}</p>
  </UiAlert>

  <form class="ui-stack ui-stack--lg" novalidate @submit.prevent="save">
    <UiCard :title="t('readiness.model.general')">
      <div class="ui-form">
        <UiInput
          v-model="form.name"
          :label="t('readiness.model.fields.name')"
          required
          :maxlength="120"
        />
        <UiTextarea
          v-model="form.description"
          :label="t('readiness.model.fields.description')"
          :rows="3"
        />
      </div>
    </UiCard>

    <details
      v-for="dimension in form.dimensions"
      :key="dimension.id"
      class="kern-accordion rd-model__dimension"
    >
      <summary class="kern-accordion__header">
        <span class="kern-title">{{ dimension.name }}</span>
      </summary>
      <section class="kern-accordion__body ui-stack ui-stack--lg">
        <div class="ui-form">
          <UiInput
            v-model="dimension.name"
            :label="t('readiness.model.fields.dimensionName')"
            required
            :maxlength="80"
          />
          <UiInput
            v-model="dimension.shortName"
            :label="t('readiness.model.fields.shortName')"
            :hint="t('readiness.model.fields.shortNameHint')"
            required
            :maxlength="24"
          />
          <UiTextarea
            v-model="dimension.description"
            :label="t('readiness.model.fields.dimensionDescription')"
            :rows="2"
          />
        </div>
        <fieldset
          v-for="level in dimension.levels"
          :key="level.level"
          class="kern-fieldset rd-model__level"
        >
          <legend class="kern-label">{{ t('readiness.levelN', { n: level.level }) }}</legend>
          <div class="ui-form ui-form--wide">
            <UiInput
              v-model="level.title"
              :label="t('readiness.model.fields.levelTitle')"
              required
              :maxlength="120"
            />
            <UiTextarea
              v-model="level.description"
              :label="t('readiness.model.fields.levelDescription')"
              :rows="2"
            />
            <UiTextarea
              v-model="level.criteriaText"
              :label="t('readiness.model.fields.criteria')"
              :hint="t('readiness.model.fields.criteriaHint')"
              :rows="3"
            />
          </div>
        </fieldset>
      </section>
    </details>

    <div class="ui-row ui-row--end">
      <UiButton type="submit" icon="save" :loading="saving">{{ t('ui.actions.save') }}</UiButton>
    </div>
  </form>
</template>
