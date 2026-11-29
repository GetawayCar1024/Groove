// src/analysis-view.js

import { analyzeTracks } from "./analysis.js";
import { t, getLanguage } from "./i18n.js";

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
}

const percent = (value, digits = 0) => `${(value * 100).toFixed(digits)}%`;

function formatNumber(value) {
  return Number(value).toLocaleString(getLanguage() === "zh" ? "zh-CN" : "en");
}

function formatDuration(ms) {
  const minutes = Math.round(ms / 60000);
  const h = Math.floor(minutes / 60);

  return h
    ? t("durationHours", { h: formatNumber(h), m: minutes % 60 })
    : t("durationMinutes", { m: minutes });
}

function formatClock(ms) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function panel(title, note = "") {
  const section = el("section", "card analysis-panel");
  const heading = el("div", "card-head");

  heading.append(el("b", "", title));
  if (note) heading.append(el("span", "muted", note));

  section.append(heading);

  return section;
}

/** Horizontal bars: rows of [label, value, extra?, image?]. */
function barList(rows, max) {
  const list = el("ol", "bar-list");

  for (const row of rows) {
    const item = el("li", "bar-row");

    if (row.image !== undefined) {
      const img = el("img", "bar-thumb");
      img.src = row.image || "";
      img.alt = "";
      img.loading = "lazy";
      item.append(img);
    }

    const body = el("div", "bar-body");
    const label = el("div", "bar-label");

    label.append(el("span", "bar-name", row.label));
    if (row.sub) label.append(el("small", "", row.sub));

    const track = el("div", "bar-track");
    const fill = el("div", "bar-fill");
    fill.style.width = `${max ? (row.value / max) * 100 : 0}%`;
    track.append(fill);

    body.append(label, track);
    item.append(body, el("span", "bar-value", row.valueText ?? String(row.value)));
    list.append(item);
  }

  return list;
}

/** Vertical histogram of [label, value] pairs. */
function histogram(pairs, labelOf = String) {
  const chart = el("div", "histogram");
  const max = Math.max(1, ...pairs.map(([, v]) => v));

  for (const [key, value] of pairs) {
    const column = el("div", "histogram-col");
    column.title = `${labelOf(key)}: ${value}`;

    const bar = el("div", "histogram-bar");
    bar.style.height = `${(value / max) * 100}%`;

    const barBox = el("div", "histogram-box");
    barBox.append(bar);

    column.append(el("span", "histogram-value", String(value)), barBox, el("span", "histogram-label", labelOf(key)));
    chart.append(column);
  }

  return chart;
}

// Months may have gaps; fill them so the axis is even.
function fillMonths(pairs) {
  if (pairs.length < 2) return pairs;

  const counts = new Map(pairs);
  const [startYear, startMonth] = pairs[0][0].split("-").map(Number);
  const [endYear, endMonth] = pairs.at(-1)[0].split("-").map(Number);
  const result = [];

  for (let y = startYear, m = startMonth; y < endYear || (y === endYear && m <= endMonth); m++) {
    if (m > 12) { m = 1; y++; }
    const key = `${y}-${String(m).padStart(2, "0")}`;
    result.push([key, counts.get(key) || 0]);
  }

  return result;
}

// Group months into quarters or years when there are too many to show.
function coarsen(pairs) {
  if (pairs.length <= 36) return pairs;

  const byYear = new Map();
  for (const [month, value] of pairs) {
    const year = month.slice(0, 4);
    byYear.set(year, (byYear.get(year) || 0) + value);
  }

  return [...byYear.entries()];
}

export function renderAnalysis({ name, tracks }) {
  const body = document.getElementById("analysisBody");
  const empty = document.getElementById("analysisEmpty");

  body.replaceChildren();

  if (!tracks?.length) {
    empty.hidden = false;
    empty.textContent = t(name ? "analysisNoTracks" : "analysisEmpty");
    return;
  }

  empty.hidden = true;

  const result = analyzeTracks(tracks);
  const { summary } = result;

  // Summary cards.
  const cards = el("div", "stat-grid");

  const card = (label, value) => {
    const box = el("div");
    box.append(el("small", "", label), el("b", "", value));
    cards.append(box);
  };

  card(t("stat_tracks"), formatNumber(summary.tracks));
  card(t("stat_songs"), formatNumber(summary.songs));
  card(t("stat_artists"), formatNumber(summary.artists));
  card(t("stat_albums"), formatNumber(summary.albums));
  card(t("stat_duration"), formatDuration(summary.totalMs));
  card(t("stat_average"), formatClock(summary.averageMs));
  card(t("stat_span"), summary.oldest ? `${summary.oldest}–${summary.newest}` : "—");
  card(t("stat_explicit"), percent(summary.explicitShare));

  body.append(cards);

  const notes = el("div", "insights");

  if (summary.duplicates > 0) {
    notes.append(el("p", "hint", t("songsMerged", { count: summary.duplicates })));
  }

  if (summary.artists > 10) {
    notes.append(el("p", "hint", t("concentration", {
      share: Math.round(summary.topTenArtistShare * 100),
      n: summary.effectiveArtists.toFixed(1)
    })));
  }

  body.append(notes);

  const grid = el("div", "analysis-grid");

  // Artists.
  const artists = panel(t("artistDist"), t("artistDistNote"));
  artists.append(barList(
    result.artists.map(a => ({
      label: a.name,
      sub: a.lead !== a.songs ? t("leadCount", { count: a.lead }) : "",
      value: a.songs,
      valueText: `${a.songs} · ${percent(a.songs / summary.songs)}`
    })),
    result.artists[0]?.songs
  ));

  // Albums.
  const albums = panel(t("albumDist"));
  albums.append(barList(
    result.albums.map(a => ({
      label: a.name,
      sub: a.artist,
      image: a.image,
      value: a.songs,
      valueText: t("songsCount", { count: a.songs })
    })),
    result.albums[0]?.songs
  ));

  grid.append(artists, albums);

  // Decades.
  if (result.decades.length) {
    const decades = panel(t("decadeDist"));
    decades.append(histogram(result.decades, decade => t("decadeLabel", { decade })));
    grid.append(decades);
  }

  // Release types.
  if (result.albumTypes.length) {
    const types = panel(t("albumTypeDist"));
    types.append(barList(
      result.albumTypes.map(([type, count]) => ({
        label: t(`type_${type}`),
        value: count,
        valueText: percent(count / summary.songs)
      })),
      result.albumTypes[0][1]
    ));
    grid.append(types);
  }

  // When songs were added (playlists and liked songs only).
  if (result.addedByMonth.length > 1) {
    const added = panel(t("addedDist"));
    added.classList.add("wide");
    added.append(histogram(coarsen(fillMonths(result.addedByMonth))));
    grid.append(added);
  }

  // Merged versions.
  if (result.duplicateSongs.length) {
    const dupes = panel(t("duplicatesHeading"));
    dupes.classList.add("wide");

    const list = el("ul", "dupe-list");

    for (const song of result.duplicateSongs.slice(0, 50)) {
      const item = el("li");
      item.append(el("b", "", song.name), el("small", "", ` · ${song.artist}`));

      const versions = el("ul");
      for (const v of song.versions) {
        versions.append(el("li", "", `${v.name} — ${v.album}${v.albumType ? ` (${t(`type_${v.albumType}`)})` : ""}`));
      }

      item.append(versions);
      list.append(item);
    }

    dupes.append(list);
    grid.append(dupes);
  }

  body.append(grid);
}
