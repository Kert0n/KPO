# Обновление зависимостей

Dependabot запускается раз в неделю для npm, Gradle wrapper и GitHub Actions. Минорные и patch-обновления npm объединяются в один PR, а GitHub Actions — в отдельный групповой PR. Это позволяет проверять совместное дерево зависимостей и уменьшает число конкурирующих изменений `package-lock.json` и workflow-файлов.

## Обязательная проверка

Кандидат обновления должен устанавливаться обычным `npm ci`, без `--force` и `--legacy-peer-deps`. Перед merge выполняются:

```sh
npm ci
npm run format:check:tracked
npm run typecheck
npm run lint
npm run workflow:check
npm run test:fixture-isolation
npm run test:coverage
npm run content:check
npm run build
npm run budgets:check
npm run test:ui
npm run test:characterization:prebuilt
npm run kotlin:check
```

`npm install` и `npm ci` восстанавливают Husky pre-commit hook через lifecycle-скрипт `prepare`.
Hook запускает lint-staged и форматирует только staged-файлы, не затрагивая исключения из
`.prettierignore`. Если hooks были отключены локально, перед push необходимо вручную выполнить:

```sh
npm run format:tracked
npm run format:check:tracked
```

Pull request Dependabot проходит тот же строгий `format:check:tracked`, что и остальные PR.
Formatting gate нельзя обходить через отключение шага, расширение `.prettierignore` или ослабление
workflow assertions: сначала исправляется сам candidate tree.

Visual baseline не обновляется только потому, что изменился toolchain. Сначала проверяется actual/diff artifact и воспроизводимость; изменение baseline допустимо лишь при подтверждённом изменении интерфейса.

## Пины: что держим и когда снимать

Major-обновление принимается только когда все прямые peer-контракты его поддерживают, а
`overrides` в `package.json` закрывают проблемы транзитивных зависимостей, которые нельзя поднять
обычным обновлением. Каждый пин ниже держится до конкретного условия; ignore в Dependabot
относятся к version updates и не скрывают security updates.

| Что держим                                                | Где              | Почему                                                                                                                                                       | Когда снимать                                                                                          |
| --------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `markdown-it` и типы на 14, `@mdit/plugin-mathjax` на 1.1 | `dependabot.yml` | VitePress 1.6.4 использует markdown-it 14, а @mdit/plugin-mathjax с 1.2 требует markdown-it 15                                                               | VitePress перейдёт на markdown-it 15 без типов 14 и найдётся стабильная 15.x, поддерживаемая адаптером |
| `@types/markdown-it` не 14.2.0                            | `dependabot.yml` | 14.2.0 собран криво: `lib/*.d.mts` и `dist/index.cjs.d.ts` расходятся, typecheck падает                                                                      | выйдет версия новее 14.2.0                                                                             |
| TypeScript на 6                                           | `dependabot.yml` | `typescript-eslint` 8.77.0 поддерживает TypeScript `<6.1`                                                                                                    | `typescript-eslint` разрешит TypeScript 7                                                              |
| `vitepress → vite 6.4.6`                                  | `overrides`      | VitePress 1.6.4 просит `vite ^5.4.14` (последняя 5.x — 5.4.21), а vitest 5 требует `^6.4`; override держит одну поддерживаемую копию vite для сайта и тестов | выйдет стабильная VitePress 2 со своим vite 6+                                                         |
| `markdown-it → mdurl 2.0.0`                               | `overrides`      | Встроенные типы mdurl 2.1.0 расходятся с @types/mdurl 2: ESM и CommonJS MarkdownIt становятся несовместимыми, typecheck падает                               | выйдет mdurl новее 2.1.0; проверить совместимость типов полным gate                                    |
| `gray-matter → js-yaml → argparse 2.0.1`                  | `overrides`      | GHSA-hp3w-g68c-fv3c в `sprintf-js` не исправлена ни в одной версии; js-yaml 3 использует argparse только в CLI, а argparse 2 не зависит от sprintf-js        | gray-matter перейдёт на js-yaml 4                                                                      |

Помнить про пины не нужно: за ними следит автоматика.

- **Реестр** `scripts/dependency-pins.mts` записывает для каждого пина, где он живёт, и проверку
  условия снятия по npm-реестру.
- **Еженедельная проверка** — задача `dependency-pins` в `.github/workflows/maintenance.yml`, по
  понедельникам. Когда условие выполнилось, она открывает issue «Можно снять пин: …» с меткой
  «пин можно снять» и фактом, на котором основан вывод. Повторно, пока issue открыт, не открывает.
  Состояние всех пинов видно в summary запуска; вручную —
  `node --experimental-strip-types scripts/dependency-pins.mts report`.
- **Тест** `scripts/__tests__/dependency-pins.test.ts` падает, если `overrides` в `package.json` или
  ignore-правила npm в `.github/dependabot.yml` расходятся с реестром, или если таблица выше
  расходится с ним по составу. Новый пин нельзя завести, не написав, когда его снимать.

