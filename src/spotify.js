// src/spotify.js
//
// Spotify OAuth (Authorization Code with PKCE) and playlist import.
// PKCE needs no client secret, so the Client ID can safely ship in
// the front-end bundle.

import { t } from "./i18n.js";

const AUTH = "https://accounts.spotify.com";
const API = "https://api.spotify.com/v1";

// Built-in Client ID. Override at build time with VITE_SPOTIFY_CLIENT_ID,
// or per browser via setCustomClientId().
const DEFAULT_CLIENT_ID =
  import.meta.env?.VITE_SPOTIFY_CLIENT_ID ||
  "37817a12fd3a425495d4846808151e7b";

const CLIENT_ID_KEY = "sat_client_id";
const VERIFIER_KEY = "sat_code_verifier";
const STATE_KEY = "sat_oauth_state";
const TOKEN_KEY = "sat_token";

// --------------------------------------------------
// PKCE helpers
// --------------------------------------------------

function randomString(length = 64) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

  const bytes = crypto.getRandomValues(new Uint8Array(length));

  return [...bytes].map(b => chars[b % chars.length]).join("");
}

function base64url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function sha256(value) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}

// --------------------------------------------------
// Client ID
// --------------------------------------------------

export function getClientId() {
  return localStorage.getItem(CLIENT_ID_KEY) || DEFAULT_CLIENT_ID;
}

export function hasCustomClientId() {
  return !!localStorage.getItem(CLIENT_ID_KEY);
}

export function getCustomClientId() {
  return localStorage.getItem(CLIENT_ID_KEY) || "";
}

// Spotify's Personal tier: an app can only be used by its owner (who
// needs Premium) and up to five allow-listed accounts. So everyone is
// asked to bind their own Client ID; the built-in one is an explicit
// opt-in for accounts the site owner has added.
const BUILTIN_OK_KEY = "groove_builtin_ok";

export function isSetUp() {
  return hasCustomClientId() || localStorage.getItem(BUILTIN_OK_KEY) === "1";
}

export function useBuiltInClientId() {
  localStorage.removeItem(CLIENT_ID_KEY);
  localStorage.setItem(BUILTIN_OK_KEY, "1");
  disconnect();
}

export function isValidClientId(value) {
  return /^[0-9a-f]{32}$/i.test(String(value || "").trim());
}

export class NotAllowedError extends Error {
  constructor() {
    super(t("errNotAllowed"));
    this.name = "NotAllowedError";
  }
}

// Pass an empty value to go back to the built-in Client ID.
export function setCustomClientId(clientId) {
  const value = String(clientId || "").trim();

  if (value && value !== DEFAULT_CLIENT_ID) {
    localStorage.setItem(CLIENT_ID_KEY, value);
  } else {
    localStorage.removeItem(CLIENT_ID_KEY);
    if (value === DEFAULT_CLIENT_ID) localStorage.setItem(BUILTIN_OK_KEY, "1");
  }

  // Tokens belong to a specific app.
  disconnect();
}

// The page URL without query, hash or a trailing index.html.
// It must be registered as a Redirect URI in the Spotify app.
export function getRedirectUri() {
  const path = window.location.pathname.replace(/index\.html$/, "");
  return window.location.origin + path;
}

// --------------------------------------------------
// Login state
// --------------------------------------------------

function readToken() {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
  } catch {
    return null;
  }
}

export function isConnected() {
  const saved = readToken();

  return !!saved?.accessToken &&
    (!!saved.refreshToken || saved.expiresAt > Date.now() + 60000);
}

export function disconnect() {
  localStorage.removeItem(TOKEN_KEY);
}

// Everything the toolbox reads. Read-only; nothing is ever changed.
const SCOPES = [
  "playlist-read-private",
  "playlist-read-collaborative",
  "user-library-read",
  "user-top-read"
];

/**
 * Whether the stored token was granted `scope`. Tokens from before a
 * scope was added lack it, so the user has to sign in again once.
 */
