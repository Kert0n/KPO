import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import { appearanceSwitchLabelPlugin } from './lib/appearanceSwitchLabel'
import { askAiContextPlugin } from './lib/askAiContextPlugin'
import { assertAskAiContextParity } from './lib/askAiContext'
import { getNav, getRewrites, getSidebar } from './lib/content'
import { paletteCss } from './lib/paletteCss'
import { kpoDark, kpoLight } from './lib/shikiThemes'
import { applyMarkdownExtensions, mathStyles } from './markdown'
import { contentPagesFor, findContentPageByOutputPath } from './shared/content/contentCatalog'
import { SITE, siteUrl } from './shared/site'

export default defineConfig({
  lang: SITE.language,
  title: SITE.title,
  description: SITE.description,
  base: SITE.base,
  srcDir: 'content',
  cleanUrls: true,
  lastUpdated: true,

  buildEnd(siteConfig) {
    assertAskAiContextParity(siteConfig.outDir, {
      courseTitle: SITE.title,
      courseDescription: SITE.description
    })
  },

  // Папочные страницы (lectures/Lec1/vitepress.md) получают чистые URL
  // вида /lectures/01 — карта строится автоматически из файловой системы
  rewrites: getRewrites(),
  sitemap: {
    hostname: siteUrl('/'),
    transformItems: (items) => {
      const publishedUrls = new Set(
        contentPagesFor('sitemap').map((page) =>
          page.outputPath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
        )
      )
      return items.filter((item) => publishedUrls.has(item.url))
    }
  },

  transformPageData(pageData) {
    const page = findContentPageByOutputPath(pageData.relativePath)
    if (!page) return
    const canonical = siteUrl(page.route)
    const existingHead = Array.isArray(pageData.frontmatter.head) ? pageData.frontmatter.head : []
    return {
      // В браузере VitePress обновляет meta description из pageData.description;
      // без этого поля после загрузки подставлялось общее описание сайта.
      description: page.description || SITE.description,
      frontmatter: {
        ...pageData.frontmatter,
        search: page.inclusion.search,
        head: [
          ...existingHead,
          ['link', { rel: 'canonical', href: canonical }],
          ['meta', { property: 'og:title', content: page.title }],
          ['meta', { property: 'og:description', content: page.description || SITE.description }],
          ['meta', { property: 'og:url', content: canonical }],
          ['meta', { property: 'og:type', content: 'article' }],
          ...(page.kind === 'service'
            ? [['meta', { name: 'robots', content: 'noindex,nofollow' }] as const]
            : [])
        ]
      }
    }
  },

  // При сборке тег выводим сами: встроенный рендер VitePress не экранирует кавычки
  // в description и обрывает атрибут (лекции 7 и 10), а head экранируется.
  transformHead({ pageData }) {
    if (!findContentPageByOutputPath(pageData.relativePath)) return []
    return [['meta', { name: 'description', content: pageData.description || SITE.description }]]
  },

  // В папках лекций/дополнений публикуется только vitepress.md;
  // остальные .md — материалы редактора (черновики, заметки)
  srcExclude: [
    'lectures/_*/**',
    'extras/_*/**',
    'service-pages/_*/**',
    'lectures/*/!(vitepress).md',
    'extras/*/!(vitepress).md',
    'service-pages/*/!(vitepress).md'
  ],

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/KPO/favicon.svg' }],
    // Палитра кода (--kpo-code-*) генерируется из того же источника,
    // что и Shiki-темы: см. .vitepress/lib/palette.ts
    ['style', {}, paletteCss()],
    ['style', {}, mathStyles],
    // Выбранный язык применяется до отрисовки, чтобы секции ::: only /
    // <LangOnly> не мигали (приём тёмной темы VitePress)
    [
      'script',
      {},
      `;(function(){try{var l=localStorage.getItem(${JSON.stringify(SITE.storageKeys.codeLanguage)});if(!/^(kotlin|csharp|java|go)$/.test(l||""))l="kotlin";document.documentElement.dataset.kpoLang=l}catch(e){document.documentElement.dataset.kpoLang="kotlin"}})()`
    ]
  ],

  markdown: {
    lineNumbers: true,
    theme: { light: kpoLight, dark: kpoDark },
    config(md) {
      applyMarkdownExtensions(md)
    }
  },

  // Без встроенной опции math VitePress не регистрирует элементы MathJax для SSR.
  vue: {
    template: {
      compilerOptions: { isCustomElement: (tag) => tag.startsWith('mjx-') }
    }
  },

  vite: {
    build: {
      // Code examples intentionally stay searchable. The local search index and
      // lazy Mermaid/Kotlin Playground chunks are larger than Vite's default
      // 500 KiB raw threshold. The content-backed search index may grow to
      // 1.5 MiB; scripts/check-performance-budgets.mjs still keeps ordinary
      // runtime JS chunks under the stricter 1 MiB limit.
      chunkSizeWarningLimit: 1536
    },
    resolve: {
      alias: {
        // Mermaid 12 bundles a lazy ELK chunk; the site renders with dagre only.
        'elkjs/lib/elk.bundled.js': fileURLToPath(
          new URL('./theme/lib/elkUnavailable.ts', import.meta.url)
        )
      }
    },
    plugins: [
      appearanceSwitchLabelPlugin(),
      askAiContextPlugin({
        base: SITE.base,
        courseTitle: SITE.title,
        courseDescription: SITE.description
      })
    ]
  },

  themeConfig: {
    siteTitle: SITE.shortTitle,
    logo: { light: '/logo-light.svg', dark: '/logo-dark.svg' },

    nav: getNav(),
    sidebar: getSidebar(),

    search: {
      provider: 'local',
      options: {
        detailedView: true,
        translations: {
          button: {
            buttonText: 'Поиск',
            buttonAriaLabel: 'Поиск по конспекту'
          },
          modal: {
            displayDetails: 'Показать подробности',
            resetButtonTitle: 'Сбросить запрос',
            backButtonTitle: 'Закрыть поиск',
            noResultsText: 'Ничего не найдено по запросу',
            footer: {
              selectText: 'выбрать',
              navigateText: 'перейти',
              closeText: 'закрыть'
            }
          }
        }
      }
    },

    outline: {
      level: [2, 3],
      label: 'На этой странице'
    },
    docFooter: {
      prev: 'Предыдущая',
      next: 'Следующая'
    },
    darkModeSwitchLabel: 'Тема',
    lightModeSwitchTitle: 'Светлая тема',
    darkModeSwitchTitle: 'Тёмная тема',
    sidebarMenuLabel: 'Меню',
    returnToTopLabel: 'Наверх',
    lastUpdated: {
      text: 'Обновлено',
      formatOptions: {
        forceLocale: true,
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }
    },
    notFound: {
      title: 'Страница не найдена',
      quote: 'Возможно, лекция ещё не написана или переехала.',
      linkText: 'На главную'
    }
  }
})
