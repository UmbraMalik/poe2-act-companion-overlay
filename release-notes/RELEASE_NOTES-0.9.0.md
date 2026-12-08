# v0.9.0 — Full Release Preparation & Companion Overhaul

## Что нового — RU

### ⚔️ Кампания 1.0 и Diamond Edition

- Подготовлена структура шестиактовой кампании. Обновлены гайды, карты, маршруты и подсказки актов 1–4: 70 карточек локаций, 23 контрольные точки торговцев и 4 точки усиления персонажа.
- Удалены устаревшие Интерлюдии и профиль 0.5. Актуализированы постоянные бонусы, включая удаление награды Кимаха. Из 31 пункта шесть относятся к предварительным наградам актов 5–6 и отмечаются только вручную.
- Сохранены 76 записей наград прежней лиги. Таймер «До Т15» сохранён.
- При миграции несовместимая история раннего доступа удаляется из активных забегов. Исходная конфигурация резервируется, настройки сохраняются.

### 🎮 Discord Rich Presence и Share Your Run

- Добавлена настраиваемая активность в Discord: акт, локация, уровень, прогресс и время забега.
- Добавлен конструктор карточек результатов: выбор статистики и оформления, предпросмотр, экспорт PNG и копирование в буфер обмена. Публикация выполняется вручную.
- Добавлены анимированные эмблемы и визуальные эффекты достижений.

### 🖥️ Интерфейс и персонализация

- Улучшены подробная панель, обе темы, адаптивность окон, прокрутка и выравнивание карточек. Интегрированы Motion и Floating UI.
- Добавлены пресеты оверлея, поиск по настройкам и независимый язык игровых названий. Улучшена RU/EN локализация.
- Расширены история и статистика забегов, сравнение темпа и прогноз времени. Удалены устаревшие ручные действия F6/F7; F8/F9/F10 сохранены.
- Обновлены сайт, README и релизная документация.

### ⚡ Производительность и надёжность

- Оптимизированы обновления интерфейса, IPC, фоновые окна и обработка логов. Добавлен встроенный монитор производительности.
- Улучшены определение текущей локации, переходы между актами, учёт бонусов, сохранение и восстановление прогресса.
- Добавлены ограниченные повторные попытки атомарной записи при временных блокировках файлов. При окончательном отказе сохраняется прежнее зафиксированное состояние.
- Улучшены ручная и автоматическая проверка обновлений, уведомления и переход на GitHub Releases при сбое загрузки.
- Electron обновлён до 45.6.1. Расширены регрессионные проверки, валидация данных и проверка релизных артефактов.

### ⚠️ Известные ограничения

- 0.9.0 — подготовительное обновление. Полноценные карты, маршруты и гайды актов 5–6 появятся после проверки игровых данных. Предварительные бонусы, рекомендации по опыту и награды новой лиги требуют уточнения.
- Карты являются схемами прохождения, а не точными копиями игровой географии. Получение награды не определяется без надёжного подтверждения.

---

## What's Changed — EN

### ⚔️ Campaign 1.0 and Diamond Edition

- Prepared the six-act campaign structure. Updated Acts 1–4 guides, maps, routes and tips: 70 location cards, 23 vendor checkpoints and four power-spike checkpoints.
- Removed legacy Interludes and the 0.5 campaign profile. Updated permanent rewards, including removal of the Qimah reward. Six of the 31 entries are provisional Acts 5–6 rewards and are manual-only.
- Retained 76 previous league reward entries and the To T15 timer.
- Migration removes incompatible Early Access runs from active history. The original configuration is backed up and settings are preserved.

### 🎮 Discord Rich Presence and Share Your Run

- Added configurable Discord activity: act, area, level, progression and run time.
- Added a run card composer with customizable statistics, styles, preview, PNG export and clipboard copying. Sharing is manual.
- Added animated achievement seals and visual milestone effects.

### 🖥️ Interface and Personalization

- Refined the Companion panel, both themes, responsive layouts, scrolling and zone card alignment. Integrated Motion and Floating UI.
- Added overlay presets, settings search and an independent game-name language. Improved RU/EN localization.
- Expanded run history, statistics, pace comparisons and finish-time estimates. Removed obsolete F6/F7 manual checklist actions; F8/F9/F10 are retained.
- Updated the website, README and release documentation.

### ⚡ Performance and Reliability

- Optimized UI updates, IPC, background windows and log processing. Added a built-in performance monitor.
- Improved area detection, act transitions, reward tracking, save integrity and run recovery.
- Added bounded retries for transient file locks during atomic configuration writes. A permanent failure preserves the previous committed state.
- Improved manual and automatic update checks, notifications and the GitHub Releases fallback when downloads fail.
- Updated Electron to 45.6.1. Expanded regression coverage, data validation and release artifact checks.

### ⚠️ Known Limitations

- 0.9.0 is a preparation update. Full Acts 5–6 maps, routes and guides will follow once game data is verified. Provisional rewards, XP recommendations and new league rewards still require verification.
- Campaign maps are progression diagrams, not exact representations of in-game geography. Reward completion is not inferred without reliable confirmation.

---

POE2 Act Companion Overlay is an independent community project and is not affiliated with Grinding Gear Games.
