// src/top-view.js
//
// Top charts: the user's top songs, artists and albums with versions
// merged, re-ranked by how steadily they were played (see stats.js),
// plus custom date ranges built from locally saved weekly data.

import {
  fetchTop,
  TIME_RANGES,
  isConnected,
  hasScope,
  NotConnectedError,
  MissingScopeError,
  compactTrack
} from "./spotify.js";

import {
  rankTopTracks,
  rankTopAlbums,
  rankTopArtists,
  rankWeight,
  RankHistory,
  rankChange,
  localDate,
  withStability,
  customChart,
  weeklySnapshots,
  weeklyValues,
  MIN_WEEKS,
  DEFAULT_STABILITY
} from "./stats.js";

import { t } from "./i18n.js";

const $ = id => document.getElementById(id);
const TYPES = ["tracks", "artists", "albums"];
const RANGES = [...TIME_RANGES, "custom"];
const STABILITY_KEY = "groove_stability";
const DYNAMIC_KEY = "groove_dynamic";

function addDays(date, days) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

const view = {
  type: "tracks",
  range: "short_term",
  from: addDays(localDate(), -55),
  to: localDate(),
  kappa: Number(localStorage.getItem(STABILITY_KEY) ?? DEFAULT_STABILITY),
  // Dynamic stability: re-rank by weekly steadiness computed from the
  // data collected on each visit. Off = Spotify's order (still merged).
  dynamic: localStorage.getItem(DYNAMIC_KEY) !== "0",
  compare: null, // a snapshot date, "" for none, null for "latest before today"
  expanded: null,
  loading: false
};

if (!Number.isFinite(view.kappa) || view.kappa <= 0) view.kappa = DEFAULT_STABILITY;

const strength = () => (view.dynamic ? view.kappa : 0);

const cache = new Map(); // "tracks:range" -> { rawTracks, tracks, albums }, "artists:range" -> { artists }
let history;
let ctx;

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
}

function segmented(container, values, current, labelOf, onPick) {
  container.replaceChildren(...values.map(value => {
    const button = el("button", "segment", labelOf(value));
    const active = value === current;

    button.type = "button";
    button.classList.toggle("active", active);
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(active));
    button.addEventListener("click", () => onPick(value));

    return button;
  }));
}

const signedIn = () => isConnected() && hasScope("user-top-read");
const cacheKey = (type, range) => `${type === "artists" ? "artists" : "tracks"}:${range}`;

// --------------------------------------------------
// Data
// --------------------------------------------------

async function load(type, range, { force = false } = {}) {
  const key = cacheKey(type, range);

  if (cache.has(key) && !force) return;

  if (type === "artists") {
    const artists = rankTopArtists(await fetchTop("artists", range));

    cache.set(key, { artists });
    history.record("artists", range, artists);
  } else {
    const rawTracks = await fetchTop("tracks", range);
    const tracks = rankTopTracks(rawTracks);
    const albums = rankTopAlbums(tracks);

    cache.set(key, { rawTracks, tracks, albums });
    history.record("tracks", range, tracks);
    history.record("albums", range, albums);
  }
}

/** Load what the current view needs, plus today's 4-week charts (the weekly data). */
async function ensureLoaded({ force = false } = {}) {
  const { type, range } = view;

  view.loading = true;
  renderList();

  try {
    await load("tracks", "short_term", { force });
    await load("artists", "short_term", { force });
    if (range !== "custom") await load(type, range, { force });
  } catch (error) {
    if (error instanceof NotConnectedError || error instanceof MissingScopeError) {
      await ctx.startLogin({ kind: "top" });
      return;
    }

    ctx.toast(error.message);
  } finally {
    view.loading = false;
  }

  render();
}

function spotifyEntries(type, range) {
  return cache.get(cacheKey(type, range))?.[type] || null;
}

/** Groove's chart for the current view: { entries, weeks, mode }. */
function chart(type = view.type, range = view.range) {
  if (range === "custom") {
    return { ...customChart(history, type, view.from, view.to, strength()), mode: "custom" };
  }

  const base = spotifyEntries(type, range);
  if (!base) return null;

  const { entries, weeks } = withStability(base, history, type, range, strength());
  const applied = entries !== base;

  return { entries, weeks, mode: applied ? "stable" : view.dynamic ? "collecting" : "off" };
}

