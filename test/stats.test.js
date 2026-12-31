import test from "node:test";
import assert from "node:assert/strict";

import { normalizeSongTitle, groupSongs } from "../src/songs.js";
import { analyzeTracks } from "../src/analysis.js";
import {
  rankTopTracks,
  rankTopAlbums,
  rankWeight,
  RankHistory,
  rankChange
} from "../src/stats.js";

test("version markers are stripped from song titles, other recordings are not", () => {
  assert.equal(normalizeSongTitle("Shivers - Radio Edit"), "shivers");
  assert.equal(normalizeSongTitle("Blinding Lights (feat. X) [2020 Remaster]"), "blinding lights");
  assert.equal(normalizeSongTitle("Song - Single Version"), "song");
  assert.equal(normalizeSongTitle("Song - 2011 Remastered Version"), "song");

  assert.notEqual(normalizeSongTitle("Song - Live at Wembley"), "song");
  assert.notEqual(normalizeSongTitle("Song (Acoustic)"), "song");
  assert.notEqual(normalizeSongTitle("Song - Remix"), "song");
  assert.notEqual(normalizeSongTitle("Song (Remix Edit)"), "song");
});

const artist = name => ({ id: name.toLowerCase(), name });

test("tracks are grouped by ISRC or by title and primary artist", () => {
  const tracks = [
    { id: "1", name: "Song", artists: [artist("A")], isrc: "X1" },
    { id: "2", name: "Totally Different Name", artists: [artist("A")], isrc: "X1" },
    { id: "3", name: "Song - Single Version", artists: [artist("A")], isrc: "X2" },
    { id: "4", name: "Song", artists: [artist("B")], isrc: "" },
    { id: "5", name: "Song - Live", artists: [artist("A")], isrc: "" }
  ];

  assert.deepEqual(groupSongs(tracks), [[0, 1, 2], [3], [4]]);
});

// --- Top charts ---------------------------------------------------------

const album = (name, type, who = "A") => ({
  id: `${name}-${type}`,
  name,
  album_type: type,
  artists: [artist(who)],
  images: [{ url: `${name}.jpg` }]
});

const track = (id, name, alb, isrc = "") => ({
  id,
  name,
  artists: alb.artists,
  album: alb,
  external_ids: { isrc }
});

test("single and album versions merge into one higher-ranked song", () => {
  const lp = album("Record", "album");
  const single = album("Hit", "single");

  const items = [
    track("a", "Other 1", lp),
    track("b", "Hit", single, "ISRC-HIT"),
    track("c", "Other 2", lp),
    track("d", "Other 3", lp),
    track("e", "Hit", lp, "ISRC-HIT")
  ];

  const songs = rankTopTracks(items);

  assert.equal(songs.length, 4, "the two Hit versions are one entry");

  const hit = songs.find(s => s.name === "Hit");

  // 2^-0.8 + 5^-0.8 ≈ 0.85: above rank 3 (≈ 0.42), below rank 1 (= 1).
  assert.equal(hit.rank, 2, "versions add up");
  assert.equal(songs[0].name, "Other 1");
  assert.ok(Math.abs(hit.score - (rankWeight(2) + rankWeight(5))) < 1e-12);
  assert.deepEqual(hit.versions.map(v => v.spotifyRank), [2, 5]);
  assert.equal(hit.album.album_type, "album", "credited to the album, not the single");

  // Ranks stay contiguous.
  assert.deepEqual(songs.map(s => s.rank), [1, 2, 3, 4]);
});

test("albums collect the scores of their songs across editions", () => {
  const lp = album("Record", "album");
  const deluxe = album("Record (Deluxe Edition)", "album");
  const other = album("Else", "album", "B");

  const albums = rankTopAlbums(
    rankTopTracks([track("1", "y", lp), track("2", "x", other), track("3", "z", deluxe)])
  );

  assert.equal(albums[0].name, "Record", "standard and deluxe are one album");
  assert.deepEqual(albums[0].songs.sort(), ["y", "z"]);
});

// --- History ------------------------------------------------------------

function memoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k)
  };
}

const entries = keys => keys.map((key, i) => ({ key, name: key.toUpperCase(), rank: i + 1 }));

test("history keeps one snapshot per day and reports movement", () => {
  const history = new RankHistory(memoryStorage());

  history.record("tracks", "short_term", entries(["a", "b", "c"]), new Date(2026, 10, 1, 10));
  history.record("tracks", "short_term", entries(["a", "c", "b"]), new Date(2026, 10, 1, 20));
  history.record("tracks", "short_term", entries(["c", "a", "d"]), new Date(2026, 10, 2, 9));

  assert.equal(history.list("tracks", "short_term").length, 2, "same day replaced");

  const previous = history.previous("tracks", "short_term", "2026-11-02");
  const today = entries(["c", "a", "d"]);

  assert.deepEqual(rankChange(today[0], previous), { type: "up", delta: 1 });
  assert.deepEqual(rankChange(today[1], previous), { type: "down", delta: 1 });
  assert.deepEqual(rankChange(today[2], previous), { type: "new" });

  assert.deepEqual(history.trend("tracks", "short_term", "b"), [
    { date: "2026-11-01", rank: 3 },
    { date: "2026-11-02", rank: null }
  ]);
});

