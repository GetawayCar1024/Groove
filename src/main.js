// src/main.js

import {
  buildMosaic,
  randomSeed,
  getAreaDistribution,
  SHAPES
} from "./layout.js";

import {
  fetchCollection,
  parseSpotifyLinks,
  hasSpotifyLinks,
  getRedirectUri,
  hasCustomClientId,
  setCustomClientId,
  isConnected,
  disconnect,
  loginWithSpotify,
  handleOAuthCallback,
  hasScope,
  fetchSavedAlbums,
  fetchLikedSongs,
  NotConnectedError,
  MissingScopeError,
  NotAllowedError,
  isSetUp,
  useBuiltInClientId,
  isValidClientId,
  getCustomClientId
} from "./spotify.js";

import { setupStaticSheet } from "./sheet.js";
import { mergeCollections } from "./collection.js";

import { renderAnalysis } from "./analysis-view.js";
import * as topView from "./top-view.js";

import {
  hashCovers,
  findMergeGroups,
  mergeAlbums,
  selectVariant,
  splitAlbum
} from "./merge.js";

import { renderMosaicPng, LABEL_MIN_SCREEN_PX } from "./export.js";

import {
  t,
  applyTranslations,
  toggleLanguage,
  onLanguageChange
} from "./i18n.js";

import { renderIcons, setIcon } from "./icons.js";

import "./style.css";

const $ = id => document.getElementById(id);

const PENDING_IMPORT_KEY = "sat_pending_playlist";
const VIEWS = ["home", "wall", "analysis", "top"];
const HISTORY_LIMIT = 40;

// --------------------------------------------------
// Demo data (each album has its own placeholder cover)
// --------------------------------------------------

const demoCover = seed => `https://picsum.photos/seed/${seed}/600/600`;

const DEMO_PLAYLIST = {
  name: "Late Night Frequencies",
  trackCount: 32,
  albums: [
    ["Currents", "Tame Impala", 5, "currents"],
    ["Blonde", "Frank Ocean", 4, "blonde"],
    ["Depression Cherry", "Beach House", 4, "depression-cherry"],
    ["xx", "The xx", 4, "the-xx"],
    ["Dive", "Tycho", 3, "dive"],
    ["Presence", "Petit Biscuit", 3, "presence"],
    ["A Moment Apart", "ODESZA", 2, "a-moment-apart"],
    ["Immunity", "Jon Hopkins", 2, "immunity"],
    ["Lady Lady", "Masego", 1, "lady-lady"],
    ["Discovery", "Daft Punk", 1, "discovery"],
    ["Vespertine", "Björk", 1, "vespertine"],
    ["Selected Ambient Works", "Aphex Twin", 1, "selected-ambient-works"]
  ],
  // Release years, for the analysis view.
  years: [2015, 2016, 2015, 2009, 2016, 2015, 2017, 2013, 2017, 2001, 2001, 1992]
};

// Placeholder songs so the sample playlist can be analyzed too.
function demoTracks() {
  return DEMO_PLAYLIST.albums.flatMap(([title, artist, count], a) =>
    Array.from({ length: count }, (_, i) => ({
      id: `demo-${a}-${i}`,
      name: `${title} ${["I", "II", "III", "IV", "V"][i]}`,
      artists: [{ id: artist, name: artist }],
      isrc: "",
      durationMs: 180000 + ((a * 7 + i * 13) % 9) * 20000,
      explicit: a === 1 && i < 2,
      albumId: `demo-${a}`,
      albumName: title,
      albumArtist: artist,
      albumType: "album",
      releaseDate: `${DEMO_PLAYLIST.years[a]}-01-01`,
      image: demoCover(DEMO_PLAYLIST.albums[a][3]),
      url: "",
      addedAt: ""
    }))
  );
}

// --------------------------------------------------
// State
// --------------------------------------------------

const state = {
  albums: [],
  playlistName: "",
  trackCount: 0,
  layoutSeed: randomSeed(),
  shape: "classic",
  selectedId: null,
  collectionId: 0
};

// Per-song data of each import, for the analysis view. Kept outside the
// undo snapshots (it can be thousands of songs); `state.collectionId`
// points at the one that belongs to the current albums.
const collections = new Map();
let nextCollectionId = 1;

