<script setup lang="ts">
defineProps<{ open: boolean }>()

const { groups } = useNavigation()
const route = useRoute()

function isCurrent(to: string) {
  return to === '/' ? route.path === '/' : route.path === to || route.path.startsWith(`${to}/`)
}
</script>

<template>
  <nav
    id="gp-nav"
    class="gp-nav"
    :class="{ 'gp-nav--open': open }"
    :aria-label="$t('ui.shell.mainNav')"
  >
    <template v-for="group in groups" :key="group.section">
      <details v-if="group.section === 'planned'" class="gp-nav__details">
        <summary>
          {{ $t(`ui.nav.sections.${group.section}`) }}
          <UiIcon name="expand-more" size="sm" />
        </summary>
        <ul class="gp-nav__list">
          <li v-for="item in group.items" :key="item.to">
            <NuxtLink
              :to="item.to"
              class="gp-nav__link"
              :aria-current="isCurrent(item.to) ? 'page' : undefined"
            >
              <UiIcon :name="item.icon" />
              {{ $t(item.labelKey) }}
            </NuxtLink>
          </li>
        </ul>
      </details>
      <div v-else>
        <p :id="`gp-nav-${group.section}`" class="gp-nav__group-title">
          {{ $t(`ui.nav.sections.${group.section}`) }}
        </p>
        <ul class="gp-nav__list" :aria-labelledby="`gp-nav-${group.section}`">
          <li v-for="item in group.items" :key="item.to">
            <NuxtLink
              :to="item.to"
              class="gp-nav__link"
              :aria-current="isCurrent(item.to) ? 'page' : undefined"
            >
              <UiIcon :name="item.icon" />
              {{ $t(item.labelKey) }}
            </NuxtLink>
          </li>
        </ul>
      </div>
    </template>
    <div class="gp-nav__footer">
      <NuxtLink to="/impressum" class="kern-link kern-link--no-visited-state">{{
        $t('ui.legal.imprint')
      }}</NuxtLink>
      <NuxtLink to="/datenschutz" class="kern-link kern-link--no-visited-state">{{
        $t('ui.legal.privacy')
      }}</NuxtLink>
    </div>
  </nav>
</template>