test("history exports and imports without duplicating days", () => {
  const first = new RankHistory(memoryStorage());
  first.record("artists", "long_term", entries(["x", "y"]), new Date(2026, 0, 5));

  const second = new RankHistory(memoryStorage());
  second.record("artists", "long_term", entries(["y", "x"]), new Date(2026, 0, 6));

  assert.deepEqual(second.import(first.export()), { added: 1, replaced: 0 });
  assert.deepEqual(second.import(first.export()), { added: 0, replaced: 0 }, "importing twice adds nothing");
  assert.equal(second.list("artists", "long_term").length, 2);

  const csv = second.exportCsv().split("\n");
  assert.equal(csv[0], "date,type,range,rank,name,subtitle,url");
  assert.equal(csv.length, 5);

  assert.throws(() => second.import("{}"));
});

// --- Collection analysis -----------------------------------------------

test("analysis counts merged songs, artists, albums and years", () => {
  const t = (id, name, artists, albumName, year, extra = {}) => ({
    id, name, artists: artists.map(artist), isrc: "", durationMs: 200000,
    explicit: false, albumId: albumName, albumName, albumArtist: artists[0],
    albumType: "album", releaseDate: `${year}-01-01`, image: "", url: "", addedAt: "", ...extra
  });

  const result = analyzeTracks([
    t("1", "Hit", ["A"], "Hit", 2019, { albumType: "single" }),
    t("2", "Hit", ["A"], "Record", 2020),
    t("3", "Two", ["A", "B"], "Record", 2020),
    t("4", "Three", ["C"], "Else", 1999, { explicit: true })
  ]);

  assert.equal(result.summary.tracks, 4);
  assert.equal(result.summary.songs, 3);
  assert.equal(result.summary.duplicates, 1);
  assert.equal(result.summary.artists, 3);
  assert.equal(result.summary.oldest, 1999);
  assert.ok(Math.abs(result.summary.explicitShare - 1 / 3) < 1e-12);

  assert.deepEqual(result.artists.map(a => [a.name, a.songs, a.lead]), [
    ["A", 2, 2], ["C", 1, 1], ["B", 1, 0]
  ], "ties go to the lead artist over a featured one");

  // Hit dates from its first release (the 2019 single), not the 2020 album.
  assert.deepEqual(result.decades, [[1990, 1], [2010, 1], [2020, 1]]);
  assert.equal(result.duplicateSongs[0].versions.length, 2);
});

// --- Stability -------------------------------------------------------------

import { weekStart, stabilityOf, withStability, customChart, weeklySnapshots, weeklyValues, MIN_WEEKS } from "../src/stats.js";

test("weeks start on Monday", () => {
  assert.equal(weekStart("2026-11-29"), "2026-11-23"); // Sunday
  assert.equal(weekStart("2026-11-23"), "2026-11-23"); // Monday
});

test("CV is 0 for even weeks and large for a one-week spike", () => {
  assert.equal(stabilityOf([0.5, 0.5, 0.5, 0.5], 1).cv, 0);
  assert.equal(stabilityOf([0.5, 0.5, 0.5, 0.5], 1).factor, 1);

  const spike = stabilityOf([1, 0, 0, 0], 1);
  assert.ok(Math.abs(spike.cv - Math.sqrt(3)) < 1e-12);
  assert.ok(spike.factor < 0.4);

  // Never charted in a recorded week counts like a single spike.
  assert.ok(Math.abs(stabilityOf([0, 0, 0, 0], 1).cv - Math.sqrt(3)) < 1e-12);
});

// Six weeks of daily-ish visits: "steady" is always #3, "binge" was #1
// in one week only and absent otherwise.
function weeksOfHistory() {
  const history = new RankHistory(memoryStorage());
  const mondays = ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"];

  mondays.forEach((day, i) => {
    const keys = i === 4 ? ["binge", "a", "steady", "b"] : ["a", "b", "steady", "c"];
    history.record("tracks", "short_term", entries(keys), new Date(`${day}T12:00:00`));
  });

  return history;
}

test("a steadily played song overtakes a one-week binge", () => {
  const history = weeksOfHistory();

  // Spotify's current 6-month chart puts the binge song above the steady one.
  const spotify = entries(["a", "binge", "b", "steady"]).map(e => ({ ...e, score: rankWeight(e.rank) }));

  const off = withStability(spotify, history, "tracks", "medium_term", 0, "2026-11-29");
  assert.deepEqual(off.entries.map(e => e.key), ["a", "binge", "b", "steady"], "κ = 0 keeps Spotify's order");

  const on = withStability(spotify, history, "tracks", "medium_term", 1, "2026-11-29");
  const order = on.entries.map(e => e.key);

  assert.equal(on.weeks, 6);
  assert.ok(order.indexOf("steady") < order.indexOf("binge"));
  assert.equal(on.entries.find(e => e.key === "steady").stability.present, 6);
  assert.deepEqual(on.entries.map(e => e.rank), [1, 2, 3, 4]);
});

