"""Fetch, validate and compare MaiPick's two public catalog snapshots."""

import argparse
from bisect import bisect_right
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
import gzip
import hashlib
import html
import json
import math
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from time import monotonic
import unicodedata
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "catalog"
CUSTOM_ALIASES_PATH = ROOT / "data" / "custom-aliases.json"
REGIONAL_TZ = timezone(timedelta(hours=8))
ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u2060\ufeff\x00-\x1f\x7f]")
JUNK_ALIASES = {"", "-", "null", "none", "undefined", "nan"}
SOURCES = {
    "lxns": "https://maimai.lxns.net/api/v0/maimai/song/list?notes=true",
    "lxnsAliases": "https://maimai.lxns.net/api/v0/maimai/alias/list",
    "yuzuchanAliases": "https://www.yuzuchan.moe/api/maimaidx/maimaidxalias",
    "dxrating": "https://miruku.dxrating.net/api/v1/dxdata",
    "dxratingTags": "https://miruku.dxrating.net/api/v1/tags",
    "sega": "https://maimai.sega.jp/data/maimai_songs.json",
}
TAG_ORDER = (8, 10, 17, 1, 6, 3, 7, 18, 4, 19, 20, 24, 9, 23, 11, 13, 14, 15, 16, 21, 22)
TAG_RANK = {tid: idx for idx, tid in enumerate(TAG_ORDER)}
TAG_DIFF_MAP = {"basic": 0, "advanced": 1, "expert": 2, "master": 3, "remaster": 4}
TAG_TYPE_MAP = {"std": "standard", "dx": "dx"}
CN_HISTORY_VERSIONS = (25500, 25000, 24000, 23000, 22000, 21000, 20000)
for cn_version in CN_HISTORY_VERSIONS:
    SOURCES[f"lxns-{cn_version}"] = f'{SOURCES["lxns"]}&version={cn_version}'
DIFFICULTIES = ("BASIC", "ADVANCED", "EXPERT", "MASTER", "Re:MASTER")
SEGA_SUFFIXES = ("bas", "adv", "exp", "mas", "remas")
DX_TYPES = {"std": "standard", "dx": "dx", "utage": "utage", "utage2p": "utage2p"}
JP_GENRES = {
    "POPS＆アニメ": "流行与动漫",
    "niconico＆ボーカロイド": "niconico 与 Vocaloid",
    "東方Project": "东方 Project",
    "ゲーム＆バラエティ": "游戏与综艺",
    "maimai": "maimai",
    "オンゲキ＆CHUNITHM": "音击与中二节奏",
    "宴会場": "宴会场",
}


def fetch(source, retries=2):
    url = SOURCES[source]
    last_error = None
    for _ in range(retries + 1):
        try:
            request = Request(url, headers={
                "User-Agent": "MaiPick catalog sync",
                "Accept-Encoding": "gzip",
            })
            deadline = monotonic() + 60
            with urlopen(request, timeout=25) as response:
                body = bytearray()
                while chunk := response.read(64 * 1024):
                    if monotonic() > deadline:
                        raise TimeoutError(f"Catalog download timed out: {url}")
                    body.extend(chunk)
                modified = response.headers.get("Last-Modified")
                if response.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
            return json.loads(body), {
                "url": url,
                "fetchedAt": datetime.now(timezone.utc).isoformat(),
                "updatedAt": modified,
                "sha256": hashlib.sha256(body).hexdigest(),
            }
        except Exception as exc:
            last_error = exc
    raise last_error


def optional_text(value):
    return value.strip() if isinstance(value, str) and value.strip() not in ("", "-") else None


def clean_alias(value):
    if not isinstance(value, str):
        return None
    text = ZERO_WIDTH_RE.sub("", html.unescape(value))
    text = " ".join(text.split()).strip()
    if not text or len(text) > 80 or text.lower() in JUNK_ALIASES:
        return None
    return text


def normalized_song_ids(raw_id):
    try:
        sid = int(str(raw_id).strip())
    except (TypeError, ValueError):
        return ()
    ids = [str(sid)]
    if 10000 <= sid < 100000:
        ids.append(str(sid % 10000))
    return tuple(ids)


