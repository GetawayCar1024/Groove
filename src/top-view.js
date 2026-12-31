// src/top-view.js
//
// Top charts: the user's top songs, artists and albums with versions
// merged, re-ranked by how steadily they were played (see stats.js),
// custom date ranges from locally saved weekly data, a history browser,
// per-song history sheets and a multi-song comparison.

import {
  fetchTop,
  TIME_RANGES,
  isConnected,
  hasScope,
  NotConnectedError,
  MissingScopeError,
  NotAllowedError,
  compactTrack
} from "./spotify.js";

import {
  rankTopTracks,
  rankTopAlbums,
  rankTopArtists,
  rankWeight,
  RankHistory,
  rankChange,
  rankRows,
  summarizeRanks,
  localDate,
  withStability,
  customChart,
  weeklySnapshots,
  weeklyValues,
  stabilityOf,
  MIN_WEEKS,
  DEFAULT_STABILITY
} from "./stats.js";

import { openSheet } from "./sheet.js";
import { iconSvg } from "./icons.js";
import { t } from "./i18n.js";

const $ = id => document.getElementById(id);
const TYPES = ["tracks", "artists", "albums"];
const RANGES = [...TIME_RANGES, "custom"];
const STABILITY_KEY = "groove_stability";
const DYNAMIC_KEY = "groove_dynamic";
const RANGE_WEEKS = { short_term: 4, medium_term: 26, long_term: 52 };
const MAX_COMPARE = 6;
const SERIES_COLORS = ["#5e5ce6", "#ff9f0a", "#30b158", "#ff375f", "#32ade6", "#bf5af2"];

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
  historyDate: null, // set while browsing a past chart
  selecting: false,
  picked: new Set(),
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
const typeNoun = () => t(`noun_${view.type}`);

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

    if (error instanceof NotAllowedError) ctx.openAccount(error.message);
    else ctx.toast(error.message);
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
  if (view.historyDate && type === view.type) {
    const snapshot = history.find(type, historyRange(), view.historyDate);
    if (!snapshot) return { entries: [], weeks: 0, mode: "history" };

    const entries = pastOrder(snapshot, type, historyRange()).keys.map((key, i) => ({
      key,
      rank: i + 1,
      ...(history.itemInfo(type, key) || { name: key, subtitle: "", image: "", url: "" })
    }));

    return { entries, weeks: 0, mode: "history" };
  }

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
 * The ranking as Groove would have shown it on a saved day: that day's
 * order, re-ranked with the weekly data known by then.
 */
function pastOrder(snapshot, type = view.type, range = view.range) {
  const entries = snapshot.keys.map((key, i) => ({ key, name: key, rank: i + 1, score: rankWeight(i + 1) }));
  const { entries: ranked } = withStability(entries, history, type, range, strength(), snapshot.date);

  return { ...snapshot, keys: ranked.map(e => e.key) };
}

const historyRange = () => (view.range === "custom" ? "short_term" : view.range);

function compareSnapshot() {
  const { type, range } = view;
  const today = localDate();

  // Browsing a past chart: compare with the saved day before it.
  if (view.historyDate) {
    const before = history.previous(type, historyRange(), view.historyDate);
    return before ? pastOrder(before, type, historyRange()) : null;
  }

  if (range === "custom" || view.compare === "") return null;

  let snapshot = null;

  if (view.compare) {
    const chosen = history.find(type, range, view.compare);
    if (chosen && chosen.date !== today) snapshot = chosen;
  }

  snapshot ||= history.previous(type, range, today);

  return snapshot ? pastOrder(snapshot) : null;
}

/** Daily ranks of an entry (Groove's order on each saved day). */
function rankPoints(key, type = view.type, range = view.range) {
  const chartRange = range === "custom" ? "short_term" : range;

  return history.list(type, chartRange)
    .filter(s => range !== "custom" || (s.date >= view.from && s.date <= view.to))
    .map(s => {
      const index = pastOrder(s, type, chartRange).keys.indexOf(key);
      return { date: s.date, rank: index < 0 ? null : index + 1 };
    });
}

function stabilityWindow() {
  return view.range === "custom"
    ? { from: view.from, to: view.to }
    : { from: addDays(localDate(), -7 * RANGE_WEEKS[view.range]), to: localDate() };
}

// --------------------------------------------------
// Small renderers
// --------------------------------------------------