let currentView = "home";

let showLabels = false;

let undoStack = [];
let redoStack = [];
let weightEditStarted = false;

let lastLayout = { tiles: [], columns: 0, rows: 0 };

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function toast(message) {
  const element = $("toast");

  element.textContent = message;
  element.hidden = !message;

  // Longer messages (e.g. instructions) stay up longer; click to close.
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    element.hidden = true;
  }, Math.max(4500, String(message).length * 90));
}

$("toast").addEventListener("click", () => {
  $("toast").hidden = true;
});

function visibleAlbums() {
  return state.albums.filter(album => !album.hidden);
}

function getAlbum(id) {
  return state.albums.find(album => album.id === id);
}

function selectAlbum(id) {
  state.selectedId = id;
  render();
}

function setPlaylist({ name, trackCount, albums, tracks = [] }) {
  const id = nextCollectionId++;
  collections.set(id, tracks);

  state.albums = albums;
  state.playlistName = name;
  state.trackCount = trackCount;
  state.selectedId = null;
  state.layoutSeed = randomSeed();
  state.collectionId = id;
}

function currentTracks() {
  return collections.get(state.collectionId) || [];
}

// --------------------------------------------------
// Views
// --------------------------------------------------

function showView(name) {
  if (currentView === "top" && name !== "top") topView.hide();

  currentView = VIEWS.includes(name) ? name : "home";

  for (const view of VIEWS) $(`view-${view}`).hidden = view !== currentView;

  for (const tab of document.querySelectorAll("#tabs .tab")) {
    const active = tab.dataset.view === currentView;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  }

  // The current collection belongs to the cover wall and the analysis.
  $("collectionBar").hidden = !["wall", "analysis"].includes(currentView);

  if (location.hash.slice(1) !== currentView) {
    history.replaceState(null, "", `#${currentView}`);
  }

  renderCurrentView();
}

function renderCollectionBar() {
  const { albums } = state;

  $("playlistName").textContent = state.playlistName;
  $("trackCount").textContent = state.trackCount;
  $("albumCount").textContent = albums.length;
  $("artistCount").textContent = new Set(albums.map(a => a.artist)).size;
}

function renderCurrentView() {
  if (currentView === "analysis") {
    renderCollectionBar();
    renderAnalysis({ name: state.playlistName, tracks: currentTracks() });
  } else if (currentView === "top") {
    topView.show();
  } else if (currentView === "home") {
    renderHome();
  } else {
    render();
  }
}

for (const tab of document.querySelectorAll("#tabs .tab")) {
  tab.addEventListener("click", () => showView(tab.dataset.view));
}

window.addEventListener("hashchange", () => showView(location.hash.slice(1)));

// Run an async action with a busy label on its button.
async function withBusyButton(button, busyKey, action) {
  const label = button.querySelector("[data-i18n]");
  const labelKey = label.dataset.i18n;

  button.disabled = true;
  label.textContent = t(busyKey);

  try {
    await action();
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
    label.textContent = t(labelKey);
  }
}

// --------------------------------------------------
// Undo / redo (snapshots of the whole editable state)
// --------------------------------------------------

function snapshot() {
  undoStack.push(structuredClone(state));

  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();

  redoStack = [];
  updateHistoryButtons();
}

function restore(saved) {
  Object.assign(state, saved);

  if (!getAlbum(state.selectedId)) state.selectedId = null;

  render();
}

function updateHistoryButtons() {
  $("undoBtn").disabled = !undoStack.length;
  $("redoBtn").disabled = !redoStack.length;
}

$("undoBtn").onclick = () => {
  if (!undoStack.length) return;

  redoStack.push(structuredClone(state));
  restore(undoStack.pop());
};

$("redoBtn").onclick = () => {
  if (!redoStack.length) return;

  undoStack.push(structuredClone(state));
  restore(redoStack.pop());
};

// --------------------------------------------------
// Rendering
// --------------------------------------------------

function render() {
  const { albums } = state;

  renderCollectionBar();

  $("shownCount").textContent = t("shownCount", {
    shown: visibleAlbums().length,
    total: albums.length
  });

  renderShapePicker();
  renderMosaic();
  renderList();
  renderInspector();
  updateHistoryButtons();
}