test("too few weeks leave Spotify's ranking unchanged", () => {
  const history = new RankHistory(memoryStorage());
  history.record("tracks", "short_term", entries(["x", "y"]), new Date("2026-11-27T12:00:00"));

  const spotify = entries(["y", "x"]).map(e => ({ ...e, score: rankWeight(e.rank) }));
  const result = withStability(spotify, history, "tracks", "short_term", 1, "2026-11-29");

  assert.ok(result.weeks < MIN_WEEKS);
  assert.equal(result.entries, spotify);
});

test("custom ranges use only the weeks inside them", () => {
  const history = weeksOfHistory();

  const all = customChart(history, "tracks", "2026-10-01", "2026-11-30", 0.5);
  assert.equal(all.weeks, 6);
  assert.equal(all.entries[0].key, "a");
  assert.equal(all.entries[0].name, "A", "names come from the saved item info");

  // Only the binge week: the binge song is #1.
  const one = customChart(history, "tracks", "2026-11-16", "2026-11-22", 0.5);
  assert.equal(one.weeks, 1);
  assert.equal(one.entries[0].key, "binge");

  assert.equal(customChart(history, "tracks", "2025-01-01", "2025-02-01", 0.5).entries.length, 0);
});

test("every visit in a week counts toward that week", () => {
  const history = new RankHistory(memoryStorage());

  // Three visits in one week: "a" is #1 on two days and absent on one.
  history.record("tracks", "short_term", entries(["a", "b"]), new Date("2026-11-23T12:00:00"));
  history.record("tracks", "short_term", entries(["b", "c"]), new Date("2026-11-24T12:00:00"));
  history.record("tracks", "short_term", entries(["a", "b"]), new Date("2026-11-26T12:00:00"));

  const weeks = weeklySnapshots(history, "tracks", "2026-11-01", "2026-11-30");

  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].snapshots.length, 3);
  assert.ok(Math.abs(weeklyValues(weeks, "a")[0] - 2 / 3) < 1e-12, "(1 + 0 + 1) / 3");
});
import { rankRows, summarizeRanks } from "../src/stats.js";

test("import can keep local days, prefer the file, or replace everything", () => {
  const local = new RankHistory(memoryStorage());
  local.record("tracks", "short_term", entries(["a", "b"]), new Date(2026, 11, 1, 12));
  local.record("tracks", "short_term", entries(["a", "b"]), new Date(2026, 11, 2, 12));

  const other = new RankHistory(memoryStorage());
  other.record("tracks", "short_term", entries(["b", "a"]), new Date(2026, 11, 2, 12)); // clashes
  other.record("tracks", "short_term", entries(["c"]), new Date(2026, 11, 3, 12));      // new
  const file = other.export();

  assert.deepEqual(local.inspect(file), { total: 2, overlap: 1, fresh: 1, from: "2026-12-02", to: "2026-12-03" });

  const keep = new RankHistory(memoryStorage());
  keep.import(local.export(), "replace");
  assert.deepEqual(keep.import(file, "keep"), { added: 1, replaced: 0 });
  assert.deepEqual(keep.find("tracks", "short_term", "2026-12-02").keys, ["a", "b"], "ours kept");

  const overwrite = new RankHistory(memoryStorage());
  overwrite.import(local.export(), "replace");
  assert.deepEqual(overwrite.import(file, "overwrite"), { added: 1, replaced: 1 });
  assert.deepEqual(overwrite.find("tracks", "short_term", "2026-12-02").keys, ["b", "a"], "file's taken");
  assert.equal(overwrite.list("tracks", "short_term").length, 3);

  const replace = new RankHistory(memoryStorage());
  replace.import(local.export(), "replace");
  replace.import(file, "replace");
  assert.deepEqual(replace.dates("tracks", "short_term"), ["2026-12-03", "2026-12-02"]);

  assert.throws(() => local.inspect("not json"));
});

test("history rows show the change from the previous saved day", () => {
  const points = [
    { date: "d1", rank: 5 },
    { date: "d2", rank: 3 },
    { date: "d3", rank: null },
    { date: "d4", rank: 7 },
    { date: "d5", rank: 7 }
  ];

  assert.deepEqual(rankRows(points).map(r => [r.date, r.change]), [
    ["d5", { type: "same" }],
    ["d4", { type: "new" }],
    ["d3", { type: "out" }],
    ["d2", { type: "up", delta: 2 }],
    ["d1", null]
  ]);

  assert.deepEqual(summarizeRanks(points), { days: 5, charted: 4, best: 3, average: 5.5, first: "d1" });
});