/**
 * The ranking as Groove would have shown it on an earlier day: that
 * day's saved order, re-ranked with the weekly data known by then.
 */
function pastOrder(snapshot) {
  const entries = snapshot.keys.map((key, i) => ({ key, name: key, rank: i + 1, score: rankWeight(i + 1) }));
  const { entries: ranked } = withStability(entries, history, view.type, view.range, strength(), snapshot.date);

  return { ...snapshot, keys: ranked.map(e => e.key) };
}

function compareSnapshot() {
  const { type, range } = view;
  const today = localDate();

  if (range === "custom" || view.compare === "") return null;

  let snapshot = null;

  if (view.compare) {
    const chosen = history.find(type, range, view.compare);
    if (chosen && chosen.date !== today) snapshot = chosen;
  }

  snapshot ||= history.previous(type, range, today);

  return snapshot ? pastOrder(snapshot) : null;
}

// --------------------------------------------------
// Rendering
// --------------------------------------------------

function renderCompare() {
  const select = $("topCompare");
  const { type, range } = view;
  const today = localDate();

  const dates = range === "custom"
    ? []
    : history.list(type, range).map(s => s.date).filter(d => d !== today).reverse();

  const current = compareSnapshot();

  const option = (value, label) => {
    const node = el("option", "", label);
    node.value = value;
    return node;
  };

  select.replaceChildren(...dates.map(date => option(date, date)), option("", t("compareNone")));
  select.value = current ? current.date : "";
  select.disabled = !dates.length;
}

function changeBadge(change) {
  const badge = el("span", "change");

  if (!change) return badge;

  badge.classList.add(change.type);
  badge.textContent =
    change.type === "new" ? t("changeNew")
    : change.type === "up" ? `▲${change.delta}`
    : change.type === "down" ? `▼${change.delta}`
    : "–";

  return badge;
}

function steadinessPill(entry) {
  const pill = el("span", "steadiness");
  const s = entry.stability;

  if (!s || !view.dynamic) return pill;

  pill.textContent = t("weeksPresent", { present: s.present, weeks: s.weeks });
  pill.classList.add(s.factor >= 0.8 ? "high" : s.factor < 0.5 ? "low" : "mid");
  pill.title = t("steadinessTitle", { cv: s.cv.toFixed(2), factor: s.factor.toFixed(2) });

  return pill;
}

function sparkline(points) {
  const known = points.filter(p => p.rank);

  if (points.length < 2 || !known.length) {
    return el("p", "hint", t("trendNeedMore"));
  }

  const width = 380;
  const height = 64;
  const pad = 6;
  const worst = Math.max(10, ...known.map(p => p.rank));
  const x = i => pad + (i / (points.length - 1)) * (width - pad * 2);
  const y = rank => pad + ((rank - 1) / (worst - 1)) * (height - pad * 2);

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "sparkline");

  let segment = [];
  const flush = () => {
    if (segment.length > 1) {
      const line = document.createElementNS(ns, "polyline");
      line.setAttribute("points", segment.join(" "));
      svg.append(line);
    }
    segment = [];
  };

  points.forEach((p, i) => {
    if (!p.rank) return flush();

    segment.push(`${x(i).toFixed(1)},${y(p.rank).toFixed(1)}`);

    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", x(i).toFixed(1));
    dot.setAttribute("cy", y(p.rank).toFixed(1));
    dot.setAttribute("r", "2.5");

    const title = document.createElementNS(ns, "title");
    title.textContent = `${p.date} · #${p.rank}`;
    dot.append(title);
    svg.append(dot);
  });

  flush();

  const box = el("div", "trend");
  box.append(el("span", "field-label", t("rankTrend")), svg, el("p", "hint", `${points[0].date} → ${points.at(-1).date}`));

  return box;
}

function weekBars(entry) {
  const { type } = view;
  const from = view.range === "custom" ? view.from : addDays(localDate(), -7 * { short_term: 4, medium_term: 26, long_term: 52 }[view.range]);
  const to = view.range === "custom" ? view.to : localDate();
  const weeks = weeklySnapshots(history, type, from, to);

  if (!weeks.length) return null;

  const values = weeklyValues(weeks, entry.key);
  const max = Math.max(...values, 1e-9);

  const box = el("div");
  box.append(el("span", "field-label", t("weeklyPresence")));

  const bars = el("div", "weeks");

  values.forEach((value, i) => {
    const bar = el("span", value ? "" : "zero");
    bar.style.height = `${value ? Math.max(8, (value / max) * 100) : 6}%`;

    const index = weeks[i].snapshot.keys.indexOf(entry.key);
    bar.title = `${weeks[i].week} · ${index < 0 ? t("notCharted") : `#${index + 1}`} · ${t("visitsCount", { count: weeks[i].snapshots.length })}`;

    bars.append(bar);
  });

  box.append(bars);

  return box;
}