function renderShapePicker() {
  const buttons = SHAPES.map(shape => {
    const button = document.createElement("button");
    const active = shape === state.shape;

    button.type = "button";
    button.className = "segment";
    button.classList.toggle("active", active);
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(active));
    button.textContent = t(`shape_${shape}`);

    button.addEventListener("click", () => {
      if (state.shape === shape) return;

      snapshot();
      state.shape = shape;
      render();
    });

    return button;
  });

  $("shapePicker").replaceChildren(...buttons);
}

function renderMosaic() {
  const container = $("treemap");

  lastLayout = buildMosaic(visibleAlbums(), {
    seed: state.layoutSeed,
    shape: state.shape
  });

  const { tiles, columns, rows } = lastLayout;

  $("gridInfo").textContent = columns ? t("grid", { columns, rows }) : "";

  container.replaceChildren();

  if (!tiles.length) {
    container.style.aspectRatio = "";
    return;
  }

  container.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  container.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  container.style.aspectRatio = `${columns} / ${rows}`;

  const unitPx = container.clientWidth / columns;

  for (const { album, x, y, size } of tiles) {
    const tile = document.createElement("button");

    tile.type = "button";
    tile.className = "tile";
    tile.classList.toggle("selected", album.id === state.selectedId);
    tile.style.gridColumn = `${x + 1} / span ${size}`;
    tile.style.gridRow = `${y + 1} / span ${size}`;
    tile.setAttribute("aria-label", `${album.title} · ${album.artist}`);

    const img = document.createElement("img");

    img.src = album.image;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.draggable = false;

    tile.append(img);

    if (showLabels && size * unitPx >= LABEL_MIN_SCREEN_PX) {
      const label = document.createElement("span");

      label.className = "tile-label";
      label.textContent = `${album.title} · ${album.artist}`;

      tile.append(label);
    }

    tile.addEventListener("click", () => selectAlbum(album.id));

    container.append(tile);
  }
}

function renderList() {
  const rows = state.albums.map(album => {
    const row = document.createElement("button");

    row.type = "button";
    row.className = "album-row";
    row.classList.toggle("active", album.id === state.selectedId);
    row.classList.toggle("is-hidden", album.hidden);

    const img = document.createElement("img");

    img.src = album.image;
    img.alt = "";

    const copy = document.createElement("span");
    copy.className = "album-copy";

    const title = document.createElement("b");
    title.textContent = album.title;

    const artist = document.createElement("small");
    artist.textContent = album.variants?.length > 1
      ? `${album.artist} · ${t("versionsBadge", { count: album.variants.length })}`
      : album.artist;

    copy.append(title, artist);

    const count = document.createElement("span");

    count.className = "count-pill";
    count.textContent = album.hidden ? t("hidden") : album.weight;

    row.append(img, copy, count);
    row.addEventListener("click", () => selectAlbum(album.id));

    return row;
  });

  $("albumList").replaceChildren(...rows);
}

function renderInspector() {
  const album = getAlbum(state.selectedId);

  $("emptyInspector").hidden = !!album;
  $("inspector").hidden = !album;

  if (!album) return;

  const img = document.createElement("img");

  img.src = album.image;
  img.alt = album.title;

  $("selectedArt").replaceChildren(img);
  $("selectedTitle").textContent = album.title;
  $("selectedArtist").textContent = album.artist;
  $("hideLabel").textContent = t(album.hidden ? "show" : "hide");
  setIcon($("hideIcon"), album.hidden ? "show" : "hide");

  renderVersions(album);
  syncWeightControls(album);
}

function renderVersions(album) {
  const variants = album.variants || [];

  $("versionPicker").hidden = variants.length < 2;

  if (variants.length < 2) return;

  const buttons = variants.map(variant => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "version";
    button.classList.toggle("active", variant.image === album.image);
    button.title = `${variant.title} · ${t("versionTracks", { count: variant.count })}`;
    button.setAttribute("aria-label", button.title);

    const img = document.createElement("img");

    img.src = variant.image;
    img.alt = "";

    button.append(img);

    button.addEventListener("click", () => {
      if (variant.image === album.image) return;

      snapshot();
      selectVariant(album, variant.id);
      render();
    });

    return button;
  });

  $("versionList").replaceChildren(...buttons);
}