def ingest_alias_payload(payload, by_id, by_title):
    rows = 0
    raw_count = 0

    def add_entry(song_id, title, aliases):
        cleaned = [c for a in (aliases or ()) if (c := clean_alias(a))]
        if not cleaned:
            return 0
        for sid in normalized_song_ids(song_id):
            by_id[sid].update(cleaned)
        if key := party_identity(title or ""):
            by_title[key].update(cleaned)
        return len(cleaned)

    if isinstance(payload, dict) and isinstance(payload.get("aliases"), list):
        for row in payload["aliases"]:
            rows += 1
            raw_count += add_entry(row.get("song_id"), None, row.get("aliases"))
    elif isinstance(payload, dict) and isinstance(payload.get("content"), list):
        for row in payload["content"]:
            rows += 1
            raw_count += add_entry(row.get("SongID"), row.get("Name"), row.get("Alias"))
    elif isinstance(payload, list):
        for row in payload:
            if not isinstance(row, dict):
                continue
            rows += 1
            if "Alias" in row:
                raw_count += add_entry(row.get("SongID"), row.get("Name"), row.get("Alias"))
            elif "aliases" in row:
                raw_count += add_entry(row.get("song_id"), row.get("title"), row.get("aliases"))
    elif isinstance(payload, dict) and ("byTitle" in payload or "byId" in payload):
        for title, alias_list in payload.get("byTitle", {}).items():
            rows += 1
            raw_count += add_entry(None, title, alias_list)
        for sid, alias_list in payload.get("byId", {}).items():
            rows += 1
            raw_count += add_entry(sid, None, alias_list)
    return rows, raw_count


def collect_aliases(include_lxns=False, extra_alias_files=()):
    by_id = defaultdict(set)
    by_title = defaultdict(set)
    stats = {}
    sources_to_fetch = (("lxnsAliases",) if include_lxns else ()) + ("yuzuchanAliases",)
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = {name: pool.submit(fetch, name) for name in sources_to_fetch}
        for name, fut in futures.items():
            try:
                data, meta = fut.result()
                rows, raw_count = ingest_alias_payload(data, by_id, by_title)
                stats[name] = {"status": "ok", "url": meta["url"], "rows": rows, "rawAliases": raw_count}
            except Exception as exc:
                stats[name] = {"status": "error", "error": str(exc)}
    for file_path in extra_alias_files:
        p = Path(file_path)
        data = json.loads(p.read_text(encoding="utf-8"))
        rows, raw_count = ingest_alias_payload(data, by_id, by_title)
        stats[p.name] = {"status": "ok", "rows": rows, "rawAliases": raw_count}
    if CUSTOM_ALIASES_PATH.exists():
        data = json.loads(CUSTOM_ALIASES_PATH.read_text(encoding="utf-8"))
        rows, raw_count = ingest_alias_payload(data, by_id, by_title)
        stats["customAliases"] = {"status": "ok", "rows": rows, "rawAliases": raw_count}
    return by_id, by_title, stats


def merge_all_aliases(cn_songs, jp_songs, by_id, by_title):
    for song in (*cn_songs, *jp_songs):
        key = party_identity(song["title"])
        cleaned_existing = [c for a in song.get("aliases", []) if (c := clean_alias(a))]
        song["aliases"] = cleaned_existing
        if key:
            by_title[key].update(cleaned_existing)
        for sid in normalized_song_ids(song["id"]):
            by_id[sid].update(cleaned_existing)
    for song in (*cn_songs, *jp_songs):
        combined = set(song.get("aliases", []))
        for sid in normalized_song_ids(song["id"]):
            combined.update(by_id.get(sid, ()))
        if key := party_identity(song["title"]):
            combined.update(by_title.get(key, ()))
        combined.discard(song["title"])
        song["aliases"] = sorted(combined)


def positive(value):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
        raise ValueError(f"Invalid numeric source value: {value!r}")
    return value or None


