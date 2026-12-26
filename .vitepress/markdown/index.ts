import { createMathjaxInstance, mathjax } from '@mdit/plugin-mathjax'
import type MarkdownIt from 'markdown-it'
import { askAiAnchorsPlugin } from './askAiAnchors'
import { contentBlocksPlugin } from './contentBlocks'
import { discussionPlugin } from './discussion'
import { mermaidPlugin } from './mermaid'
import { langOnlyPlugin, multiCodePlugin } from './multiCode'

// Встроенная опция VitePress 1 требует старый плагин с уязвимой цепочкой juice.
// Автономные SVG работают и при переходах между страницами, и при печати PDF.
const math = await createMathjaxInstance({
  svg: { fontCache: 'none' },
  transformer: (html, display) =>
    display ? html.replace('<mjx-container ', '<mjx-container tabindex="0" ') : html
})
if (!math) throw new Error('Не удалось инициализировать MathJax')
export const mathStyles = await math.outputStyle()

/**
 * Единая точка подключения всех markdown-расширений конспекта.
 * config.mts вызывает одну функцию — состав расширений и их порядок
 * задокументированы здесь.
 */
export function applyMarkdownExtensions(md: MarkdownIt): void {
  // Блоки кода по отступу в 4 пробела отключены: в конспекте много
  // вставленного текста (цитаты слайдов, транскрипты), где случайный
  // отступ превращал прозу в непереносимый моноширинный блок,
  // вылезающий за экран на мобильных. Код оформляется только fence-ами.
  md.block.ruler.disable('code')

  md.use(mathjax, math)
  md.use(multiCodePlugin)
  md.use(langOnlyPlugin)
  md.use(discussionPlugin)
  md.use(mermaidPlugin)
  md.use(askAiAnchorsPlugin)
  md.use(contentBlocksPlugin)
}