function syncWeightControls(album) {
  $("weightRange").value = Math.min(100, album.weight);
  $("weightNumber").value = album.weight;

  const entry = getAreaDistribution(state.albums).find(
    item => item.id === album.id
  );

  $("areaInfo").textContent = t("areaInfo", {
    percent: (entry?.percentage || 0).toFixed(1),
    count: album.count
  });
}

// Labels depend on the on-screen tile size.
new ResizeObserver(() => {
  if (showLabels) renderMosaic();
}).observe($("treemap"));

onLanguageChange(() => {
  renderCurrentView();
  renderSpotifyStatus();
});

$("langBtn").onclick = toggleLanguage;

// --------------------------------------------------
// Editing
// --------------------------------------------------

function setWeight(value) {
  const album = getAlbum(state.selectedId);

  if (!album) return;

  album.weight = Math.max(1, Math.min(10000, Math.round(Number(value)) || 1));
  album.manual = true;

  syncWeightControls(album);
  renderMosaic();
  renderList();
}

// One history entry per slider drag.
function beginWeightEdit() {
  if (weightEditStarted) return;

  snapshot();
  weightEditStarted = true;
}

const weightRange = $("weightRange");

weightRange.addEventListener("pointerdown", beginWeightEdit);
weightRange.addEventListener("keydown", beginWeightEdit);
weightRange.addEventListener("input", e => {
  beginWeightEdit();
  setWeight(e.target.value);
});
weightRange.addEventListener("change", () => {
  weightEditStarted = false;
});

$("weightNumber").addEventListener("change", e => {
  snapshot();
  setWeight(e.target.value);
});

$("resetWeightBtn").onclick = () => {
  const album = getAlbum(state.selectedId);

  if (!album) return;

  snapshot();

  album.weight = album.count;
  album.manual = false;

  render();
};

$("hideBtn").onclick = () => {
  const album = getAlbum(state.selectedId);

  if (!album) return;

  snapshot();

  album.hidden = !album.hidden;

  render();
};

$("splitBtn").onclick = () => {
  const album = getAlbum(state.selectedId);

  if (!album?.variants) return;

  snapshot();

  const parts = splitAlbum(album);
  const index = state.albums.indexOf(album);

  state.albums.splice(index, 1, ...parts);
  state.selectedId = parts[0].id;

  render();
  toast(t("split", { count: parts.length }));
};

$("resetAllBtn").onclick = () => {
  snapshot();

  for (const album of state.albums) {
    album.weight = album.count;
    album.hidden = false;
    album.manual = false;
  }

  render();
};

$("labelsCheck").onchange = e => {
  showLabels = e.target.checked;
  renderMosaic();
};

$("shuffleBtn").onclick = () => {
  snapshot();

  state.layoutSeed = randomSeed();

  renderMosaic();
  updateHistoryButtons();
};

$("mergeBtn").onclick = () =>
  withBusyButton($("mergeBtn"), "merging", async () => {
    const hashes = await hashCovers(state.albums);
    const groups = findMergeGroups(state.albums, hashes);

    if (!groups.length) {
      toast(t("nothingToMerge"));
      return;
    }

    snapshot();

    state.albums = mergeAlbums(state.albums, groups);

    if (!getAlbum(state.selectedId)) state.selectedId = null;

    render();
    toast(t("merged", { count: groups.length }));
  });

// --------------------------------------------------
// Demo
// --------------------------------------------------

function demoCollection() {
  return {
    name: DEMO_PLAYLIST.name,
    trackCount: DEMO_PLAYLIST.trackCount,
    albums: DEMO_PLAYLIST.albums.map(([title, artist, count, seed], i) => ({
      id: `demo-${i}`,
      title,
      artist,
      count,
      weight: count,
      image: demoCover(seed),
      spotifyUrl: "",
      hidden: false,
      manual: false,
      source: "demo"
    })),
    tracks: demoTracks()
  };
}

function loadDemo() {
  setPlaylist(demoCollection());
  renderCurrentView();
}