function changeText(change) {
  if (!change) return "";
  return change.type === "new" ? t("changeNew")
    : change.type === "out" ? t("changeOut")
    : change.type === "up" ? `▲${change.delta}`
    : change.type === "down" ? `▼${change.delta}`
    : "–";
}

function changeBadge(change) {
  const badge = el("span", "change", changeText(change));
  if (change) badge.classList.add(change.type);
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

function thumb(src, round = false) {
  const img = el("img", round ? "round" : "");
  img.src = src || "";
  img.alt = "";
  img.loading = "lazy";
  return img;
}

const ns = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

/**
 * Rank-over-time chart for one or more series: [{ color, points }].
 * Rank 1 is at the top; gaps where an entry wasn't in the chart.
 */
function rankChart(series, { height = 200 } = {}) {
  const dates = [...new Set(series.flatMap(s => s.points.map(p => p.date)))].sort();
  const ranks = series.flatMap(s => s.points.map(p => p.rank)).filter(Boolean);

  if (dates.length < 2 || !ranks.length) return el("p", "hint", t("trendNeedMore"));

  const width = 640;
  const left = 36;
  const right = 12;
  const top = 12;
  const bottom = 26;
  const worst = Math.max(10, ...ranks);
  const x = i => left + (i / (dates.length - 1)) * (width - left - right);
  const y = rank => top + ((rank - 1) / (worst - 1)) * (height - top - bottom);

  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart", role: "img" });

  // Horizontal grid at a few readable ranks.
  const grid = svgEl("g", { class: "grid" });
  const axis = svgEl("g", { class: "axis" });
  const ticks = [1, 10, 25, 50, 100].filter(r => r <= worst);
  if (!ticks.includes(worst)) ticks.push(worst);

  for (const rank of ticks) {
    grid.append(svgEl("line", { x1: left, x2: width - right, y1: y(rank), y2: y(rank) }));
    const label = svgEl("text", { x: left - 8, y: y(rank) + 4, "text-anchor": "end" });
    label.textContent = `#${rank}`;
    axis.append(label);
  }

  const dateLabels = dates.length > 2 ? [0, Math.floor((dates.length - 1) / 2), dates.length - 1] : [0, 1];

  for (const i of dateLabels) {
    const label = svgEl("text", {
      x: x(i),
      y: height - 6,
      "text-anchor": i === 0 ? "start" : i === dates.length - 1 ? "end" : "middle"
    });
    label.textContent = dates[i].slice(5);
    axis.append(label);
  }

  svg.append(grid, axis);

  for (const { color, points, label } of series) {
    const byDate = new Map(points.map(p => [p.date, p.rank]));
    let segment = [];

    const flush = () => {
      if (segment.length > 1) svg.append(svgEl("polyline", { points: segment.join(" "), stroke: color }));
      segment = [];
    };

    dates.forEach((date, i) => {
      const rank = byDate.get(date);
      if (!rank) return flush();

      segment.push(`${x(i).toFixed(1)},${y(rank).toFixed(1)}`);

      const dot = svgEl("circle", { cx: x(i).toFixed(1), cy: y(rank).toFixed(1), r: 3.5, fill: color });
      const title = svgEl("title");
      title.textContent = `${label ? `${label} · ` : ""}${date} · #${rank}`;
      dot.append(title);
      svg.append(dot);
    });

    flush();
  }

  return svg;
}

function weekBars(key) {
  const { from, to } = stabilityWindow();
  const weeks = weeklySnapshots(history, view.type, from, to);

  if (!weeks.length) return null;

  const values = weeklyValues(weeks, key);
  const max = Math.max(...values, 1e-9);
  const bars = el("div", "weeks");

  values.forEach((value, i) => {
    const bar = el("span", value ? "" : "zero");
    bar.style.height = `${value ? Math.max(10, (value / max) * 100) : 8}%`;

    const index = weeks[i].snapshot.keys.indexOf(key);
    bar.title = `${weeks[i].week} · ${index < 0 ? t("notCharted") : `#${index + 1}`} · ${t("visitsCount", { count: weeks[i].snapshots.length })}`;

    bars.append(bar);
  });

  const box = el("div");
  const axis = el("div", "week-axis");
  axis.append(el("span", "", weeks[0].week), el("span", "", t("weeksCount", { count: weeks.length })), el("span", "", weeks.at(-1).week));
  box.append(bars, axis);

  return { bars: box, stability: stabilityOf(values, strength() || view.kappa) };
}

function table(headers, rows) {
  const wrap = el("div", "table-wrap");
  const node = el("table", "table");
  const head = el("tr");

  for (const h of headers) {
    const th = el("th", h.className || "", h.label);
    head.append(th);
  }

  const thead = el("thead");
  thead.append(head);

  const tbody = el("tbody");
  for (const cells of rows) {
    const tr = el("tr");
    cells.forEach((cell, i) => {
      const td = el("td", headers[i].className || "");
      if (cell instanceof Node) td.append(cell);
      else td.textContent = cell ?? "";
      tr.append(td);
    });
    tbody.append(tr);
  }

  node.append(thead, tbody);
  wrap.append(node);

  return wrap;
}

const rankBadge = rank => el("span", rank ? "rank-badge" : "rank-badge none", rank ? `#${rank}` : t("notCharted"));

function nameCell(info, round = false) {
  const cell = el("div", "name-cell");
  const copy = el("span");
  copy.append(document.createTextNode(info.name || ""));
  if (info.subtitle) copy.append(el("small", "", info.subtitle));
  cell.append(thumb(info.image, round), copy);
  return cell;
}

// --------------------------------------------------
// Sheets
// --------------------------------------------------

/** History of one song / artist / album, in a sheet. */
function openItemSheet(entry) {
  const points = rankPoints(entry.key);
  const summary = summarizeRanks(points);
  const round = view.type === "artists";

  const head = el("div", "detail-head");
  const copy = el("div");
  copy.append(el("h2", "", entry.name));
  if (entry.subtitle) copy.append(el("p", "muted", entry.subtitle));
  head.append(thumb(entry.image, round), copy);

  const chips = el("div", "chips");
  const chip = (label, value) => {
    const box = el("div", "chip");
    box.append(el("small", "", label), el("b", "", value));
    chips.append(box);
  };

  chip(t("statCurrent"), `#${entry.rank}`);
  chip(t("statBest"), summary.best ? `#${summary.best}` : "—");
  chip(t("statAverage"), summary.average ? `#${summary.average.toFixed(1)}` : "—");
  chip(t("statCharted"), `${summary.charted}/${summary.days}`);

  const body = [head, chips];

  if (entry.versions?.length > 1) {
    body.push(el("p", "section-label", t("versionsHeading")));
    body.push(table(
      [{ label: t("colVersion") }, { label: t("colAlbum") }, { label: t("colSpotifyRank"), className: "num" }],
      entry.versions.map(v => [v.name, v.album, `#${v.spotifyRank}`])
    ));
  }

  if (entry.songs?.length) {
    body.push(el("p", "section-label", t("albumSongs")));
    body.push(el("p", "hint", entry.songs.join(" · ")));
  }

  const weekly = weekBars(entry.key);
  if (weekly) {
    body.push(el("p", "section-label", t("weeklyPresence")));
    body.push(weekly.bars);
  }

  body.push(el("p", "section-label", t("rankTrend")));
  body.push(rankChart([{ color: "var(--accent)", points }]));

  if (points.length) {
    body.push(el("p", "section-label", t("historyTable")));
    body.push(table(
      [{ label: t("colDate") }, { label: t("colRank"), className: "num" }, { label: t("colChange"), className: "num" }],
      rankRows(points).map(row => [row.date, rankBadge(row.rank), changeBadge(row.change)])
    ));
  }

  openSheet({ title: t("itemSheetTitle", { noun: typeNoun() }), subtitle: t(`range_${view.range}`), body, size: "wide" });
}

/** Compare the picked entries over time. */
function openCompareSheet() {
  const entries = (chart()?.entries || []).filter(e => view.picked.has(e.key));

  if (entries.length < 2) {
    ctx.toast(t("pickAtLeastTwo"));
    return;
  }

  const series = entries.map((entry, i) => ({
    entry,
    color: SERIES_COLORS[i % SERIES_COLORS.length],
    label: entry.name,
    points: rankPoints(entry.key)
  }));

  const { from, to } = stabilityWindow();
  const weeks = weeklySnapshots(history, view.type, from, to);

  const rows = series.map(({ entry, color, points }) => {
    const summary = summarizeRanks(points);
    const s = weeks.length ? stabilityOf(weeklyValues(weeks, entry.key), strength() || view.kappa) : null;

    const name = nameCell(entry, view.type === "artists");
    const dot = el("span", "legend-dot");
    dot.style.background = color;
    name.prepend(dot);

    return [
      name,
      rankBadge(entry.rank),
      summary.best ? `#${summary.best}` : "—",
      summary.average ? `#${summary.average.toFixed(1)}` : "—",
      `${summary.charted}/${summary.days}`,
      s ? `×${s.factor.toFixed(2)}` : "—"
    ];
  });

  const num = { className: "num" };

  openSheet({
    title: t("compareTitle", { count: entries.length }),
    subtitle: `${t(`top_${view.type}`)} · ${t(`range_${view.range}`)}`,
    size: "wide",
    body: [
      rankChart(series, { height: 240 }),
      el("p", "section-label", t("compareTable")),
      table(
        [
          { label: typeNoun() },
          { label: t("statCurrent"), ...num },
          { label: t("statBest"), ...num },
          { label: t("statAverage"), ...num },
          { label: t("statCharted"), ...num },
          { label: t("statStability"), ...num }
        ],
        rows
      ),
      el("p", "hint", t("compareNote"))
    ]
  });
}

/** Choose how an imported history file is combined with local data. */
function openImportSheet(text) {
  let info;

  try {
    info = history.inspect(text);
  } catch {
    ctx.toast(t("historyInvalid"));
    return;
  }

  const options = [
    ["keep", "mergeKeep", "mergeKeepText"],
    ["overwrite", "mergeOverwrite", "mergeOverwriteText"],
    ["replace", "mergeReplace", "mergeReplaceText"]
  ];

  const list = el("div", "option-list");

  options.forEach(([value, title, text], i) => {
    const option = el("label", "option");
    const input = el("input");
    input.type = "radio";
    input.name = "importMode";
    input.value = value;
    input.checked = i === 0;

    const copy = el("span");
    copy.append(el("b", "", t(title)), el("small", "", t(text)));

    option.append(input, copy);
    list.append(option);
  });

  const summary = el("p", "hint", t("importSummary", info));

  openSheet({
    title: t("importHistoryTitle"),
    subtitle: info.from ? `${info.from} – ${info.to}` : "",
    body: [summary, list],
    actions: [
      { label: t("cancel"), kind: "plain" },
      {
        label: t("importHistory"),
        kind: "primary",
        onClick: () => {
          const mode = list.querySelector("input:checked").value;

          if (mode === "replace" && history.snapshots.length && !confirm(t("replaceConfirm"))) return false;

          const result = history.import(text, mode);
          view.compare = null;
          ctx.toast(t("historyImported", result));
          render();
        }
      }
    ]
  });
}

// --------------------------------------------------
// List
// --------------------------------------------------

function noteFor(result) {
  const notes = [];
  const { entries, weeks, mode } = result;

  if (mode === "history") {
    const before = compareSnapshot();
    return before ? t("historyComparedWith", { date: before.date }) : t("historyFirstDay");
  }

  if (mode === "custom") notes.push(t("customNote", { weeks }));
  else if (mode === "stable") notes.push(t("topNoteStable", { weeks }));
  else if (mode === "collecting") notes.push(t("topNoteCollecting", { weeks, min: MIN_WEEKS }));

  if (view.type === "tracks" && mode !== "custom") {
    const merged = entries.filter(e => e.versions?.length > 1).length;
    if (merged) notes.push(t("topMerged", { count: merged }));
  }

  if (view.type === "albums" && mode !== "custom") notes.push(t("topAlbumsNote"));

  return notes.join(" ");
}

function renderSelectBar() {
  const count = view.picked.size;

  $("selectBar").hidden = !view.selecting;
  $("selectCount").textContent = t("pickedCount", { count, max: MAX_COMPARE });
  $("selectCompareBtn").disabled = count < 2;
  $("selectModeBtn").classList.toggle("tinted", view.selecting);
}

function renderList() {
  const list = $("topList");
  const result = chart();

  list.classList.toggle("selecting", view.selecting);
  renderSelectBar();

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

    const copy = el("span", "rank-copy");
    copy.append(el("b", "", entry.name));

    const subtitle = [entry.subtitle];
    if (entry.versions?.length > 1) subtitle.push(t("versionsBadge", { count: entry.versions.length }));
    if (entry.songs?.length) subtitle.push(t("songsCount", { count: entry.songs.length }));
    copy.append(el("small", "", subtitle.filter(Boolean).join(" · ")));

    const img = thumb(entry.image, view.type === "artists");
    img.classList.add("rank-thumb");

    if (view.selecting) {
      const pick = el("span", "pick");
      pick.innerHTML = iconSvg("check");
      row.append(pick);
      row.classList.toggle("picked", view.picked.has(entry.key));
    }

    row.append(el("span", "rank-number", String(entry.rank)), changeBadge(rankChange(entry, previous)), img, copy, steadinessPill(entry));

    row.addEventListener("click", () => {
      if (!view.selecting) return openItemSheet(entry);

      if (view.picked.has(entry.key)) view.picked.delete(entry.key);
      else if (view.picked.size < MAX_COMPARE) view.picked.add(entry.key);
      else ctx.toast(t("pickLimit", { max: MAX_COMPARE }));

      renderList();
    });

    item.append(row);
    return item;
  }));
}

