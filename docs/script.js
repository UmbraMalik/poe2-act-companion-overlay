const LANGUAGE_STORAGE_KEY = 'poe2-act-companion-overlay-site-language';
const SUPPORTED_LANGUAGES = ['ru', 'en'];
const THEME_STORAGE_KEY = 'poe2-act-companion-overlay-site-theme';
const SUPPORTED_THEMES = ['classic', 'dark-fantasy'];
const SITE_ASSET_VERSION = '1.0.0';

function withAssetVersion(path) {
  if (!path || /^(?:data:|blob:|https?:)/i.test(path) || /[?&]v=/.test(path)) return path;
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}v=${encodeURIComponent(SITE_ASSET_VERSION)}`;
}

const TEXT_TRANSLATIONS_EN = {
  "POE2 Act Companion Overlay 1.0.0: полная кампания из шести актов, 96 карточек локаций, интерактивные карты, награды, подсказки и таймер RU/EN.": "POE2 Act Companion Overlay 1.0.0: all six campaign acts, 96 area cards, interactive maps, rewards, tips and run timer in RU/EN.",
  "POE2 Act Companion Overlay 1.0.0: гайды всех шести актов, интерактивные карты, таймер, Discord Rich Presence и карточки результатов.": "POE2 Act Companion Overlay 1.0.0: guides for all six acts, interactive maps, timer, Discord Rich Presence and shareable run cards.",
  "v1.0.0 · Все 6 актов · RU/EN": "v1.0.0 · All 6 acts · RU/EN",
  "Что нового в 1.0.0": "What’s new in 1.0.0",
  "Главное в 1.0.0": "Highlights of 1.0.0",
  "6 актов, 96 карточек локаций, 31 постоянный бонус и интерактивные карты всей кампании.": "6 acts, 96 area cards, 31 permanent reward entries and interactive maps for the entire campaign.",
  "От Берега реки до финального Зверя: маршрут всех шести актов, награды, советы по боссам, секреты, спидран-подсказки и статистика забега. На русском и английском, по логам игры, без инжекта.": "From Riverbank to the final Beast: all six acts, rewards, boss tips, secrets, speedrun guidance and run statistics. In Russian and English, using game logs without injection.",
  "Вся кампания. От первого шага до финала.": "The entire campaign. From first steps to the finale.",
  "Версия 1.0.0 объединяет полноценные гайды всех шести актов, обновлённый атлас маршрутов и отслеживание постоянных наград.": "Version 1.0.0 brings together complete guides for all six acts, a refreshed route atlas and permanent reward tracking.",
  "Гайды всех шести актов": "Guides for all six acts",
  "96 карточек с задачами, наградами, переходами, советами по боссам и рекомендациями по опыту. Названия и подсказки на RU/EN.": "96 area cards with objectives, rewards, transitions, boss tips and XP guidance. Names and tips in RU/EN.",
  "Интерактивный атлас": "Interactive atlas",
  "Шесть тематических карт с развилками, направлением следующего перехода, посещёнными зонами и индикаторами бонусов.": "Six themed maps with branches, next-transition directions, visited areas and reward indicators.",
  "Награды и секреты": "Rewards and secrets",
  "31 запись постоянных бонусов, дополнительные тайники, необязательные боссы и подсказки о том, что можно пропустить.": "31 permanent reward entries, optional caches and bosses, and tips on what can be skipped.",
  "Акты 5 и 6 полностью": "Complete Acts 5 and 6",
  "26 карточек новых актов: Теополис, боковые области, три обязательных сна в свободном порядке, Сон Орианы и финальный Зверь.": "26 cards for the new acts: Theopolis, side areas, three mandatory dreams in any order, Oriana’s Dream and the final Beast.",
  "Интерактивные схемы всех шести актов с текущей зоной, направлением переходов, развилками и индикаторами постоянных бонусов.": "Interactive maps for all six acts with the current area, transition directions, branches and permanent reward indicators.",
  "Карты показывают схему прохождения, а не точный игровой атлас. Посещение зоны не подтверждает получение награды или выполнение задания; неподтверждённые бонусы можно отметить вручную.": "Maps show progression diagrams, not exact in-game geography. Visiting an area does not confirm a reward or objective; unconfirmed rewards can be marked manually.",
  "Что делать, куда идти, какие награды забрать, что пропустить и как подготовиться к боссу — отдельная памятка для каждой локации.": "What to do, where to go, which rewards to collect, what to skip and how to prepare for bosses — a dedicated guide for each area.",
  "Основной оверлей, подробная панель, режим «Только таймер» и компактный режим. Скриншоты предыдущей версии показывают основные возможности; карты в 1.0.0 обновлены.": "Main overlay, Companion panel, Timer Only and compact modes. Screenshots from the previous version illustrate core features; maps have been updated in 1.0.0.",

  "Локализация актов 1–4": "Acts 1–4 localization",
  "Проверены 70 карточек локаций, названия боссов, NPC и предметов. Исправлено переключение языка игровых названий.": "Reviewed 70 location cards and boss, NPC and item names. Fixed independent game-name language switching.",
  "Исправления окон": "Window fixes",
  "Оверлей больше не должен мешать кликам под свёрнутой панелью. Исправлены Alt+Tab, рамка, перетаскивание настроек и иконка трея.": "Fixed input blocking beneath the collapsed overlay, Alt+Tab behavior, panel borders, Settings window dragging and the tray icon.",
  "Уведомления и экспорт": "Notifications and export",
  "Сообщения истории забегов и экспорта Share Your Run обновляются при переключении RU/EN.": "Run history and Share Your Run export messages update when switching between RU and EN.",
  "Основной оверлей": "Main overlay",
  "Основной оверлей: текущая зона, памятка, следующий переход, скипы, статус уровня и настраиваемые блоки": "Main overlay: current zone, checklist, next transition, skips, level status and configurable blocks",
  "Режим только таймер: общее время, текущий акт и уровень": "Timer Only mode: total time, current act, and level",
  "Минимум деталей: общее время, текущий акт, уровень и управление таймером.": "Minimal details: total time, current act, level, and timer controls.",
  "Компактный режим: текущая зона, задачи, время и следующий переход": "Compact mode: current area, objectives, time, and next transition",
  "Упрощённая панель с текущей зоной, основными задачами, временем и следующим переходом.": "A simplified panel with the current area, essential objectives, time, and next transition.",

  "Ваш компаньон в Path of Exile 2": "Your Path of Exile 2 companion",
  "Ваш прогресс в Discord": "Your progress in Discord",
  "Акт, локация, уровень, бонусы и время забега в статусе активности. Выберите, какие данные показывать, или отключите интеграцию.": "Show your act, area, level, bonuses and run time in your Discord activity. Choose which details to share or disable the integration.",
  "Поделитесь результатом": "Share your result",
  "Создавайте карточки забегов, выбирайте статистику и оформление, сохраняйте PNG для Discord, Telegram или Reddit.": "Create run cards, choose statistics and themes, and export a PNG for Discord, Telegram or Reddit.",
  "Вся рутина кампании собирается в один боевой HUD: что важно в зоне, что забрать, что скипнуть, куда идти дальше, когда добрать уровень, сколько времени ушло на акт и как быстро вы дошли до T15.": "Keep your entire campaign in one HUD: what matters in an area, what to pick up or skip, where to go next, when to catch up on levels, how long each act took and how quickly you reached T15.",
  "Выбирайте видимые разделы, меняйте порядок групп, сохраняйте собственные макеты и переключайтесь между ними.": "Choose visible sections, reorder groups, save your own layouts and switch between them.",
  "Смотрите прямо на сайте или откройте ролик на YouTube.": "Watch it here or open the video on YouTube.",
  "Исходники POE2 Act Companion Overlay открыты на GitHub: вы можете посмотреть код, проверить, как работает приложение, и предложить свои правки.": "POE2 Act Companion Overlay is open source on GitHub: you can inspect the code, see how the app works and suggest changes.",
  "Посмотрите, как выглядят основной оверлей, подробная панель, режим «Только таймер» и компактный режим.": "Explore the main overlay, Companion panel, Timer Only and compact modes.",
  ". После установки выберите лог-файл игры в настройках. Дальше приложение само проверит новые версии и предложит вам обновиться через GitHub Releases.": "download. After installation, choose the game log file in settings. The app will then check for new versions and offer you updates through GitHub Releases.",
  "Если вы откроете приложение, а затем включите VPN, проверка GitHub Releases может завершиться ошибкой. Если вы увидите статус «Не удалось проверить обновления», приложение предложит вам открыть релиз и скачать установщик вручную. Проверьте подключение к GitHub, нажмите «Проверить обновления» ещё раз или скачайте свежий установщик через кнопку «Последний релиз».": "If you open the app and then enable a VPN, the GitHub Releases check may fail. If you see “Could not check for updates”, the app will offer you a manual download. Check your connection to GitHub, click “Check for updates” again or download the installer using the “Latest release” button.",
  "Скачайте установщик": "Download the installer",
  "Нажмите «Скачать через GitHub» — сайт подставит установщик": "Click “Download from GitHub” — the site will select the installer",
  "Запустите установщик": "Run the installer",
  "Откройте скачанный файл и пройдите обычную установку в Windows.": "Open the downloaded file and follow the Windows installation steps.",
  "Скачивайте установщик только из официального репозитория GitHub.": "Download the installer only from the official GitHub repository.",
  "Выберите лог-файл": "Choose the log file",
  "При первом запуске пройдите мастер настройки: язык, тема, игровой лог и горячие клавиши. При необходимости вы сможете изменить путь к логу в настройках.": "Complete the first-launch setup wizard: language, theme, game log and hotkeys. You can change the log path later in settings.",
  "Играйте": "Play",
  "и показывает вам подсказки поверх экрана. Он не читает память игры, не перехватывает сеть и не выполняет действия за вас.": "and shows you tips over the screen. It does not read game memory, intercept network traffic or perform actions on your behalf.",
  "Не нажимает кнопки за вас": "Does not press buttons for you",
  "— показывает ваш прогресс забега в Discord.": "— shows your run progress in Discord.",
  "— создавайте карточки своих забегов для Discord, Telegram и Reddit.": "— create cards for your runs to share on Discord, Telegram and Reddit.",
  "— отмечают ваши бонусы, завершение актов и личные рекорды.": "— highlight your rewards, act completions and personal records.",
  "— меньше лишних перерисовок, плавнее интерфейс и аккуратнее поведение панели.": "— fewer unnecessary re-renders, a smoother interface and improved panel behavior.",
  "Анимации достижений": "Achievement animations",
  "Оптимизация": "Optimization",
  "Я публикую все релизы через GitHub Releases. Скачивайте актуальную версию с пометкой": "I publish all releases through GitHub Releases. Download the current version marked",
  "и избегайте перезаливов со сторонних сайтов.": "and avoid reuploads from third-party sites.",
  "Для каждого релиза я могу указать SHA256-хэш установщика, чтобы вы смогли проверить, что файл не был подменён.": "For each release, I can provide the installer’s SHA256 hash so you can verify that the file has not been replaced.",
  "Я — UmbraMalik, автор независимого проекта POE2 Act Companion Overlay.": "I’m UmbraMalik, the creator of the independent POE2 Act Companion Overlay project.",
  "Я разрабатываю проект самостоятельно. Иногда использую AI-инструменты и вашу обратную связь, чтобы быстрее находить ошибки, править зоны, структурировать данные и улучшать оверлей.": "I develop the project independently. Sometimes I use AI tools and your feedback to find issues faster, fix zones, structure data and improve the overlay.",
  "Если вы поддерживаете проект и хотите попасть сюда — укажите ник в комментарии к переводу или донату. Добавляю вручную после проверки. Формат в рамке: ник — сумма.": "If you support the project and want to appear here, include your nickname in the transfer or donation comment. I add entries manually after checking. Board format: nickname — amount.",
  "Я не планирую закрывать доступ к приложению за донатом. Ваша поддержка — это просто «спасибо» за время, нервы, правки под русский клиент и вечную борьбу с Electron.": "I do not plan to put the app behind a donation paywall. Your support is simply a thank-you for the time, effort, Russian client fixes and ongoing work with Electron.",
  "Отсканируйте QR-код в приложении банка — реквизиты подтянутся автоматически. Любая сумма добровольная.": "Scan the QR code in your banking app to fill in the payment details automatically. Any amount is voluntary.",
  "Если вы хотите попасть в рамку поддержавших проект — укажите свой ник в комментарии к переводу или в сообщении к донату.": "If you want to appear on the supporters board, include your nickname in the transfer comment or donation message.",
  "Я разрабатываю проект самостоятельно, иногда с помощью AI-инструментов и вашей обратной связи.": "I develop the project independently, sometimes with help from AI tools and your feedback.",
  "Что нового в 0.9.1": "What’s new in 0.9.1",
  "Главное в 0.9.1": "Highlights of 0.9.1",
  "Проверены 70 карточек локаций актов 1–4, исправлены переводы RU/EN, награды, настройки окон и уведомления.": "Reviewed 70 location cards across Acts 1–4; corrected RU/EN translations, rewards, window controls and notifications.",
  "полезные возможности": "useful features",
  "Новые возможности поверх кампании": "New features around the campaign",
  "Компаньон помогает не только проходить кампанию, но и анализировать забеги и делиться результатами.": "The companion helps you progress through the campaign, analyze runs and share results.",
  "v0.9.1 · подготовка к PoE 2 1.0 · RU/EN": "v0.9.1 · PoE 2 1.0 preparation · RU/EN",
  "Карты, маршрут, постоянные бонусы и статистика — в одном оверлее. Гайды на русском и английском, Discord Rich Presence и карточки забегов. Работает по логам игры, без инжекта.": "Maps, routes, permanent rewards and run statistics in one overlay. Russian and English guides, Discord Rich Presence and shareable run cards. Reads game logs without injection.",
  "Подготовка к кампании 1.0": "Preparing for the 1.0 campaign",
  "Гайды и карты актов 1–4 доступны. Для актов 5–6 подготовлена структура; полноценные маршруты появятся после проверки игровых данных.": "Acts 1–4 guides and maps are available. The framework for Acts 5–6 is ready; full routes will follow once game data is verified.",
  "Поиск по доступным гайдам: зоны, задания, боссы и постоянные награды на русском и английском языках.": "Search available guides for areas, quests, bosses and permanent rewards in Russian and English.",
  "Интерактивные карты": "Interactive maps",
  "Схемы маршрутов актов 1–4 с текущей зоной, следующими переходами и индикаторами постоянных бонусов.": "Acts 1–4 progression diagrams with the current area, upcoming transitions and permanent reward indicators.",
  "Отдельный сегмент “До Т15” сохраняется после кампании. Условие завершения требует проверки на реальных логах версии 1.0.": "The separate To T15 segment is retained after the campaign. Its completion condition still needs verification against actual 1.0 logs.",
  "Подробные итоги, история, время актов и зон, сравнение с личным рекордом и состояние постоянных наград.": "Detailed recaps, run history, act and area timings, personal-best comparisons and permanent reward status.",
  "Точная локализация. Удобнее играть.": "Refined localization. Smoother gameplay.",
  "В 0.9.1 исправлены гайды, переводы и управление окнами. Ниже — изменения этого релиза и основные возможности компаньона, сохранённые из 0.9.0.": "Version 0.9.1 fixes guides, translations and window management. Below are the changes in this release and the companion features retained from 0.9.0.",
  "Новая структура кампании": "Updated campaign structure",
  "70 карточек актов 1–4, обновлённые подсказки и постоянные бонусы. Старые Интерлюдии удалены; акты 5–6 пока без полных маршрутов.": "70 location cards across Acts 1–4, updated guidance and permanent rewards. Legacy Interludes have been removed; full Acts 5–6 routes are pending.",
  "Достижения": "Achievements",
  "Анимации важных событий": "Animated milestones",
  "Анимированные эмблемы и эффекты получения бонусов, завершения актов и личных рекордов. Интенсивность эффектов настраивается.": "Animated seals and effects for rewards, act completion and personal records. Effect intensity is configurable.",
  "Удобнее играть и настраивать": "Easier to play and customize",
  "Обновлённая подробная панель, обе темы, плавные анимации Motion, выпадающие списки Floating UI и пресеты оверлея.": "Refined Companion panel, both themes, smooth Motion animations, Floating UI dropdowns and overlay presets.",
  "Больше о каждом забеге": "More insight into every run",
  "История, сравнение с лучшим сопоставимым результатом, прогноз времени, статистика актов и подробные итоги.": "Run history, comparable personal-best pacing, estimated finish time, act statistics and detailed recaps.",
  "Оптимизация и диагностика": "Optimization and diagnostics",
  "Меньше лишних обновлений интерфейса и фоновой работы. Встроенный монитор CPU, RAM, IPC и обработки логов.": "Reduced unnecessary interface updates and background activity. Built-in monitoring for CPU, RAM, IPC and log processing.",
  "Язык игры отдельно": "Independent game-name language",
  "Язык интерфейса и названий локаций и боссов можно выбирать независимо. Поиск по маршруту и настройкам поддерживает RU/EN.": "Choose the interface language separately from area and boss names. Route and settings search support RU/EN.",
  "Надёжность и обновления": "Reliability and updates",
  "Улучшены парсер логов, сохранения, миграция, восстановление забегов и ручное скачивание при сбое автообновления.": "Improved log parsing, saves, migration, run recovery and manual download fallback when automatic updates fail.",
  "Перед обновлением": "Before updating",
  "0.9.1 — подготовительное обновление. Полные карты и гайды актов 5–6, автоматическое распознавание новых наград и актуальные награды лиги будут уточняться по подтверждённым данным. Шесть предварительных постоянных бонусов доступны только для ручной отметки.": "0.9.1 is a preparation update. Complete Acts 5–6 maps and guides, automatic tracking of new rewards and current league rewards will be refined using verified data. Six provisional permanent rewards are manual-only.",
  "При миграции устаревшие и несовместимые забеги раннего доступа удаляются из активной истории. Настройки сохраняются, исходная конфигурация резервируется.": "Migration removes obsolete and incompatible Early Access runs from active history. Settings are retained and the original configuration is backed up.",
  "Полный список изменений на GitHub": "Full release notes on GitHub",
  "Архивная видео-демонстрация: основной оверлей, таймер, компактный режим и подробная панель. Ролик записан до 0.9.0 и показывает предыдущий интерфейс.": "Earlier video demonstration of the main overlay, timer, compact mode and Companion panel. Recorded before 0.9.0, it shows the previous interface.",
  "Канал в Telegram": "Telegram channel",
  "Не захватывает экран игры": "Does not capture the game screen",
  "Discord Rich Presence передаёт выбранную статистику забега настольному клиенту Discord; интеграцию можно отключить. Share Your Run создаёт локальное изображение карточки, а не скриншот игры, и не публикует его автоматически.": "Discord Rich Presence sends selected run statistics to the desktop Discord client and can be disabled. Share Your Run creates a local card image, not a game screenshot, and does not publish it automatically.",
  'POE2 Act Companion Overlay — оверлей для актов POE2': 'POE2 Act Companion Overlay — campaign overlay for POE2',
  'Overlay · RU/EN beta': 'Overlay · RU/EN beta',
  'Что умеет': 'Features',
  'Демо': 'Demo',
  'Исходники': 'Source',
  'Скрины': 'Screens',
  'Установка': 'Install',
  'Обновления': 'Updates',
  'Безопасность': 'Safety',
  'Сообщество': 'Community',
  'сообщество': 'community',
  'Поддержать': 'Support',
  'beta · русский и английский клиент · работает по логам игры': 'beta · Russian and English client · works from game logs',
  'Оверлей для быстрого прохождения актов Path of Exile 2': 'A campaign overlay for faster Path of Exile 2 acts',
  'POE2 Act Companion Overlay читает лог-файл игры, определяет текущую зону и показывает памятку “Что в локации”, следующий переход, скипы, бонусы, статус уровня, таймер забега и время актов — без инжекта в клиент игры.': 'POE2 Act Companion Overlay reads the game log, detects your current zone, and shows what matters there: the next transition, skips, bonuses, level status, run timer, and act splits — without injecting into the game client.',
  'Скачать через GitHub': 'Download from GitHub',
  'Как установить': 'How to install',
  'Загрузок приложения и обновлений': 'App and update downloads',
  'Актуальная версия': 'Current version',
  'Последний релиз': 'Latest release',
  'Подробности': 'Details',
  'Подтягиваем изменения с GitHub Releases…': 'Loading changes from GitHub Releases…',
  'Без чтения памяти': 'No memory reading',
  'Без инжекта': 'No injection',
  'Автообновления': 'Auto-updates',
  'зачем оно нужно': 'why it exists',
  'Чтобы не держать всю кампанию в голове': 'Stop keeping the whole campaign in your head',
  'Вся рутина актов собирается в один боевой HUD: что важно в зоне, что забрать, что скипнуть, куда идти дальше, когда добрать уровень и сколько времени ушло на акт.': 'All the campaign routine is packed into one combat HUD: what matters in the zone, what to pick up, what to skip, where to go next, when to catch up on levels, and how much time each act took.',
  'Текущая зона по логам': 'Current zone from logs',
  'Оверлей читает': 'The overlay reads',
  ', распознаёт зоны русского и английского клиента и обновляет локацию без вмешательства в игру.': ', recognizes zones from both Russian and English clients, and updates the location without touching the game.',
  'Памятка “Что в локации”': 'Zone checklist',
  'Не трекер действий, а обычная памятка по зоне: важные награды, боссы, переходы и то, что не стоит забыть.': 'Not an action tracker — just a compact zone memo: important rewards, bosses, exits, and things you should not forget.',
  'Бонусы актов': 'Act bonuses',
  'Отдельная вкладка с постоянными наградами: пассивки оружия, резисты, дух, здоровье, мана и выборные бонусы.': 'A dedicated tab for permanent rewards: weapon passives, resistances, spirit, life, mana, and selectable bonuses.',
  'Таймер забега': 'Run timer',
  'Общее время, время текущего акта, таблица времени актов, итоги забега и режим “Только таймер” для опытных игроков.': 'Total time, current act time, act split table, run summary, and a Timer Only mode for experienced players.',
  'Напоминания по уровням': 'Level reminders',
  'Статус уровня подсвечивается прямо в строке таймера: низкий уровень, ок или неизвестно. Плюс ближайшие важные уровни и power spikes.': 'Level status is highlighted right in the timer row: underleveled, OK, or unknown. It also shows upcoming key levels and power spikes.',
  'Спидран-подсказки': 'Speedrun tips',
  'Городские планы, “если по пути”, навигация, скипы лишней зачистки и короткие заметки для быстрого прохождения.': 'Town plans, “if on the way” notes, navigation, cleanup skips, and short notes for faster campaign runs.',
  'Подробная панель': 'Detailed panel',
  'Отдельное окно с маршрутом, бонусами, таймером, временем актов, напоминаниями и итогами забега.': 'A separate window with the route, bonuses, timer, act splits, reminders, and run summary.',
  'Приложение проверяет GitHub Releases, скачивает обновление внутри приложения и ставит его только после подтверждения.': 'The app checks GitHub Releases, downloads updates inside the app, and installs them only after confirmation.',
  'демонстрация': 'demo',
  'Посмотреть оверлей в действии': 'See the overlay in action',
  'Короткая видео-демонстрация текущей версии POE2 Act Companion Overlay: как выглядит основной overlay, таймер, компактный режим и подробная панель прямо в работе.': 'A short video demo of the current POE2 Act Companion Overlay beta: the main overlay, timer, compact mode, and detailed panel in action.',
  'Демонстрация': 'Demo',
  'Видеообзор текущей beta-версии': 'Current beta video overview',
  'Смотреть на YouTube': 'Watch on YouTube',
  'Открытый исходный код': 'Open source',
  'Открыть GitHub': 'Open GitHub',
  'Про безопасность': 'Safety details',
  'как выглядит': 'screenshots',
  'Скриншоты приложения': 'App screenshots',
  'Актуальный вид основного оверлея, подробной панели, бонусов актов, режима “Только таймер” и компактного режима в текущей beta-версии.': 'Current view of the main overlay, detailed panel, act bonuses, Timer Only mode, and compact mode in the current beta.',
  'Основной overlay': 'Main overlay',
  'Только таймер': 'Timer only',
  'Компактный режим': 'Compact mode',
  'Текущая зона, памятка “Что в локации”, следующий переход, скипы, важные подсказки и статус уровня прямо поверх игры.': 'Current zone, zone checklist, next transition, skips, important notes, and level status right over the game.',
  'beta build': 'beta build',
  'Скачать POE2 Act Companion Overlay': 'Download POE2 Act Companion Overlay',
  'Все сборки публикуются на GitHub Releases. Основная кнопка ниже сама подставляет актуальный installer из последнего релиза и ведёт прямо на скачивание': 'All builds are published on GitHub Releases. The main button below automatically picks the latest installer from the newest release and links directly to the',
  'Последний релиз': 'Latest release',
  'Пост в Telegram': 'Telegram post',
  'обновления': 'updates',
  'Новые версии приходят через GitHub Releases': 'New versions are delivered through GitHub Releases',
  'Приложение само проверяет наличие обновлений. Если новая версия доступна, оно покажет окно, скачает обновление внутри приложения и предложит установить его только после подтверждения.': 'The app checks for updates automatically. When a new version is available, it shows a window, downloads the update inside the app, and installs it only after confirmation.',
  'Проверка': 'Check',
  'При запуске и вручную из настроек приложение проверяет последний релиз на GitHub.': 'On startup and manually from settings, the app checks the latest release on GitHub.',
  'Загрузка': 'Download',
  'Обновление скачивается внутри приложения. Прогресс отображается в окне обновления и настройках.': 'The update is downloaded inside the app. Progress is shown in the update window and settings.',
  'Ничего не ставится молча: установка начинается только после кнопки “Установить и перезапустить”.': 'Nothing is installed silently: installation starts only after you click “Install and restart”.',
  'Важно про VPN': 'Important VPN note',
  'установка': 'installation',
  'Запуск за пару минут': 'Get started in a couple of minutes',
  'из последнего GitHub Release.': 'from the latest GitHub Release.',
  'Рекомендуемый файл:': 'Recommended file:',
  'После первого запуска открой настройки и укажи путь к игровому логу.': 'After the first launch, open settings and select the game log path.',
  'Оверлей начнёт обновляться по логам и сразу покажет нужный контекст по текущей зоне.': 'The overlay will start updating from the logs and immediately show the relevant context for your current zone.',
  'Зоны RU/EN клиента, уровень, маршрут, подсказки, бонусы, таймер и время актов — всё в одном месте.': 'RU/EN client zones, level, route, tips, bonuses, timer, and act splits — all in one place.',
  'безопасность': 'safety',
  'Безопасность и доверие': 'Safety and trust',
  'POE2 Act Companion Overlay — локальный overlay-помощник. Он не вмешивается в клиент Path of Exile 2 и работает через обычный лог-файл игры.': 'POE2 Act Companion Overlay is a local overlay helper. It does not interfere with the Path of Exile 2 client and works through the regular game log file.',
  'что приложение не делает': 'what the app does not do',
  'Без чтения памяти, инжекта и слежки за экраном': 'No memory reading, no injection, no screen watching',
  'Overlay определяет текущую зону по строкам из': 'The overlay detects the current zone from lines in',
  'Не читает память игры': 'Does not read game memory',
  'Не делает инжект в клиент': 'Does not inject into the client',
  'Не перехватывает сетевой трафик': 'Does not intercept network traffic',
  'Не скринит экран': 'Does not screenshot the screen',
  'Не использует OCR': 'Does not use OCR',
  'Читает только Client.txt / LatestClient.txt': 'Reads only Client.txt / LatestClient.txt',
  'Определяет зоны по RU/EN названиям из логов': 'Detects zones by RU/EN names from logs',
  'почему Windows может ругаться': 'why Windows may warn you',
  'SmartScreen и антивирусы': 'SmartScreen and antivirus software',
  'Приложение пока не подписано платным цифровым сертификатом. Из-за этого Windows SmartScreen и некоторые антивирусы могут относиться к installer-файлу осторожно, особенно пока проект новый и у файла мало скачиваний.': 'The app is not yet signed with a paid code-signing certificate. Because of that, Windows SmartScreen and some antivirus tools may treat the installer cautiously, especially while the project is new and the file has few downloads.',
  'Это не означает автоматически, что внутри вирус, но я не прошу отключать антивирус или запускать то, чему вы не доверяете. Если есть сомнения — лучше проверить файл самостоятельно, дождаться следующих версий или не использовать приложение.': 'That does not automatically mean there is a virus inside, but I do not ask anyone to disable antivirus software or run something they do not trust. If you have doubts, check the file yourself, wait for later versions, or do not use the app.',
  'откуда скачивать': 'where to download from',
  'Только GitHub Releases': 'GitHub Releases only',
  'кто делает проект': 'who makes the project',
  'Один человек + фидбек сообщества': 'One person + community feedback',
  'Это не официальный инструмент Grinding Gear Games и не коммерческий продукт.': 'This is not an official Grinding Gear Games tool and not a commercial product.',
  'Отдельное спасибо ♥': 'Special thanks ♥',
  'Твитч стример': 'Twitch streamer',
  'Тестирует overlay, показывает проект на стриме и помогает с продвижением.': 'Tests the overlay, shows the project on stream, and helps spread the word.',
  'Проект уже использовали / упоминали': 'Already used / mentioned',
  'Открыть Telegram-канал Path of Exile 2': 'Open the Path of Exile 2 Telegram channel',
  'Telegram-канал': 'Telegram channel',
  'Ваш канал': 'Your channel',
  'Написать в Telegram': 'Message on Telegram',
  'поддержали проект': 'project supporters',
  'Рамка поддержавших донатом': 'Donation supporters board',
  'Ваш ник': 'Your nickname',
  'сумма': 'amount',
  'Новости, релизы и обновления проекта': 'News, releases, and project updates',
  'Чат проекта': 'Project chat',
  'Вопросы, обсуждение и помощь с установкой': 'Questions, discussion, and installation help',
  'Обратная связь': 'Feedback',
  'Баги, фидбек и предложения': 'Bugs, feedback, and suggestions',
  'поддержка': 'support',
  'Если оверлей помог — можно поддержать': 'Support the project if the overlay helped',
  'добровольная поддержка': 'voluntary support',
  'Поддержать проект удобным способом': 'Support the project in a convenient way',
  'Можно перевести по QR через Альфа-Банк или отправить донат через DonationAlerts. Это не покупка доступа и не подписка — просто способ сказать “спасибо” и помочь развитию проекта.': 'You can support via Alfa-Bank QR transfer or DonationAlerts. This is not an access purchase or a subscription — just a way to say “thank you” and help the project grow.',
  'Альфа-Банк': 'Alfa-Bank',
  'Перевод по QR': 'QR transfer',
  'Комментарий:': 'Comment:',
  'Поддержать через донат': 'Support with a donation',
  'Подойдёт, если удобнее поддержать через DonationAlerts. Откроется отдельная страница доната.': 'Use this if DonationAlerts is more convenient. It opens a separate donation page.',
  'Открыть DonationAlerts ↗': 'Open DonationAlerts ↗',
  'Добровольно': 'Voluntary',
  'QR-перевод': 'QR transfer',
  'Неофициальный фанатский инструмент для Path of Exile 2. Проект не связан с Grinding Gear Games, не одобрен и не поддерживается ими.': 'Unofficial fan-made tool for Path of Exile 2. The project is not affiliated with, endorsed by, or supported by Grinding Gear Games.',
  'Path of Exile 2, Path of Exile и связанные названия принадлежат их правообладателям. Сайт и приложение не используют официальные ассеты игры.': 'Path of Exile 2, Path of Exile, and related names belong to their respective rights holders. The site and app do not use official game assets.',
  'POE2 Act Companion Overlay — оверлей для кампании и эндгейма POE2': 'POE2 Act Companion Overlay — campaign and endgame overlay for POE2',
  'Overlay · v0.5.0 · RU/EN': 'Overlay · v0.5.0 · RU/EN',
  'v0.5.0': 'v0.5.0',
  'v0.5.0 · RU/EN клиент · кампания + Интерлюдии + До Т15 · работает по логам игры': 'v0.5.0 · RU/EN client · campaign + Interludes + To T15 · works from game logs',
  'POE2 Act Companion Overlay читает лог-файл игры, определяет текущую зону и показывает памятку “Что в локации”, следующий переход, скипы, бонусы, статус уровня, таймер забега, время актов, итоги и путь до T15 — без инжекта в клиент игры.': 'POE2 Act Companion Overlay reads the game log file, detects the current zone, and shows a zone checklist, next transition, skips, bonuses, level status, run timer, act splits, summary, and the path to T15 — without injecting into the game client.',
  'До Т15': 'To T15',
  'Общее время, текущий акт, сплиты, итоги, история забегов, сравнение с лучшим результатом и отдельный сегмент “До Т15”.': 'Total time, current act, splits, summary, run history, comparison with your best result, and a separate “To T15” segment.',
  'Эндгейм до T15': 'Endgame to T15',
  'После кампании оверлей продолжает отдельный трек “До Т15”, а при входе в карту 79 уровня автоматически останавливает таймер и сохраняет результат.': 'After the campaign, the overlay continues a separate “To T15” track, and when you enter a level 79 map it automatically stops the timer and saves the result.',
  'Настраиваемые блоки': 'Configurable blocks',
  'Можно включать и выключать отдельные карточки оверлея: ближайшее, бонусы, лигу, маршрут, скипы, спидран и важные подсказки.': 'You can turn individual overlay cards on or off: nearest reminders, bonuses, league, route, skips, speedrun notes, and important tips.',
  'Отдельное окно с маршрутом, бонусами, таймером, временем актов, напоминаниями, итогами забега и историей результатов.': 'A separate window with route, bonuses, timer, act splits, reminders, run summary, and result history.',
  'Быстрое сворачивание': 'Quick collapse',
  'Оверлей можно свернуть в компактную строку, быстро освободить место под инвентарь или гемы и развернуть обратно.': 'The overlay can collapse into a compact bar, quickly freeing space for inventory or gems, and then expand back.',
  'Размер текста': 'Text size',
  'Размер полезного текста регулируется отдельно от масштаба интерфейса — удобно для широких и высоких разрешений.': 'Useful text size can be adjusted separately from UI scale — handy for ultrawide and high-resolution displays.',
  'Кампания стала точнее, а интерфейс — цельнее': 'The campaign is more accurate and the interface feels more cohesive',
  'Версия 0.5.0 обновляет маршруты Актов 1–4 и Интерлюдий, разделяет обычный и финальный Кингсмарш, уточняет постоянные и гарантированные награды и доводит RU/EN-распознавание зон до единой системы.': 'Version 0.5.0 updates Acts 1–4 and the Interludes, separates regular and post-Interlude Kingsmarch, clarifies permanent and guaranteed rewards, and brings RU/EN zone detection into one consistent system.',
  'Маршрут 0.5': '0.5 Route',
  'Акты и Интерлюдии сверены заново': 'Acts and Interludes reviewed from the ground up',
  'Обновлены переходы, важные цели, награды, рекомендуемый порядок веток и подсказки по зонам. Неподтверждённые награды больше не выдаются за гарантированные.': 'Transitions, key objectives, rewards, recommended branch order, and zone guidance were updated. Unconfirmed rewards are no longer presented as guaranteed.',
  'Кингсмарш': 'Kingsmarch',
  'Один город — два правильных контекста': 'One town, two correct contexts',
  'Кингсмарш Акта 4 больше не путается с финалом Интерлюдий: приложение учитывает фазу кампании, показывает Скрытого и путь в Ориат только в нужный момент.': 'Act 4 Kingsmarch is no longer confused with the Interlude finale: the app respects campaign phase and only shows the Hooded One and the route to Oriath at the right time.',
  'RU/EN + UI': 'RU/EN + UI',
  'Точнее распознавание, чище подача': 'More accurate detection, cleaner presentation',
  'Расширены internal area mapping и алиасы, исправлены названия зон и наград, а карточки, переключатели и визуальная иерархия стали аккуратнее в Classic и Dark Fantasy.': 'Internal area mapping and aliases were expanded, zone and reward names were corrected, and cards, toggles, and visual hierarchy were refined in both Classic and Dark Fantasy.',
  'Актуальный вид версии 0.5.0: основной оверлей, подробная панель с вкладками “Сейчас”, “Маршрут”, “Прогресс” и “Забег”, режим “Только таймер” и компактный режим.': 'Current version 0.5.0 view: the main overlay, the detailed panel with Now, Route, Progress, and Run tabs, Timer Only mode, and compact mode.',
  'Текущая зона, памятка “Что в локации”, следующий переход, скипы, важные подсказки, статус уровня и блоки, которые можно включать или скрывать.': 'Current zone, zone checklist, next transition, skips, important notes, level status, and blocks you can show or hide.',
  'Отдельное окно с вкладками “Сейчас”, “Маршрут”, “Прогресс” и “Забег”: текущая зона, маршрут кампании, бонусы, напоминания, таймер, время актов, итоги и история забегов.': 'A separate window with Now, Route, Progress, and Run tabs for the current zone, campaign route, bonuses, reminders, timer, act times, summary, and run history.',
  'Сейчас': 'Now',
  'Подробная панель · Бонусы': 'Detailed panel · Bonuses',
  'Постоянные награды кампании: пассивки оружия, резисты, дух, здоровье, мана, выборные бонусы и ручные отметки.': 'Permanent campaign rewards: weapon passives, resistances, spirit, life, mana, selectable bonuses, and manual marks.',
  'Подробная панель · Награды': 'Detailed panel · Rewards',
  'Отдельная витрина наград по актам. Этот слайдер уже готов под дополнительные скрины маршрута, таймера, времени актов, напоминаний и итогов.': 'A dedicated reward view by act. This slider is already ready for additional screenshots of the route, timer, act splits, reminders, and summary.',
  'Зоны RU/EN клиента, уровень, маршрут, подсказки, бонусы, таймер, время актов и “До Т15” — всё в одном месте.': 'RU/EN client zones, level, route, tips, bonuses, timer, act splits, and “To T15” — all in one place.',
  'Текущая зона': 'Current Zone',
  'Маршрут': 'Route',
  'Прогресс': 'Progress',
  'Забег': 'Run',
  'Таймер': 'Timer',
  'Время актов': 'Act Times',
  'Напоминания': 'Reminders',
  'Бонусы': 'Bonuses',
  'Итоги': 'Summary',
  'Подробная панель · Текущая зона': 'Detailed panel · Current Zone',
  'Карточка текущей зоны с подсказками, ближайшими уровнями, постоянными бонусами, следующим переходом и важными заметками.': 'Current zone card with tips, nearest level reminders, permanent bonuses, next transition, and important notes.',
  'Подробная панель · Сейчас': 'Detailed panel · Now',
  'Вкладка “Сейчас”: карточка текущей зоны с подсказками, ближайшими уровнями, постоянными бонусами, следующим переходом и важными заметками.': 'The Now tab: current zone card with tips, nearby level reminders, permanent bonuses, the next transition, and important notes.',
  'Подробная панель · Маршрут': 'Detailed panel · Route',
  'Вкладка “Маршрут”: порядок зон, необязательные точки, хабы и переходы.': 'The Route tab shows area order, optional stops, hubs and transitions.',
  'Подробная панель · Прогресс · Бонусы': 'Detailed panel · Progress · Bonuses',
  'Вкладка “Прогресс” → “Бонусы”: постоянные награды кампании, пассивки оружия, резисты, дух, здоровье, мана, выборные бонусы и ручные отметки.': 'The Progress → Bonuses tab: permanent campaign rewards, weapon passives, resistances, spirit, life, mana, selectable bonuses, and manual marks.',
  'Подробная панель · Прогресс · Напоминания': 'Detailed panel · Progress · Reminders',
  'Вкладка “Прогресс” → “Напоминания”: проверки торговцев, базы оружия и брони, фласки, камни и важные power-spike подсказки по уровню.': 'The Progress → Reminders tab: vendor checks, weapon and armour bases, flasks, gems, and important level-based power-spike reminders.',
  'Подробная панель · Забег · Таймер': 'Detailed panel · Run · Timer',
  'Вкладка “Забег” → “Таймер”: общее время, текущий акт, статус, паузы, сброс и управление прохождением.': 'The Run → Timer tab: total time, current act, status, pauses, reset, and run controls.',
  'Подробная панель · Забег · Время актов': 'Detailed panel · Run · Act Times',
  'Вкладка “Забег” → “Время актов”: сплиты, общий прогресс, завершённые акты и отдельный сегмент эндгейма “До Т15”.': 'The Run → Act Times tab: splits, overall progress, completed acts, and the separate endgame To T15 segment.',
  'Подробная панель · Забег · Итоги': 'Detailed panel · Run · Summary',
  'Вкладка “Забег” → “Итоги”: финальное время, сравнение с личным рекордом, самые долгие зоны, история забегов и сохранённые результаты.': 'The Run → Summary tab: final time, personal-best comparison, longest zones, run history, and saved results.',
  'Подробная панель · Таймер': 'Detailed panel · Timer',
  'Общее время забега, время текущего акта, статус, паузы, сброс и управление текущим прохождением.': 'Total run time, current act time, status, pauses, reset, and run controls.',
  'Подробная панель · Время актов': 'Detailed panel · Act Times',
  'Сплиты по актам, общий прогресс, завершённые акты и отдельный сегмент эндгейма “До Т15”.': 'Act splits, total progress, completed acts, and the separate endgame “To T15” segment.',
  'Подробная панель · Напоминания': 'Detailed panel · Reminders',
  'Ближайшие проверки торговцев, базы оружия/брони, фласки, камни и важные power-spike подсказки по уровню.': 'Upcoming vendor checks, weapon/armour bases, flasks, gems, and important level-based power-spike reminders.',
  'Финальное время, сравнение с личным рекордом, самые долгие зоны, история забегов и сохранённые результаты.': 'Final time, personal-best comparison, longest zones, run history, and saved results.',
  // Shared website copy (RU/EN).
  "Маршрут, бонусы, напоминания и статистика забегов собраны в разделы с удобной боковой навигацией.": "Route, bonuses, reminders and run statistics are organized into sections with handy sidebar navigation.",
  "Ghost Pace": "Ghost Pace",
  "Сравнение темпа с лучшим сопоставимым забегом. Индикатор в оверлее появляется, когда есть подходящая история.": "Compare your pace with your best comparable run. The overlay indicator appears when matching run history is available.",
  "Поиск по кампании": "Campaign search",
  "Run Recap": "Run Recap",
  "Итоги забега дополняются проверкой заданий и наград, где подтверждённые пропуски отделены от непроверенных отметок.": "Run summaries now include quest and reward checks, separating confirmed misses from items whose completion is unverified.",
  "Новый интерфейс. Больше контроля над забегом.": "A new interface. More control over every run.",
  "Кнопки скачивания ведут на последний реально опубликованный установщик в GitHub Releases.": "Download buttons always lead to the latest actually published installer on GitHub Releases.",
  "Боковая навигация и удобная структура": "Sidebar navigation and a cleaner structure",
  "Подробная панель и настройки получили боковое меню. Вкладки, подсказки и элементы управления стали лучше сгруппированы.": "The companion panel and settings now have sidebar navigation. Tabs, tips, and controls are grouped more clearly.",
  "Узкие окна · RU/EN": "Narrow windows · RU/EN",
  "Оверлей подстраивается под экран": "An overlay that fits your screen",
  "Переработана шапка с кнопками, переносы подсказок и компактный режим. Длинный текст в RU/EN читается аккуратнее.": "The header controls, tip wrapping, and compact mode have been refined. Longer RU/EN text fits more neatly.",
  "Сравнение с личным рекордом": "Compare with your personal best",
  "В игровом оверлее появился индикатор темпа относительно лучшего сопоставимого забега, если есть подходящая история.": "The in-game overlay now shows a pace indicator against your best comparable run when matching history exists.",
  "Макеты": "Layouts",
  "Свой порядок блоков": "Your own block order",
  "Меняй порядок групп оверлея кнопками вверх/вниз и сохраняй до восьми собственных вариантов расположения.": "Reorder overlay groups with up/down buttons and save up to eight custom layouts.",
  "Меньше кликов во время игры": "Fewer clicks during gameplay",
  "Поиск по кампании на RU/EN и настраиваемые ручные горячие клавиши для отметки задач чек-листа.": "RU/EN campaign search plus customizable manual hotkeys for marking checklist items.",
  "Итоги · Локализация": "Recap · Localization",
  "Понятнее отчёты и подсказки": "Clearer reports and guidance",
  "Run Recap различает подтверждённые пропуски и неподтверждённые задачи. Русские гайды очищены от лишних английских вставок.": "Run Recap distinguishes confirmed misses from unverified objectives. Russian guides have been cleaned up to avoid unnecessary English words.",
  "Видеообзор приложения": "App video overview",
};

const ATTRIBUTE_TRANSLATIONS_EN = {
  "POE2 Act Companion Overlay 1.0.0: полная кампания из шести актов, 96 карточек локаций, интерактивные карты, награды, подсказки и таймер RU/EN.": "POE2 Act Companion Overlay 1.0.0: all six campaign acts, 96 area cards, interactive maps, rewards, tips and run timer in RU/EN.",
  "POE2 Act Companion Overlay 1.0.0: гайды всех шести актов, интерактивные карты, таймер, Discord Rich Presence и карточки результатов.": "POE2 Act Companion Overlay 1.0.0: guides for all six acts, interactive maps, timer, Discord Rich Presence and shareable run cards.",
  "v1.0.0 · Все 6 актов · RU/EN": "v1.0.0 · All 6 acts · RU/EN",
  "Что нового в 1.0.0": "What’s new in 1.0.0",
  "Главное в 1.0.0": "Highlights of 1.0.0",
  "6 актов, 96 карточек локаций, 31 постоянный бонус и интерактивные карты всей кампании.": "6 acts, 96 area cards, 31 permanent reward entries and interactive maps for the entire campaign.",
  "От Берега реки до финального Зверя: маршрут всех шести актов, награды, советы по боссам, секреты, спидран-подсказки и статистика забега. На русском и английском, по логам игры, без инжекта.": "From Riverbank to the final Beast: all six acts, rewards, boss tips, secrets, speedrun guidance and run statistics. In Russian and English, using game logs without injection.",
  "Вся кампания. От первого шага до финала.": "The entire campaign. From first steps to the finale.",
  "Версия 1.0.0 объединяет полноценные гайды всех шести актов, обновлённый атлас маршрутов и отслеживание постоянных наград.": "Version 1.0.0 brings together complete guides for all six acts, a refreshed route atlas and permanent reward tracking.",
  "Гайды всех шести актов": "Guides for all six acts",
  "96 карточек с задачами, наградами, переходами, советами по боссам и рекомендациями по опыту. Названия и подсказки на RU/EN.": "96 area cards with objectives, rewards, transitions, boss tips and XP guidance. Names and tips in RU/EN.",
  "Интерактивный атлас": "Interactive atlas",
  "Шесть тематических карт с развилками, направлением следующего перехода, посещёнными зонами и индикаторами бонусов.": "Six themed maps with branches, next-transition directions, visited areas and reward indicators.",
  "Награды и секреты": "Rewards and secrets",
  "31 запись постоянных бонусов, дополнительные тайники, необязательные боссы и подсказки о том, что можно пропустить.": "31 permanent reward entries, optional caches and bosses, and tips on what can be skipped.",
  "Акты 5 и 6 полностью": "Complete Acts 5 and 6",
  "26 карточек новых актов: Теополис, боковые области, три обязательных сна в свободном порядке, Сон Орианы и финальный Зверь.": "26 cards for the new acts: Theopolis, side areas, three mandatory dreams in any order, Oriana’s Dream and the final Beast.",
  "Интерактивные схемы всех шести актов с текущей зоной, направлением переходов, развилками и индикаторами постоянных бонусов.": "Interactive maps for all six acts with the current area, transition directions, branches and permanent reward indicators.",
  "Карты показывают схему прохождения, а не точный игровой атлас. Посещение зоны не подтверждает получение награды или выполнение задания; неподтверждённые бонусы можно отметить вручную.": "Maps show progression diagrams, not exact in-game geography. Visiting an area does not confirm a reward or objective; unconfirmed rewards can be marked manually.",
  "Что делать, куда идти, какие награды забрать, что пропустить и как подготовиться к боссу — отдельная памятка для каждой локации.": "What to do, where to go, which rewards to collect, what to skip and how to prepare for bosses — a dedicated guide for each area.",
  "Основной оверлей, подробная панель, режим «Только таймер» и компактный режим. Скриншоты предыдущей версии показывают основные возможности; карты в 1.0.0 обновлены.": "Main overlay, Companion panel, Timer Only and compact modes. Screenshots from the previous version illustrate core features; maps have been updated in 1.0.0.",

  "Основной оверлей": "Main overlay",
  "Основной оверлей: текущая зона, памятка, следующий переход, скипы, статус уровня и настраиваемые блоки": "Main overlay: current zone, checklist, next transition, skips, level status and configurable blocks",
  "Режим только таймер: общее время, текущий акт и уровень": "Timer Only mode: total time, current act, and level",
  "Минимум деталей: общее время, текущий акт, уровень и управление таймером.": "Minimal details: total time, current act, level, and timer controls.",
  "Компактный режим: текущая зона, задачи, время и следующий переход": "Compact mode: current area, objectives, time, and next transition",
  "Упрощённая панель с текущей зоной, основными задачами, временем и следующим переходом.": "A simplified panel with the current area, essential objectives, time, and next transition.",
  "Спасибо за вашу поддержку проекта": "Thank you for supporting the project",
  "POE2 Act Companion Overlay 0.9.1: подготовка к кампании 1.0, обновлённая локализация RU/EN, гайды и карты актов 1–4, бонусы, таймер и Share Your Run.": "POE2 Act Companion Overlay 0.9.1: preparation for the 1.0 campaign, updated RU/EN localization, Acts 1–4 guides and maps, bonuses, timer and Share Your Run.",
  "POE2 Act Companion Overlay: подготовка к PoE 2 1.0, интерактивные карты, таймер, Discord Rich Presence и карточки результатов.": "POE2 Act Companion Overlay: PoE 2 1.0 preparation, interactive maps, run timer, Discord Rich Presence and shareable run cards.",
  'Безопасный оверлей для Path of Exile 2: адаптирован под русский и английский клиент, читает логи игры, показывает текущую зону, маршрут, таймер, время актов, подсказки и автообновления через GitHub Releases.': 'Safe Path of Exile 2 campaign overlay: supports Russian and English clients, reads game logs, shows the current zone, route, timer, act splits, tips, and auto-updates through GitHub Releases.',
  'Безопасный русский оверлей для кампании Path of Exile 2: подсказки по зонам, таймер, время актов и автообновления.': 'Safe campaign overlay for Path of Exile 2: zone tips, timer, act splits, and auto-updates.',
  'Навигация': 'Navigation',
  'Скачать через GitHub': 'Download from GitHub',
  'Статистика скачиваний и актуального релиза': 'Download stats and current release',
  'Ключевые особенности': 'Key features',
  'Реальный скриншот оверлея': 'Real overlay screenshot',
  'Реальный скриншот POE2 Act Companion Overlay': 'Real POE2 Act Companion Overlay screenshot',
  'Быстрые действия': 'Quick actions',
  'POE2 Act Companion Overlay — демонстрация': 'POE2 Act Companion Overlay — demo',
  'Открыть исходный код POE2 Act Companion Overlay на GitHub': 'Open POE2 Act Companion Overlay source code on GitHub',
  'POE2 Act Companion Overlay — открытый исходный код на GitHub': 'POE2 Act Companion Overlay — open source on GitHub',
  'Переключение скриншотов приложения': 'App screenshot switcher',
  'Основной overlay: текущая зона, памятка Что в локации, следующий переход, скипы и статус уровня': 'Main overlay: current zone, zone checklist, next transition, skips, and level status',
  'Основной overlay': 'Main overlay',
  'Текущая зона, памятка “Что в локации”, следующий переход, скипы, важные подсказки и статус уровня прямо поверх игры.': 'Current zone, zone checklist, next transition, skips, important notes, and level status right over the game.',
  'Подробная панель с вкладками Сейчас, Маршрут, Прогресс и Забег': 'Detailed panel with Now, Route, Progress, and Run tabs',
  'Подробная панель · Сейчас / Маршрут / Прогресс / Забег': 'Detailed panel · Now / Route / Progress / Run',
  'Отдельное окно с маршрутом, бонусами, таймером, временем актов, напоминаниями и итогами забега — когда нужен весь контекст сразу.': 'A separate window with the route, bonuses, timer, act splits, reminders, and run summary — when you need full context at once.',
  'Режим только таймер: вид с таймером, уровнем и следующим переходом': 'Timer Only mode: timer, level, and next transition view',
  'Режим “только таймер”': 'Timer Only mode',
  'Режим для тех, кто хочет держать на экране таймер, уровень и ближайший переход без подробной панели.': 'A mode for players who want only the timer, level, and next transition on screen without the detailed panel.',
  'Компактный режим: узкая панель с общим временем, актом, уровнем и рекомендацией': 'Compact mode: narrow panel with total time, act, level, and recommendation',
  'Компактный режим': 'Compact mode',
  'Самый компактный вариант: узкая панель с ключевой информацией для тех, кому нужен минимум визуального шума.': 'The most compact layout: a narrow panel with key information for players who want minimal visual noise.',
  'Ссылки для скачивания': 'Download links',
  'Открыть Twitch-канал 1x1man': 'Open the 1x1man Twitch channel',
  'Если вы стримили с оверлеем, делали пост о проекте или делились им в своём канале — напишите мне. Я могу добавить ваш канал / стрим / сообщество в этот блок как место, где проект уже показывали или упоминали.': 'If you streamed with the overlay, posted about the project, or shared it in your channel — message me. I can add your channel, stream, or community here as a place where the project was shown or mentioned.',
  'Написать в Telegram, чтобы добавить свой канал или стрим': 'Message on Telegram to add your channel or stream',
  'Написать в Telegram': 'Message on Telegram',
  'Где уже показывали или упоминали проект': 'Where the project has already been shown or mentioned',
  'Ссылки сообщества': 'Community links',
  'Способы поддержки проекта': 'Project support methods',
  'Открыть DonationAlerts для поддержки проекта': 'Open DonationAlerts to support the project',
  'Детали поддержки': 'Support details',
  'QR-код для перевода через Альфа-Банк': 'QR code for Alfa-Bank transfer',
  'Безопасный оверлей для Path of Exile 2: RU/EN клиент, маршруты актов, бонусы, таймер, сплиты, итоги забега, гибкие настройки блоков и трекинг эндгейма до T15.': 'Safe Path of Exile 2 overlay: RU/EN client support, act routes, bonuses, timer, splits, run summary, flexible block settings, and endgame tracking to T15.',
  'POE2 Act Companion Overlay: подсказки по зонам, маршруты, бонусы, таймер актов, итоги забега и трекинг до T15.': 'POE2 Act Companion Overlay: zone tips, routes, bonuses, act timer, run summary, and tracking to T15.',
  'Предыдущий экран': 'Previous screen',
  'Следующий экран': 'Next screen',
  'Подробная панель: бонусы актов и постоянные награды кампании': 'Detailed panel: act bonuses and permanent campaign rewards',
  'Подробная панель: вкладка бонусов с наградами по актам': 'Detailed panel: bonuses tab with act rewards',
  'Подробная панель: вкладка текущей зоны': 'Detailed panel: current zone tab',
  'Подробная панель: вкладка маршрута кампании': 'Detailed panel: campaign route tab',
  'Подробная панель: вкладка таймера забега': 'Detailed panel: run timer tab',
  'Подробная панель: вкладка времени актов и До Т15': 'Detailed panel: act times and To T15 tab',
  'Подробная панель: вкладка напоминаний': 'Detailed panel: reminders tab',
  'Подробная панель: вкладка итогов забега': 'Detailed panel: run summary tab',
  'Подробная панель: Сейчас — текущая зона': 'Detailed panel: Now — current zone',
  'Подробная панель: Маршрут — маршрут кампании': 'Detailed panel: Route — campaign route',
  'Подробная панель: Прогресс — Бонусы': 'Detailed panel: Progress — Bonuses',
  'Подробная панель: Прогресс — Напоминания': 'Detailed panel: Progress — Reminders',
  'Подробная панель: Забег — Таймер': 'Detailed panel: Run — Timer',
  'Подробная панель: Забег — Время актов': 'Detailed panel: Run — Act Times',
  'Подробная панель: Забег — Итоги': 'Detailed panel: Run — Summary',
  'Основные вкладки подробной панели': 'Detailed panel primary tabs',
  'Подвкладки подробной панели': 'Detailed panel subtabs',
  'Основной overlay: текущая зона, памятка, следующий переход, скипы, статус уровня и настраиваемые блоки': 'Main overlay: current zone, checklist, next transition, skips, level status, and configurable blocks',
  'Текущая зона, памятка “Что в локации”, следующий переход, скипы, важные подсказки, статус уровня и блоки, которые можно включать или скрывать.': 'Current zone, zone checklist, next transition, skips, important notes, level status, and blocks you can show or hide.',
  'Отдельное окно с вкладками “Сейчас”, “Маршрут”, “Прогресс” и “Забег”: текущая зона, маршрут кампании, бонусы, напоминания, таймер, время актов, итоги и история забегов.': 'A separate window with Now, Route, Progress, and Run tabs for the current zone, campaign route, bonuses, reminders, timer, act times, summary, and run history.',
};

const UI_MESSAGES = {
  ru: {
    copied: 'Скопировано',
    copyFailed: 'Не скопировано',
    downloadVersion: (version) => `Скачать ${version}`,
    downloadFallback: 'Скачать через GitHub',
    downloadVersionAria: (version) => `Скачать установщик версии ${version}`,
    downloadManualAria: 'Открыть GitHub Releases для ручного скачивания',
    releaseEmpty: 'Описание последнего релиза пока не заполнено.',
    releaseFallbackOne: 'Описание релиза доступно на GitHub.',
    languageToggleLabel: 'Переключить язык сайта',
    languageToggleTitle: 'Переключить язык сайта',
    themeToggleLabel: 'Переключить тему сайта',
    themeToggleTitle: (theme) => theme === 'dark-fantasy' ? 'Включить классическую тему' : 'Включить тему Dark Fantasy'
  },
  en: {
    copied: 'Copied',
    copyFailed: 'Not copied',
    downloadVersion: (version) => `Download ${version}`,
    downloadFallback: 'Download from GitHub',
    downloadVersionAria: (version) => `Download installer version ${version}`,
    downloadManualAria: 'Open GitHub Releases for manual download',
    releaseEmpty: 'The latest release description is not filled in yet.',
    releaseFallbackOne: 'Release notes are available on GitHub.',
    languageToggleLabel: 'Switch site language',
    languageToggleTitle: 'Switch site language',
    themeToggleLabel: 'Switch site theme',
    themeToggleTitle: (theme) => theme === 'dark-fantasy' ? 'Switch to Classic theme' : 'Switch to Dark Fantasy theme'
  }
};

const CIS_LANGUAGE_PREFIXES = ['ru', 'be', 'uk', 'kk', 'ky', 'uz', 'az', 'hy', 'ka', 'tg', 'tk', 'mo'];
const CIS_TIMEZONES = [
  'Europe/Moscow', 'Europe/Kaliningrad', 'Europe/Samara', 'Europe/Volgograd', 'Europe/Astrakhan',
  'Europe/Saratov', 'Europe/Ulyanovsk', 'Europe/Kirov', 'Europe/Minsk', 'Europe/Chisinau',
  'Asia/Yekaterinburg', 'Asia/Omsk', 'Asia/Novosibirsk', 'Asia/Barnaul', 'Asia/Tomsk',
  'Asia/Novokuznetsk', 'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Chita', 'Asia/Yakutsk',
  'Asia/Vladivostok', 'Asia/Sakhalin', 'Asia/Magadan', 'Asia/Kamchatka', 'Asia/Anadyr',
  'Asia/Almaty', 'Asia/Aqtau', 'Asia/Aqtobe', 'Asia/Atyrau', 'Asia/Oral', 'Asia/Qostanay', 'Asia/Qyzylorda',
  'Asia/Bishkek', 'Asia/Tashkent', 'Asia/Samarkand', 'Asia/Dushanbe', 'Asia/Ashgabat',
  'Asia/Baku', 'Asia/Yerevan', 'Asia/Tbilisi'
];

function normalizeTheme(value) {
  return SUPPORTED_THEMES.includes(value) ? value : null;
}

function detectPreferredTheme() {
  const documentTheme = normalizeTheme(document.documentElement.dataset.theme);
  if (documentTheme) return documentTheme;

  try {
    const savedTheme = normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
    if (savedTheme) return savedTheme;
  } catch (error) {
    // ignore storage issues
  }

  return 'classic';
}

function normalizeLanguage(value) {
  return SUPPORTED_LANGUAGES.includes(value) ? value : null;
}

function getLanguageFromUrl() {
  try {
    return normalizeLanguage(new URLSearchParams(window.location.search).get('lang'));
  } catch (error) {
    return null;
  }
}

function detectPreferredLanguage() {
  const urlLanguage = getLanguageFromUrl();
  if (urlLanguage) return urlLanguage;

  let savedLanguage = null;
  try {
    savedLanguage = normalizeLanguage(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch (error) {
    savedLanguage = null;
  }
  if (savedLanguage) return savedLanguage;

  const browserLanguages = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language || ''];

  const hasCisLanguage = browserLanguages.some((language) => {
    const prefix = String(language || '').toLowerCase().split('-')[0];
    return CIS_LANGUAGE_PREFIXES.includes(prefix);
  });

  if (hasCisLanguage) return 'ru';

  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (CIS_TIMEZONES.includes(timezone)) return 'ru';
  } catch (error) {
    // ignore timezone detection issues
  }

  return 'en';
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function translateText(original, language) {
  if (language === 'ru') return original;
  return TEXT_TRANSLATIONS_EN[normalizeText(original)] || original;
}

function translateAttr(original, language) {
  if (language === 'ru') return original;
  return ATTRIBUTE_TRANSLATIONS_EN[normalizeText(original)] || original;
}

function collectLocalizedTextNodes() {
  const nodes = [];
  const walker = document.createTreeWalker(document, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)) {
        return NodeFilter.FILTER_REJECT;
      }
      return normalizeText(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });

  while (walker.nextNode()) {
    const node = walker.currentNode;
    nodes.push({ node, original: node.nodeValue });
  }

  return nodes;
}

function collectLocalizedAttributes() {
  const localized = [];
  const attrNames = ['aria-label', 'title', 'alt', 'content', 'data-fallback-text', 'data-screen-alt', 'data-screen-title', 'data-screen-text'];

  document.querySelectorAll('*').forEach((element) => {
    attrNames.forEach((attr) => {
      if (element.hasAttribute(attr)) {
        localized.push({ element, attr, original: element.getAttribute(attr) || '' });
      }
    });
  });

  return localized;
}

const localizedTextNodes = collectLocalizedTextNodes();
const localizedAttributes = collectLocalizedAttributes();
let currentLanguage = detectPreferredLanguage();
let currentTheme = detectPreferredTheme();
let latestReleaseCache = null;
let publicStatsCache = null;
let releaseFallbackActive = false;

function getUiMessage(key, ...args) {
  const message = UI_MESSAGES[currentLanguage]?.[key] || UI_MESSAGES.ru[key];
  return typeof message === 'function' ? message(...args) : message;
}

function syncThemeToggleAccessibility() {
  const themeToggle = document.querySelector('[data-theme-toggle]');
  if (!themeToggle) return;

  themeToggle.setAttribute('aria-label', getUiMessage('themeToggleLabel'));
  themeToggle.setAttribute('title', getUiMessage('themeToggleTitle', currentTheme));
  themeToggle.setAttribute('aria-pressed', currentTheme === 'dark-fantasy' ? 'true' : 'false');
}

function applyTheme(theme, options = {}) {
  currentTheme = normalizeTheme(theme) || 'classic';

  if (options.persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
    } catch (error) {
      // ignore storage issues
    }
  }

  document.documentElement.dataset.theme = currentTheme;

  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute('content', currentTheme === 'dark-fantasy' ? '#09070f' : '#0b0f14');
  }

  syncThemeToggleAccessibility();
}

function setupThemeToggle() {
  const themeToggle = document.querySelector('[data-theme-toggle]');
  if (!themeToggle) return;

  themeToggle.addEventListener('click', () => {
    applyTheme(currentTheme === 'classic' ? 'dark-fantasy' : 'classic', { persist: true });
  });
}

function syncLocalizedImages() {
  document.querySelectorAll('[data-image-ru][data-image-en]').forEach((element) => {
    const nextSrc = element.getAttribute(`data-image-${currentLanguage}`);
    if (nextSrc && element.getAttribute('src') !== nextSrc) {
      element.setAttribute('src', nextSrc);
    }
  });

  document.querySelectorAll('[data-screen-image-ru][data-screen-image-en]').forEach((element) => {
    const nextSrc = element.getAttribute(`data-screen-image-${currentLanguage}`);
    if (nextSrc) {
      element.setAttribute('data-screen-image', nextSrc);
    }
  });
}

function getLocalizedScreenImage(tab) {
  const image = tab.getAttribute(`data-screen-image-${currentLanguage}`) || tab.getAttribute('data-screen-image');
  return withAssetVersion(image);
}

function syncActiveScreenPreview() {
  renderActiveScreenPreview();
}

function renderKnownReleaseState() {
  if (latestReleaseCache) {
    renderLatestReleaseDetails(latestReleaseCache);
    return;
  }

  if (publicStatsCache) {
    renderPublicDownloadStats(publicStatsCache);
  }
  if (releaseFallbackActive) {
    renderReleaseFallback(publicStatsCache);
  }
}

function applyLanguage(language, options = {}) {
  currentLanguage = normalizeLanguage(language) || 'en';

  if (options.persist) {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, currentLanguage);
    } catch (error) {
      // ignore storage issues
    }
  }

  document.documentElement.lang = currentLanguage;
  document.documentElement.dataset.lang = currentLanguage;

  localizedTextNodes.forEach(({ node, original }) => {
    const leading = original.match(/^\s*/)?.[0] || '';
    const trailing = original.match(/\s*$/)?.[0] || '';
    const translated = translateText(original, currentLanguage);
    node.nodeValue = `${leading}${translated}${trailing}`;
  });

  localizedAttributes.forEach(({ element, attr, original }) => {
    element.setAttribute(attr, translateAttr(original, currentLanguage));
  });

  document.title = currentLanguage === 'ru'
    ? 'POE2 Act Companion Overlay — оверлей для кампании и эндгейма POE2'
    : 'POE2 Act Companion Overlay — campaign and endgame overlay for POE2';

  const languageToggle = document.querySelector('[data-language-toggle]');
  if (languageToggle) {
    languageToggle.setAttribute('aria-label', getUiMessage('languageToggleLabel'));
    languageToggle.setAttribute('title', getUiMessage('languageToggleTitle'));
  }

  syncThemeToggleAccessibility();
  syncLocalizedImages();
  syncActiveScreenPreview();
  renderKnownReleaseState();
}

function setupLanguageToggle() {
  const languageToggle = document.querySelector('[data-language-toggle]');
  if (!languageToggle) return;

  languageToggle.addEventListener('click', () => {
    applyLanguage(currentLanguage === 'ru' ? 'en' : 'ru', { persist: true });
  });
}

const internalLinks = document.querySelectorAll('a[href^="#"]');

internalLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    const href = link.getAttribute("href");
    if (!href || href === "#") return;

    const target = document.querySelector(href);
    if (!target) return;

    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

const copyButtons = document.querySelectorAll('[data-copy-target]');

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
}

copyButtons.forEach((button) => {
  button.addEventListener('click', async () => {
    const targetId = button.getAttribute('data-copy-target');
    const target = targetId ? document.getElementById(targetId) : null;
    const text = target?.textContent?.trim();
    if (!text) return;

    const initialText = button.textContent;

    try {
      await copyText(text);
      button.textContent = getUiMessage('copied');
      button.classList.add('is-copied');
    } catch (error) {
      button.textContent = getUiMessage('copyFailed');
    }

    window.setTimeout(() => {
      button.textContent = initialText;
      button.classList.remove('is-copied');
    }, 1600);
  });
});

const screenTabs = document.querySelectorAll('.screen-tab');
const screenPreviewImage = document.getElementById('screen-preview-image');
const screenPreviewTitle = document.getElementById('screen-preview-title');
const screenPreviewText = document.getElementById('screen-preview-text');
const screenWindow = document.getElementById('screen-window');
const screenWindowLabel = document.getElementById('screen-window-label');
const screenGalleryPrevButton = document.querySelector('[data-screen-gallery-prev]');
const screenGalleryNextButton = document.querySelector('[data-screen-gallery-next]');
const screenGalleryMeta = document.querySelector('[data-screen-gallery-meta]');
const screenGalleryLabel = document.querySelector('[data-screen-gallery-label]');
const screenGalleryPrimaryTabs = document.querySelector('[data-screen-gallery-primary-tabs]');
const screenGallerySecondaryTabs = document.querySelector('[data-screen-gallery-secondary-tabs]');

const SCREEN_GALLERIES = {
  'companion-panel': [
    {
      groupKey: 'now',
      groupLabel: 'Сейчас',
      groupLabelEn: 'Now',
      label: 'Сейчас',
      labelEn: 'Now',
      imageRu: './assets/screens/panel-current-zone-ru-091.webp',
      imageEn: './assets/screens/panel-current-zone-en-091.webp',
      fallbackRu: './assets/screens/panel-current-zone-ru-091.webp',
      fallbackEn: './assets/screens/panel-current-zone-en-091.webp',
      alt: 'Подробная панель: Сейчас — текущая зона',
      altEn: 'Detailed panel: Now — current zone',
      title: 'Подробная панель · Сейчас',
      titleEn: 'Detailed panel · Now',
      text: 'Вкладка “Сейчас”: карточка текущей зоны с подсказками, ближайшими уровнями, постоянными бонусами, следующим переходом и важными заметками.',
      textEn: 'The Now tab shows the current zone, nearby level reminders, permanent bonuses, the next transition, and important notes.'
    },
    {
      groupKey: 'route',
      groupLabel: 'Маршрут',
      groupLabelEn: 'Route',
      label: 'Список',
      labelEn: 'List',
      imageRu: './assets/screens/panel-route-list-ru-091.webp',
      imageEn: './assets/screens/panel-route-list-en-091.webp',
      fallbackRu: './assets/screens/panel-current-zone-ru-091.webp',
      fallbackEn: './assets/screens/panel-route-list-en-091.webp',
      alt: 'Подробная панель: Маршрут — маршрут кампании',
      altEn: 'Detailed panel: Route — campaign route',
      title: 'Подробная панель · Маршрут · Список',
      titleEn: 'Detailed panel · Route · List',
      text: 'Список локаций: прогресс акта, поиск по кампании, фильтры, задачи и постоянные бонусы.',
      textEn: 'The Route · List view shows act progress, campaign search, filters, objectives, and permanent bonuses.'
    },
    {
      groupKey: 'route',
      groupLabel: 'Маршрут',
      groupLabelEn: 'Route',
      label: 'Карта',
      labelEn: 'Map',
      imageRu: './assets/screens/panel-route-map-ru-091.webp',
      imageEn: './assets/screens/panel-route-map-en-091.webp',
      fallbackRu: './assets/screens/panel-route-list-ru-091.webp',
      fallbackEn: './assets/screens/panel-route-list-en-091.webp',
      alt: 'Подробная панель: интерактивная карта первого акта',
      altEn: 'Detailed panel: interactive Act 1 map',
      title: 'Подробная панель · Маршрут · Карта',
      titleEn: 'Detailed panel · Route · Map',
      text: 'Интерактивная схема маршрута: текущая и следующая зоны, прогресс прохождения, постоянные бонусы и подробности выбранной локации.',
      textEn: 'Interactive route diagram showing current and next areas, progress, permanent bonuses and selected area details.'
    },
    {
      groupKey: 'progress',
      groupLabel: 'Прогресс',
      groupLabelEn: 'Progress',
      label: 'Бонусы',
      labelEn: 'Bonuses',
      imageRu: './assets/screens/panel-bonuses-ru-091.webp',
      imageEn: './assets/screens/panel-bonuses-en-091.webp',
      fallbackRu: './assets/screens/panel-bonuses-ru-091.webp',
      fallbackEn: './assets/screens/panel-bonuses-en-091.webp',
      alt: 'Подробная панель: Прогресс — Бонусы',
      altEn: 'Detailed panel: Progress — Bonuses',
      title: 'Подробная панель · Прогресс · Бонусы',
      titleEn: 'Detailed panel · Progress · Bonuses',
      text: 'Вкладка “Прогресс” → “Бонусы”: постоянные награды кампании, пассивки оружия, резисты, дух, здоровье, мана, выборные бонусы и ручные отметки.',
      textEn: 'Progress → Bonuses tracks permanent campaign rewards, weapon passives, resistances, spirit, life, mana, selectable bonuses, and manual marks.'
    },
    {
      groupKey: 'progress',
      groupLabel: 'Прогресс',
      groupLabelEn: 'Progress',
      label: 'Напоминания',
      labelEn: 'Reminders',
      imageRu: './assets/screens/panel-reminders-ru-091.webp',
      imageEn: './assets/screens/panel-reminders-en-091.webp',
      fallbackRu: './assets/screens/panel-current-zone-ru-091.webp',
      fallbackEn: './assets/screens/panel-current-zone-en-091.webp',
      alt: 'Подробная панель: Прогресс — Напоминания',
      altEn: 'Detailed panel: Progress — Reminders',
      title: 'Подробная панель · Прогресс · Напоминания',
      titleEn: 'Detailed panel · Progress · Reminders',
      text: 'Вкладка “Прогресс” → “Напоминания”: проверки торговцев, базы оружия и брони, фласки, камни и важные power-spike подсказки по уровню.',
      textEn: 'Progress → Reminders shows vendor checks, weapon and armour bases, flasks, gems, and important level-based power-spike reminders.'
    },
    {
      groupKey: 'run',
      groupLabel: 'Забег',
      groupLabelEn: 'Run',
      label: 'Таймер',
      labelEn: 'Timer',
      imageRu: './assets/screens/panel-timer-ru-091.webp',
      imageEn: './assets/screens/panel-timer-en-091.webp',
      fallbackRu: './assets/screens/panel-current-zone-ru-091.webp',
      fallbackEn: './assets/screens/panel-current-zone-en-091.webp',
      alt: 'Подробная панель: Забег — Таймер',
      altEn: 'Detailed panel: Run — Timer',
      title: 'Подробная панель · Забег · Таймер',
      titleEn: 'Detailed panel · Run · Timer',
      text: 'Вкладка “Забег” → “Таймер”: общее время, текущий акт, статус, паузы, сброс и управление прохождением.',
      textEn: 'Run → Timer shows total time, the current act, status, pauses, reset, and run controls.'
    },
    {
      groupKey: 'run',
      groupLabel: 'Забег',
      groupLabelEn: 'Run',
      label: 'Время актов',
      labelEn: 'Act Times',
      imageRu: './assets/screens/panel-act-times-ru-091.webp',
      imageEn: './assets/screens/panel-act-times-en-091.webp',
      fallbackRu: './assets/screens/panel-current-zone-ru-091.webp',
      fallbackEn: './assets/screens/panel-current-zone-en-091.webp',
      alt: 'Подробная панель: Забег — Время актов',
      altEn: 'Detailed panel: Run — Act Times',
      title: 'Подробная панель · Забег · Время актов',
      titleEn: 'Detailed panel · Run · Act Times',
      text: 'Вкладка “Забег” → “Время актов”: сплиты, общий прогресс, завершённые акты и отдельный сегмент эндгейма “До Т15”.',
      textEn: 'Run → Act Times shows splits, overall progress, completed acts, and the separate To T15 endgame segment.'
    },
    {
      groupKey: 'run',
      groupLabel: 'Забег',
      groupLabelEn: 'Run',
      label: 'Итоги',
      labelEn: 'Summary',
      imageRu: './assets/screens/panel-summary-ru-091.webp',
      imageEn: './assets/screens/panel-summary-en-091.webp',
      fallbackRu: './assets/screens/panel-bonuses-ru-091.webp',
      fallbackEn: './assets/screens/panel-bonuses-en-091.webp',
      alt: 'Подробная панель: Забег — Итоги',
      altEn: 'Detailed panel: Run — Summary',
      title: 'Подробная панель · Забег · Итоги',
      titleEn: 'Detailed panel · Run · Summary',
      text: 'Вкладка “Забег” → “Итоги”: финальное время, сравнение с личным рекордом, самые долгие зоны, история забегов и сохранённые результаты.',
      textEn: 'Run → Summary shows final time, personal-best comparison, longest zones, run history, and saved results.'
    }
  ]
};

let activeScreenGalleryKey = null;
let activeScreenGalleryIndex = 0;
let activeScreenGalleryLanguage = null;

function getActiveScreenTab() {
  return document.querySelector('.screen-tab.is-active');
}

function getScreenGalleryForTab(tab, language = currentLanguage) {
  const key = tab?.getAttribute('data-screen-key');
  const gallery = key ? SCREEN_GALLERIES[key]?.filter((item) => !item.ruOnly || language === 'ru') : null;
  return Array.isArray(gallery) && gallery.length > 0 ? { key, gallery } : null;
}

function getLocalizedGalleryField(item, field) {
  if (currentLanguage === 'en') {
    return item[`${field}En`] || translateText(item[field], 'en') || item[field];
  }
  return item[field];
}

function getLocalizedGalleryImage(item) {
  const image = currentLanguage === 'en'
    ? item.imageEn || item.imageRu || item.image
    : item.imageRu || item.imageEn || item.image;
  return withAssetVersion(image);
}

function getLocalizedGalleryFallbackImage(item) {
  const image = currentLanguage === 'en'
    ? item.fallbackEn || item.fallbackRu || item.fallbackImage
    : item.fallbackRu || item.fallbackEn || item.fallbackImage;
  return withAssetVersion(image);
}

function getGalleryGroups(gallery) {
  const groups = [];
  gallery.forEach((item, itemIndex) => {
    const key = item.groupKey || `screen-${itemIndex}`;
    if (!groups.some((group) => group.key === key)) {
      groups.push({
        key,
        label: item.groupLabel || item.label || item.title || `#${itemIndex + 1}`,
        labelEn: item.groupLabelEn || item.labelEn || item.titleEn,
        firstIndex: itemIndex
      });
    }
  });
  return groups;
}

