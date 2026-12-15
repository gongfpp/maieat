export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function textField(value, max, nullable = false) {
  if (nullable && value === null) return value;
  if (typeof value !== "string" || value.length > max) throw new RequestError(400, "清单字段无效或过长。");
  return value;
}

export function cleanEntries(entries) {
  if (!Array.isArray(entries) || entries.length > 12500) throw new RequestError(400, "清单条目无效。");
  const keys = new Set();
  return entries.map((entry) => {
    if (!entry || typeof entry !== "object") throw new RequestError(400, "清单条目无效。");
    const { region, type, difficultyIndex, status, constant } = entry;
    const songId = textField(entry.songId, 120);
    const difficulty = textField(entry.difficulty, 48);
    const key = JSON.stringify([region, songId, type, difficultyIndex ?? difficulty]);
    if (!["cn", "jp"].includes(region) || !["dx", "standard", "utage", "utage2p"].includes(type)
      || !["active", "removed", "disabled", "upcoming", "archived"].includes(status)
      || (difficultyIndex !== null && (!Number.isInteger(difficultyIndex) || difficultyIndex < 0 || difficultyIndex > 4))
      || (constant !== null && (typeof constant !== "number" || !Number.isFinite(constant)))
      || key !== entry.key || keys.has(key) || !Array.isArray(entry.tags) || entry.tags.length > 12) {
      throw new RequestError(400, "清单谱面标识或标签无效。");
    }
    keys.add(key);
    const jacket = textField(entry.jacket, 330, true);
    return {
      key, region, songId, type, difficultyIndex, difficulty, status, constant,
      title: textField(entry.title, 350),
      artist: textField(entry.artist, 350, true),
      genre: textField(entry.genre, 100, true),
      version: textField(entry.version, 100, true),
      level: textField(entry.level, 16, true),
      jacket: jacket && /^https:\/\/(assets2\.lxns\.net|shama\.dxrating\.net|maimaidx\.jp|maimai\.sega\.jp)\//.test(jacket) ? jacket : null,
      comment: textField(entry.comment, 30000),
      tags: entry.tags.map((tag) => textField(tag, 128)),
    };
  });
}

// A revision only identifies a snapshot within one account. The session cookie
// can change in another tab while the editor still holds the previous list.
export function requireCollectionOwner(input, accountId) {
  if (!input?.accountId || input.accountId !== accountId) {
    throw new RequestError(412, "登录状态已改变，请刷新页面后再同步。");
  }
}

export function cleanCollection(value) {
  if (!value || typeof value.manualOrder !== "boolean") throw new RequestError(400, "清单格式无效。");
  const entries = cleanEntries(value.entries);
  const scores = {};
  if (value.scores !== undefined) {
    if (!value.scores || typeof value.scores !== "object" || Array.isArray(value.scores)) {
      throw new RequestError(400, "成绩格式无效。");
    }
    // Accumulated bests span multiple regions and imports, including retired charts.
    if (Object.keys(value.scores).length > 50000) throw new RequestError(413, "累计成绩不能超过 50,000 张谱面。");
    for (const [key, score] of Object.entries(value.scores)) {
      if (!key.startsWith('["') || key.length > 240 || !score || !["lxns", "diving-fish", "generic"].includes(score.source)
        || !Number.isFinite(score.achievement) || score.achievement < 0 || score.achievement > 101
        || (score.fc !== undefined && !["fc", "fcp", "ap", "app"].includes(score.fc))) {
        throw new RequestError(400, "成绩格式无效。");
      }
      scores[key] = { source: score.source, achievement: score.achievement, ...(score.fc ? { fc: score.fc } : {}) };
    }
  }
  return { entries, manualOrder: value.manualOrder, scores };
}
