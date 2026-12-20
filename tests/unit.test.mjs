import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

// Allow Node's native TypeScript runner to resolve extensionless relative TS imports & Vite JSON imports in src/.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const tsCandidate = resolve(parentDir, `${specifier}.ts`);
      if (existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".json")) {
      return { format: "json", source: readFileSync(fileURLToPath(url), "utf8"), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

// Minimal browser global stub for src/i18n.ts imported by src/scoreImport.ts.
globalThis.document ??= { documentElement: { lang: "zh-CN" } };

const { apBonus, chartRating, fcLabel, fcRank, normalizeFc, targetRatings } = await import("../src/rating.ts");
const { b15Versions, catalogEntries, matchesQuery, queryTokens } = await import("../src/catalog.ts");
const { computeB50, ratingPlate } = await import("../src/b50.ts");
const { mergeScores } = await import("../src/collection.ts");
const { matchScores } = await import("../src/scoreImport.ts");
const { cleanCollection } = await import("../server/validation.mjs");
const { encodeQr } = await import("../src/qrcode.ts");
const { siteUrl } = await import("../src/site.ts");

test("2027 rating: AP / AP+ grants +1 DX Rating and targetRatings exposes ap/sssPlus/sss", () => {
  assert.equal(chartRating(14.0, 100.5), 315);
  assert.equal(chartRating(14.0, 100.5, "fc"), 315);
  assert.equal(chartRating(14.0, 100.5, "fcp"), 315);
  assert.equal(chartRating(14.0, 100.5, "ap"), 316);
  assert.equal(chartRating(14.0, 100.5, "app"), 316);
  assert.equal(apBonus("ap"), 1);
  assert.equal(apBonus("app"), 1);
  assert.equal(apBonus("fcp"), 0);
  assert.deepEqual(targetRatings(14.0), { ap: 316, sssPlus: 315, sss: 302 });
  assert.equal(normalizeFc("AP+"), "app");
  assert.equal(fcLabel("app"), "AP+");
  assert.ok(fcRank("app") > fcRank("ap") && fcRank("ap") > fcRank("fcp") && fcRank("fcp") > fcRank("fc"));
});

test("b15Versions: CN 2027 and JP CiRCLE/MAGiCAL use 2-version B15 pool; older versions use 1", () => {
  const cn2027 = {
    region: "cn",
    schemaVersion: 1,
    dataVersion: "舞萌DX 2027",
    sources: { catalog: { url: "", fetchedAt: "" } },
    versions: ["舞萌DX 2024", "舞萌DX 2025", "舞萌DX 2026", "舞萌DX 2027"],
    songs: [],
  };
  assert.deepEqual(b15Versions(cn2027), ["舞萌DX 2026", "舞萌DX 2027"]);

  const cn2025 = { ...cn2027, dataVersion: "舞萌DX 2025", versions: ["舞萌DX 2024", "舞萌DX 2025"] };
  assert.deepEqual(b15Versions(cn2025), ["舞萌DX 2025"]);

  const jpMagical = {
    ...cn2027,
    region: "jp",
    dataVersion: "MAGiCAL",
    versions: ["PRiSM PLUS", "CiRCLE", "MAGiCAL"],
  };
  assert.deepEqual(b15Versions(jpMagical), ["CiRCLE", "MAGiCAL"]);
});

test("computeB50: splits B35/B15 by 2-version pool, includes AP+1, ignores utage/inactive", () => {
  const makeEntry = (id, version, constant, opts = {}) => ({
    key: JSON.stringify(["cn", String(id), opts.type ?? "dx", 3]),
    region: "cn",
    songId: String(id),
    title: `Song ${id}`,
    artist: "Artist",
    genre: "舞萌",
    jacket: null,
    aliases: [],
    searchText: `song ${id}`,
    type: opts.type ?? "dx",
    difficultyIndex: 3,
    difficulty: "MASTER",
    level: "14",
    constant,
    version,
    status: opts.status ?? "active",
  });

  const entries = [
    makeEntry(1, "舞萌DX 2025", 14.0),
    makeEntry(2, "舞萌DX 2026", 14.0),
    makeEntry(3, "舞萌DX 2027", 14.0),
    makeEntry(4, "舞萌DX 2027", 14.9, { type: "utage" }),
    makeEntry(5, "舞萌DX 2025", 14.9, { status: "removed" }),
  ];
  const scores = {
    [entries[0].key]: { achievement: 100.5, fc: "fc", importedAt: "2026-12-15T00:00:00Z" },
    [entries[1].key]: { achievement: 100.5, fc: "ap", importedAt: "2026-12-15T00:00:00Z" },
    [entries[2].key]: { achievement: 100.5, fc: "app", importedAt: "2026-12-15T00:00:00Z" },
    [entries[3].key]: { achievement: 100.5, fc: "app", importedAt: "2026-12-15T00:00:00Z" },
    [entries[4].key]: { achievement: 100.5, fc: "app", importedAt: "2026-12-15T00:00:00Z" },
  };

  const summary = computeB50(entries, scores, ["舞萌DX 2026", "舞萌DX 2027"]);
  assert.equal(summary.b35.length, 1);
  assert.equal(summary.b15.length, 2);
  assert.equal(summary.b35Total, 315);
  assert.equal(summary.b15Total, 632); // 316 + 316 with AP+1
  assert.equal(summary.total, 947);
  assert.equal(summary.apCount, 2);
  assert.equal(summary.sssPlusCount, 3);
  assert.equal(ratingPlate(15200).label, "RAINBOW");
});

test("scoreImport: parses LXNS /bests { standard, dx } payload with fc and song_id % 10000 fallback", () => {
  const entries = [
    {
      key: JSON.stringify(["cn", "834", "dx", 3]),
      region: "cn",
      songId: "834",
      title: "PANDORA PARADOXXX",
      artist: "削除",
      genre: "舞萌",
      jacket: null,
      aliases: [],
      searchText: "pandora paradoxxx",
      type: "dx",
      difficultyIndex: 3,
      difficulty: "MASTER",
      level: "14+",
      constant: 14.9,
      version: "舞萌DX 2026",
      status: "active",
    },
  ];
  const payload = JSON.stringify({
    code: 200,
    data: {
      standard: [],
      dx: [{ id: 10834, type: "dx", level_index: 3, achievements: 100.6543, fc: "ap" }],
    },
  });
  const rows = matchScores(payload, "lxns", "cn", entries);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "exact");
  assert.equal(rows[0].score?.achievement, 100.6543);
  assert.equal(rows[0].score?.fc, "ap");
});

test("mergeScores & server cleanCollection preserve fc and upgrade same-achievement fcRank", () => {
  const key = JSON.stringify(["cn", "834", "dx", 3]);
  const merged = mergeScores(
    { [key]: { achievement: 100.5, fc: "fc", importedAt: "2026-12-14T00:00:00Z" } },
    { [key]: { achievement: 100.5, fc: "ap", importedAt: "2026-12-15T00:00:00Z" } },
  );
  assert.equal(merged[key].fc, "ap");

  const cleaned = cleanCollection({
    manualOrder: false,
    entries: [],
    scores: { [key]: { source: "lxns", achievement: 100.5, fc: "app" } },
  });
  assert.equal(cleaned.scores[key].fc, "app");

  assert.throws(() => cleanCollection({
    manualOrder: false,
    entries: [],
    scores: { [key]: { source: "lxns", achievement: 100.5, fc: "bogus" } },
  }), { status: 400 });
});

test("computeRatingGain & findNearMissCharts calculate net B50 gain and near-miss targets", async () => {
  const { computeRatingGain, findNearMissCharts } = await import("../src/b50.ts");
  const makeEntry = (id, version, constant) => ({
    key: JSON.stringify(["cn", String(id), "dx", 3]),
    region: "cn",
    songId: String(id),
    title: `Chart ${id}`,
    artist: "Artist",
    genre: "舞萌",
    jacket: null,
    aliases: [],
    searchText: `chart ${id}`,
    type: "dx",
    difficultyIndex: 3,
    difficulty: "MASTER",
    level: "14",
    constant,
    version,
    status: "active",
  });

  // Fill 15 B15 slots: entries[0] at 100.4% (303 Rt), entries[1] at 100.5% FC (315 Rt), others at 99.9% (290 Rt, floor = 290).
  const entries = Array.from({ length: 16 }, (_, i) => makeEntry(i + 1, "舞萌DX 2027", i === 15 ? 14.2 : 14.0));
  const scores = {};
  for (let i = 0; i < 15; i += 1) {
    scores[entries[i].key] = { achievement: i === 0 ? 100.4 : i === 1 ? 100.5 : 99.9, fc: i === 1 ? "fc" : undefined, importedAt: "2026-12-15T00:00:00Z" };
  }
  const summary = computeB50(entries, scores, ["舞萌DX 2026", "舞萌DX 2027"]);
  assert.equal(summary.b15Floor, 295);

  // In-pool chart at 100.4% (303 Rt) -> SSS+ (315 Rt) = +12 Rt net gain.
  assert.equal(computeRatingGain(entries[0], scores[entries[0].key], summary, true, 100.5), 12);
  // In-pool chart at 100.5% FC (315 Rt) -> AP+1 (316 Rt) = +1 Rt net gain.
  assert.equal(computeRatingGain(entries[1], scores[entries[1].key], summary, true, 100.5, "ap"), 1);
  // Out-of-pool 14.2 chart (SSS+ = 319 Rt) vs floor 295 = +24 Rt net gain.
  assert.equal(computeRatingGain(entries[15], undefined, summary, true, 100.5), 24);

  const nearMiss = findNearMissCharts(entries, scores, summary, 5);
  assert.equal(nearMiss.length, 2);
  assert.ok(nearMiss.some((item) => item.entry.key === entries[0].key && item.kind === "sssPlus" && item.gain === 12));
  assert.ok(nearMiss.some((item) => item.entry.key === entries[1].key && item.kind === "ap" && item.gain === 1));
});

test("Chinese search: matches merged aliases and folds Japanese/Traditional kanji to Simplified", () => {
  const cn = JSON.parse(readFileSync(new URL("../public/catalog/cn.json", import.meta.url), "utf8"));
  const entries = catalogEntries(cn);
  const searchTitles = (q) => new Set(entries.filter((e) => matchesQuery(e, queryTokens(q))).map((e) => e.title));

  assert.ok(searchTitles("迪斯科").has("太陽系デスコ"), "searching 迪斯科 should find 太陽系デスコ");
  assert.ok(searchTitles("太阳系").has("太陽系デスコ"), "searching 太阳系 should find 太陽系デスコ");
  assert.ok(searchTitles("太阳系迪斯科").has("太陽系デスコ"), "searching 太阳系迪斯科 should find 太陽系デスコ");
  assert.ok(searchTitles("人偶审判").has("Doll Judgment"), "searching 人偶审判 should find Doll Judgment");
  assert.ok(searchTitles("脑浆").has("脳漿炸裂ガール"), "searching 脑浆 should fold 脳漿 to 脑浆");
});

test("Chinese slang search: multi-source aliases, compact matching, and difficulty/type prefixes", () => {
  const cn = JSON.parse(readFileSync(new URL("../public/catalog/cn.json", import.meta.url), "utf8"));
  const entries = catalogEntries(cn);
  const searchEntries = (q) => entries.filter((e) => matchesQuery(e, queryTokens(q)));
  const searchTitles = (q) => new Set(searchEntries(q).map((e) => e.title));

  // Multi-source community slang & formerly zero-alias songs
  assert.ok(searchTitles("炮姐").has("only my railgun"), "searching 炮姐 should find only my railgun");
  assert.ok(searchTitles("黑皇帝").has("the EmpErroR"), "searching 黑皇帝 should find the EmpErroR");
  assert.ok(searchTitles("土皇帝").has("the EmpErroR"), "searching 土皇帝 should find the EmpErroR");
  assert.ok(searchTitles("家里进狼了").has("Λzure Vixen"), "searching 家里进狼了 should find Λzure Vixen");
  assert.ok(searchTitles("为你守墓").has("躯樹の墓守"), "searching 为你守墓 should find 躯樹の墓守");
  assert.ok(searchTitles("墓碑").has("躯樹の墓守"), "searching 墓碑 should find 躯樹の墓守");
  assert.ok(searchTitles("初音消失").has("初音ミクの消失"), "searching 初音消失 should find 初音ミクの消失");
  assert.ok(searchTitles("新宝岛").has("新宝島"), "searching 新宝岛 should find 新宝島");
  assert.ok(searchTitles("红莲华").has("紅蓮華"), "searching 红莲华 should find 紅蓮華");
  assert.ok(searchTitles("龙女仆").has("青空のラプソディ"), "searching 龙女仆 should find 青空のラプソディ");
  assert.ok(searchTitles("小埋").has("かくしん的☆めたまるふぉ～ぜっ！"), "searching 小埋 should find Umaru OP");

  // Space/punctuation-free compact matching
  assert.ok(searchTitles("badapple").has("Bad Apple!! feat.nomico"), "compact badapple should match Bad Apple!!");
  assert.ok(searchTitles("onlymyrailgun").has("only my railgun"), "compact onlymyrailgun should match only my railgun");

  // Difficulty-color prefix slang (绿/黄/红/紫/白/宴)
  const whitePan = searchEntries("白潘");
  assert.ok(whitePan.some((e) => e.title === "PANDORA PARADOXXX" && e.difficultyIndex === 4), "白潘 should match PANDORA PARADOXXX Re:MASTER");
  assert.ok(whitePan.every((e) => e.difficultyIndex === 4), "白潘 should filter to Re:MASTER charts");

  const purplePan = searchEntries("紫潘");
  assert.ok(purplePan.some((e) => e.title === "PANDORA PARADOXXX" && e.difficultyIndex === 3), "紫潘 should match PANDORA PARADOXXX MASTER");

  const whiteEmp = searchEntries("白皇帝");
  assert.ok(whiteEmp.some((e) => e.title === "the EmpErroR" && e.difficultyIndex === 4), "白皇帝 should match the EmpErroR Re:MASTER");

  const purpleSick = searchEntries("紫病女");
  assert.ok(purpleSick.some((e) => e.title === "Grievous Lady" && e.difficultyIndex === 3), "紫病女 should match Grievous Lady MASTER");

  const utageUmiyuri = searchEntries("宴海底谭");
  assert.ok(utageUmiyuri.some((e) => e.title.includes("ウミユリ海底譚") && e.type.startsWith("utage")), "宴海底谭 should match utage ウミユリ海底譚");

  // Chart-type prefix slang (标/dx/std)
  const stdNok = searchEntries("标夜骑");
  assert.ok(stdNok.some((e) => e.title === "ナイト・オブ・ナイツ" && e.type === "standard"), "标夜骑 should match standard Night of Knights");
});

test("qrcode: encodes share URL into valid ISO/IEC 18004 matrix with finder patterns", () => {
  const url = new URL(`/s/${"A".repeat(43)}`, siteUrl).href;
  const qr = encodeQr(url);
  assert.equal(qr.size, 37); // Version 5 (71 bytes at ECC-M)
  assert.equal(qr.modules.length, 37 * 37);
  const at = (r, c) => qr.modules[r * qr.size + c];
  for (const [r0, c0] of [[0, 0], [0, qr.size - 7], [qr.size - 7, 0]]) {
    assert.equal(at(r0, c0), 1);
    assert.equal(at(r0 + 3, c0 + 3), 1);
    assert.equal(at(r0 + 1, c0 + 1), 0);
  }
});

test("PNG bands scan placements once and match the original ordered overlap filter", async () => {
  const { indexPngBands, PNG_BAND_HEIGHT: step } = await import("../src/png.ts");
  const cards = Array.from({ length: 120 }, (_, i) => ({
    y: Math.floor(i / 3) * step + [0, 128, 20][i % 3],
    height: [step, 128, 600][i % 3],
  }));
  let scans = 0, checks = 0;
  const bands = indexPngBands(cards, card => {
    scans++;
    return card.height;
  });
  const height = Math.max(...cards.map(card => card.y + card.height)) + 166;
  for (let top = 0; top < height; top += step) {
    const expected = cards.filter(card => {
      checks++;
      return card.y + card.height > top && card.y < Math.min(top + step, height);
    });
    assert.deepEqual(bands[top / step] ?? [], expected);
  }
  assert.equal(scans, cards.length);
  assert.equal(checks, cards.length * Math.ceil(height / step));
});