function renderScreenGalleryTabs(gallery = null, index = 0) {
  const containers = [screenGalleryPrimaryTabs, screenGallerySecondaryTabs];

  if (!Array.isArray(gallery) || gallery.length <= 1) {
    containers.forEach((container) => {
      if (!container) return;
      container.hidden = true;
      container.innerHTML = '';
    });
    return;
  }

  const activeItem = gallery[index] || gallery[0];
  const activeGroupKey = activeItem.groupKey || `screen-${index}`;
  const groups = getGalleryGroups(gallery);

  if (screenGalleryPrimaryTabs) {
    screenGalleryPrimaryTabs.hidden = false;
    screenGalleryPrimaryTabs.innerHTML = groups.map((group) => {
      const label = currentLanguage === 'en' ? group.labelEn || translateText(group.label, 'en') : group.label;
      const selected = group.key === activeGroupKey;
      return `<button class="screen-gallery-tab screen-gallery-tab-primary${selected ? ' is-active' : ''}" type="button" role="tab" data-screen-gallery-index="${group.firstIndex}" aria-selected="${selected ? 'true' : 'false'}">${label}</button>`;
    }).join('');
  }

  const activeGroupItems = gallery
    .map((item, itemIndex) => ({ item, itemIndex }))
    .filter(({ item, itemIndex }) => (item.groupKey || `screen-${itemIndex}`) === activeGroupKey);

  if (screenGallerySecondaryTabs) {
    const showSecondary = activeGroupItems.length > 1;
    screenGallerySecondaryTabs.hidden = !showSecondary;
    screenGallerySecondaryTabs.innerHTML = showSecondary
      ? activeGroupItems.map(({ item, itemIndex }) => {
          const label = getLocalizedGalleryField(item, 'label');
          const selected = itemIndex === index;
          return `<button class="screen-gallery-tab screen-gallery-tab-secondary${selected ? ' is-active' : ''}" type="button" role="tab" data-screen-gallery-index="${itemIndex}" aria-selected="${selected ? 'true' : 'false'}">${label}</button>`;
        }).join('')
      : '';
  }
}