export function hasScope(scope) {
  const saved = readToken();

  if (!saved?.accessToken) return false;

  // Older tokens did not record their scopes: they only had playlists.
  const granted = saved.scope ?? "playlist-read-private playlist-read-collaborative";

  return granted.split(" ").includes(scope);
}

export class MissingScopeError extends Error {
  constructor() {
    super(t("errNotConnected"));
    this.name = "MissingScopeError";
  }
}

export async function loginWithSpotify() {
  const clientId = getClientId();

  if (!clientId) {
    throw new Error(t("errMissingClientId"));
  }

  const verifier = randomString(64);
  const state = randomString(32);

  localStorage.setItem(VERIFIER_KEY, verifier);
  localStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: getRedirectUri(),
    code_challenge_method: "S256",
    code_challenge: base64url(await sha256(verifier)),
    state,
    scope: SCOPES.join(" ")
  });

  window.location.assign(`${AUTH}/authorize?${params}`);
}

function clearCallbackUrl() {
  history.replaceState({}, "", getRedirectUri());
}

/**
 * Finish the OAuth redirect if the URL carries a code.
 * Returns true when a new token was stored.
 */
export async function handleOAuthCallback() {
  const params = new URLSearchParams(window.location.search);

  const error = params.get("error");

  if (error) {
    clearCallbackUrl();
    throw new Error(
      error === "access_denied"
        ? t("errAuthCancelled")
        : t("errAuthFailed", { error })
    );
  }

  const code = params.get("code");

  if (!code) return false;

  clearCallbackUrl();

  const state = params.get("state");
  const verifier = localStorage.getItem(VERIFIER_KEY);

  localStorage.removeItem(VERIFIER_KEY);

  if (!state || state !== localStorage.getItem(STATE_KEY) || !verifier) {
    localStorage.removeItem(STATE_KEY);
    throw new Error(t("errAuthState"));
  }

  localStorage.removeItem(STATE_KEY);

  const data = await requestToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: getRedirectUri(),
    code_verifier: verifier
  });

  saveToken(data);

  return true;
}