function details(entry) {
  const box = el("div", "rank-details");

  if (entry.versions?.length > 1) {
    const list = el("ul", "version-notes");

    for (const v of entry.versions) {
      list.append(el("li", "", `${v.name} — ${v.album} · ${t("spotifyRank", { rank: v.spotifyRank })}`));
    }

    box.append(list);
  }

  if (entry.songs?.length) box.append(el("p", "hint", entry.songs.join(" · ")));

  const bars = weekBars(entry);
  if (bars) box.append(bars);

  if (view.range !== "custom") box.append(sparkline(history.trend(view.type, view.range, entry.key)));

  return box;
}

function noteFor(result) {
  const notes = [];
  const { entries, weeks, mode } = result;

  if (mode === "custom") {
    notes.push(t("customNote", { weeks }));
  } else if (mode === "stable") {
    notes.push(t("topNoteStable", { weeks }));
  } else if (mode === "collecting") {
    notes.push(t("topNoteCollecting", { weeks, min: MIN_WEEKS }));
  }

  if (view.type === "tracks" && mode !== "custom") {
    const merged = entries.filter(e => e.versions?.length > 1).length;
    if (merged) notes.push(t("topMerged", { count: merged }));
  }

  if (view.type === "albums" && mode !== "custom") notes.push(t("topAlbumsNote"));

  return notes.join(" ");
}

function renderList() {
  const list = $("topList");
  const result = chart();

  if (!result) {
    list.replaceChildren(el("li", "hint", view.loading ? t("loading") : t("topEmpty")));
    $("topNote").textContent = "";
    return;
  }

  const { entries } = result;

  $("topNote").textContent = noteFor(result);

  if (!entries.length) {
    list.replaceChildren(el("li", "hint", t(result.mode === "custom" ? "customEmpty" : "topEmpty")));
    return;
  }

  const previous = compareSnapshot();

  list.replaceChildren(...entries.map(entry => {
    const item = el("li", "rank-row");
    const row = el("button", "rank-main");
    row.type = "button";

    const img = el("img", view.type === "artists" ? "rank-thumb round" : "rank-thumb");
    img.src = entry.image || "";
    img.alt = "";
    img.loading = "lazy";

    const copy = el("span", "rank-copy");
    copy.append(el("b", "", entry.name));

    const subtitle = [entry.subtitle];
    if (entry.versions?.length > 1) subtitle.push(t("versionsBadge", { count: entry.versions.length }));
    if (entry.songs?.length) subtitle.push(t("songsCount", { count: entry.songs.length }));

    copy.append(el("small", "", subtitle.filter(Boolean).join(" · ")));

    row.append(
      el("span", "rank-number", String(entry.rank)),
      changeBadge(rankChange(entry, previous)),
      img,
      copy,
      steadinessPill(entry)
    );

    row.addEventListener("click", () => {
      view.expanded = view.expanded === entry.key ? null : entry.key;
      renderList();
    });

    item.append(row);
    if (view.expanded === entry.key) item.append(details(entry));

    return item;
  }));
}

function renderMethod() {
  $("dynamicCheck").checked = view.dynamic;
  $("stabilityControls").hidden = !view.dynamic;
  $("stabilityRange").value = view.kappa;
  $("stabilityOutput").textContent = `κ = ${view.kappa}`;

  // A concrete example: charting in 1 of 4 weeks gives CV = √3.
  $("stabilityHint").textContent =
    t("stabilityHint", { factor: (1 / (1 + view.kappa * Math.sqrt(3))).toFixed(2) });
}

function renderHistorySummary() {
  const snapshots = history.snapshots;

  $("historySummary").textContent = snapshots.length
    ? t("historySummary", { count: snapshots.length, from: snapshots[0].date, to: snapshots.at(-1).date })
    : t("historyEmpty");

  for (const id of ["historyJsonBtn", "historyCsvBtn", "historyClearBtn"]) {
    $(id).disabled = !snapshots.length;
  }
}

