// src/songs.js
//
// Decide when two Spotify tracks are the same song: the single and the
// album version, a remaster, a radio edit, a re-release on a deluxe
// edition... Spotify gives each of these its own track id.
//
// Two tracks are the same song when they share an ISRC (the recording
// code), or when their titles match after removing version markers and
// their primary artists match. Remixes, live and acoustic versions are
// different recordings and stay separate.

import { simplify, primaryArtist } from "./merge.js";

const VERSION_WORDS = new RegExp(
  "\\b(" +
    [
      "remaster", "remastered", "remasters", "version", "edit", "radio edit",
      "single", "album", "mono", "stereo", "explicit", "clean", "original",
      "bonus track", "\\d{4}( stereo| mono)? mix", "from .+", "feat\\.?",
      "ft\\.?", "featuring", "with .+"
    ].join("|") +
  ")\\b",
  "i"
);

// Markers that make a different recording, even next to version words.
const DIFFERENT_RECORDING = /\b(remix|live|acoustic|instrumental|demo|unplugged|cover|karaoke|sped up|slowed|reprise)\b/i;

const isVersionNote = text =>
  VERSION_WORDS.test(text) && !DIFFERENT_RECORDING.test(text);

/**
 * "Shivers - Radio Edit" -> "shivers"
 * "Blinding Lights (feat. X) [2020 Remaster]" -> "blinding lights"
 * "Song (Live at Wembley)" keeps its suffix.
 */
export function normalizeSongTitle(title) {
  let text = String(title || "");

  text = text.replace(/[([{]([^)\]}]*)[)\]}]/g, (part, inner) =>
    isVersionNote(inner) ? " " : part
  );

  text = text.replace(/\s[-–—]\s(.*)$/, (part, inner) =>
    isVersionNote(inner) ? "" : part
  );

  return simplify(text);
}

export function trackArtists(track) {
  return (track.artists || []).map(artist => artist.name).filter(Boolean);
}

export function songTitleKey(track) {
  const title = normalizeSongTitle(track.name);
  const artist = primaryArtist(trackArtists(track)[0] || "");

  return title ? `${artist}|${title}` : `id|${track.id}`;
}

/**
 * Group tracks that are the same song.
 * Returns arrays of indexes into `tracks`, in first-appearance order.
 */
export function groupSongs(tracks) {
  const parent = tracks.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  const byKey = new Map();

  const link = (key, i) => {
    if (!key) return;
    if (byKey.has(key)) union(byKey.get(key), i);
    else byKey.set(key, i);
  };

  tracks.forEach((track, i) => {
    link(track.isrc ? `isrc|${track.isrc.toUpperCase()}` : "", i);
    link(`title|${songTitleKey(track)}`, i);
    if (track.id) link(`id|${track.id}`, i);
  });

  const groups = new Map();

  tracks.forEach((_, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(i);
  });

  return [...groups.values()];
}