function setScreenGalleryControls(isVisible, index = 0, total = 0, gallery = null) {
  const shouldShow = Boolean(isVisible && total > 1);
  [screenGalleryPrevButton, screenGalleryNextButton].forEach((button) => {
    if (!button) return;
    button.hidden = !shouldShow;
    button.setAttribute('aria-hidden', shouldShow ? 'false' : 'true');
  });

  renderScreenGalleryTabs(shouldShow ? gallery : null, index);

  if (screenGalleryMeta) screenGalleryMeta.hidden = !shouldShow;
  if (screenGalleryLabel && shouldShow) {
    screenGalleryLabel.textContent = currentLanguage === 'ru'
      ? `Экран ${index + 1} из ${total}`
      : `Screen ${index + 1} of ${total}`;
  }
}
function renderScreenPreviewFromData(data, options = {}) {
  if (!data || !screenPreviewImage || !screenPreviewTitle || !screenPreviewText) return;

  const nextImage = data.image || getLocalizedGalleryImage(data);
  const nextAlt = getLocalizedGalleryField(data, 'alt');
  const nextTitle = getLocalizedGalleryField(data, 'title');
  const nextText = getLocalizedGalleryField(data, 'text');
  const nextVariant = data.variant || 'landscape';

  if (nextImage) {
    const fallbackImage = getLocalizedGalleryFallbackImage(data);
    screenPreviewImage.onerror = fallbackImage && fallbackImage !== nextImage
      ? () => {
          screenPreviewImage.onerror = null;
          screenPreviewImage.src = fallbackImage;
        }
      : null;
    screenPreviewImage.src = nextImage;
  }
  if (nextAlt) screenPreviewImage.alt = nextAlt;
  if (nextTitle) {
    screenPreviewTitle.textContent = nextTitle;
    if (screenWindowLabel) screenWindowLabel.textContent = nextTitle;
  }
  if (nextText) screenPreviewText.textContent = nextText;
  if (screenWindow) screenWindow.dataset.variant = nextVariant;

  setScreenGalleryControls(Boolean(options.galleryTotal), options.galleryIndex || 0, options.galleryTotal || 0, options.gallery || null);
}

