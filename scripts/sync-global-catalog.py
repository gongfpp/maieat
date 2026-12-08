"""Snapshot public worldwide song records and join the existing regional archives."""

from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import unicodedata
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
DX = "https://miruku.dxrating.net/api/v1/dxdata"
SALT = "https://raw.githubusercontent.com/realtvop/SaltMeta/main/meta.next.json"
CATALOG = ROOT / "public/catalog"
REGIONS = ("cn", "jp", "intl", "us")
TYPES = {"std": "STD", "sd": "STD", "standard": "STD", "dx": "DX", "utage": "UTAGE", "utage2p": "UTAGE 2P", "buddy": "UTAGE 2P", "utage-buddy": "UTAGE 2P"}
DIFFICULTIES = ("BASIC", "ADVANCED", "EXPERT", "MASTER", "RE:MASTER")
EDITORIAL = {
    "dsng_v7t5bwey4c": {"names": {"zh": "乐意效劳", "en": "Hai Yorokonde"}, "aliases": ["社畜歌", "樂意效勞"]},
    "dsng_65zzktm4h9": {"aliases": ["Bad Ass", "拔大蒜"]},
}


def fetch(url):
    request = Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0.0.0 Safari/537.36"})
    with urlopen(request, timeout=35) as response:
        raw = response.read()
    return json.loads(raw), sha256(raw).hexdigest()


def normalized(text):
    return "".join(character for character in unicodedata.normalize("NFKC", text or "").casefold() if character.isalnum())


def build_index(songs):
    """Index worldwide songs by internal number, title and artist.

    The regional snapshots use the same internal music number as the arcade
    data but often spell the artist differently.  Number + title is therefore
    the strongest join; title + artist is the fallback for console/utage
    records that do not expose an internal number.
    """
    index = {"number_title": defaultdict(set), "number": defaultdict(set),
             "title_artist": defaultdict(set), "title": defaultdict(set)}
    for song in songs:
        title = normalized(song["title"])
        artist = normalized(song.get("artist"))
        index["title_artist"][(title, artist)].add(song["id"])
        index["title"][title].add(song["id"])
        for sheet in song["sheets"]:
            number = sheet.get("internalId")
            if isinstance(number, int):
                index["number_title"][(number % 10000, title)].add(song["id"])
                index["number"][number % 10000].add(song["id"])
    return index


def match_song(index, title, artist, number=None):
    title = normalized(title)
    artist = normalized(artist)
    candidates = []
    if number is not None:
        candidates.append(index["number_title"].get((number % 10000, title)))
        candidates.append(index["number"].get(number % 10000))
    candidates.append(index["title_artist"].get((title, artist)))
    candidates.append(index["title"].get(title))
    for candidate in candidates:
        if candidate and len(candidate) == 1:
            return next(iter(candidate))
    return None


def record(song, names, aliases):
    data = {"id": song["id"], "title": song["title"], "artist": song.get("artist"), "names": names,
            "aliases": list(filter(None, aliases)), "history": [], "regions": {}}
    if song.get("jacket"):
        data["jacket"] = song["jacket"]
    return data


def chart(chart_type, difficulty, level, version, status="active", constant=None):
    return [TYPES.get(chart_type, chart_type.upper()), difficulty, level, version, status, constant]


def add_charts(song, region, charts, source):
    if charts:
        song["regions"][region] = {"charts": charts, "source": source}


def dx_charts(song, region=None):
    result = []
    for sheet in song["sheets"]:
        if region and region not in sheet["serverIds"]:
            continue
        override = sheet.get("serverOverrides", {}).get(region, {})
        result.append(chart(sheet["type"], sheet["difficulty"].upper(), override.get("level", sheet.get("level")),
                            override.get("version") or sheet.get("version") or song.get("version"), "active" if region else "archived",
                            sheet.get("internalLevelValue")))
    return result


def salt_charts(song, region):
    charts = []
    for entry in song["charts"]:
        detail = entry["regions"].get(region)
        if detail is not None:
            difficulty = entry["difficulty"]
            label = DIFFICULTIES[difficulty] if isinstance(difficulty, int) and 0 <= difficulty < len(DIFFICULTIES) else str(difficulty)
            charts.append(chart(entry["type"], label, detail.get("level"), detail.get("version"),
                                "active", detail.get("internalLevel")))
    return charts