def make_chart(type_, index, difficulty, level, constant, version, charter, notes, released,
               status, source_id=None, source_version=None, removal=None):
    return {
        "type": type_, "difficultyIndex": index, "difficulty": difficulty,
        "level": optional_text(level), "constant": positive(constant), "version": optional_text(version),
        "charter": optional_text(charter), "notes": notes, "releaseDate": optional_text(released),
        "status": status, "sourceId": source_id, "sourceVersion": source_version, "removal": removal,
    }


def normalize_cn(data, aliases, today):
    versions = {entry["version"]: entry["title"] for entry in data["versions"]}
    version_ids = sorted(versions)
    genres = {entry["genre"]: entry["title"].replace("宴会場", "宴会场") for entry in data["genres"]}
    names = {entry["song_id"]: entry["aliases"] for entry in aliases["aliases"]}

    def version_group(code):
        position = bisect_right(version_ids, code) - 1
        if position < 0:
            return None
        group = version_ids[position]
        return versions[group] if group // 1000 == code // 1000 else None

    result = []
    for song in data["songs"]:
        charts = []
        for type_, sheets in song["difficulties"].items():
            if type_ not in ("standard", "dx", "utage"):
                raise ValueError(f"Unknown LXNS chart type: {type_}")
            for sheet in sheets:
                party = type_ == "utage"
                index = None if party else sheet["difficulty"]
                if index is not None and not 0 <= index < len(DIFFICULTIES):
                    raise ValueError(f"Unknown LXNS difficulty {index}: {song['id']}")
                difficulty = sheet["kanji"] if party else DIFFICULTIES[index]
                chart_type = "utage2p" if party and sheet["is_buddy"] else type_
                released = optional_text(sheet.get("release_date"))
                status = "disabled" if song.get("disabled") else "active"
                if status == "active" and released and date.fromisoformat(released) > today:
                    status = "upcoming"
                charts.append(make_chart(
                    chart_type, index, difficulty, sheet["level"], sheet["level_value"],
                    version_group(sheet["version"]), sheet["note_designer"], sheet.get("notes"),
                    released, status, source_version=sheet["version"],
                ))
        result.append({
            "id": str(song["id"]), "title": song["title"], "artist": optional_text(song["artist"]),
            "genre": genres.get(song["genre"], optional_text(song["genre"])),
            "bpm": positive(song["bpm"]), "version": version_group(song["version"]),
            "sourceVersion": song["version"],
            "releaseDate": optional_text(song.get("release_date")),
            "jacket": f'https://assets2.lxns.net/maimai/jacket/{song["id"]}.png',
            "aliases": sorted({alias for alias in names.get(song["id"], []) if optional_text(alias)}),
            "charts": charts,
        })
    return result, list(versions.values())


def merge_cn_history(current, history, aliases, today):
    by_id = {song["id"]: song for song in current}
    known = {chart_key("cn", song, chart) for song in current for chart in song["charts"]}
    added = 0
    for version, snapshot in history:
        songs, _ = normalize_cn(snapshot, aliases, today)
        for historic in songs:
            missing = []
            for chart in historic["charts"]:
                key = chart_key("cn", historic, chart)
                if key in known or chart["status"] == "upcoming":
                    continue
                known.add(key)
                chart["sourceHistoryVersion"] = version
                if chart["status"] == "disabled":
                    chart["status"] = "removed"
                    chart["removal"] = {"date": None, "source": SOURCES[f"lxns-{version}"]}
                else:
                    chart["status"] = "archived"
                missing.append(chart)
            if not missing:
                continue
            if historic["id"] in by_id:
                by_id[historic["id"]]["charts"].extend(missing)
            else:
                historic["charts"] = missing
                current.append(historic)
                by_id[historic["id"]] = historic
            added += len(missing)
    return added