function renderActiveScreenPreview() {
  const activeTab = getActiveScreenTab();
  if (!activeTab) return;

  const galleryContext = getScreenGalleryForTab(activeTab);
  if (galleryContext) {
    if (activeScreenGalleryKey === galleryContext.key && activeScreenGalleryLanguage && activeScreenGalleryLanguage !== currentLanguage) {
      const previousGallery = getScreenGalleryForTab(activeTab, activeScreenGalleryLanguage)?.gallery;
      const previousItem = previousGallery?.[activeScreenGalleryIndex];
      const sameIndex = galleryContext.gallery.indexOf(previousItem);
      const groupIndex = galleryContext.gallery.findIndex((item) => item.groupKey === previousItem?.groupKey);
      activeScreenGalleryIndex = sameIndex >= 0 ? sameIndex : Math.max(0, groupIndex);
    }
    activeScreenGalleryKey = galleryContext.key;
    activeScreenGalleryLanguage = currentLanguage;
    activeScreenGalleryIndex = Math.min(activeScreenGalleryIndex, galleryContext.gallery.length - 1);
    const activeSlide = galleryContext.gallery[activeScreenGalleryIndex];
    renderScreenPreviewFromData(activeSlide, {
      galleryIndex: activeScreenGalleryIndex,
      galleryTotal: galleryContext.gallery.length,
      gallery: galleryContext.gallery
    });
    return;
  }

  activeScreenGalleryKey = null;
  activeScreenGalleryLanguage = null;
  activeScreenGalleryIndex = 0;
  renderScreenPreviewFromData({
    image: getLocalizedScreenImage(activeTab),
    alt: activeTab.getAttribute('data-screen-alt'),
    title: activeTab.getAttribute('data-screen-title'),
    text: activeTab.getAttribute('data-screen-text'),
    variant: activeTab.getAttribute('data-screen-variant') || 'landscape'
  });
}

screenTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    screenTabs.forEach((item) => {
      item.classList.remove('is-active');
      item.setAttribute('aria-selected', 'false');
    });

    tab.classList.add('is-active');
    tab.setAttribute('aria-selected', 'true');
    activeScreenGalleryIndex = 0;
    renderActiveScreenPreview();
  });
});

function moveScreenGallery(direction) {
  const activeTab = getActiveScreenTab();
  const galleryContext = getScreenGalleryForTab(activeTab);
  if (!galleryContext) return;

  const total = galleryContext.gallery.length;
  activeScreenGalleryKey = galleryContext.key;
  activeScreenGalleryIndex = (activeScreenGalleryIndex + direction + total) % total;
  renderActiveScreenPreview();
}

screenGalleryPrevButton?.addEventListener('click', () => moveScreenGallery(-1));
screenGalleryNextButton?.addEventListener('click', () => moveScreenGallery(1));

function handleScreenGalleryTabClick(event) {
  const button = event.target.closest('[data-screen-gallery-index]');
  if (!button) return;

  const activeTab = getActiveScreenTab();
  const galleryContext = getScreenGalleryForTab(activeTab);
  if (!galleryContext) return;

  const nextIndex = Number(button.getAttribute('data-screen-gallery-index'));
  if (!Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex >= galleryContext.gallery.length) return;

  activeScreenGalleryKey = galleryContext.key;
  activeScreenGalleryIndex = nextIndex;
  renderActiveScreenPreview();
}

