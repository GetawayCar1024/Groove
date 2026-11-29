// src/stats.js
//
// Top charts from Spotify's "top items", with two fixes over the raw
// lists:
//
// 1. Versions of the same song (single, album, remaster, edit...) are
//    merged. Spotify ranks each version separately, which both splits
//    a song's listening and lets one song take several places.
//
// 2. Rankings are snapshotted locally, so changes over time can be
//    shown and exported.
//
// Scoring. Spotify only gives an order, not play counts. Listening is
// close to a power law, so a position r is mapped to an estimated share
//     w(r) = r^-ZIPF_EXPONENT
// Merged songs add up the shares of their versions and are re-ranked.
// Albums are ranked by the summed shares of their songs; a song heard
// as a single counts toward the album it also appears on.

import { groupSongs, songTitleKey, trackArtists } from "./songs.js";
import { normalizeTitle, primaryArtist } from "./merge.js";

export const ZIPF_EXPONENT = 0.8;

export const rankWeight = rank => Math.pow(rank, -ZIPF_EXPONENT);

const imageOf = images => images?.[1]?.url || images?.[0]?.url || "";

function albumKey(album) {
  const title = normalizeTitle(album?.name);
  return title
    ? `${primaryArtist(album.artists?.[0]?.name || "")}|${title}`
    : album?.id || "";
}

/**
 * @param items Spotify track objects in Spotify's order (best first)
 * @returns songs ranked by merged score
 */
export function rankTopTracks(items) {
  const tracks = items.map((item, i) => ({
    id: item.id,
    name: item.name,
    artists: item.artists || [],
    isrc: item.external_ids?.isrc || "",
    album: item.album,
    url: item.external_urls?.spotify || "",
    spotifyRank: i + 1
  }));

  const songs = groupSongs(tracks).map(indexes => {
    const versions = indexes.map(i => tracks[i]).sort((a, b) => a.spotifyRank - b.spotifyRank);
    const best = versions[0];

    // The album version, if one of the versions is on an album.
    const home =
      versions.find(v => v.album?.album_type === "album") ||
      versions.find(v => v.album?.album_type === "compilation") ||
      best;

    // Named after the album version, whose title is usually the plain one.
    return {
      key: songTitleKey(best),
      name: home.name,
      subtitle: trackArtists(best).join(", "),
      image: imageOf(home.album?.images),
      url: home.url,
      score: versions.reduce((sum, v) => sum + rankWeight(v.spotifyRank), 0),
      album: home.album,
      versions: versions.map(v => ({
        name: v.name,
        album: v.album?.name || "",
        albumType: v.album?.album_type || "",
        spotifyRank: v.spotifyRank
      }))
    };
  });

  return rankByScore(songs);
}

function rankByScore(entries) {
  return entries
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map((entry, i) => ({ ...entry, rank: i + 1 }));
}

/** Albums ranked by the merged songs on them. */
export function rankTopAlbums(songs) {
  const albums = new Map();

  for (const song of songs) {
    const key = albumKey(song.album);
    if (!key) continue;

    if (!albums.has(key)) {
      albums.set(key, {
        key,
        name: song.album.name,
        subtitle: (song.album.artists || []).map(a => a.name).join(", "),
        image: imageOf(song.album.images),
        cover: song.album.images?.[0]?.url || "",
        url: song.album.external_urls?.spotify || "",
        score: 0,
        songs: []
      });
    }

    const album = albums.get(key);
    album.score += song.score;
    album.songs.push(song.name);
  }

  return rankByScore([...albums.values()]);
}

export function rankTopArtists(items) {
  return items.map((artist, i) => ({
    key: artist.id,
    name: artist.name,
    subtitle: "",
    image: imageOf(artist.images),
    url: artist.external_urls?.spotify || "",
    score: rankWeight(i + 1),
    rank: i + 1
  }));
}

// --------------------------------------------------
// History
// --------------------------------------------------

const HISTORY_KEY = "groove_history";
const LEGACY_KEYS = ["crate_history"];
const FORMAT = "groove-history";
const FORMATS = [FORMAT, "crate-history"];