def normalize_jp(data, official, today):
    if data["schemaVersion"] != 1:
        raise ValueError("Unsupported DXRating schema version")
    difficulties = {entry["difficulty"]: entry["name"] for entry in data["difficulties"]}
    aliases = defaultdict(set)
    for entry in data["aliases"]:
        if optional_text(entry["name"]):
            aliases[entry["song_id"]].add(entry["name"])
    removals = {}
    official_identities = {(canonical(song["title"]), canonical(song["artist"])) for song in official}
    for notice in json.loads((ROOT / "data/jp-removals.json").read_text(encoding="utf-8")):
        if date.fromisoformat(notice["date"]) > today:
            continue
        for song_id, title in notice["songs"].items():
            removals[song_id] = (title, {"date": notice["date"], "source": notice["source"]})

    result = []
    for song in data["songs"]:
        removal = removals.pop(song["id"], None)
        if removal and removal[0] != song["title"]:
            raise ValueError(f"Historical identity changed: {song['id']}")
        # A live official listing takes precedence if a song is later restored.
        if (canonical(song["title"]), canonical(song["artist"])) in official_identities:
            removal = None
        charts = []
        for sheet in song["sheets"]:
            if not removal and "jp" not in sheet["serverIds"]:
                continue
            chart_type = DX_TYPES[sheet["type"]]
            difficulty = difficulties[sheet["difficulty"]]
            index = DIFFICULTIES.index(difficulty) if difficulty in DIFFICULTIES else None
            override = sheet.get("serverOverrides", {}).get("jp", {})
            charts.append(make_chart(
                chart_type, index, difficulty,
                None if removal else override.get("level", sheet["level"]),
                None if removal else override.get("levelValue", sheet["internalLevelValue"]),
                override.get("version", sheet["version"]), sheet.get("noteDesigner"),
                sheet.get("noteCounts"), sheet.get("releaseDate"), "removed" if removal else "active",
                source_id=sheet["id"], removal=removal[1] if removal else None,
            ))
        if not charts:
            continue
        result.append({
            "id": song["id"], "title": song["title"], "artist": optional_text(song["artist"]),
            "genre": JP_GENRES.get(song["category"], optional_text(song["category"])),
            "bpm": positive(song.get("bpm")), "version": optional_text(song.get("version")),
            "releaseDate": min((chart["releaseDate"] for chart in charts if chart["releaseDate"]), default=None),
            "jacket": f'https://shama.dxrating.net/images/cover/v3/{song["id"]}.jpg',
            "aliases": sorted(aliases[song["id"]]), "charts": charts,
        })
    if removals:
        raise ValueError(f"Missing confirmed historical songs: {', '.join(sorted(removals))}")
    return result, [entry["version"] for entry in data["versions"]]


def chart_key(region, song, chart):
    difficulty = chart["difficultyIndex"]
    return region, song["id"], chart["type"], chart["difficulty"] if difficulty is None else difficulty


def snapshot_index(snapshot):
    return {
        chart_key(snapshot["region"], song, chart): chart
        for song in snapshot["songs"] for chart in song["charts"]
    }


def validate(snapshot):
    songs = snapshot["songs"]
    if not songs or len({song["id"] for song in songs}) != len(songs):
        raise ValueError(f'{snapshot["region"]}: empty catalog or duplicate song ID')
    chart_count = 0
    for song in songs:
        if not song["id"] or not isinstance(song["title"], str) or not song["title"]:
            raise ValueError(f"Invalid song: {song['id']!r}")
        for chart in song["charts"]:
            chart_count += 1
            if chart["status"] == "removed" and not chart["removal"]:
                raise ValueError(f"Unverified removal: {song['id']}")
            level = chart["level"]
            if (chart["status"] != "removed" or level is not None) and not re.fullmatch(
                r"(?:[1-9]|1[0-5])\+?\??", level or "",
            ):
                raise ValueError(f"Invalid level {level!r}: {song['id']}")
            constant = chart["constant"]
            if constant is not None and not 1 <= constant < 16:
                raise ValueError(f"Invalid constant {constant!r}: {song['id']}")
    if len(snapshot_index(snapshot)) != chart_count:
        raise ValueError(f'{snapshot["region"]}: duplicate chart identity')


def canonical(text):
    return " ".join(unicodedata.normalize("NFKC", text or "").lower().split())


