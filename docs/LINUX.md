# Linux и Hyprland

Проверено на Arch Linux с Hyprland 0.57, XWayland, Steam/Proton и системным Electron 43. Игра может работать через Proton, сам оверлей запускается в Linux. Для сборки понадобятся Node.js и npm.

```bash
npm ci
npm run build
./linux-launch.sh
```

По умолчанию используется Electron из зависимостей проекта. Для запуска с системным Electron можно указать `ELECTRON_BIN=/usr/bin/electron43 ./linux-launch.sh`. В сеансе Wayland приложение по умолчанию использует XWayland для прозрачности и позиционирования.

Приложение проверяет стандартный каталог Steam, Flatpak и дополнительные библиотеки из `libraryfolders.vdf`. Если автопоиск не сработал, выберите `logs/LatestClient.txt` или `logs/Client.txt` вручную в настройках.

Имя, класс и уровень определяются по последнему сообщению о повышении уровня. При запуске проверяются последние 4 МиБ журнала и, для LatestClient.txt, соседнего Client.txt. Сохранённый уровень имеет приоритет. После смены персонажа сведения могут относиться к предыдущему герою до следующего повышения. Уровень локации не используется как уровень героя.

## Hyprland 0.57 с конфигурацией Lua

Добавьте правило в пользовательскую конфигурацию. Оно закрепляет только основную панель. При `input.follow_mouse = 1` наведение не перехватывает WASD, а кнопки остаются доступны для кликов.

```lua
hl.window_rule({
  match = { class = "^poe2-act-companion-overlay$", title = "^POE2 Act Companion Overlay$" },
  float = true, pin = true, no_initial_focus = true, no_follow_mouse = true,
  no_blur = true, no_shadow = true, border_size = 0
})
```

В Omarchy вместо `hl.window_rule` можно использовать следующий вариант с горячей клавишей. Замените путь на свой и убедитесь, что сочетание свободно.

```lua
o.window({ class = "^poe2-act-companion-overlay$", title = "^POE2 Act Companion Overlay$" }, {
  float = true, pin = true, no_initial_focus = true, no_follow_mouse = true,
  no_blur = true, no_shadow = true, border_size = 0
})
o.bind("SUPER + F10", "PoE2 — показать или скрыть оверлей", "/path/to/poe2-act-companion-overlay/linux-launch.sh --toggle-overlay")
```

После правки проверьте `hyprctl reload` и `hyprctl configerrors`. Повторный запуск без флага показывает панель. Для ярлыка меню укажите абсолютный путь к `linux-launch.sh` в поле `Exec` файла .desktop. При использовании системного Electron укажите тот же `ELECTRON_BIN` в ярлыке и команде горячей клавиши.