$("demoBtn").onclick = () => {
  snapshot();
  const { name, merged } = loadCollection(demoCollection());
  renderCurrentView();
  importSheet.close();
  if (merged) toast(t("mergedInto", { name }));
};

// --------------------------------------------------
// Spotify
// --------------------------------------------------

// The Spotify setup / account sheet. Spotify's Personal tier only lets
// an app's owner and five allow-listed accounts use it, so the sheet
// walks users through creating their own app and pasting its Client ID.
const accountSheet = setupStaticSheet($("accountSheet"));
const importSheet = setupStaticSheet($("importSheet"));

// An action waiting for the setup to be completed (e.g. an import).
let pendingAfterSetup = null;

function renderSpotifyStatus() {
  const connected = isConnected();

  $("accountBtn").classList.toggle("connected", connected);
  $("accountLabel").textContent = t(connected ? "connectedShort" : isSetUp() ? "signIn" : "setUpSpotify");

  $("accountStatus").hidden = !connected;
  $("accountStatusText").textContent = t(hasCustomClientId() ? "connectedOwn" : "connectedBuiltin");

  $("redirectUri").textContent = getRedirectUri();
  $("clientIdInput").value = getCustomClientId();

  renderHome();
}

function openAccountSheet(message = "") {
  $("clientIdError").hidden = !message;
  $("clientIdError").textContent = message;
  renderSpotifyStatus();
  if (!accountSheet.open) accountSheet.showModal();
}

accountSheet.addEventListener("close", () => {
  pendingAfterSetup = null;
});

$("accountBtn").onclick = () => openAccountSheet();

$("copyRedirectBtn").onclick = async () => {
  try {
    await navigator.clipboard.writeText(getRedirectUri());
    toast(t("copied"));
  } catch {
    toast(getRedirectUri());
  }
};

async function finishSetup() {
  const pending = pendingAfterSetup || { kind: "none" };
  pendingAfterSetup = null;
  accountSheet.close();
  await beginLogin(pending);
}

$("saveClientIdBtn").onclick = async () => {
  const value = $("clientIdInput").value.trim();

  if (!isValidClientId(value)) {
    $("clientIdError").hidden = false;
    $("clientIdError").textContent = t("clientIdInvalid");
    return;
  }

  setCustomClientId(value);
  await finishSetup();
};

$("clientIdInput").addEventListener("keydown", e => {
  if (e.key === "Enter") $("saveClientIdBtn").click();
});

$("useBuiltinBtn").onclick = async () => {
  useBuiltInClientId();
  await finishSetup();
};

$("disconnectBtn").onclick = () => {
  disconnect();
  renderSpotifyStatus();
  toast(t("disconnected"));
};

// --------------------------------------------------
// Home
// --------------------------------------------------

function renderHome() {
  const connected = isConnected();
  const setUp = isSetUp();

  $("homeSetup").classList.toggle("ready", connected);
  $("homeSetupTitle").textContent = t(connected ? "homeConnectedTitle" : "homeSetupTitle");
  $("homeSetupText").textContent = t(connected ? (hasCustomClientId() ? "connectedOwn" : "connectedBuiltin") : "homeSetupText");
  $("homeSetupBtn").textContent = t(connected ? "manage" : setUp ? "signIn" : "setUpSpotify");
}

$("homeSetupBtn").onclick = () => {
  if (!isConnected() && isSetUp()) beginLogin({ kind: "none" });
  else openAccountSheet();
};

for (const button of document.querySelectorAll("[data-go]")) {
  button.addEventListener("click", () => showView(button.dataset.go));
}

$("openImportBtn").onclick = () => {
  renderImportMode();
  importSheet.showModal();
};

// Replace the current collection, or merge the import into it.
const IMPORT_MODE_KEY = "groove_import_mode";
let importMode = localStorage.getItem(IMPORT_MODE_KEY) === "merge" ? "merge" : "replace";

function renderImportMode() {
  const picker = $("importModePicker");

  picker.replaceChildren(...["replace", "merge"].map(mode => {
    const button = document.createElement("button");
    const active = mode === importMode;

    button.type = "button";
    button.className = "segment";
    button.classList.toggle("active", active);
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(active));
    button.textContent = t(`importMode_${mode}`);
    button.addEventListener("click", () => {
      importMode = mode;
      localStorage.setItem(IMPORT_MODE_KEY, mode);
      renderImportMode();
    });

    return button;
  }));
}