def party_identity(title):
    normalized = canonical(title)
    return re.sub(r"^(?:\[[^\]]+\]|【[^】]+】)\s*", "", normalized)


def official_charts(song):
    for prefix, type_ in (("lev", "standard"), ("dx_lev", "dx")):
        for index, suffix in enumerate(SEGA_SUFFIXES):
            if level := song.get(f"{prefix}_{suffix}"):
                yield type_, index, DIFFICULTIES[index], level
    if level := song.get("lev_utage"):
        yield "utage2p" if song.get("buddy") else "utage", None, song["kanji"], level


def comparison_key(song, type_, index, difficulty):
    title = party_identity(song["title"]) if index is None else canonical(song["title"])
    return title, canonical(song["artist"]), type_, index if index is not None else difficulty.strip("【】[]")


def merge_official_jp(official, songs, previous):
    """Publish current official-only charts while keeping IDs stable when DXRating catches up."""
    seen = defaultdict(list)
    for song in songs:
        for chart in song["charts"]:
            if chart["status"] == "active":
                seen[comparison_key(song, chart["type"], chart["difficultyIndex"], chart["difficulty"])].append(song)
    previous_ids = {
        song["segaIdentity"]: song["id"] for song in (previous or {}).get("songs", []) if song.get("segaIdentity")
    }
    used_ids = {song["id"] for song in songs}
    added = 0
    for official_song in official:
        charts = list(official_charts(official_song))
        if not charts:
            continue
        matches = []
        missing = []
        for type_, index, difficulty, level in charts:
            key = comparison_key(official_song, type_, index, difficulty)
            candidates = seen[key]
            if candidates:
                matches.extend(candidates)
            else:
                missing.append((key, type_, index, difficulty, level))
        matching_songs = {song["id"]: song for song in matches}
        if len(matching_songs) > 1:
            continue
        image = official_song.get("image_url", "")
        if not re.fullmatch(r"[0-9a-f]{16}\.png", image):
            continue
        party = charts[0][1] is None
        identity = image[:-4]
        if party:
            party_key = comparison_key(official_song, *charts[0][:3])
            identity += "-" + hashlib.sha256(json.dumps(party_key).encode("ascii")).hexdigest()[:10]
        prior_id = previous_ids.get(identity)
        source_version = str(official_song.get("version", ""))
        version = "MAGiCAL" if re.fullmatch(r"270[0-9]{2}", source_version) else None
        release = official_song.get("release", "")
        try:
            released = datetime.strptime("20" + release, "%Y%m%d").date().isoformat() if re.fullmatch(r"[0-9]{6}", release) else None
        except ValueError:
            released = None
        if matching_songs:
            song = next(iter(matching_songs.values()))
            if prior_id and prior_id != song["id"] and prior_id not in used_ids and not song.get("segaIdentity"):
                used_ids.remove(song["id"])
                song.update(id=prior_id, segaIdentity=identity)
                used_ids.add(prior_id)
        elif missing:
            song_id = prior_id or f"sega-{identity}"
            if song_id in used_ids:
                raise ValueError(f"Official artwork identity collision: {song_id}")
            used_ids.add(song_id)
            category = optional_text(official_song.get("catcode"))
            song = {
                "id": song_id, "segaIdentity": identity, "title": official_song["title"],
                "artist": optional_text(official_song["artist"]), "genre": JP_GENRES.get(category, category),
                "bpm": None, "version": version, "releaseDate": released,
                "jacket": f"https://maimaidx.jp/maimai-mobile/img/Music/{image}",
                "aliases": [], "charts": [],
            }
            songs.append(song)
        else:
            continue
        for key, type_, index, difficulty, level in missing:
            chart = make_chart(
                type_, index, f"【{difficulty}】" if index is None else difficulty,
                level, None, version, None, None, released, "active",
                source_version=official_song.get("version"),
            )
            chart["dataSource"] = "sega"
            song["charts"].append(chart)
            seen[key].append(song)
            added += 1
    return added


