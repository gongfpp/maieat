export const checkedOn = "2026-12-02";
export const regions = ["Mainland China", "Japan", "International", "United States"];

const china = ["LXNS current China song list", "https://maimai.lxns.net/api/v0/maimai/song/list"];
const japan = ["SEGA Japan current song list", "https://maimai.sega.jp/data/maimai_songs.json"];
const salt = ["SaltMeta regional chart data", "https://github.com/realtvop/SaltMeta/blob/main/meta.next.json"];
const usa = ["US cabinet exclusions for 1.60D", "https://jojobii.moe/maimai-usa-removed-songs/"];
const chinaHistory = ["maieat China catalog and archived charts", "/catalog/cn.json"];
const chinaRemovals = ["Mainland China removal history (community)", "https://moegirl.icu/zh-tw/User:Xijianfei001/中國大陸（舞萌DX）版刪除曲目"];
const chinaUpdates = ["Mainland China version timeline (community)", "https://moegirl.icu/zh-hans/User:T.E.Zimmern/Maimai系列/更新历史"];
const japanPrism = ["SEGA Japan PRiSM removal notice", "https://info-maimai.sega.jp/5802/"];
const removalHistory = ["Regional removal history (community)", "https://maimai.fandom.com/zh/wiki/%E5%88%AA%E9%99%A4%E6%9B%B2%E4%B8%80%E8%A6%BD"];
const segaInternational = ["SEGA International song list", "https://maimai.sega.com/song/maimai/"];

const playable = (charts, ...sources) => ({ status: "playable", charts, sources });
const removed = (date, note, ...sources) => ({ status: "removed", date, note, sources });
const unavailable = (note, ...sources) => ({ status: "unavailable", note, sources });
const uncertain = (note, ...sources) => ({ status: "uncertain", note, sources });
const report = (id) => ["Player report", `https://www.reddit.com/r/maimai/comments/${id}/`];
const dxrating = (id, type) => ["DXRating chart listing", `https://dxrating.net/songs/${id}/${type}/master`];