export function render() {
  const ready = signedIn();

  $("topSignIn").hidden = ready;
  $("topContent").hidden = !ready;
  $("topRefreshBtn").hidden = !ready;
  $("topToWallBtn").hidden = !ready;

  if (!ready) return;

  segmented($("topTypePicker"), TYPES, view.type, type => t(`top_${type}`), type => {
    view.type = type;
    view.expanded = null;
    show();
  });

  segmented($("topRangePicker"), RANGES, view.range, range => t(`range_${range}`), range => {
    view.range = range;
    view.expanded = null;
    show();
  });

  $("customRange").hidden = view.range !== "custom";
  $("rangeFrom").value = view.from;
  $("rangeTo").value = view.to;
  $("rangeTo").max = localDate();

  $("topToWallBtn").disabled = view.type === "artists";

  renderMethod();
  renderCompare();
  renderList();
  renderHistorySummary();
}

/** Show the view, loading the current chart if needed. */
export function show() {
  render();

  const missing =
    !cache.has(cacheKey("tracks", "short_term")) ||
    !cache.has(cacheKey("artists", "short_term")) ||
    (view.range !== "custom" && !cache.has(cacheKey(view.type, view.range)));

  if (signedIn() && missing) ensureLoaded();
}

// --------------------------------------------------
// Wiring
// --------------------------------------------------

function wallFromChart() {
  const result = chart("albums");
  if (!result?.entries.length) return;

  const data = cache.get(cacheKey("tracks", view.range));
  const rangeLabel = view.range === "custom" ? `${view.from} – ${view.to}` : t(`range_${view.range}`);

  ctx.makeWall({
    name: t("topWallName", { range: rangeLabel }),
    trackCount: result.entries.reduce((sum, album) => sum + (album.songs?.length || 1), 0),
    albums: result.entries.map(album => ({
      id: album.key,
      title: album.name,
      artist: album.subtitle,
      image: album.cover || album.image,
      spotifyUrl: album.url,
      count: album.songs?.length || 1,
      // Scores are fractional shares; scale them into whole weights.
      weight: Math.max(1, Math.round(album.score * 20)),
      hidden: false,
      manual: false,
      source: "spotify"
    })),
    tracks: data?.rawTracks.map(track => compactTrack(track)) || []
  });
}

export function initTop(context) {
  ctx = context;
  history = new RankHistory();

  $("topSignInBtn").onclick = () => ctx.startLogin({ kind: "top" });
  $("topRefreshBtn").onclick = () => ensureLoaded({ force: true });
  $("topToWallBtn").onclick = wallFromChart;

  $("topCompare").onchange = e => {
    view.compare = e.target.value;
    renderList();
  };

  $("dynamicCheck").onchange = e => {
    view.dynamic = e.target.checked;
    localStorage.setItem(DYNAMIC_KEY, view.dynamic ? "1" : "0");
    renderMethod();
    renderList();
  };

  $("stabilityRange").oninput = e => {
    view.kappa = Number(e.target.value);
    localStorage.setItem(STABILITY_KEY, String(view.kappa));
    renderMethod();
    renderList();
  };

  const onDates = () => {
    const from = $("rangeFrom").value;
    const to = $("rangeTo").value;
    if (!from || !to) return;

    [view.from, view.to] = from <= to ? [from, to] : [to, from];
    view.expanded = null;
    render();
  };

  $("rangeFrom").onchange = onDates;
  $("rangeTo").onchange = onDates;

  $("historyJsonBtn").onclick = () =>
    ctx.downloadBlob(`groove-history-${localDate()}.json`, new Blob([history.export()], { type: "application/json" }));

  $("historyCsvBtn").onclick = () =>
    // BOM so Excel opens UTF-8 names correctly.
    ctx.downloadBlob(`groove-history-${localDate()}.csv`, new Blob(["\ufeff" + history.exportCsv()], { type: "text/csv" }));

  $("historyImportInput").onchange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const added = history.import(await file.text());
      ctx.toast(t("historyImported", { count: added }));
      render();
    } catch {
      ctx.toast(t("historyInvalid"));
    } finally {
      e.target.value = "";
    }
  };

  $("historyClearBtn").onclick = () => {
    if (!confirm(t("clearConfirm"))) return;

    history.clear();
    view.compare = null;
    ctx.toast(t("historyCleared"));
    render();
  };
}