/** Load an imported collection, replacing or merging per the chosen mode. */
function loadCollection(collection) {
  const merging = importMode === "merge" && state.albums.length;

  const next = merging
    ? mergeCollections(
      { name: state.playlistName, trackCount: state.trackCount, albums: state.albums, tracks: currentTracks() },
      collection
    )
    : collection;

  setPlaylist(next);

  return { name: next.name, merged: merging };
}
// What to do after the Spotify sign-in redirect comes back.
async function startLogin(pending) {
  // No Client ID chosen yet: set one up first, then continue.
  if (!isSetUp()) {
    if (importSheet.open) importSheet.close();
    openAccountSheet();
    pendingAfterSetup = pending;
    return;
  }

  await beginLogin(pending);
}

async function beginLogin(pending) {
  sessionStorage.setItem(PENDING_IMPORT_KEY, JSON.stringify({ ...pending, view: currentView }));
  toast(t("redirecting"));
  await loginWithSpotify();
}

/**
 * Run an import: sign in first if needed (or if the token lacks a
 * newer scope), show progress on the button, then load the result.
 */
async function runImport(button, pending, fetcher, scope = "") {
  if (!isConnected() || (scope && !hasScope(scope))) {
    await startLogin(pending);
    return;
  }

  const label = button.querySelector("[data-i18n]");

  await withBusyButton(button, "loading", async () => {
    try {
      const result = await fetcher((done, total) => {
        label.textContent = t("loadingProgress", { done, total });
      });

      if (!result.albums.length) {
        throw new Error(t("noCovers"));
      }

      snapshot();

      const { name, merged } = loadCollection({
        name: result.name || t("defaultCollectionName"),
        trackCount: result.trackCount,
        albums: result.albums.map(album => ({ ...album, source: "spotify" })),
        tracks: result.tracks
      });

      if (importSheet.open) importSheet.close();
      renderCurrentView();

      toast(
        result.skippedPlaylists
          ? t("importedSkipped", { name, count: result.skippedPlaylists })
          : t(merged ? "mergedInto" : "imported", { name })
      );
    } catch (error) {
      // Session expired or missing permission: sign in again and resume.
      if (error instanceof NotConnectedError || error instanceof MissingScopeError) {
        await startLogin(pending);
        return;
      }

      // This account isn't allowed to use the current Client ID.
      if (error instanceof NotAllowedError) {
        if (importSheet.open) importSheet.close();
        openAccountSheet(error.message);
        return;
      }

      throw error;
    } finally {
      renderSpotifyStatus();
    }
  });
}

function importLinks(input) {
  if (!hasSpotifyLinks(parseSpotifyLinks(input))) {
    toast(t("invalidUrl"));
    return;
  }

  return runImport($("importBtn"), { kind: "links", value: input }, onProgress =>
    fetchCollection(input, { onProgress })
  );
}

const importSavedAlbums = () =>
  runImport($("savedAlbumsBtn"), { kind: "saved-albums" }, onProgress =>
    fetchSavedAlbums({ onProgress }), "user-library-read");

const importLikedSongs = () =>
  runImport($("likedSongsBtn"), { kind: "liked-songs" }, onProgress =>
    fetchLikedSongs({ onProgress }), "user-library-read");

$("savedAlbumsBtn").onclick = importSavedAlbums;
$("likedSongsBtn").onclick = importLikedSongs;
$("importBtn").onclick = () => importLinks($("playlistUrl").value.trim());

$("playlistUrl").addEventListener("keydown", e => {
  if (e.key === "Enter") $("importBtn").click();
});