export const songs = [
  {
    slug: "internet-yamero", title: "INTERNET YAMERO", artist: "Aiobahn feat. KOTOKO",
    aliases: ["Internet Yamero"],
    answer: "You can play the DX chart in Japan, mainland China and the International catalog. US cabinet sources disagree, so check your local cabinet’s online song list before a trip.",
    report: report("1xtgv7y"),
    availability: [playable("DX", china), playable("DX", japan), playable("DX", salt),
      uncertain("The 1.60D US list and SaltMeta exclude it. DXRating lists it as available in the USA. A current US cabinet confirmation is missing.", usa, salt, dxrating("dsng_jxr5d242w7", "dx"))],
  },
  {
    slug: "ghost-rule", title: "Ghost Rule", original: "ゴーストルール", artist: "DECO*27",
    aliases: ["Ghost Rule", "幽灵法则", "幽靈法則"],
    answer: "Both Standard and DX charts are listed in Japan, mainland China and the International catalog. US sources disagree about the song’s availability.",
    report: report("1wdadc0"),
    availability: [playable("STD and DX", china), playable("STD and DX", japan), playable("STD and DX", salt),
      uncertain("The 1.60D US list and SaltMeta exclude it. DXRating lists US charts. A current US cabinet confirmation is missing.", usa, salt, dxrating("dsng_98byghp36b", "std"))],
  },
  {
    slug: "connect", title: "Connect", original: "コネクト", artist: "ClariS",
    aliases: ["Konekuto", "Madoka Magica"],
    answer: "The Madoka Magica opening is absent from the current catalogs checked here. The recorded removal dates are January 27, 2022 for International, March 24 for Japan and June 23 for mainland China.",
    report: report("1xwq3my"),
    availability: [removed("2022-06-23", "The China archive records both charts as removed with the DX 2022 update. The date comes from the community version timeline.", chinaRemovals, chinaUpdates, chinaHistory),
      removed("2022-03-24", "Both STD and DX were removed with UNiVERSE PLUS.", ["Japanese chart and removal record", "https://gamerch.com/maimai/534525"], japan),
      removed("2022-01-27", "Both charts were removed with International UNiVERSE. The date is from the community archive.", removalHistory, salt),
      unavailable("No current US chart listing found. A US-specific removal date is undocumented.", salt, dxrating("dsng_3tmyy4taxd", "dx"))],
  },
  {
    slug: "umapyoi-densetsu", title: "Umapyoi Densetsu", original: "うまぴょい伝説", artist: "Special Week, Silence Suzuka and Tokai Teio",
    aliases: ["Umapyoi Legend", "Umazing!", "Umamusume"],
    answer: "SEGA removed the Umamusume song from Japan on February 7, 2025. The other current catalogs checked here have no playable listing for it.",
    report: report("1qp85ym"),
    availability: [unavailable("No current China chart found. Earlier release and removal dates are unverified.", china),
      removed("2025-02-07", "SEGA listed the DX chart among the PRiSM removals.", ["SEGA Japan February 2025 removal notice", "https://info-maimai.sega.jp/6361/"]),
      removed(null, "International release history lists the DX chart. It is missing from the current catalog checked. An exact removal date is unverified.", ["International update history (community)", "https://maimai-intl.fandom.com/wiki/Update_History"], salt),
      unavailable("No current US chart listing found. A US-specific release or removal date is unverified.", salt, dxrating("dsng_djqvv6zwt2", "dx"))],
  },
  {
    slug: "racing-into-the-night", title: "Racing into the Night", original: "夜に駆ける", artist: "YOASOBI",
    aliases: ["Yoru ni Kakeru", "Into the Night", "向夜晚奔去"],
    answer: "The DX chart was removed in mainland China on September 4, 2024, in Japan on September 12, and in International on September 13. No current US listing was found.",
    report: report("1ul9szg"),
    availability: [removed("2024-09-04", "The operator announced the removal. The current LXNS list has no entry, although some cross-region catalogs still list China.", ["Mainland China operator update", "https://www.bilibili.com/opus/970689297857380369"], china),
      removed("2024-09-12", "Removed with Japan’s PRiSM update.", japanPrism),
      removed("2024-09-13", "The community archive records the BUDDiES PLUS removal.", removalHistory, report("1f9ip0a")),
      unavailable("No current US chart listing found. The September 13 date is for International.", salt, dxrating("dsng_8694s3rf4n", "dx"))],
  },
  {
    slug: "senbonzakura", title: "Senbonzakura", original: "千本桜", artist: "Kurousa-P",
    aliases: ["Senbon Zakura", "千本樱", "Kurousa P"],
    answer: "Japan’s official list includes both STD and DX. Mainland China’s current list has neither. International and US databases disagree, so those two regions remain unconfirmed.",
    report: report("v7r81x"),
    availability: [unavailable("No current chart found in China. No removal date verified.", china, salt), playable("STD and DX", japan),
      uncertain("SaltMeta marks the song Japan-only, while DXRating lists International charts. No current primary source settles the conflict.", salt, dxrating("dsng_fg62mwngnw", "dx")),
      uncertain("SaltMeta has no US charts, while DXRating lists them. No current US cabinet confirmation was found.", salt, dxrating("dsng_fg62mwngnw", "dx"))],
  },
  {
    slug: "the-vampire", title: "The Vampire", original: "ヴァンパイア", artist: "DECO*27",
    aliases: ["Vampire", "Vanpaia", "吸血鬼"],
    answer: "DECO*27’s The Vampire is listed with a DX chart in all four regions. Search for ヴァンパイア or DECO*27 on the cabinet to distinguish it from other songs called Vampire.",
    report: report("v7r81x"),
    availability: [playable("DX", china), playable("DX", japan), playable("DX", salt, dxrating("dsng_5x5s9mb8fn", "dx")), playable("DX", salt, dxrating("dsng_5x5s9mb8fn", "dx"))],
  },
  {
    slug: "only-my-railgun", title: "only my railgun", artist: "fripSide",
    aliases: ["Only My Railgun", "A Certain Scientific Railgun", "超电磁炮", "超電磁砲"],
    answer: "Japan removed the chart on September 12, 2024. The International history records removal the next day. China has an archived chart and the current US sources have no listing.",
    report: report("1h50ex9"),
    availability: [removed(null, "The STD chart is archived in China. The community history traces removal to the DX 2021 update. A song-specific calendar date is unverified.", chinaRemovals, china, chinaHistory),
      removed("2024-09-12", "Removed with Japan’s PRiSM update.", japanPrism),
      removed("2024-09-13", "The community archive records the BUDDiES PLUS removal.", removalHistory, report("1f9ip0a")),
      unavailable("No current US chart listing found. The September 13 date is for International.", salt, dxrating("dsng_4b9smszbhe", "std"))],
  },
  {
    slug: "pandora-paradoxxx", title: "PANDORA PARADOXXX", artist: "Sakuzyo (削除)",
    aliases: ["Pandora Paradox", "Pandora Boxxx"],
    answer: "The Standard chart is listed in all four regions. If it disappears from your favorites view, check your filter or sort order and search for the full title.",
    report: report("1h50ex9"),
    availability: [playable("STD", china), playable("STD", japan), playable("STD", segaInternational, salt), playable("STD", salt, dxrating("dsng_c7m3jy7qjk", "std"))],
  },
  {
    slug: "oshama-scramble", title: "Oshama Scramble!", artist: "t+pazolite",
    aliases: ["Oshama Scramble", "Oshama"],
    answer: "The current catalogs list both Standard and DX charts in all four regions. If you only see one chart, check the cabinet’s STD/DX selector.",
    report: report("t6avbt"),
    availability: [playable("STD and DX", china), playable("STD and DX", japan), playable("STD and DX", segaInternational, salt), playable("STD and DX", salt, dxrating("dsng_k6ztzsvrks", "dx"))],
  },
];