screenGalleryPrimaryTabs?.addEventListener('click', handleScreenGalleryTabClick);
screenGallerySecondaryTabs?.addEventListener('click', handleScreenGalleryTabClick);

const RELEASES_REPO = "UmbraMalik/poe2-act-companion-overlay";
const DOWNLOAD_STATS_URL = './stats/downloads.json';
const latestDownloadButtons = Array.from(document.querySelectorAll('[data-latest-download]'));
const installerDownloadsTotalEls = Array.from(document.querySelectorAll('[data-installer-downloads-total]'));
const latestReleaseVersionEls = Array.from(document.querySelectorAll('[data-latest-release-version]'));
const latestReleaseNotesEls = Array.from(document.querySelectorAll('[data-latest-release-notes]'));
const latestReleaseLinkEls = Array.from(document.querySelectorAll('[data-latest-release-link]'));

function isInstallerAsset(asset) {
  const name = String(asset?.name || '').toLowerCase();

  return (
    name.endsWith('.exe') &&
    !name.endsWith('.blockmap') &&
    (name.includes('setup') || name.includes('act-companion') || name.includes('act companion'))
  );
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString(currentLanguage === 'ru' ? 'ru-RU' : 'en-US');
}

function normalizeVersionTag(tagName) {
  if (!tagName) return '—';
  return String(tagName).replace(/^v/i, '');
}