async function requestToken(fields) {
  const response = await fetch(`${AUTH}/api/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: getClientId(), ...fields })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error_description || data.error || "Spotify token request failed"
    );
  }

  return data;
}

function saveToken(data, previous = {}) {
  localStorage.setItem(
    TOKEN_KEY,
    JSON.stringify({
      accessToken: data.access_token,
      refreshToken: data.refresh_token || previous.refreshToken || "",
      expiresAt: Date.now() + data.expires_in * 1000,
      scope: data.scope ?? previous.scope
    })
  );
}

async function getAccessToken() {
  const saved = readToken();

  if (!saved?.accessToken) {
    throw new NotConnectedError();
  }

  if (saved.expiresAt > Date.now() + 60000) {
    return saved.accessToken;
  }

  if (!saved.refreshToken) {
    disconnect();
    throw new NotConnectedError();
  }

  try {
    const data = await requestToken({
      grant_type: "refresh_token",
      refresh_token: saved.refreshToken
    });

    saveToken(data, saved);

    return data.access_token;
  } catch {
    disconnect();
    throw new NotConnectedError();
  }
}

export class NotConnectedError extends Error {
  constructor() {
    super(t("errNotConnected"));
    this.name = "NotConnectedError";
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function spotifyFetch(url, { allowNotFound = false } = {}) {
  for (let attempt = 0; ; attempt++) {
    const token = await getAccessToken();

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });

    const data = await response.clone().json().catch(() => ({}));

    if (response.status === 429) {
      // Account quota used up: retrying doesn't help, so stop.
      if (data.error?.reason === "QUOTA_EXCEEDED") throw new Error(t("errQuota"));

      // Short-term rate limit: wait as told, a few times.
      if (attempt < 4) {
        const seconds = Number(response.headers.get("Retry-After")) || 2 ** attempt;
        await sleep(Math.min(30, seconds) * 1000);
        continue;
      }
    }

    if (response.status === 401) {
      disconnect();
      throw new NotConnectedError();
    }

    if (response.status === 403) {
      const message = data.error?.message || "";

      if (/scope/i.test(message)) throw new MissingScopeError();

      // Personal-tier apps only serve their owner and up to five
      // allow-listed accounts.
      if (/not be registered|user management|dashboard/i.test(message) || !hasCustomClientId()) {
        throw new NotAllowedError();
      }

      throw new ForbiddenError();
    }

    if (response.status === 404 || response.status === 400) {
      if (allowNotFound) return null;
      throw new NotFoundError();
    }

    if (!response.ok) {
      throw new Error(
        data.error?.message || `Spotify API error ${response.status}`
      );
    }

    return data;
  }
}

// Run `task` over `items` with a few requests in flight at once.
async function mapLimited(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;

  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));

  return results;
}

// --------------------------------------------------
// Link parsing
// --------------------------------------------------

const LINK_TYPES = ["playlist", "album", "track", "artist"];

const LINK_PATTERN = new RegExp(
  "(?:open\\.spotify\\.com/(?:intl-[a-z-]+/)?(" + LINK_TYPES.join("|") + ")/" +
  "|spotify:(" + LINK_TYPES.join("|") + "):)" +
  "([A-Za-z0-9]{22})",
  "g"
);

/**
 * Find every Spotify playlist / album / track / artist link or URI in a
 * block of text, e.g. a single URL or the track links copied from the
 * desktop app with Ctrl/Cmd+A, Ctrl/Cmd+C. Duplicates are dropped.
 */
export function parseSpotifyLinks(text) {
  const found = { playlist: [], album: [], track: [], artist: [] };
  const seen = new Set();

  for (const match of String(text || "").matchAll(LINK_PATTERN)) {
    const type = match[1] || match[2];
    const id = match[3];
    const key = `${type}:${id}`;

    if (!seen.has(key)) {
      seen.add(key);
      found[type].push(id);
    }
  }

  return found;
}

export function hasSpotifyLinks(links) {
  return LINK_TYPES.some(type => links[type].length);
}

export class ForbiddenError extends Error {
  constructor() {
    super(t("errForbidden"));
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends Error {
  constructor() {
    super(t("errNotFound"));
    this.name = "NotFoundError";
  }
}

export class PlaylistNotOwnedError extends Error {
  constructor(name) {
    super(t("errPlaylistNotOwned", { name }));
    this.name = "PlaylistNotOwnedError";
  }
}

// --------------------------------------------------
// Import
// --------------------------------------------------

function artistNames(album) {
  return (album.artists || []).map(artist => artist.name).join(", ");
}

/**
 * Compact record of a track, kept for the analysis view.
 * `album` is the album the track came with (playlist and library items
 * carry it; tracks listed inside an album object do not).
 */
export function compactTrack(track, album = track.album, addedAt = "") {
  return {
    id: track.id || "",
    name: track.name || "",
    artists: (track.artists || []).map(a => ({ id: a.id || "", name: a.name || "" })),
    isrc: track.external_ids?.isrc || "",
    durationMs: Number(track.duration_ms) || 0,
    explicit: !!track.explicit,
    albumId: album?.id || "",
    albumName: album?.name || "",
    albumArtist: album ? artistNames(album) : "",
    albumType: album?.album_type || "",
    releaseDate: album?.release_date || "",
    image: album?.images?.at(-1)?.url || album?.images?.[0]?.url || "",
    url: track.external_urls?.spotify || "",
    addedAt: addedAt || ""
  };
}

/**
 * Collects albums (for the cover wall) and tracks (for the analysis).
 * Albums that share the same cover image (e.g. standard and deluxe
 * editions) are merged, so a cover never appears twice in the mosaic.
 */
export class AlbumCollector {
  constructor() {
    this.albums = new Map();
    this.keyByImage = new Map();
    this.complete = new Set(); // albums added in full
    this.tracks = [];
    this.trackIds = new Set();
    this.trackCount = 0;
  }

  key(album) {
    const image = album.images?.[0]?.url || "";
    const key = (image && this.keyByImage.get(image)) || album.id || album.name;

    if (image && !this.keyByImage.has(image)) this.keyByImage.set(image, key);

    if (!this.albums.has(key)) {
      this.albums.set(key, {
        id: key,
        title: album.name,
        artist: artistNames(album),
        image,
        spotifyUrl: album.external_urls?.spotify || "",
        count: 0,
        weight: 0,
        hidden: false,
        manual: false
      });
    }

    return key;
  }

  keepTrack(track, album, addedAt) {
    // The same track id listed twice (e.g. pasted twice) counts once in
    // the analysis; different versions are kept and merged there.
    const record = compactTrack(track, album, addedAt);

    if (record.id && this.trackIds.has(record.id)) return;
    if (record.id) this.trackIds.add(record.id);

    this.tracks.push(record);
  }

  addTrack(track, addedAt = "") {
    const item = this.albums.get(this.key(track.album));

    this.keepTrack(track, track.album, addedAt);

    if (this.complete.has(item.id)) return;

    item.count += 1;
    item.weight += 1;
    this.trackCount += 1;
  }

  // A whole album counts all of its tracks.
  addAlbum(album, addedAt = "") {
    const item = this.albums.get(this.key(album));
    const total = Math.max(1, Number(album.total_tracks) || album.tracks?.total || 1);
    const extra = Math.max(0, total - item.count);

    for (const track of album.tracks?.items || []) {
      this.keepTrack(track, album, addedAt);
    }

    this.complete.add(item.id);
    item.count += extra;
    item.weight += extra;
    this.trackCount += extra;
  }

  result(name = "") {
    return {
      name,
      trackCount: this.trackCount,
      albums: [...this.albums.values()].filter(album => album.image),
      tracks: this.tracks
    };
  }
}

// Follow `next` links, calling `onPage(items)` for every page.
async function readPages(url, onPage, onProgress) {
  let next = url;
  let seen = 0;

  while (next) {
    const page = await spotifyFetch(next);
    const items = page.items || [];

    onPage(items);

    seen += items.length;
    if (page.total) onProgress?.(Math.min(seen, page.total), page.total);

    next = page.next;
  }
}

async function readPlaylist(id, collector) {
  const url = `${API}/playlists/${encodeURIComponent(id)}`;
  const meta = await spotifyFetch(url);

  // Since December 2026 other people's public playlists can be read
  // again; private or otherwise inaccessible ones still can't.
  let read = 0;

  try {
    await readPages(`${url}/items?limit=50`, items => {
      read += items.length;

      for (const entry of items) {
        const track = entry.item || entry.track;

        if (track?.type === "track" && track.album) {
          collector.addTrack(track, entry.added_at);
        }
      }
    });
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) {
      throw new PlaylistNotOwnedError(meta.name || "");
    }
    throw error;
  }

  if (!read && !meta.items && !meta.tracks) {
    throw new PlaylistNotOwnedError(meta.name || "");
  }

  return meta.name;
}

async function readArtistAlbums(id, collector) {
  const artist = await spotifyFetch(`${API}/artists/${encodeURIComponent(id)}`);

  await readPages(
    `${API}/artists/${encodeURIComponent(id)}/albums?include_groups=album&limit=10`,
    items => items.forEach(album => collector.addAlbum(album))
  );

  return artist.name;
}

/**
 * Import everything referenced in `text`.
 * `onProgress(done, total)` reports per-item lookups (albums, tracks).
 * Returns { name, trackCount, albums, tracks, skippedPlaylists }.
 */
export async function fetchCollection(text, { onProgress = () => {} } = {}) {
  const links = parseSpotifyLinks(text);
  const collector = new AlbumCollector();
  const names = [];
  const skippedPlaylists = [];

  for (const id of links.playlist) {
    try {
      names.push(await readPlaylist(id, collector));
    } catch (error) {
      if (!(error instanceof PlaylistNotOwnedError)) throw error;
      skippedPlaylists.push(error);
    }
  }

  for (const id of links.artist) {
    names.push(await readArtistAlbums(id, collector));
  }

  const lookups = [
    ...links.album.map(id => ({ type: "album", id })),
    ...links.track.map(id => ({ type: "track", id }))
  ];

  const total = lookups.length;
  let done = 0;
  if (total) onProgress(0, total);

  const report = count => onProgress((done += count), total);

  const albums = await fetchMany("album", links.album, report);
  const tracks = await fetchMany("track", links.track, report);

  const results = [
    ...albums.map(data => data && { type: "album", data }),
    ...tracks.map(data => data && { type: "track", data })
  ];
  // Add in input order so the collection list follows the pasted order.
  for (const result of results) {
    if (!result) continue;

    if (result.type === "album") collector.addAlbum(result.data);
    else if (result.data.album) collector.addTrack(result.data);
  }

  const collection = collector.result();

  if (!collection.albums.length && skippedPlaylists.length) {
    throw skippedPlaylists[0];
  }

  const onlyAlbum =
    !names.length && links.album.length === 1 && !links.track.length;

  collection.name =
    names.length === 1 && !lookups.length ? names[0]
    : onlyAlbum ? collection.albums[0]?.title || ""
    : "";

  collection.skippedPlaylists = skippedPlaylists.length;

  return collection;
}

// Spotify's batch endpoints (restored for Personal apps in December
// 2026): up to 20 albums or 50 tracks per request.
const BATCH = { album: 20, track: 50 };

/**
 * Fetch catalog items by id, in order (null for unavailable ones).
 * Uses the batch endpoint, and falls back to one request per item if
 * the batch request is refused.
 */
async function fetchMany(type, ids, report = () => {}) {
  const results = [];

  for (let i = 0; i < ids.length; i += BATCH[type]) {
    const chunk = ids.slice(i, i + BATCH[type]);
    let items = null;

    try {
      const data = await spotifyFetch(`${API}/${type}s?ids=${chunk.map(encodeURIComponent).join(",")}`);
      items = Array.isArray(data?.[`${type}s`]) ? data[`${type}s`] : null;
    } catch (error) {
      if (!(error instanceof ForbiddenError || error instanceof NotFoundError)) throw error;
    }

    if (!items) {
      items = await mapLimited(chunk, 4, async id => {
        const item = await spotifyFetch(`${API}/${type}s/${encodeURIComponent(id)}`, { allowNotFound: true });
        report(1);
        return item;
      });
    } else {
      report(chunk.length);
    }

    results.push(...chunk.map((_, j) => items[j] || null));
  }

  return results;
}

// --------------------------------------------------
// Library (saved albums, liked songs)
// --------------------------------------------------

export async function fetchSavedAlbums({ onProgress } = {}) {
  const collector = new AlbumCollector();

  await readPages(
    `${API}/me/albums?limit=50`,
    items => items.forEach(entry => entry.album && collector.addAlbum(entry.album, entry.added_at)),
    onProgress
  );

  return collector.result(t("savedAlbums"));
}

export async function fetchLikedSongs({ onProgress } = {}) {
  const collector = new AlbumCollector();

  await readPages(
    `${API}/me/tracks?limit=50`,
    items => {
      for (const entry of items) {
        if (entry.track?.album) collector.addTrack(entry.track, entry.added_at);
      }
    },
    onProgress
  );

  return collector.result(t("likedSongs"));
}

// --------------------------------------------------
// Top items
// --------------------------------------------------

export const TIME_RANGES = ["short_term", "medium_term", "long_term"];

const TOP_LIMIT = 100;

/**
 * The user's top tracks or artists for a time range, best first.
 * Spotify serves at most 50 per request; two pages give up to 100.
 */
export async function fetchTop(type, range) {
  const items = [];
  let next = `${API}/me/top/${type}?time_range=${range}&limit=50`;

  while (next && items.length < TOP_LIMIT) {
    const page = await spotifyFetch(next);

    items.push(...(page.items || []));

    next = page.items?.length ? page.next : null;
  }

  return items.slice(0, TOP_LIMIT);
}