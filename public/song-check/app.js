(() => {
  "use strict";

  const config = window.__SONG_CHECK__;
  if (!config) return;
  const t = config.strings;
  const locale = config.locale;
  const REGION_ORDER = ["cn", "jp", "intl", "us"];
  const PAGE_SIZE = 24;
  const collator = new Intl.Collator(locale === "zh" ? "zh-Hans-CN" : locale === "ja" ? "ja-JP" : "en", {
    sensitivity: "base",
    numeric: true,
  });
  const dateFormat = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale === "ja" ? "ja-JP" : "en", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  const form = document.querySelector("#song-search-form");
  const input = document.querySelector("#song-query");
  const regionSelect = document.querySelector("#song-region");
  const statusSelect = document.querySelector("#song-status");
  const clearButton = document.querySelector("#song-clear");
  const results = document.querySelector("#song-results");
  const count = document.querySelector("#song-result-count");
  const empty = document.querySelector("#song-empty");
  const more = document.querySelector("#song-more");
  if (!form || !input || !results || !count || !empty || !more) return;

  const params = new URLSearchParams(location.search);
  const initialQuery = params.get("q") || "";
  const initialRegion = REGION_ORDER.includes(params.get("region")) ? params.get("region") : "all";
  const initialStatus = ["playable", "removed", "history"].includes(params.get("status")) ? params.get("status") : "all";
  input.value = initialQuery;
  regionSelect.value = initialRegion;
  statusSelect.value = initialStatus;

  let songs = [];
  let filtered = [];
  let visible = PAGE_SIZE;
  let ready = false;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function format(template, values = {}) {
    return String(template).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
  }

  function normalize(value) {
    return String(value || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’'`]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function compact(value) {
    return normalize(value).replace(/\s+/g, "");
  }

  function formatDate(value) {
    return dateFormat.format(new Date(`${value}T00:00:00Z`));
  }

  function displayTitle(song) {
    const key = locale === "zh" ? "zh" : locale === "ja" ? "ja" : "en";
    return song.names?.[key] || song.title || t.noTitle;
  }

  function prepare(song) {
    const reviewed = config.curated[song.id];
    const names = { ...song.names, ...reviewed?.names };
    song.names = names;
    song.aliases = [...new Set([...(song.aliases || []), ...(reviewed?.aliases || [])])];
    const values = [song.title, names.zh, names.ja, names.en, song.artist, ...song.aliases]
      .filter((value) => typeof value === "string" && value.trim());
    song._values = values;
    song._haystack = normalize(values.join(" "));
    song._compact = compact(values.join(" "));
    song._keys = [...new Set(values.map(compact).filter(Boolean))];
    song._display = displayTitle(song);
    return song;
  }

  function removalDates(song, region) {
    return [...new Set((song.regions?.[region]?.removals || []).map(([date]) => date).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }

  function hasRegionalCharts(song) {
    return REGION_ORDER.some((region) => (song.regions?.[region]?.charts || []).length > 0);
  }

  function matchesStatus(song, status, region) {
    const states = (region === "all" ? REGION_ORDER : [region]).map((key) => regionState(song, key).state);
    if (status === "playable") return states.includes("playable");
    if (status === "removed") return states.includes("removed");
    if (status === "history") return states.includes("archive") || (region === "all" && !hasRegionalCharts(song) && song.history?.length > 0);
    return true;
  }

  function scoreSong(song, compactQuery) {
    let score = 0;
    for (const key of song._keys) {
      if (key === compactQuery) score = Math.max(score, 100);
      else if (key.startsWith(compactQuery)) score = Math.max(score, 60);
      else if (key.includes(compactQuery)) score = Math.max(score, 30);
    }
    return score;
  }

  function regionState(song, region) {
    const record = song.regions?.[region];
    const charts = record?.charts || [];
    const active = charts.filter((chart) => chart[4] === "active");
    const upcoming = charts.filter((chart) => chart[4] === "upcoming");
    const reviewed = config.curated[song.id]?.regions[region];
    let state = "none";
    if (record?.conflict || reviewed?.status === "uncertain") state = "uncertain";
    else if (active.length) state = "playable";
    else if (upcoming.length) state = "upcoming";
    else if (charts.some((chart) => chart[4] === "removed") || reviewed?.status === "removed") state = "removed";
    else if (charts.length) state = "archive";
    const evidence = [...new Set([...(reviewed?.sources || []), ...(record?.removals || []).map(([, url]) => url),
      ...(record?.conflict && !reviewed ? [config.sources.dx, config.sources.salt] : []), config.sources[record?.source]].filter(Boolean))];
    const dates = [...new Set([...removalDates(song, region), reviewed?.date].filter(Boolean))].sort();
    return { state, active, dates, evidence };
  }

  function topChart(charts) {
    const rank = { "RE:MASTER": 5, MASTER: 4, EXPERT: 3, ADVANCED: 2, BASIC: 1 };
    return [...charts].sort((a, b) => (rank[b[1]] || 0) - (rank[a[1]] || 0))[0];
  }

  function statusText(state) {
    if (state === "playable") return t.statusPlayable;
    if (state === "upcoming") return t.upcoming;
    if (state === "removed") return t.statusRemoved;
    if (state === "archive") return config.archive;
    if (state === "uncertain") return config.unconfirmed;
    return t.notListed;
  }

  function chartStatus(chart) {
    return t.chartStatus[chart[4]] || chart[4] || "";
  }

  function chartTable(song) {
    const table = el("table", "chart-table");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const label of [t.table.server, t.table.type, t.table.difficulty, t.table.level, t.table.constant, t.table.version, t.table.status]) {
      headRow.append(el("th", null, label));
    }
    thead.append(headRow);
    const tbody = document.createElement("tbody");
    const rows = [];
    for (const region of REGION_ORDER) {
      for (const chart of song.regions?.[region]?.charts || []) rows.push([region, chart]);
    }
    for (const chart of song.history || []) rows.push(["history", chart]);
    for (const [region, chart] of rows) {
      const row = document.createElement("tr");
      row.append(el("td", null, region === "history" ? t.historyOnly : t.regions[region] || region));
      row.append(el("td", null, chart[0] ?? "—"));
      row.append(el("td", null, chart[1] ?? "—"));
      row.append(el("td", null, chart[2] ?? "—"));
      row.append(el("td", null, chart[5] == null ? "—" : Number(chart[5]).toFixed(1)));
      row.append(el("td", null, chart[3] ?? "—"));
      let status = chartStatus(chart);
      if (chart[4] === "removed" && region !== "history") {
        const dates = removalDates(song, region);
        if (dates.length === 1) status += ` · ${formatDate(dates[0])}`;
      }
      row.append(el("td", "chart-status", status));
      tbody.append(row);
    }
    table.append(thead, tbody);
    return table;
  }

  function songCard(song) {
    const card = el("article", "song-card");
    const art = el("div", "song-art");
    let hash = 0;
    for (const character of String(song.id || song._display)) hash = (hash * 31 + character.codePointAt(0)) % 360;
    art.style.setProperty("--hue", String(hash));
    const initial = Array.from(song._display || "")[0] || "♪";
    if (song.jacket && /^https?:\/\//.test(song.jacket)) {
      const image = document.createElement("img");
      image.src = song.jacket;
      image.alt = "";
      image.width = 96;
      image.height = 96;
      image.loading = "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        image.remove();
        art.classList.add("fallback");
        art.textContent = initial;
      }, { once: true });
      art.append(image);
    } else {
      art.classList.add("fallback");
      art.textContent = initial;
    }

    const body = el("div", "song-body");
    const heading = el("h3", "song-title", song._display);
    const slug = config.curated[song.id]?.slug;
    if (slug) {
      const link = el("a", null, song._display);
      link.href = config.lookupPath + slug + "/";
      heading.replaceChildren(link);
    }
    body.append(heading);
    const bits = [];
    if (song.title && song.title !== song._display) bits.push(song.title);
    for (const key of ["zh", "ja", "en"]) {
      const value = song.names?.[key];
      if (value && value !== song._display && !bits.includes(value)) {
        bits.push(`${t.languageNames[key]}：${value}`);
      }
    }
    if (bits.length) body.append(el("p", "song-names", bits.join(" · ")));
    if (song.artist) body.append(el("p", "song-artist", song.artist));

    const aliasList = (song.aliases || []).filter((alias) => normalize(alias) !== normalize(song.title));
    if (aliasList.length) {
      const row = el("div", "alias-row");
      row.append(el("span", "alias-label", t.aliases));
      for (const alias of aliasList.slice(0, 5)) row.append(el("span", "alias-chip", alias));
      if (aliasList.length > 5) {
        const details = document.createElement("details");
        details.className = "alias-more";
        details.append(el("summary", null, `+${aliasList.length - 5} ${t.moreAliases}`));
        const extra = el("div", "alias-extra");
        for (const alias of aliasList.slice(5)) extra.append(el("span", "alias-chip", alias));
        details.append(extra);
        row.append(details);
      }
      body.append(row);
    }

    if (!hasRegionalCharts(song)) body.append(el("p", "history-note", t.historyOnly));

    const grid = el("div", "region-grid");
    for (const region of REGION_ORDER) {
      const state = regionState(song, region);
      const cell = el("div", "region-cell");
      cell.dataset.state = state.state;
      const head = el("div", "region-head");
      head.append(el("span", "region-name", t.regions[region]));
      head.append(el("span", "region-badge", statusText(state.state)));
      cell.append(head);
      const detail = el("p", "region-detail");
      if (state.state === "playable") {
        const top = topChart(state.active);
        detail.textContent = top
          ? `${top[1]} ${top[2]}${top[5] != null ? ` · ${Number(top[5]).toFixed(1)}` : ""}`
          : "";
      } else if (state.state === "upcoming") {
        detail.textContent = t.upcoming;
      } else if (state.state === "removed") {
        detail.textContent = state.dates.length
          ? format(t.removedOn, { date: formatDate(state.dates.at(-1)) })
          : t.removalUnknown;
      } else if (state.state === "archive") {
        detail.textContent = t.removalUnknown;
      } else if (state.state === "uncertain") {
        detail.textContent = "";
      } else {
        detail.textContent = t.notListed;
      }
      cell.append(detail);
      for (const [index, url] of state.evidence.entries()) {
        const source = el("a", "region-source", config.evidence + " " + (index + 1));
        source.href = url;
        cell.append(source, " ");
      }
      grid.append(cell);
    }
    body.append(grid);

    const details = document.createElement("details");
    details.className = "chart-details";
    const rows = REGION_ORDER.reduce((total, region) => total + (song.regions?.[region]?.charts || []).length, 0);
    details.append(el("summary", null, `${t.charts} · ${rows + (song.history || []).length}`));
    details.append(chartTable(song));
    body.append(details);

    card.append(art, body);
    return card;
  }

  function render() {
    const visibleSongs = filtered.slice(0, visible);
    const fragment = document.createDocumentFragment();
    for (const song of visibleSongs) fragment.append(songCard(song));
    results.replaceChildren(fragment);
    count.textContent = format(t.resultCount, { count: filtered.length });
    empty.hidden = filtered.length !== 0;
    if (!filtered.length) empty.textContent = t.empty;
    more.hidden = visible >= filtered.length;
  }

  function syncUrl() {
    const next = new URLSearchParams();
    if (input.value.trim()) next.set("q", input.value.trim());
    if (regionSelect.value !== "all") next.set("region", regionSelect.value);
    if (statusSelect.value !== "all") next.set("status", statusSelect.value);
    const query = next.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    for (const link of document.querySelectorAll(".lang-switch a")) link.search = query;
  }

  function apply() {
    const normalized = normalize(input.value);
    const terms = normalized.split(" ").filter(Boolean);
    const compactQuery = terms.length ? compact(normalized) : "";
    const region = regionSelect.value;
    const status = statusSelect.value;
    const scored = [];
    for (const song of songs) {
      if (region !== "all" && regionState(song, region).state === "none") continue;
      if (!matchesStatus(song, status, region)) continue;
      let matched = true;
      for (const term of terms) {
        if (!song._haystack.includes(term) && !song._compact.includes(term)) {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
      scored.push({ song, score: terms.length ? scoreSong(song, compactQuery) : 0 });
    }
    scored.sort((left, right) => right.score - left.score || collator.compare(left.song._display, right.song._display) || collator.compare(left.song.id, right.song.id));
    filtered = scored.map((entry) => entry.song);
    visible = PAGE_SIZE;
    render();
    syncUrl();
  }

  function showError(message) {
    count.textContent = message;
    empty.hidden = false;
    empty.textContent = message;
    more.hidden = true;
    results.replaceChildren();
  }

  let timer = 0;
  let trackTimer = 0;
  let lastTrackedKey = "";

  function scheduleSearchTrack() {
    clearTimeout(trackTimer);
    const q = normalize(input.value);
    if (!q || !ready) return;
    trackTimer = setTimeout(() => {
      const key = `${regionSelect.value}|${statusSelect.value}|${q}`;
      if (key === lastTrackedKey) return;
      lastTrackedKey = key;
      try {
        window.pvuv?.track?.("song_check_search", {
          region: regionSelect.value,
          status: statusSelect.value,
          has_result: filtered.length > 0,
          result_count: filtered.length,
        });
      } catch {
        // Ignore analytics errors when blocked.
      }
    }, 800);
  }

  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      apply();
      scheduleSearchTrack();
    }, 150);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(timer);
    apply();
    scheduleSearchTrack();
  });
  regionSelect.addEventListener("change", apply);
  statusSelect.addEventListener("change", apply);
  clearButton.addEventListener("click", () => {
    input.value = "";
    regionSelect.value = "all";
    statusSelect.value = "all";
    apply();
    input.focus();
  });
  more.addEventListener("click", () => {
    visible += PAGE_SIZE;
    render();
  });

  fetch(config.catalog, { headers: { Accept: "application/json" } })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      songs = (data.songs || [])
        .filter((song) => typeof song.title === "string" && song.title.replace(/[\s\u3000]/g, "").length)
        .map(prepare);
      ready = true;
      apply();
    })
    .catch((error) => {
      console.error(error);
      showError(t.loadError);
    });
})();