export function localDate(date = new Date()) {
  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function emptyHistory() {
  return { format: FORMAT, version: 1, items: {}, snapshots: [] };
}

/**
 * Snapshots store only keys; names and images live once in `items`,
 * which keeps months of daily snapshots small enough for localStorage.
 */
export class RankHistory {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = this.load();
  }

  load() {
    for (const key of [HISTORY_KEY, ...LEGACY_KEYS]) {
      try {
        const data = JSON.parse(this.storage.getItem(key) || "null");
        if (FORMATS.includes(data?.format) && Array.isArray(data.snapshots)) {
          return { ...data, format: FORMAT };
        }
      } catch {
        // Corrupt: try the next key, or start over.
      }
    }

    return emptyHistory();
  }

  persist() {
    this.storage.setItem(HISTORY_KEY, JSON.stringify(this.data));
  }

  get snapshots() {
    return this.data.snapshots;
  }

  /** Save today's ranking for a type and range, replacing an earlier one from today. */
  record(type, range, entries, now = new Date()) {
    const date = localDate(now);

    // Another tab may have saved since we loaded; don't overwrite it.
    this.data = this.load();

    for (const entry of entries) {
      this.data.items[`${type}:${entry.key}`] = {
        name: entry.name,
        subtitle: entry.subtitle,
        image: entry.image,
        url: entry.url
      };
    }

    this.data.snapshots = this.data.snapshots.filter(
      s => !(s.type === type && s.range === range && s.date === date)
    );

    this.data.snapshots.push({
      date,
      takenAt: now.toISOString(),
      type,
      range,
      keys: entries.map(entry => entry.key)
    });

    this.data.snapshots.sort((a, b) => a.date.localeCompare(b.date));
    this.persist();
  }

  list(type, range) {
    return this.data.snapshots.filter(s => s.type === type && s.range === range);
  }

  /** The latest snapshot from before `date` (default: today). */
  previous(type, range, date = localDate()) {
    return this.list(type, range).filter(s => s.date < date).at(-1) || null;
  }

  find(type, range, date) {
    return this.list(type, range).find(s => s.date === date) || null;
  }

  /** Rank of each key per snapshot date (null when not in that chart). */
  trend(type, range, key) {
    return this.list(type, range).map(s => {
      const index = s.keys.indexOf(key);
      return { date: s.date, rank: index < 0 ? null : index + 1 };
    });
  }

  itemInfo(type, key) {
    return this.data.items[`${type}:${key}`] || null;
  }

  export() {
    return JSON.stringify(this.data, null, 2);
  }

  exportCsv() {
    const rows = [["date", "type", "range", "rank", "name", "subtitle", "url"]];

    for (const s of this.data.snapshots) {
      s.keys.forEach((key, i) => {
        const info = this.itemInfo(s.type, key) || {};
        rows.push([s.date, s.type, s.range, i + 1, info.name || key, info.subtitle || "", info.url || ""]);
      });
    }

    const cell = value => {
      const text = String(value ?? "");
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };

    return rows.map(row => row.map(cell).join(",")).join("\n");
  }

  /** Merge an exported file; existing snapshots for the same day win. Returns how many were added. */
  import(text) {
    const incoming = JSON.parse(text);

    if (!FORMATS.includes(incoming?.format) || !Array.isArray(incoming.snapshots)) {
      throw new Error("invalid history file");
    }

    const id = s => `${s.date}|${s.type}|${s.range}`;
    const existing = new Set(this.data.snapshots.map(id));
    let added = 0;

    for (const snapshot of incoming.snapshots) {
      if (!snapshot?.date || !Array.isArray(snapshot.keys) || existing.has(id(snapshot))) continue;
      this.data.snapshots.push(snapshot);
      existing.add(id(snapshot));
      added++;
    }

    this.data.items = { ...incoming.items, ...this.data.items };
    this.data.snapshots.sort((a, b) => a.date.localeCompare(b.date));
    this.persist();

    return added;
  }

  clear() {
    this.data = emptyHistory();
    this.persist();
  }
}

// --------------------------------------------------
// Stability
// --------------------------------------------------
//
// Spotify's charts reflect total listening. To reward songs you play
// steadily over songs you binged for a week, Groove looks at the
// "last 4 weeks" chart it saves every day you visit:
//
//   1. Every visit saves a snapshot (one per day); group them by
//      calendar week.
//   2. A song's weekly value x_w is its average share w(rank) over all
//      of that week's snapshots (0 for a day it wasn't in the top 100).
//   3. Its variability is the coefficient of variation CV = σ / μ of
//      those weekly values: 0 when equally present every week, high
//      when it spiked in one week and vanished in the others.
//   4. The score is multiplied by 1 / (1 + κ·CV). κ is the "stability
//      weight" the user picks; κ = 0 is Spotify's ranking unchanged.
//
// CV divides by the mean, so a song is judged by how even its weeks
// are, not by how popular it is (popularity is already in the score).
// Weeks without a visit are unknown, not zero, so they are skipped.

