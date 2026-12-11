"""Подготовить данные годового обзора из книги и каталога фотографий."""
YEAR = 2026
SOURCE_XLSX = "ПоДДержите мое пиво.xlsx"
PHOTOS_DIR = "photos"
OUT_DIR = "data"

from collections import Counter, defaultdict
from datetime import date, datetime, time
from itertools import groupby
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = ["Дата игры", "Время игры", "Организация", "Место проведения",
           "Тема игры", "Участники игры", "Итоговое место"]
PHOTO = re.compile(r"(\d{2})-(\d{2})(?:\(([1-9]\d*)\))?(?:-([1-9]\d*))?\.(jpg|jpeg|png|webp)", re.I)


def clean(value):
    result = " ".join(str(value).split())
    if not result:
        raise ValueError("пустая ячейка")
    return result


def parse_date(value):
    if isinstance(value, datetime):
        value = value.date()
    if not isinstance(value, date):
        value = str(value).strip()
        pattern = "%d.%m.%Y" if "." in value else "%Y-%m-%d"
        value = datetime.strptime(value, pattern).date()
    if value.year != YEAR:
        raise ValueError(f"ожидался год {YEAR}")
    return value.isoformat()


def parse_time(value):
    if isinstance(value, time):
        return value
    value = str(value).strip()
    return datetime.strptime(value, "%H:%M:%S" if value.count(":") == 2 else "%H:%M").time()


def parse_place(value):
    number = float(value)
    if not number.is_integer() or number < 1:
        raise ValueError("нужно положительное целое место")
    return int(number)


def read_games(source):
    names = {}
    games = []

    def parse_players(value):
        players = []
        for part in re.split("[,;]", clean(value)):
            if part.strip():
                name = clean(part)
                players.append(names.setdefault(name.casefold(), name))
        if not players:
            raise ValueError("пустой состав")
        return list(dict.fromkeys(players))

    parsers = [parse_date, parse_time, clean, clean, clean, parse_players, parse_place]
    fields = ["date", "time", "organization", "venue", "theme", "players", "place"]
    with pd.ExcelFile(source, engine="openpyxl") as book:
        for sheet in book.sheet_names:
            frame = pd.read_excel(book, sheet_name=sheet, dtype=object, keep_default_na=False)
            if Counter(frame.columns) != Counter(COLUMNS):
                raise ValueError(f"Лист «{sheet}»: ожидались {COLUMNS}. Найдены {list(frame.columns)}")
            for row, values in enumerate(frame[COLUMNS].itertuples(index=False, name=None), 2):
                if all(not str(value).strip() for value in values):
                    continue
                game = {}
                for field, column, parse, value in zip(fields, COLUMNS, parsers, values):
                    try:
                        game[field] = parse(value)
                    except (ValueError, TypeError) as error:
                        raise ValueError(f"Лист «{sheet}», строка {row}, «{column}»: {value!r} ({error})") from error
                games.append(game)
    # Стабильная сортировка сохраняет порядок строк при равном времени.
    return sorted(games, key=lambda g: (g["date"], g["time"]))


def attach_photos(games, folder):
    index = defaultdict(list)
    for path in sorted(folder.iterdir()) if folder.is_dir() else []:
        match = PHOTO.fullmatch(path.name)
        if not path.is_file() or not match:
            continue
        day, month, game, shot, _ = match.groups()
        try:
            stamp = date(YEAR, int(month), int(day)).isoformat()
        except ValueError:
            print(f"WARN: некорректная дата фото {path.name}", file=sys.stderr)
            continue
        index[stamp, int(game or 1)].append((int(shot or 0), path.name))
    for stamp, day_games in groupby(games, key=lambda g: g["date"]):
        for number, game in enumerate(day_games, 1):
            game["id"] = f"{stamp}-{number}"
            game["time"] = game["time"].strftime("%H:%M")
            game["photos"] = [f"{PHOTOS_DIR}/{name}" for _, name in sorted(index.pop((stamp, number), []))]
            if not game["photos"]:
                print(f"WARN: нет фото для игры {stamp} ({number})", file=sys.stderr)
    for files in index.values():
        for _, name in files:
            print(f"WARN: нет игры для фото {name}", file=sys.stderr)


def average(group):
    return round(sum(g["place"] for g in group) / len(group), 2) if group else None


def aggregate(games):
    months, rosters, orgs = defaultdict(list), defaultdict(list), defaultdict(list)
    venues, places = Counter(), Counter()
    for game in games:
        months[int(game["date"][5:7])].append(game)
        for name in game["players"]:
            rosters[name].append(game)
        orgs[game["organization"]].append(game)
        venues[game["venue"]] += 1
        places[game["place"]] += 1

    players = []
    for name, group in rosters.items():
        counts = Counter(g["organization"] for g in group)
        leaders = sorted(org for org, count in counts.items() if count == max(counts.values()))
        players.append(dict(name=name, games=len(group), avgPlace=average(group),
                            bestPlace=min(g["place"] for g in group), topOrganization=" / ".join(leaders)))
    players.sort(key=lambda p: (-p["games"], p["name"].casefold()))
    by_month = []
    for month in range(1, 13):
        group = months[month]
        by_month.append(dict(month=month, games=len(group), avgPlace=average(group),
                             bestPlace=min((g["place"] for g in group), default=None),
                             players=len({p for g in group for p in g["players"]})))
    stats = dict(year=YEAR, totalGames=len(games), totalPlayers=len(players), byMonth=by_month,
                 byPlace=dict(sorted(places.items())),
                 byOrganization=[dict(name=n, games=len(orgs[n]), avgPlace=average(orgs[n]))
                                 for n in sorted(orgs, key=lambda n: (-len(orgs[n]), n))],
                 byVenue=[dict(name=n, games=venues[n]) for n in sorted(venues, key=lambda n: (-venues[n], n))])
    return players, stats


def main():
    games = read_games(ROOT / SOURCE_XLSX)
    attach_photos(games, ROOT / PHOTOS_DIR)
    players, stats = aggregate(games)
    folder = ROOT / OUT_DIR
    folder.mkdir(exist_ok=True, parents=True)
    for name, data in [("games", games), ("players", players), ("stats", stats)]:
        with NamedTemporaryFile("w", dir=folder, encoding="utf-8", delete=False) as out:
            json.dump(data, out, ensure_ascii=False, indent=2, allow_nan=False)
            out.write("\n")
        Path(out.name).replace(folder / f"{name}.json")
    print(f"{YEAR}: игр {len(games)}, игроков {len(players)}, фото {sum(len(g['photos']) for g in games)}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(f"Ошибка подготовки данных: {error}")
