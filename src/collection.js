// src/collection.js
//
// Merge a newly imported collection into the current one (instead of
// replacing it). A collection is { name, trackCount, albums, tracks }.
//
// Albums match by id or by cover image; their track counts add up. A
// song that is already in the current collection (same track id) is
// not counted again, so importing overlapping playlists, or liked songs
// on top of a playlist, doesn't inflate the cover sizes.

export function mergeCollections(current, incoming) {
  const knownTracks = new Set(current.tracks.map(track => track.id).filter(Boolean));

  // Tracks of the incoming import that are already present, per album.
  const repeatsByAlbum = new Map();
  const newTracks = [];

  for (const track of incoming.tracks) {
    if (track.id && knownTracks.has(track.id)) {
      repeatsByAlbum.set(track.albumId, (repeatsByAlbum.get(track.albumId) || 0) + 1);
    } else {
      newTracks.push(track);
      if (track.id) knownTracks.add(track.id);
    }
  }

  const albums = current.albums.map(album => ({ ...album }));
  const byId = new Map(albums.map(album => [album.id, album]));
  const byImage = new Map(albums.filter(a => a.image).map(album => [album.image, album]));

  let repeats = 0;

  for (const album of incoming.albums) {
    const repeated = Math.min(album.count, repeatsByAlbum.get(album.id) || 0);
    const added = album.count - repeated;
    const match = byId.get(album.id) || (album.image && byImage.get(album.image));

    repeats += repeated;

    if (match) {
      match.count += added;
      match.weight = match.manual ? match.weight : match.count;
      continue;
    }

    if (added <= 0) continue;

    const copy = { ...album, count: added, weight: added };
    albums.push(copy);
    byId.set(copy.id, copy);
    if (copy.image) byImage.set(copy.image, copy);
  }

  return {
    name: current.name && incoming.name && current.name !== incoming.name
      ? `${current.name} + ${incoming.name}`
      : incoming.name || current.name,
    trackCount: current.trackCount + incoming.trackCount - repeats,
    albums,
    tracks: [...current.tracks, ...newTracks]
  };
}