export const MIN_WEEKS = 3;
export const DEFAULT_STABILITY = 0.5;

const RANGE_WEEKS = { short_term: 4, medium_term: 26, long_term: 52 };

function addDays(date, days) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function weekStart(date) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}

/**
 * The "last 4 weeks" snapshots between `from` and `to`, grouped by
 * week, oldest first: [{ week, snapshots, snapshot (latest) }].
 */
export function weeklySnapshots(history, type, from, to) {
  const byWeek = new Map();

  for (const snapshot of history.list(type, "short_term")) {
    if (snapshot.date < from || snapshot.date > to) continue;

    const week = weekStart(snapshot.date);
    if (!byWeek.has(week)) byWeek.set(week, []);
    byWeek.get(week).push(snapshot);
  }

  return [...byWeek.entries()].map(([week, snapshots]) => ({
    week,
    snapshots,
    snapshot: snapshots.at(-1)
  }));
}

const shareIn = (snapshot, key) => {
  const index = snapshot.keys.indexOf(key);
  return index < 0 ? 0 : rankWeight(index + 1);
};

/** A song's value for each week: its average share over that week's visits. */
export function weeklyValues(weeks, key) {
  return weeks.map(({ snapshots }) =>
    snapshots.reduce((sum, s) => sum + shareIn(s, key), 0) / snapshots.length
  );
}

export function stabilityOf(values, kappa) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const present = values.filter(v => v > 0).length;

  // Never seen in a weekly chart: as uneven as appearing in one week.
  const cv = mean > 0
    ? Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n) / mean
    : Math.sqrt(Math.max(n - 1, 0));

  return { mean, cv, present, weeks: n, factor: 1 / (1 + kappa * cv) };
}

function applyFactors(entries, weeks, kappa, baseOf) {
  return rankByScore(entries.map(entry => {
    const stability = stabilityOf(weeklyValues(weeks, entry.key), kappa);

    return {
      ...entry,
      baseScore: baseOf(entry, stability),
      stability,
      score: baseOf(entry, stability) * stability.factor
    };
  }));
}

/**
 * Re-rank one of Spotify's charts (already merged) by stability, using
 * the weeks of local data inside that chart's time range.
 * Returns { entries, weeks } — unchanged entries when there are fewer
 * than MIN_WEEKS weeks of data.
 */
export function withStability(entries, history, type, range, kappa, today = localDate()) {
  const from = addDays(today, -7 * RANGE_WEEKS[range]);
  const weeks = weeklySnapshots(history, type, from, today);

  if (weeks.length < MIN_WEEKS || kappa <= 0) return { entries, weeks: weeks.length };

  return {
    entries: applyFactors(entries, weeks, kappa, entry => entry.score),
    weeks: weeks.length
  };
}

/**
 * A chart for any date range, built only from local weekly snapshots:
 * the base score is the average weekly share, then the stability
 * factor applies as above.
 */
export function customChart(history, type, from, to, kappa) {
  const weeks = weeklySnapshots(history, type, from, to);
  const keys = new Set(weeks.flatMap(({ snapshots }) => snapshots.flatMap(s => s.keys)));

  const entries = [...keys].map(key => {
    const info = history.itemInfo(type, key) || {};
    return { key, name: info.name || key, subtitle: info.subtitle || "", image: info.image || "", url: info.url || "", score: 0 };
  });

  return {
    entries: applyFactors(entries, weeks, Math.max(0, kappa), (_, s) => s.mean),
    weeks: weeks.length
  };
}

/** Movement of an entry compared with a previous snapshot. */
export function rankChange(entry, previous) {
  if (!previous) return null;

  const index = previous.keys.indexOf(entry.key);

  if (index < 0) return { type: "new" };

  const delta = index + 1 - entry.rank;

  return delta > 0 ? { type: "up", delta } : delta < 0 ? { type: "down", delta: -delta } : { type: "same" };
}