function setTextAll(elements, value) {
  elements.forEach((element) => {
    element.textContent = value;
  });
}

function replaceLegacyBranding(text) {
  const legacyNoun = ['Co', 'dex'].join('');
  const legacySlug = ['poe2', 'campaign', legacyNoun.toLowerCase()].join('-');
  const legacyCompact = ['POE2', 'Campaign', legacyNoun].join('');

  return String(text || '')
    .replace(new RegExp(['POE2', 'Campaign', legacyNoun, 'Overlay'].join(' '), 'g'), 'POE2 Act Companion Overlay')
    .replace(new RegExp(['PoE2', 'Campaign', legacyNoun, 'Overlay'].join(' '), 'g'), 'POE2 Act Companion Overlay')
    .replace(new RegExp(['POE2', 'Campaign', legacyNoun].join(' '), 'g'), 'POE2 Act Companion')
    .replace(new RegExp(['PoE2', 'Campaign', legacyNoun].join(' '), 'g'), 'POE2 Act Companion')
    .replace(new RegExp(`${legacySlug}-releases`, 'g'), 'poe2-act-companion-overlay')
    .replace(new RegExp(legacySlug, 'g'), 'poe2-act-companion-overlay')
    .replace(new RegExp(legacyCompact, 'g'), 'POE2ActCompanion');
}