def main():
    with ThreadPoolExecutor() as pool:
        (dx, dx_sha), (salt, salt_sha) = pool.map(fetch, (DX, SALT))
    if dx["schemaVersion"] != 1 or len(dx["songs"]) < 1700 or len(salt["musics"]) < 1400:
        raise ValueError("Unexpected upstream catalog contents")

    aliases = defaultdict(list)
    for alias in dx["aliases"]:
        aliases[alias["song_id"]].append(alias["name"])
    songs = {}
    index = build_index(dx["songs"])
    for original in dx["songs"]:
        song_id = original["id"]
        reviewed = EDITORIAL.get(song_id, {})
        song = record(original, dict(reviewed.get("names", {})), [*aliases[song_id], original.get("reading"), *reviewed.get("aliases", [])])
        songs[song_id] = song
        song["history"] = dx_charts(original)
        for region in REGIONS:
            add_charts(song, region, dx_charts(original, "usa" if region == "us" else region), "dx")

    for original in salt["musics"]:
        matches = match_song(index, original["title"], original.get("artist"), original["id"])
        if matches:
            song = songs[matches]
            for region in ("intl", "us"):
                charts = salt_charts(original, region)
                if bool(charts) != bool(song["regions"].get(region)):
                    song["regions"].setdefault(region, {"charts": [], "source": "dx"})["conflict"] = True
                elif charts:
                    add_charts(song, region, charts, "salt")
        else:
            base_id = f"salt-{original['id']}"
            song_id = base_id
            suffix = 2
            while song_id in songs:
                song_id = f"{base_id}-{suffix}"
                suffix += 1
            song = record({**original, "id": song_id}, {}, [])
            songs[song_id] = song
            for region in REGIONS:
                add_charts(song, region, salt_charts(original, region), "salt")
        song["aliases"].extend(original.get("aliases", []))

    # The region-specific primary catalogs take precedence over worldwide aggregates.
    for song in songs.values():
        song["regions"].pop("cn", None)
        song["regions"].pop("jp", None)
    snapshots = {}
    for region in ("cn", "jp"):
        data = json.loads((CATALOG / f"{region}.json").read_text(encoding="utf-8"))
        snapshots[region] = {"version": data["dataVersion"], "date": data["sources"]["catalog"]["fetchedAt"][:10]}
        for original in data["songs"]:
            number = int(original["id"]) if region == "cn" else None
            matched = match_song(index, original["title"], original.get("artist"), number)
            key = matched or (f"cn-{original['id']}" if region == "cn" else original["id"])
            if key not in songs:
                songs[key] = record({**original, "id": key}, {}, [])
            song = songs[key]
            song["aliases"].extend(original.get("aliases", []))
            song["names"].setdefault("zh" if region == "cn" else "ja", original["title"])
            if original.get("jacket") and not song.get("jacket"):
                song["jacket"] = original["jacket"]
            charts = [chart(c["type"], c["difficulty"], c["level"], c["version"], c["status"], c.get("constant"))
                      for c in original["charts"]]
            add_charts(song, region, charts, region)
            removals = {(c["removal"]["date"], c["removal"]["source"]) for c in original["charts"]
                        if c.get("removal") and c["removal"].get("date") and c["removal"].get("source")}
            if removals:
                song["regions"][region]["removals"] = sorted(removals)

    # A SaltMeta record that only contributed Japanese/Chinese charts becomes
    # empty after those authoritative snapshots take over; drop the husk.
    songs = {key: song for key, song in songs.items() if song["regions"] or song["history"]}
    for song in songs.values():
        seen = set()
        cleaned = []
        for alias in sorted(song["aliases"]):
            key = alias.casefold()
            if (alias.strip() and key not in {"cn", "jp", "intl", "us"} and alias != song["title"]
                    and key not in seen):
                seen.add(key)
                cleaned.append(alias)
        song["aliases"] = cleaned
    result = {"checkedOn": datetime.now(timezone.utc).date().isoformat(),
              "sources": {"dx": {"url": DX, "updatedAt": dx.get("updatedAt"), "sha256": dx_sha},
                          "salt": {"url": SALT, "sha256": salt_sha}, **snapshots},
              "songs": sorted(songs.values(), key=lambda song: song["id"])}
    (CATALOG / "global.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(len(songs), "songs", Counter(region for song in songs.values() for region in song["regions"]))


if __name__ == "__main__":
    main()
