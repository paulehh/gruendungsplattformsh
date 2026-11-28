import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { addTemplate, addTypeTemplate, defineNuxtModule } from '@nuxt/kit'

/**
 * Module registry: collects `module.ts` from every layer and exposes them as
 * `#gp/modules` (client + server). Adding a layer with a `module.ts` is all it
 * takes to register navigation, permissions and team tabs – no core changes.
 */
export default defineNuxtModule({
  meta: { name: 'gp-module-registry' },
  setup(_options, nuxt) {
    const files = nuxt.options._layers
      .map((layer) => join(layer.config.rootDir, 'module.ts'))
      .filter((file) => existsSync(file))
      .sort()

    // A .ts template on purpose: Nitro bundles it (a .mjs file would be loaded
    // by Node directly in dev mode, bypassing the bundler for the layer code).
    const template = addTemplate({
      filename: 'gp-modules.ts',
      write: true,
      getContents: () =>
        [
          ...files.map((file, i) => `import m${i} from ${JSON.stringify(file)}`),
          `export const modules = [${files.map((_, i) => `m${i}`).join(', ')}]`,
          '',
        ].join('\n'),
    })

    nuxt.options.alias['#gp/modules'] = template.dst
    nuxt.hook('nitro:config', (config) => {
      config.alias = { ...config.alias, '#gp/modules': template.dst }
      config.externals = config.externals ?? {}
      config.externals.inline = [...(config.externals.inline ?? []), template.dst]
    })

    const moduleType = (file: string) =>
      `typeof import(${JSON.stringify(file.replace(/\.ts$/, ''))}).default`
    addTypeTemplate(
      {
        filename: 'types/gp-modules.d.ts',
        getContents: () =>
          [
            `declare module '#gp/modules' {`,
            `  export const modules: readonly [${files.map(moduleType).join(', ')}]`,
            `  /** Union of every registered permission action. */`,
            `  export type AppAction = ${
              files.map((file) => `keyof (${moduleType(file)})['permissions']`).join(' | ') ||
              'never'
            }`,
            `}`,
            '',
          ].join('\n'),
      },
      { nitro: true, nuxt: true },
    )
  },
})
