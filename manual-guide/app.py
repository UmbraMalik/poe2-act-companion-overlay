"""Локальный путеводитель по кампании PoE 2. Запуск: py manual-guide/app.py."""

import argparse
from dataclasses import dataclass, field
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
from threading import Lock
from urllib.parse import parse_qs, urlencode, urlsplit
import webbrowser


FOLDER = Path(__file__).resolve().parent
DATA = FOLDER.parent / "src" / "data"
PROGRESS_FILE = FOLDER / "progress.json"
PROFILE = "release-1.0"

# Side entrances shown on the original atlas or in the zone's guide.
MAP_BRANCHES = {
    "a1_clearfell": "a1_mud_burrow",
    "a2_ardura_caravan": "a2_trial_of_the_sekhemas",
    "a2_mastodon_badlands": "a2_lightless_passage",
    "a3_chimera_wetlands": "a3_temple_of_chaos",
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def normalized(text):
    return " ".join(text.casefold().replace("ё", "е").split())


def supports_release(entry):
    profiles = entry.get("campaignProfiles")
    return not profiles or PROFILE in profiles


@dataclass
class Campaign:
    zones: dict
    bonuses: list
    league_rewards: dict = field(default_factory=dict)
    league_profile: str = ""

    @classmethod
    def load(cls, data_folder):
        guide = read_json(data_folder / "guide.json")
        zones = {
            entry["id"]: {**entry, **entry.get("campaignOverrides", {}).get(PROFILE, {})}
            for entry in guide["zones"]
            if type(entry["act"]) is int and entry["act"] > 0 and supports_release(entry)
        }
        if not zones:
            raise ValueError("В guide.json нет локаций кампании.")
        bonuses = read_json(data_folder / "campaign-bonuses.json")["bonuses"]
        league_path = data_folder / "league-mechanic-rewards.json"
        league_data = read_json(league_path)["campaigns"] if league_path.exists() else []
        tables = {table["profile"]: table["rewards"] for table in league_data}
        league_profile = PROFILE if PROFILE in tables else "legacy-0.5"
        league_rewards = {reward["zoneId"]: reward for reward in tables.get(league_profile, [])}
        return cls(zones, bonuses, league_rewards, league_profile)

    @property
    def acts(self):
        return sorted({zone["act"] for zone in self.zones.values()})

    def zone(self, zone_id):
        return self.zones.get(zone_id) or next(iter(self.zones.values()))

    def next_zone(self, zone):
        name = normalized(zone.get("next_zone_ru") or "")
        if not name:
            return None
        matches = [
            candidate
            for candidate in self.zones.values()
            if candidate["id"] != zone["id"]
            and normalized(candidate["zone_ru"]) == name
        ]
        if len(matches) == 1:
            return matches[0]
        same_act = [candidate for candidate in matches if candidate["act"] == zone["act"]]
        return same_act[0] if len(same_act) == 1 else None

    def zone_bonuses(self, zone):
        explicit_ids = set(zone.get("campaign_bonus_ids", [])) | set(zone.get("campaignBonusIds", []))
        return [
            bonus
            for bonus in self.bonuses
            if supports_release(bonus) and not bonus.get("releaseActs56Preview")
            and (
                bonus["id"] in explicit_ids
                or bonus["act"] == zone["act"] and (
                    bonus.get("zoneId") == zone["id"]
                    or (not bonus.get("zoneId") and bonus.get("zone_ru") == zone["zone_ru"])
                )
            )
        ]


@dataclass
class Progress:
    zone_id: str = ""
    level: int | None = None
    checklist: dict = field(default_factory=dict)

    @classmethod
    def load(cls, path):
        if not path.exists():
            return cls()
        data = read_json(path)
        return cls(data["zone_id"], data["level"], data["checklist"])

    def save(self, path):
        temporary = path.with_suffix(".tmp")
        data = {"zone_id": self.zone_id, "level": self.level, "checklist": self.checklist}
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(path)


def bullets(items):
    if not items:
        return ""
    return "<ul>" + "".join(f"<li>{escape(text)}</li>" for text in items) + "</ul>"


def section(title, tone, items):
    if not items:
        return ""
    return f'<section data-tone="{tone}"><h2>{escape(title)}</h2>{bullets(items)}</section>'


# Field order follows the guide's route and reward sections.
ROUTE_NOTES = (
    ("overlay_speedrun", "Спидран", "speedrun"),
    ("time_saves", "Скип времени", "speedrun"),
    ("important", "Важно", "important"),
    ("navigation", "Как пройти", "navigation"),
    ("priority", "Приоритет", "tasks"),
    ("route", "Маршрут", "navigation"),
    ("checkpoint", "Контрольная точка", "navigation"),
    ("route_notes", "Заметки о маршруте", "navigation"),
    ("town_plan", "Что сделать в городе", "navigation"),
    ("town", "Город", "navigation"),
    ("vendor", "Торговцы", "reward"),
    ("after", "После прохождения", "navigation"),
)
AREA_NOTES = (
    ("rewards", "Награды", "reward"),
    ("skip", "Что пропустить", "skip"),
    ("boss_tips", "Советы по боссу", "boss"),
    ("danger", "Опасность", "important"),
    ("xp_notes", "Набор опыта", "xp"),
    ("xp_strategy", "Стратегия набора опыта", "xp"),
    ("crafting_tips", "Изготовление предметов", "craft"),
    ("craft_plan", "План ремесла", "craft"),
    ("opportunistic", "По пути", "reward"),
    ("loot", "Добыча", "reward"),
    ("notes", "Заметки", "neutral"),
)


def note_lines(value):
    if isinstance(value, str):
        return [value.strip()] if value.strip() else []
    if isinstance(value, list):
        return [line.strip() for line in value if isinstance(line, str) and line.strip()]
    return []


def render_zone_notes(zone):
    detail_value = zone.get("details")
    details = detail_value if isinstance(detail_value, dict) else {}
    checklist_text = {normalized(task["text"]) for task in zone.get("checklist", [])}

    def render_group(specs):
        cards = []
        for field, title, tone in specs:
            seen = checklist_text.copy() if field == "route" else set()
            lines = []
            for line in note_lines(zone.get(field)) + note_lines(details.get(field)):
                key = normalized(line)
                if key not in seen:
                    seen.add(key)
                    lines.append(line)
            cards.append(section(title, tone, lines))
        return "".join(cards)

    known_fields = {field for field, _, _ in ROUTE_NOTES + AREA_NOTES}
    extras = note_lines(detail_value)
    for field, value in details.items():
        if field not in known_fields:
            extras.extend(note_lines(value))
    return (
        render_group(ROUTE_NOTES),
        render_group(AREA_NOTES) + section("Дополнительные детали", "neutral", list(dict.fromkeys(extras))),
    )


def render_zone_bonuses(bonuses):
    if not bonuses:
        return ""
    cards = []
    for bonus in bonuses:
        source = f'<p class="bonus-source">Источник — {escape(bonus["source"])}</p>' if bonus.get("source") else ""
        details = note_lines(bonus.get("details"))
        choices = [choice["ru"] for choice in bonus.get("choices", [])]
        if choices:
            details = [*details, "Варианты — " + "; ".join(choices)]
        if bonus.get("needsVerification"):
            details.append("В справочнике автора этот бонус требует проверки.")
        cards.append(f'<h3>{escape(bonus["title"])}</h3>{source}{bullets(details)}')
    return f'<section data-tone="bonus"><h2>Постоянные бонусы</h2>{"".join(cards)}</section>'


def zone_options(campaign, current_zone, query):
    acts = {}
    for zone in campaign.zones.values():
        label = zone["zone_ru"]
        if zone.get("zone_en"):
            label += f" · {zone['zone_en']}"
        if query and not all(word in normalized(label) for word in query.split()):
            continue
        selected = " selected" if zone["id"] == current_zone["id"] else ""
        option = f'<option value="{escape(zone["id"])}"{selected}>{escape(label)}</option>'
        acts.setdefault(zone["act"], []).append(option)
    return "".join(
        f'<optgroup label="Акт {act}">{"".join(options)}</optgroup>'
        for act, options in sorted(acts.items())
    )


def render_checklist(zone, marked, token):
    if not zone.get("checklist"):
        return ""
    inputs = []
    for task in zone["checklist"]:
        checked = " checked" if task["id"] in marked else ""
        required = '<small class="task-required">Обязательно</small>' if task.get("required") else ""
        inputs.append(
            f'<label class="task"><input type="checkbox" name="task" '
            f'value="{escape(task["id"])}"{checked}> <span>{escape(task["text"])}{required}</span></label>'
        )
    return f"""
        <section data-tone="tasks">
          <h2>Задачи</h2>
          <form method="post" action="/">
            {token}
            <input type="hidden" name="checklist_zone" value="{escape(zone["id"])}">
            {"".join(inputs)}
            <button name="action" value="checklist">Сохранить отметки</button>
          </form>
        </section>"""


def page(campaign, progress, token, search="", error="", viewed_act=""):
    zone = campaign.zone(progress.zone_id)
    next_zone = campaign.next_zone(zone)
    hidden_token = f'<input type="hidden" name="token" value="{escape(token)}">'
    choices = zone_options(campaign, zone, normalized(search))
    if not choices:
        choices = '<option value="">Локации не найдены</option>'
    recommended = zone.get("recommended_level_label") or zone.get("recommended_level")
    recommended_label = f"<p>Рекомендуемый уровень<br><strong>{escape(str(recommended))}</strong></p>" if recommended else ""
    next_name = zone.get("next_zone_ru")
    next_hint = f"<p>Дальше<br><strong>{escape(next_name)}</strong></p>" if next_name else ""
    next_button = ""
    if next_zone:
        next_button = f'<button name="next_zone" value="{escape(next_zone["id"])}">Следующая локация →</button>'

    checklist = render_checklist(zone, progress.checklist.get(zone["id"], []), hidden_token)
    bonuses = render_zone_bonuses(campaign.zone_bonuses(zone))
    error_message = f'<p class="error" role="alert">{escape(error)}</p>' if error else ""
    next_form = f'<form method="post" action="/">{hidden_token}{next_button}</form>' if next_button else ""
    route, tips = render_zone_notes(zone)
    xp_tag = '<p class="zone-xp-tag">Подходит для набора опыта</p>' if zone.get("is_good_xp_zone") else ""
    league = ""
    if reward := campaign.league_rewards.get(zone["id"]):
        title = "Награда лиги" if campaign.league_profile == PROFILE else "Награда лиги · данные версии 0.5"
        lines = [reward["ru"]]
        if names := reward.get("rawZoneNames"):
            lines.append("Для локации: " + ", ".join(names))
        league = section(title, "reward", lines)

    acts = campaign.acts
    act = next((number for number in acts if str(number) == viewed_act), zone["act"])
    clear_search = f'<a href="/?act={act}">Сбросить поиск</a>' if search else ""
    tabs = act_links(acts, act, lambda number: "/?" + urlencode({"act": number, "q": search}))
    sidebar = (
        '<aside class="guide-map" aria-labelledby="guide-map-title">'
        '<h2 id="guide-map-title">Карта кампании</h2>'
        + tabs
        + act_route(campaign, progress, token, act)
        + '</aside>'
    )

    return f"""<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Гид по кампании PoE 2</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
<main>
  <header class="guide-heading">
    <h1>Гид по кампании PoE 2</h1>
    <div class="map-actions">
      <a class="map-link" href="/act-{act}">Открыть карту акта {act}</a>
      <a class="map-link" href="/bonuses?act={act}">Карта бонусов</a>
    </div>
  </header>
  <section class="controls" aria-label="Выбор локации">
    {error_message}
    <div class="control-forms">
      <form method="get" class="fields" role="search">
        <input type="hidden" name="act" value="{act}">
        <label>Поиск по названию <input type="search" name="q" value="{escape(search)}" maxlength="100"></label>
        <button>Найти</button>
        {clear_search}
      </form>
      <form method="post" action="/" class="fields">
        {hidden_token}
        <label>Локация <select name="zone">{choices}</select></label>
        <button name="action" value="select">Открыть зону</button>
      </form>
    </div>
  </section>
  <div class="guide-layout">
    <article data-act="{zone["act"]}">
      <header class="zone">
        <div>
          <p class="act">Акт {zone["act"]}</p>
          <h2>{escape(zone["zone_ru"])}</h2>
        </div>
        <div class="facts">{xp_tag}{recommended_label}{next_hint}{next_form}</div>
      </header>
      <div class="zone-details">
        <div class="detail-column">{checklist}{route}</div>
        <div class="detail-column">{bonuses}{tips}{league}</div>
      </div>
    </article>
    {sidebar}
  </div>
</main>
</body>
</html>"""


def map_path(campaign, entries, act):
    route = []
    visited = set()
    zone = entries[0]
    while zone and zone["act"] == act and zone["id"] not in visited:
        route.append((zone, ""))
        visited.add(zone["id"])
        next_zone = campaign.next_zone(zone)
        # The guide returns to Kingsmarch before Macoru sends the player to the next island.
        if zone["id"] == "a4_singing_caverns" and next_zone and next_zone["id"] == "a4_kingsmarch":
            island = campaign.zones.get("a4_isle_of_screams")
            if island and island["act"] == act and island["id"] not in visited:
                route.append((next_zone, "возврат в порт"))
                next_zone = island
        zone = next_zone
    return route, zone if zone and zone["act"] != act else None


def act_route(campaign, progress, token, act, show_bonuses=False):
    entries = [entry for entry in campaign.zones.values() if entry["act"] == act]
    route, next_act = map_path(campaign, entries, act)
    current_id = campaign.zone(progress.zone_id)["id"]
    main_ids = {entry["id"] for entry, _ in route}
    branches = {}

    for source_id, branch_id in MAP_BRANCHES.items():
        branch = campaign.zones.get(branch_id)
        if source_id in main_ids and branch and branch["act"] == act and branch_id not in main_ids:
            branches[source_id] = branch

    def node(entry, note=""):
        current_state = ' aria-current="location"' if entry["id"] == current_id and not note else ""
        label = entry["zone_ru"]
        if note:
            label += f" · {note}"
        count = len(campaign.zone_bonuses(entry)) if show_bonuses and entry["act"] == act else 0
        bonus_class = " has-bonus" if count else ""
        badge = f'<span class="map-bonus-count" title="Постоянных бонусов: {count}">{count}</span>' if count else ""
        return (
            f'<button class="map-node{bonus_class}" name="next_zone" value="{escape(entry["id"])}"{current_state}>'
            f'{escape(label)}{badge}</button>'
        )

    rows = []
    for index in range(0, len(route), 5):
        steps = route[index:index + 5]
        stops = []
        for offset, (entry, note) in enumerate(steps):
            branch = branches.get(entry["id"])
            detour = ""
            if branch:
                exit_zone = campaign.next_zone(branch)
                continues_forward = offset + 1 < len(steps) and exit_zone == steps[offset + 1][0]
                connection = " connects-forward" if continues_forward else ""
                exit_hint = ""
                if exit_zone:
                    direction = "Возврат" if exit_zone["id"] == entry["id"] else "Дальше"
                    exit_hint = f'<span>{direction} — {escape(exit_zone["zone_ru"])}</span>'
                detour = (
                    f'<div class="map-detour{connection}"><span>Дополнительная зона</span>'
                    f'{node(branch)}{exit_hint}</div>'
                )
            stops.append(f'<li class="map-stop"><div class="map-step">{node(entry, note)}</div>{detour}</li>')
        rows.append(f'<ol class="map-row" start="{index + 1}">{"".join(stops)}</ol>')

    shown = main_ids | {entry["id"] for entry in branches.values()}
    other = "".join(node(entry) for entry in entries if entry["id"] not in shown)
    if other:
        other = f'<div class="map-other"><h3>Другие локации акта</h3>{other}</div>'
    onward = ""
    if next_act:
        onward = f'<div class="map-onward"><span>Акт {next_act["act"]}</span>{node(next_act)}</div>'
    elif next_hint := route[-1][0].get("next_zone_ru"):
        onward = f'<p class="map-onward">{escape(next_hint)}</p>'
    return f"""<form class="map-board" method="post" action="/" aria-label="Маршрут акта {act}">
  <input type="hidden" name="token" value="{escape(token)}">
  {"".join(rows)}
  {other}
  {onward}
</form>"""


def act_links(acts, current_act, href):
    links = []
    for number in acts:
        selected = ' aria-current="page"' if number == current_act else ""
        links.append(f'<a class="map-link" href="{escape(href(number))}"{selected}>Акт {number}</a>')
    return f'<nav class="map-acts" aria-label="Карты актов">{"".join(links)}</nav>'


def bonus_map_legend(campaign, token, act):
    groups = []
    for zone in campaign.zones.values():
        if zone["act"] != act:
            continue
        rewards = campaign.zone_bonuses(zone)
        if not rewards:
            continue
        groups.append(
            '<section class="bonus-map-group">'
            f'<h3><button name="next_zone" value="{escape(zone["id"])}">{escape(zone["zone_ru"])}</button></h3>'
            f'{bullets([reward["title"] for reward in rewards])}</section>'
        )
    content = "".join(groups) or "<p>В этом акте пока нет бонусов, привязанных к локациям.</p>"
    return f"""<aside class="bonus-map-legend" aria-labelledby="bonus-map-title">
  <h2 id="bonus-map-title">Постоянные бонусы</h2>
  <form method="post" action="/">
    <input name="token" type="hidden" value="{escape(token)}">
    {content}
  </form>
</aside>"""


def act_map(campaign, progress, token, act, show_bonuses=False):
    if show_bonuses:
        title = f"Карта бонусов · Акт {act}"
        toggle = f'<a class="map-link" href="/act-{act}">Обычная карта</a>'
        tabs = act_links(campaign.acts, act, lambda number: f"/bonuses?act={number}")
        legend = bonus_map_legend(campaign, token, act)
        layout = "bonus-map-layout"
        page_class = "route-map bonus-map"
    else:
        title = f"Карта акта {act}"
        toggle = f'<a class="map-link" href="/bonuses?act={act}">Карта бонусов</a>'
        tabs = act_links(campaign.acts, act, lambda number: f"/act-{number}")
        legend = ""
        layout = ""
        page_class = "route-map"
    return f"""<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} · Гид по кампании PoE 2</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
<main class="{page_class}">
  <header class="map-heading">
    <h1>{title}</h1>
    <div class="map-actions">
      {toggle}
      <a class="map-link" href="/">К текущей локации</a>
    </div>
  </header>
  {tabs}
  <div class="{layout}">
    {act_route(campaign, progress, token, act, show_bonuses)}
    {legend}
  </div>
</main>
</body>
</html>"""


class GuideServer(ThreadingHTTPServer):
    def __init__(self, address, campaign, progress_file):
        super().__init__(address, GuideHandler)
        self.campaign = campaign
        self.progress_file = progress_file
        self.token = secrets.token_urlsafe()
        self.progress_lock = Lock()
        self.host = f"127.0.0.1:{self.server_port}"


class GuideHandler(BaseHTTPRequestHandler):
    def send_content(self, status, media_type, content):
        body = content.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", f"{media_type}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)

    def render(self, *, search="", error="", status=200, map_act=None, viewed_act="", show_bonuses=False):
        try:
            progress = Progress.load(self.server.progress_file)
        except (OSError, ValueError, KeyError):
            self.send_content(500, "text/plain", "Не удалось прочитать progress.json.")
            return
        if show_bonuses:
            fallback = self.server.campaign.zone(progress.zone_id)["act"]
            act = next((act for act in self.server.campaign.acts if str(act) == viewed_act), fallback)
            content = act_map(self.server.campaign, progress, self.server.token, act, show_bonuses=True)
        elif map_act is not None:
            content = act_map(self.server.campaign, progress, self.server.token, map_act)
        else:
            content = page(self.server.campaign, progress, self.server.token, search, error, viewed_act)
        self.send_content(status, "text/html", content)

    def known_host(self):
        if self.headers.get("Host") == self.server.host:
            return True
        self.send_error(403)
        return False

    def do_GET(self):
        if not self.known_host():
            return
        url = urlsplit(self.path)
        if url.path == "/style.css":
            self.send_content(200, "text/css", (FOLDER / "style.css").read_text(encoding="utf-8"))
        elif url.path.startswith("/act-"):
            act = next((act for act in self.server.campaign.acts if url.path == f"/act-{act}"), None)
            if act is None:
                self.send_error(404)
            else:
                self.render(map_act=act)
        elif url.path == "/bonuses":
            query = parse_qs(url.query)
            self.render(viewed_act=query.get("act", [""])[0], show_bonuses=True)
        elif url.path == "/":
            query = parse_qs(url.query)
            search = query.get("q", [""])[0][:100]
            self.render(search=search, viewed_act=query.get("act", [""])[0])
        else:
            self.send_error(404)

    def do_POST(self):
        if not self.known_host():
            return
        if self.path != "/":
            self.send_error(404)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 65536:
                raise ValueError()
            fields = parse_qs(self.rfile.read(size).decode("utf-8"), keep_blank_values=True)
        except ValueError:
            self.send_error(400)
            return

        def value(name):
            return fields.get(name, [""])[0]

        if value("token") != self.server.token:
            self.send_error(403, "Reload the guide and try again")
            return

        try:
            with self.server.progress_lock:
                progress = Progress.load(self.server.progress_file)
                self.update_progress(progress, value, fields.get("task", []))
                progress.save(self.server.progress_file)
        except ValueError as error:
            self.render(error=str(error), status=400)
            return
        except (OSError, KeyError):
            self.send_content(500, "text/plain", "Не удалось сохранить progress.json.")
            return

        self.send_response(303)
        self.send_header("Location", "/")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def update_progress(self, progress, value, tasks):
        zones = self.server.campaign.zones
        action = value("action")
        zone_id = value("next_zone") or value("zone")
        if value("next_zone") or action == "select":
            if zone_id not in zones:
                raise ValueError("Выберите локацию из списка.")
            progress.zone_id = zone_id
        elif action == "checklist":
            checklist_zone = value("checklist_zone")
            if checklist_zone not in zones:
                raise ValueError("Локация недоступна. Обновите страницу.")
            checklist = zones[checklist_zone].get("checklist", [])
            progress.checklist[checklist_zone] = [
                item["id"] for item in checklist if item["id"] in tasks
            ]
        else:
            raise ValueError("Выберите действие.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765, help="Порт локального сервера")
    parser.add_argument("--no-browser", action="store_true", help="Показать адрес в терминале")
    args = parser.parse_args()
    try:
        campaign = Campaign.load(DATA)
        with GuideServer(("127.0.0.1", args.port), campaign, PROGRESS_FILE) as server:
            url = f"http://{server.host}/"
            print(f"Гид открыт по адресу {url} · Остановка: Ctrl+C", flush=True)
            if not args.no_browser:
                webbrowser.open(url)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"Не удалось запустить гид. {error}\n")


if __name__ == "__main__":
    main()