// --------------------------------------------------
// View
// --------------------------------------------------

function renderCompare() {
  const select = $("topCompare");
  const today = localDate();
  const dates = view.range === "custom" ? [] : history.dates(view.type, view.range).filter(d => d !== today);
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

function renderHistoryBar() {
  const dates = history.dates(view.type, historyRange());

  // The date may not exist for another chart type: use its latest day.
  if (view.historyDate && !dates.includes(view.historyDate)) view.historyDate = dates[0] || null;

  const browsing = !!view.historyDate;

  $("historyBar").hidden = !browsing;
  $("topCompare").closest(".select-label").hidden = browsing;
  $("historyBrowseBtn").classList.toggle("primary", browsing);
  $("historyBrowseBtn").classList.toggle("tinted", !browsing);

  if (!browsing) return;

  const select = $("historyDateSelect");
  select.replaceChildren(...dates.map(date => {
    const option = el("option", "", date);
    option.value = date;
    return option;
  }));
  select.value = view.historyDate;
}

function enterHistory() {
  const range = historyRange();
  const dates = history.dates(view.type, range);

  if (!dates.length) {
    ctx.toast(t("historyEmpty"));
    return;
  }

  if (view.range === "custom") view.range = range;
  view.historyDate = dates[0];
  render();
  $("topList").closest(".card").scrollIntoView({ behavior: "smooth", block: "start" });
}

function exitHistory() {
  view.historyDate = null;
  show();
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

  for (const id of ["historyJsonBtn", "historyCsvBtn", "historyClearBtn", "historyBrowseBtn"]) {
    $(id).disabled = !snapshots.length;
  }
}

export function render() {
  const ready = signedIn();

  $("topSignIn").hidden = ready;
  $("topContent").hidden = !ready;
  $("topRefreshBtn").hidden = !ready;
  $("topToWallBtn").hidden = !ready;

  if (!ready) {
    $("selectBar").hidden = true;
    return;
  }

  segmented($("topTypePicker"), TYPES, view.type, type => t(`top_${type}`), type => {
    view.type = type;
    view.picked.clear();
    show();
  });

  segmented($("topRangePicker"), RANGES, view.range, range => t(`range_${range}`), range => {
    view.range = range;
    show();
  });

  renderHistoryBar();

  $("customRange").hidden = view.range !== "custom" || !!view.historyDate;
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

/** Leaving the view: drop selection mode so its bar doesn't linger. */
export function hide() {
  view.selecting = false;
  view.picked.clear();
  $("selectBar").hidden = true;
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
    // Covers are album covers either way; named after the chart it came from.
    name: t(view.type === "albums" ? "topWallAlbums" : "topWallSongs", { range: rangeLabel }),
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
  $("historyBrowseBtn").onclick = () => (view.historyDate ? exitHistory() : enterHistory());
  $("historyExitBtn").onclick = exitHistory;
  $("historyDateSelect").onchange = e => {
    view.historyDate = e.target.value;
    renderList();
  };

  $("topCompare").onchange = e => {
    view.compare = e.target.value;
    renderList();
  };

  $("selectModeBtn").onclick = () => {
    view.selecting = !view.selecting;
    if (!view.selecting) view.picked.clear();
    renderList();
  };

  $("selectCancelBtn").onclick = () => {
    view.selecting = false;
    view.picked.clear();
    renderList();
  };

  $("selectCompareBtn").onclick = openCompareSheet;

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
      openImportSheet(await file.text());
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