def sega_comparison(official, songs):
    sega_counts = Counter()
    library_counts = Counter()
    for song in official:
        for type_, index, difficulty, level in official_charts(song):
            sega_counts[(*comparison_key(song, type_, index, difficulty), level)] += 1
    for song in songs:
        for chart in song["charts"]:
            if chart["status"] != "active":
                continue
            identity = comparison_key(song, chart["type"], chart["difficultyIndex"], chart["difficulty"])
            library_counts[(*identity, chart["level"])] += 1
    only_official = sega_counts - library_counts
    only_dxrating = library_counts - sega_counts
    return {
        "officialRows": len(official),
        "officialCharts": sum(sega_counts.values()),
        "matchingChartRows": sum((sega_counts & library_counts).values()),
        "unmatchedOfficialRows": sum(only_official.values()),
        "unmatchedDxRatingRows": sum(only_dxrating.values()),
        "officialExamples": [list(row) for row in list(only_official)[:8]],
        "dxRatingExamples": [list(row) for row in list(only_dxrating)[:8]],
    }


def summarize(snapshot, previous):
    current = snapshot_index(snapshot)
    before = snapshot_index(previous) if previous else {}
    shared = current.keys() & before.keys()
    charts = list(current.values())
    return {
        "songs": len(snapshot["songs"]),
        "songsWithoutCharts": sum(not song["charts"] for song in snapshot["songs"]),
        "charts": len(charts),
        "statuses": dict(Counter(chart["status"] for chart in charts)),
        "types": dict(Counter(chart["type"] for chart in charts)),
        "missingFields": {
            key: sum(chart[key] is None for chart in charts)
            for key in ("level", "constant", "version", "charter", "notes", "releaseDate")
        },
        "added": len(current.keys() - before.keys()),
        "missingFromNewSnapshot": len(before.keys() - current.keys()),
        "levelChanged": sum(before[key]["level"] != current[key]["level"] for key in shared),
        "constantChanged": sum(before[key]["constant"] != current[key]["constant"] for key in shared),
        "statusChanged": sum(before[key]["status"] != current[key]["status"] for key in shared),
        "versionChanged": sum(before[key]["version"] != current[key]["version"] for key in shared),
    }