Чтобы добавить пин, в одном PR измените конфигурацию, добавьте запись в реестр с проверкой и строку
в таблицу. Снятый пин так же в одном PR удаляется из всех трёх мест, с полным gate. История:
override `mermaid → katex 0.18.9` снят в октябре 2026, когда mermaid 12.2.0 сам перешёл на
`katex ^0.18`. Override `@xmldom/xmldom 0.9.12` снят 12 ноября 2026 года
([issue #136](https://github.com/Kert0n/KPO/issues/136)): MathJax 3 разрешает
`speech-rule-engine ^4.0.6`, а `speech-rule-engine 4.1.5` сам требует
`@xmldom/xmldom ^0.9.12`.

## Issues, которые ждут релиза

Некоторые issues закрываются только обновлением зависимости, которой ещё нет: например, #103 ждёт
VitePress 2. Такие ожидания записаны в `scripts/upstream-releases.mts` — номер issue, пакет и вехи
(первая версия, которая считается выходом). Задача `upstream-releases` в
`.github/workflows/maintenance.yml` по понедельникам сверяет их с npm-реестром и, когда веха
достигнута, оставляет в issue один комментарий с версией и тем, что проверить. Повторно не пишет: в
комментарии стоит маркер вехи. Закрытые issues не комментирует. Вручную —
`node --experimental-strip-types scripts/upstream-releases.mts report`.

## Как разбирать пакет PR

1. Зафиксировать SHA `master` и heads всех PR.
2. Собрать единый кандидат от актуального `master`, разрешив lockfile через package manager, а не ручным объединением JSON.
3. Проверить `npm ls` на `invalid` и несовпадающие версии парных пакетов, например `vitest` и `@vitest/coverage-v8`.
4. Исправлять миграционные ошибки в конфигурации или коде; не ослаблять assertions и quality gates.
5. После зелёного локального прогона отправить integration PR и дождаться required checks.
6. Удалить закрытые Dependabot-ветки после merge.

В июле 2026 года пакет обновлений потребовал перехода с TypeScript 5.9.3 на максимально поддерживаемый 6.0.3 и удаления устаревшего `baseUrl`. Попытки TypeScript 7 и MathJax plugin 5 были отклонены как несовместимые с текущими peer-контрактами; одиночное visual-падение при обновлении `setup-node` рассматривалось как потенциальная нестабильность и перепроверялось в общем кандидате без автоматической замены snapshot.

## Проверка релизов 12 ноября 2026

- [Issue #136](https://github.com/Kert0n/KPO/issues/136): условие снятия xmldom override
  выполнено; в lockfile обновлена цепочка MathJax 3 → speech-rule-engine 4.1.5 → xmldom 0.9.12.
- [Issue #103](https://github.com/Kert0n/KPO/issues/103): стабильная VitePress по-прежнему
  1.6.4, `next` — 2.0.0-alpha.21. Ждём стабильную 2.x для исправления восстановления прокрутки;
  обновление hash при прокрутке upstream по-прежнему не планирует.
- Новее проблемной `@types/markdown-it 14.2.0` стабильного выпуска нет; остаёмся на 14.1.2.
- `typescript-eslint 8.72.2` поддерживает TypeScript `<6.1.0`; TypeScript 7.0.2 пока отложен.
- VitePress 1.6.4 сохраняет контракты markdown-it 14 и markdown-it-mathjax3 4;
  переходы на 15 и 5 отложены. Vite обновлён в поддерживаемой ветке 6.4 до 6.4.6.
- Kotlin обновлён до 2.4.21, доступной как `latestStable` в
  [Kotlin Playground API](https://api.kotlinlang.org/versions); Gradle — до 9.9.1
  с проверкой SHA-256 дистрибутива.
- Добавлен временный override minimatch 11.0.1 для
  [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249).
  Реестр проверяет все три родительских пакета перед снятием override.
- Сохранён mdurl 2.0.0 через scoped override: новый 2.1.0 приносит встроенные типы,
  несовместимые с ESM/CJS-декларациями `@types/markdown-it 14.1.2`. Условие повторной проверки
  записано в реестр пинов.
- Проверка доступности Kotlin API в maintenance переведена на `/versions` актуального
  `api.kotlinlang.org`: прежний `play.kotlinlang.org/api/compiler/latest` возвращает 404.

## Проверка релизов 19 ноября 2026

- Совместимые npm-обновления: Playwright 1.65.1, Vitest и coverage-v8 5.1.1,
  ESLint 10.15.0, typescript-eslint 8.73.0 и lint-staged 17.6.1.
- Override `minimatch 7–10 → 11.0.1` снят из конфигурации, реестра пинов и таблицы:
  ESLint 10.15.0 и config-array 0.23.6 требуют minimatch `^11.0.5`,
  typescript-estree 8.73.0 — `^11.0.1`. После обновления дерева все три потребителя получают minimatch 11.0.9 без override.
- GitHub Actions обновлены до setup-java 6.3.0 и dependency-review-action 5.0.1.
  У setup-java Java problem matcher стал opt-in; `problem-matcher: true` сохраняет
  аннотации диагностики в CI.
- Условия снятия остальных пинов пока не выполнены: VitePress latest 1.6.4,
  next 2.0.0-alpha.21; TypeScript 7 не поддерживается typescript-eslint 8.73.0;
  исправления для типов markdown-it и mdurl ещё не вышли. Issue #103 остаётся открытым.
- Стабильные Kotlin 2.4.21, Gradle 9.9.1 и actionlint 1.7.12 пока актуальны.

## Проверка релизов 6 декабря 2026

- Совместимые npm-обновления: Mermaid 12.4.1, Vue 3.5.47, оба Fontsource 5.3.1,
  Playwright 1.65.2, Vitest и coverage-v8 5.1.2, ESLint 10.16.0,
  typescript-eslint 8.74.0, vue-tsc 3.4.0, lint-staged 17.7.0,
  Prettier 3.10.2 и остальные доступные обновления в разрешённых диапазонах.
- Обновлены транзитивные DOMPurify до 3.5.1, cross-spawn до 7.1.2 и minimatch до 11.0.10:
  закрыты GHSA-hrxw-jjj6-2g2j, GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh,
  GHSA-w3gc-668g-rf8f и GHSA-3924-r96c-gp9w. Новые overrides не понадобились;
  снятый в ноябре пин minimatch не возвращается.
- Kotlin 2.5.0 отмечен `latestStable` в Kotlin Playground API; версия обновлена
  и для Playground, и для локальной/CI-компиляции примеров.
- Gradle обновлён до 9.9.3 с проверкой SHA-256 дистрибутива. SHA-256 существующего
  wrapper JAR совпадает с опубликованным для 9.9.3, менять бинарный файл не требуется.
- GitHub Actions: setup-node 7.2.0 и CodeQL Action 4.39.5, оба закреплены SHA.
  Остальные Actions и actionlint 1.7.12 остаются актуальными.
- Все семь оставшихся ограничений перепроверены: VitePress latest 1.6.4,
  next 2.0.0-alpha.21; typescript-eslint 8.74.0 по-прежнему требует TypeScript <6.1.
  Новых исправлений для типов markdown-it и mdurl нет. Issue #103 продолжает ждать VitePress 2.
- При проверке нового Mermaid устранён ранее наблюдавшийся race reset: события панели управления
  больше не захватывают ручное владение прокруткой, а reset сбрасывает старое намерение ввода и
  отложенный pointerup. Подписка на ввод следует за асинхронным появлением вьюпорта. Добавлены семь регрессионных unit-кейсов; прежние проверки ручной
  прокрутки сохранены. Assertions браузерных тестов и visual baseline не менялись.
- UI-проверки Playground используют публичный снимок `tests/fixtures/kotlin-versions.json`,
  чтобы задержки `api.kotlinlang.org/versions` не влияли на проверки геометрии и прокрутки.
  При обновлении компилятора снимок обновляется из официального API; fixture проверяет,
  что выбранная версия в нём присутствует. Доступность живого API проверяет Scheduled maintenance.

## Проверка релизов 26 декабря 2026

- Обновлены обе гарнитуры Fontsource до 6.0.0, Vue до 3.5.48, Shiki до 4.8.2,
  markdown-it до 14.4.0, Playwright до 1.66.1, ESLint до 10.17.0 и сопутствующие инструменты.
- Встроенный режим `math: true` в VitePress 1.6.4 требует `markdown-it-mathjax3` 4.x.
  Его зависимость juice 8 приводит к уязвимым domutils и css-what. Принудительная подмена
  этих библиотек ломает обход DOM в Cheerio. Вместо неё подключён `@mdit/plugin-mathjax`
  1.1.2 с MathJax 4 напрямую в Markdown. Старый плагин и juice удалены.
  При обновлении markdown-it вместе с типами проверить новую ветку адаптера,
  наличие SVG и вспомогательного MathML в серверном HTML и фокус с клавиатуры.
- Gradle 9.9.4 проверен по SHA-256 дистрибутива и wrapper JAR.
  CodeQL Action обновлён до 4.39.7, upload-pages-artifact до 5.0.1.
  Kotlin Playground по-прежнему отмечает 2.5.0 как последнюю стабильную версию.
- Mermaid 13.0.0 при текущих настройках не создаёт `foreignObject`, `.nodeLabel` и
  `.labelBkg`. Переход требует отдельной миграции подписей и проверки геометрии диаграмм.
  Остаёмся на 12.4.1. Для #103 пока нет ни беты, ни стабильного релиза VitePress 2.