function normalizeReleaseLine(line) {
  return replaceLegacyBranding(line)
    .replace(/<[^>]*>/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/g, '')
    .replace(/^[-*]\s+/g, '')
    .replace(/^—\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractReleaseNoteLines(markdown, maxLines = 4) {
  const allLines = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\r/g, '')
    .split('\n');

  // Release notes can contain separate RU and EN parts. Show only the user's
  // selected language in the preview instead of mixing both descriptions.
  const headingLanguage = (line) => {
    const heading = line.trim();
    if (/^#{1,6}\s*(?:Что нового|Что изменено|Что изменилось|Изменения)\s*(?:[—–-]\s*RU)?\s*$/i.test(heading)) return 'ru';
    if (/^#{1,6}\s*(?:What(?:'s| is) Changed|Changes)\s*(?:[—–-]\s*EN)?\s*$/i.test(heading)) return 'en';
    return null;
  };
  const languageSections = allLines
    .map((line, index) => ({ index, language: headingLanguage(line) }))
    .filter(({ language }) => language !== null);
  const start = languageSections.find(({ language }) => language === currentLanguage);
  const following = start && languageSections.find(({ index }) => index > start.index);
  const selectedLines = start
    ? allLines.slice(start.index + 1, following?.index ?? allLines.length)
    : allLines;

  // Prefer changes themselves over Markdown section headings.
  const bullets = selectedLines.filter((line) => /^\s*(?:[-*]\s+|—\s+)/.test(line));
  const candidates = bullets.length ? bullets : selectedLines;
  const lines = candidates
    .map(normalizeReleaseLine)
    .filter(Boolean)
    .filter((line) => !/^(?:Что нового|Что изменено|Что изменилось|What's Changed|Changes)(?:\s*[—–-]\s*(?:RU|EN))?:?$/i.test(line));

  return lines.length ? lines.slice(0, maxLines) : [getUiMessage('releaseEmpty')];
}

function renderReleaseNotes(elements, notes) {
  const noteLines = Array.isArray(notes) ? notes : extractReleaseNoteLines(notes);

  elements.forEach((element) => {
    element.innerHTML = '';

    noteLines.forEach((note) => {
      const item = document.createElement('li');
      item.textContent = note;
      element.appendChild(item);
    });
  });
}

async function loadPublicDownloadStats() {
  const cacheBuster = `v=${Date.now()}`;
  const separator = DOWNLOAD_STATS_URL.includes('?') ? '&' : '?';
  const response = await fetch(`${DOWNLOAD_STATS_URL}${separator}${cacheBuster}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Download stats request failed: ${response.status}`);
  }

  return response.json();
}

function renderPublicDownloadStats(stats) {
  publicStatsCache = stats;
  const totalDownloads = Number(stats?.totalDownloads || 0);
  const latestVersion = normalizeVersionTag(stats?.latestVersion);

  setTextAll(installerDownloadsTotalEls, formatNumber(totalDownloads));

  if (latestVersion !== '—') {
    setTextAll(latestReleaseVersionEls, latestVersion);
  }
}

async function loadLatestReleaseDetails() {
  const latestUrl = `https://api.github.com/repos/${RELEASES_REPO}/releases/latest`;
  const latestResponse = await fetch(latestUrl, { headers: { Accept: 'application/vnd.github+json' } });

  if (!latestResponse.ok) {
    throw new Error(`GitHub latest release request failed: ${latestResponse.status}`);
  }

  return latestResponse.json();
}

function renderLatestReleaseDetails(latestRelease) {
  latestReleaseCache = latestRelease;
  releaseFallbackActive = false;
  const latestInstaller = (latestRelease.assets || []).find(isInstallerAsset);
  const versionLabel = normalizeVersionTag(latestRelease.tag_name || latestRelease.name);

  setTextAll(latestReleaseVersionEls, versionLabel);
  renderReleaseNotes(latestReleaseNotesEls, extractReleaseNoteLines(latestRelease.body || latestRelease.name));

  latestReleaseLinkEls.forEach((link) => {
    link.href = latestRelease.html_url || `https://github.com/${RELEASES_REPO}/releases/latest`;
  });

  latestDownloadButtons.forEach((button) => {
    if (latestInstaller) {
      button.href = latestInstaller.browser_download_url;
      button.textContent = getUiMessage('downloadVersion', versionLabel);
      button.setAttribute('aria-label', getUiMessage('downloadVersionAria', versionLabel));
    } else {
      button.href = `https://github.com/${RELEASES_REPO}/releases/latest`;
      button.textContent = versionLabel !== '—' ? getUiMessage('downloadVersion', versionLabel) : getUiMessage('downloadFallback');
      button.setAttribute('aria-label', getUiMessage('downloadManualAria'));
    }
  });
}

function renderReleaseFallback(stats) {
  releaseFallbackActive = true;
  const statsVersion = normalizeVersionTag(stats?.latestVersion);

  if (statsVersion !== '—') {
    setTextAll(latestReleaseVersionEls, statsVersion);
  } else {
    setTextAll(latestReleaseVersionEls, '—');
  }

  renderReleaseNotes(latestReleaseNotesEls, [
    getUiMessage('releaseFallbackOne')
  ]);

  latestReleaseLinkEls.forEach((link) => {
    link.href = `https://github.com/${RELEASES_REPO}/releases/latest`;
  });

  latestDownloadButtons.forEach((button) => {
    button.textContent = statsVersion !== '—' ? getUiMessage('downloadVersion', statsVersion) : getUiMessage('downloadFallback');
    button.href = `https://github.com/${RELEASES_REPO}/releases/latest`;
    button.setAttribute('aria-label', getUiMessage('downloadManualAria'));
  });
}

async function loadGithubReleaseStats() {
  if (
    latestDownloadButtons.length === 0 &&
    installerDownloadsTotalEls.length === 0 &&
    latestReleaseVersionEls.length === 0 &&
    latestReleaseNotesEls.length === 0
  ) {
    return;
  }

  let publicStats = null;

  try {
    publicStats = await loadPublicDownloadStats();
    renderPublicDownloadStats(publicStats);
  } catch (error) {
    console.warn('Не удалось загрузить накопительную статистику скачиваний', error);
    setTextAll(installerDownloadsTotalEls, '—');
  }

  try {
    const latestRelease = await loadLatestReleaseDetails();
    renderLatestReleaseDetails(latestRelease);
  } catch (error) {
    console.warn('Не удалось загрузить данные последнего релиза GitHub', error);
    renderReleaseFallback(publicStats);
  }
}

latestDownloadButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (window.ym) {
      window.ym(109210180, 'reachGoal', 'download_installer_click');
    }
  });
});

setupThemeToggle();
applyTheme(currentTheme);
setupLanguageToggle();
applyLanguage(currentLanguage);

loadGithubReleaseStats().catch((error) => {
  console.warn('Не удалось загрузить данные релиза и статистики', error);
  setTextAll(installerDownloadsTotalEls, '—');
  renderReleaseFallback(null);
});