def write_snapshot(path, snapshot):
    songs = snapshot["songs"]
    metadata = {key: value for key, value in snapshot.items() if key != "songs"}
    header = json.dumps(metadata, ensure_ascii=False, indent=2).removesuffix("\n}")
    rows = ",\n".join("    " + json.dumps(song, ensure_ascii=False, separators=(",", ":")) for song in songs)
    with TemporaryDirectory(dir=path.parent) as folder:
        staged = Path(folder) / path.name
        staged.write_text(f'{header},\n  "songs": [\n{rows}\n  ]\n}}\n', encoding="utf-8", newline="\n")
        staged.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Replace the local snapshots after validation")
    parser.add_argument("--aliases-only", action="store_true", help="Refresh and enrich aliases on existing cn.json/jp.json without re-fetching charts")
    parser.add_argument("--extra-alias-file", action="append", default=[], help="Additional local alias JSON file(s) to merge")
    parser.add_argument("--cn-version", type=int, default=None, help="Explicit LXNS CN version code, e.g. 26000 for 舞萌DX 2027")
    args = parser.parse_args()

    if args.aliases_only:
        cn_path = OUTPUT / "cn.json"
        jp_path = OUTPUT / "jp.json"
        cn_snap = json.loads(cn_path.read_text(encoding="utf-8"))
        jp_snap = json.loads(jp_path.read_text(encoding="utf-8"))
        by_id, by_title, alias_stats = collect_aliases(include_lxns=True, extra_alias_files=args.extra_alias_file)
        merge_all_aliases(cn_snap["songs"], jp_snap["songs"], by_id, by_title)
        validate(cn_snap)
        validate(jp_snap)
        print(json.dumps({"aliasSources": alias_stats}, ensure_ascii=False, indent=2))
        if args.write:
            write_snapshot(cn_path, cn_snap)
            write_snapshot(jp_path, jp_snap)
        return

    if args.cn_version is not None:
        SOURCES["lxns"] = f'{SOURCES["lxns"]}&version={args.cn_version}'
    # The two LXNS endpoints share a host. Request them sequentially.
    with ThreadPoolExecutor(max_workers=4) as pool:
        jp = pool.submit(fetch, "dxrating")
        tags_fut = pool.submit(fetch, "dxratingTags")
        official = pool.submit(fetch, "sega")
        cn, cn_source = fetch("lxns")
        aliases, alias_source = fetch("lxnsAliases")
        current_cn_version = cn["versions"][-1]["version"]
        cn_history = []
        history_sources = {}
        for version in CN_HISTORY_VERSIONS:
            if version >= current_cn_version:
                continue
            historical_catalog, source = fetch(f"lxns-{version}")
            cn_history.append((version, historical_catalog))
            history_sources[str(version)] = source
        dxrating, dx_source = jp.result()
        dx_tags, tags_source = tags_fut.result()
        sega, sega_source = official.result()
    tags_source["attribution"] = "Data from DXRating (dxrating.net)"
    tag_index = defaultdict(set)
    for row in dx_tags.get("tagSongs", []):
        tid = row.get("tag_id")
        if tid in TAG_RANK:
            key = (canonical(row.get("song_id")), TAG_TYPE_MAP.get(row.get("sheet_type")), TAG_DIFF_MAP.get(row.get("sheet_difficulty")))
            tag_index[key].add(tid)
    def attach_tags(songs_list):
        for s in songs_list:
            nt = canonical(s["title"])
            for ch in s["charts"]:
                ids = tag_index.get((nt, ch["type"], ch["difficultyIndex"]))
                if ids:
                    ch["tags"] = sorted(ids, key=lambda x: TAG_RANK[x])
    regional_now = datetime.now(REGIONAL_TZ)
    dx_source["updatedAt"] = dxrating["updatedAt"]
    cn_today = (regional_now - timedelta(hours=7)).date()
    cn_songs, cn_versions = normalize_cn(cn, aliases, cn_today)
    historical_additions = merge_cn_history(cn_songs, cn_history, aliases, cn_today)
    jp_songs, jp_versions = normalize_jp(dxrating, sega, (regional_now + timedelta(hours=1)).date())
    before_jp = OUTPUT / "jp.json"
    previous_jp = json.loads(before_jp.read_text(encoding="utf-8")) if before_jp.exists() else None
    upstream_comparison = sega_comparison(sega, jp_songs)
    official_additions = merge_official_jp(sega, jp_songs, previous_jp)
    attach_tags(cn_songs)
    attach_tags(jp_songs)
    by_id, by_title, alias_stats = collect_aliases(include_lxns=False, extra_alias_files=args.extra_alias_file)
    merge_all_aliases(cn_songs, jp_songs, by_id, by_title)
    snapshots = {
        "cn": {
            "sources": {"catalog": cn_source, "aliases": alias_source, "history": history_sources, "tags": tags_source},
            "dataVersion": cn["versions"][-1]["title"], "versions": cn_versions, "songs": cn_songs,
        },
        "jp": {
            "sources": {"catalog": dx_source, "verification": sega_source, "tags": tags_source},
            "dataVersion": jp_versions[-1], "versions": jp_versions, "songs": jp_songs,
        },
    }
    report = {}
    for region, snapshot in snapshots.items():
        snapshot.update(schemaVersion=1, region=region)
        snapshot["songs"].sort(key=lambda song: song["id"])
        validate(snapshot)
        path = OUTPUT / f"{region}.json"
        previous = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
        report[region] = summarize(snapshot, previous)
    report["aliasSources"] = alias_stats
    report["segaUpstreamVerification"] = upstream_comparison
    report["cnHistoricalChartAdditions"] = historical_additions
    report["officialChartAdditions"] = official_additions
    report["segaVerification"] = sega_comparison(sega, jp_songs)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if args.write:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for region, snapshot in snapshots.items():
            write_snapshot(OUTPUT / f"{region}.json", snapshot)


if __name__ == "__main__":
    main()