// --------------------------------------------------
// Save / load / export
// --------------------------------------------------

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = filename;
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(name) {
  return (
    String(name || "")
      .replace(/[\\/:*?"<>|]+/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 80) || "Groove"
  );
}

$("saveLayoutBtn").onclick = () => {
  const payload = {
    app: "Groove",
    version: 4,
    layoutSeed: state.layoutSeed,
    shape: state.shape,
    playlistName: state.playlistName,
    trackCount: state.trackCount,
    showLabels,
    albums: state.albums.map(
      ({ id, title, artist, count, weight, hidden, manual, image, spotifyUrl, source, variants }) =>
        ({ id, title, artist, count, weight, hidden, manual, image, spotifyUrl, source, variants })
    ),
    // Per-song data, so the analysis still works after loading the file.
    tracks: currentTracks()
  };

  downloadBlob(
    `${safeFilename(state.playlistName)}.json`,
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
  );
};

$("loadLayoutInput").onchange = async e => {
  const file = e.target.files?.[0];

  if (!file) return;

  try {
    let data;

    try {
      data = JSON.parse(await file.text());
    } catch {
      data = null;
    }

    if (!Array.isArray(data?.albums)) {
      throw new Error(t("invalidLayout"));
    }

    snapshot();

    const albums = data.albums.map(album => ({
      ...album,
      count: Number(album.count) || 1,
      weight: Math.max(1, Number(album.weight) || Number(album.count) || 1),
      hidden: !!album.hidden,
      manual: !!album.manual
    }));

    setPlaylist({
      name: data.playlistName || "Groove",
      trackCount:
        data.trackCount || albums.reduce((sum, album) => sum + album.count, 0),
      albums,
      tracks: Array.isArray(data.tracks) ? data.tracks : []
    });

    if (Number.isInteger(data.layoutSeed)) state.layoutSeed = data.layoutSeed;
    if (SHAPES.includes(data.shape)) state.shape = data.shape;

    showLabels = !!data.showLabels;
    $("labelsCheck").checked = showLabels;

    renderCurrentView();
    toast(t("layoutLoaded"));
  } catch (error) {
    toast(error.message);
  } finally {
    e.target.value = "";
  }
};

$("exportPngBtn").onclick = () => {
  if (!lastLayout.tiles.length) {
    toast(t("nothingToExport"));
    return;
  }

  return withBusyButton($("exportPngBtn"), "exporting", async () => {
    const { blob, width, height, failed } = await renderMosaicPng(lastLayout, {
      showLabels,
      screenUnit: $("treemap").clientWidth / lastLayout.columns
    });

    downloadBlob(`${safeFilename(state.playlistName)}.png`, blob);

    toast(
      failed
        ? t("exportedWithFailures", { count: failed })
        : t("exported", { width, height })
    );
  });
};

// --------------------------------------------------
// Startup
// --------------------------------------------------

function readPending() {
  const raw = sessionStorage.getItem(PENDING_IMPORT_KEY);
  sessionStorage.removeItem(PENDING_IMPORT_KEY);

  if (!raw) return null;

  try {
    const pending = JSON.parse(raw);
    if (pending?.kind) return pending;
  } catch {
    // Older builds stored the pasted links as plain text.
  }

  return { kind: "links", value: raw, view: "wall" };
}

async function resumePending(pending) {
  if (!pending || !isConnected()) return;

  if (pending.kind === "links") {
    $("playlistUrl").value = pending.value;
    await importLinks(pending.value);
  } else if (pending.kind === "saved-albums") {
    await importSavedAlbums();
  } else if (pending.kind === "liked-songs") {
    await importLikedSongs();
  }
  // "top" needs nothing: showing the view loads the chart.
}

// Reveal the page (index.html keeps it behind a loading screen).
function reveal() {
  document.documentElement.classList.add("ready");
}

async function init() {
  renderIcons();
  applyTranslations();

  topView.initTop({ toast, startLogin, downloadBlob, makeWall, openAccount: openAccountSheet });

  loadDemo();

  // Coming back from the Spotify sign-in: finish it before showing
  // anything, so a view never flashes its signed-out state.
  try {
    if (await handleOAuthCallback()) toast(t("connected"));
  } catch (error) {
    toast(error.message);
  }

  renderSpotifyStatus();

  const pending = readPending();

  showView(pending?.view || location.hash.slice(1));

  // Wait one frame so the first render is laid out before it appears.
  requestAnimationFrame(reveal);

  await resumePending(pending);
}
// Top charts -> cover wall.
function makeWall(collection) {
  snapshot();
  setPlaylist(collection);
  showView("wall");
  toast(t("wallCreated", { name: collection.name }));
}

init();