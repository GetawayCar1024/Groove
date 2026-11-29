// src/analysis.js
//
// Statistics for an imported collection (a playlist, liked songs,
// saved albums, pasted songs...). Works on compact tracks from
// spotify.js. Different versions of one song (single / album /
// remaster) are merged first, so nothing is counted twice.

import { groupSongs } from "./songs.js";
import { normalizeTitle, primaryArtist } from "./merge.js";

function countBy(items, keyOf) {
  const counts = new Map();

  for (const item of items) {
    const key = keyOf(item);
    if (key == null || key === "") continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return counts;
}

function releaseYear(date) {
  const year = Number(String(date || "").slice(0, 4));
  return year > 1000 ? year : null;
}

// Earliest release among the versions: the year the song came out.
function songYear(versions) {
  const years = versions.map(v => releaseYear(v.releaseDate)).filter(Boolean);
  return years.length ? Math.min(...years) : null;
}

function entropyEffective(counts) {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (!total) return 0;

  let h = 0;
  for (const c of counts.values()) {
    const p = c / total;
    h -= p * Math.log(p);
  }

  return Math.exp(h);
}

export function albumKeyOf(track) {
  const title = normalizeTitle(track.albumName);
  return title
    ? `${primaryArtist(track.albumArtist || track.artists?.[0]?.name || "")}|${title}`
    : track.albumId;
}

/**
 * @param tracks compact tracks
 * @returns summary, rankings and distributions (see below)
 */
export function analyzeTracks(tracks, { top = 15 } = {}) {
  const groups = groupSongs(tracks).map(indexes => indexes.map(i => tracks[i]));

  // Represent a merged song by its album version, so a song owned both as
  // a single and on an album counts toward the album.
  const representative = versions =>
    versions.find(v => v.albumType === "album") ||
    versions.find(v => v.albumType === "compilation") ||
    versions[0];

  const songs = groups.map(versions => ({
    versions,
    main: representative(versions),
    year: songYear(versions),
    durationMs: versions[0].durationMs,
    explicit: versions.some(v => v.explicit)
  }));

  // Artists: every credited artist of every song (features included);
  // `lead` counts only the first credit.
  const credits = new Map();

  for (const song of songs) {
    const seen = new Set();

    song.main.artists.forEach((artist, position) => {
      const key = artist.id || artist.name;
      if (!key || seen.has(key)) return;
      seen.add(key);

      if (!credits.has(key)) {
        credits.set(key, { key, name: artist.name, songs: 0, lead: 0 });
      }

      const entry = credits.get(key);
      entry.songs += 1;
      if (position === 0) entry.lead += 1;
    });
  }

  const artists = [...credits.values()].sort(
    (a, b) => b.songs - a.songs || b.lead - a.lead || a.name.localeCompare(b.name)
  );

  // Albums, with editions of the same record merged.
  const albumMap = new Map();

  for (const song of songs) {
    const track = song.main;
    const key = albumKeyOf(track);
    if (!key) continue;

    if (!albumMap.has(key)) {
      albumMap.set(key, {
        key,
        name: track.albumName,
        artist: track.albumArtist,
        image: track.image,
        songs: 0
      });
    }

    albumMap.get(key).songs += 1;
  }

  const albums = [...albumMap.values()].sort(
    (a, b) => b.songs - a.songs || a.name.localeCompare(b.name)
  );

  const songCount = songs.length;
  const totalMs = songs.reduce((sum, s) => sum + (s.durationMs || 0), 0);
  const leadCounts = countBy(songs, s => s.main.artists[0]?.id || s.main.artists[0]?.name);
  const topTenLead = [...leadCounts.values()].sort((a, b) => b - a).slice(0, 10)
    .reduce((a, b) => a + b, 0);

  const years = countBy(songs, s => s.year);
  const decades = countBy(songs, s => (s.year ? Math.floor(s.year / 10) * 10 : null));

  const albumTypes = countBy(songs, s => s.main.albumType || null);
  const added = countBy(tracks, t => (t.addedAt ? t.addedAt.slice(0, 7) : null));

  const sortedEntries = map => [...map.entries()].sort((a, b) => a[0] - b[0] || String(a[0]).localeCompare(String(b[0])));

  const dated = songs.filter(s => s.year);

  return {
    summary: {
      tracks: tracks.length,
      songs: songCount,
      duplicates: tracks.length - songCount,
      artists: credits.size,
      albums: albumMap.size,
      totalMs,
      averageMs: songCount ? totalMs / songCount : 0,
      explicitShare: songCount ? songs.filter(s => s.explicit).length / songCount : 0,
      topTenArtistShare: songCount ? topTenLead / songCount : 0,
      effectiveArtists: entropyEffective(leadCounts),
      medianYear: dated.length
        ? dated.map(s => s.year).sort((a, b) => a - b)[Math.floor(dated.length / 2)]
        : null,
      oldest: dated.length ? Math.min(...dated.map(s => s.year)) : null,
      newest: dated.length ? Math.max(...dated.map(s => s.year)) : null
    },
    artists: artists.slice(0, top),
    albums: albums.slice(0, top),
    decades: sortedEntries(decades),
    years: sortedEntries(years),
    albumTypes: [...albumTypes.entries()].sort((a, b) => b[1] - a[1]),
    addedByMonth: sortedEntries(added),
    duplicateSongs: songs
      .filter(s => s.versions.length > 1)
      .map(s => ({
        name: s.main.name,
        artist: s.main.artists.map(a => a.name).join(", "),
        versions: s.versions.map(v => ({ name: v.name, album: v.albumName, albumType: v.albumType }))
      }))
  };
}
