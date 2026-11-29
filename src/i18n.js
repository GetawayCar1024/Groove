// src/i18n.js
//
// Two UI languages. Static markup uses data-i18n attributes:
//   data-i18n="key"              -> textContent
//   data-i18n-placeholder="key"  -> placeholder
//   data-i18n-title="key"        -> title and aria-label

const LANG_KEY = "sat_lang";

const messages = {
  zh: {
    pageTitle: "Groove · 音乐工具箱",
    collectionLabel: "当前集合",
    tracksUnit: "首",
    albumsUnit: "张专辑",
    artistsUnit: "位艺人",
    range_custom: "自定义",
    rangeFrom: "从",
    rangeTo: "到",
    methodHeading: "排名方式",
    stabilityWeight: "稳定性权重",
    dynamicToggle: "动态稳定性计算",
    visitsCount: "{count} 次访问",
    stabilityHint: "4 周里只上榜 1 周的歌 × {factor}，每周都上榜 × 1。",
    methodExplain: "每次访问保存当天的「最近 4 周」榜单，按周汇总。歌曲每周份额的波动（标准差 ÷ 平均值）越小，加分越多。",
    weeksPresent: "{present}/{weeks} 周",
    steadinessTitle: "变异系数 {cv} · 稳定性系数 ×{factor}",
    rankTrend: "每日排名",
    weeklyPresence: "每周热度",
    notCharted: "未上榜",
    customNote: "基于 {weeks} 周本地数据。",
    customEmpty: "该时间段没有本地数据（从首次打开排行榜起记录）。",
    topNoteStable: "已按 {weeks} 周数据调整。",
    topNoteCollecting: "已记录 {weeks}/{min} 周，暂用 Spotify 排名。",
    tagline: "音乐工具箱",

    nav_wall: "封面墙",
    nav_analysis: "分析",
    nav_top: "排行榜",

    savedAlbums: "我收藏的专辑",
    likedSongs: "我喜欢的歌曲",

    analysisEmpty: "导入后显示分析。",
    analysisNoTracks: "这次导入没有歌曲数据，无法分析。",
    stat_tracks: "曲目",
    stat_songs: "不同歌曲",
    stat_artists: "艺人",
    stat_albums: "专辑",
    stat_duration: "总时长",
    stat_average: "平均时长",
    stat_span: "年份跨度",
    stat_explicit: "含露骨内容",
    durationHours: "{h} 小时 {m} 分",
    durationMinutes: "{m} 分钟",
    songsMerged: "{count} 首重复版本已合并。",
    concentration: "前 10 位艺人占 {share}%，多样性约等于 {n} 位艺人。",
    artistDist: "艺人分布",
    artistDistNote: "按参与的歌曲计数（含合作）",
    albumDist: "专辑分布",
    decadeDist: "年代分布",
    decadeLabel: "{decade} 年代",
    albumTypeDist: "发行类型",
    addedDist: "加入时间",
    duplicatesHeading: "已合并的多版本歌曲",
    songsCount: "{count} 首",
    leadCount: "主唱 {count}",
    type_album: "专辑",
    type_single: "单曲 / EP",
    type_compilation: "合辑",

    topHeading: "我的排行榜",
    topSignIn: "登录 Spotify 查看你的排行榜。",
    signIn: "登录 Spotify",
    refresh: "刷新",
    toWall: "生成封面墙",
    top_tracks: "歌曲",
    top_artists: "艺人",
    top_albums: "专辑",
    range_short_term: "最近 4 周",
    range_medium_term: "最近 6 个月",
    range_long_term: "最近 1 年",
    compareLabel: "对比",
    compareNone: "不对比",
    topMerged: "合并了 {count} 首歌的多个版本。",
    topAlbumsNote: "专辑榜由歌曲榜推算。",
    topEmpty: "没有数据。",
    spotifyRank: "Spotify 原排名 #{rank}",
    changeNew: "新",
    trendNeedMore: "多访问几天后显示走势。",
    historyHeading: "历史排名",
    historySummary: "{count} 份快照 · {from} 至 {to}",
    historyEmpty: "暂无快照，查看排行榜时自动保存。",
    exportJson: "导出 JSON",
    exportCsv: "导出 CSV",
    importHistory: "导入",
    clearHistory: "清空",
    clearConfirm: "清空全部排名历史？此操作不能撤销。",
    historyImported: "已导入 {count} 份快照。",
    historyInvalid: "历史文件格式不正确。",
    historyCleared: "已清空排名历史。",
    topWallName: "我的热门专辑 · {range}",
    switchLanguage: "EN",
    switchLanguageTitle: "Switch to English",
    spotifyConnected: "已连接 Spotify",

    playlistPlaceholder: "粘贴 Spotify 歌单、专辑、歌曲或艺人链接（可多个）",
    importButton: "导入",
    sampleButton: "示例歌单",
    importNote: "导入需登录 Spotify。",
    useOwnClientId: "使用自己的 Client ID",
    editOwnClientId: "自定义 Client ID（修改）",
    disconnect: "断开 Spotify",

    undo: "撤销",
    redo: "重做",

    wallHeading: "封面墙",
    shapeLabel: "形状",
    shape_classic: "经典",
    shape_heart: "爱心",
    shape_circle: "圆形",
    shape_diamond: "菱形",
    shape_hexagon: "六边形",
    shuffle: "打乱",
    mergeSimilar: "合并相似专辑",
    grid: "{columns} × {rows}",

    editHeading: "编辑",
    editEmpty: "点击封面进行编辑。",
    weight: "权重",
    areaInfo: "面积占比 {percent}% · {count} 首",
    coverVersion: "封面版本",
    versionTracks: "{count} 首",
    splitVersions: "拆分版本",
    resetWeight: "恢复为曲目数",
    hide: "隐藏",
    show: "显示",

    settingsHeading: "显示",
    showLabels: "显示标签",
    resetAll: "全部重置",

    albumListHeading: "专辑列表",
    shownCount: "显示 {shown} / {total}",
    hidden: "已隐藏",
    versionsBadge: "{count} 个版本",

    exportHeading: "导出",
    exportPng: "导出 PNG",
    saveJson: "保存布局（JSON）",
    loadJson: "载入布局（JSON）",

    footer: "封面版权归各自所有者。本项目与 Spotify 无关。",

    loading: "加载中…",
    loadingProgress: "加载中 {done}/{total}",
    exporting: "导出中…",
    merging: "比较中…",

    invalidUrl: "没有识别到 Spotify 链接。",
    redirecting: "正在跳转到 Spotify…",
    imported: "已导入「{name}」。",
    importedSkipped: "已导入「{name}」，跳过 {count} 个无法读取的歌单。",
    defaultCollectionName: "我的封面墙",
    noCovers: "没有读取到专辑封面。",
    connected: "已连接 Spotify。",
    disconnected: "已断开 Spotify。",
    clientIdPrompt: "输入你的 Spotify 应用 Client ID（留空恢复内置），并将 {uri} 加入 Redirect URIs。",
    clientIdSet: "已使用自定义 Client ID。",
    clientIdReset: "已恢复内置 Client ID。",
    layoutLoaded: "布局已载入。",
    invalidLayout: "布局文件格式不正确。",
    nothingToExport: "没有可导出的封面。",
    exported: "已导出 {width} × {height} PNG。",
    exportedWithFailures: "已导出，{count} 张封面加载失败（已用占位图）。",
    pngFailed: "图片生成失败。",
    merged: "已合并 {count} 组专辑。",
    nothingToMerge: "没有找到可合并的专辑。",
    split: "已拆分为 {count} 个版本。",

    errNotConnected: "请先登录 Spotify。",
    errAuthCancelled: "已取消 Spotify 授权。",
    errAuthFailed: "Spotify 授权失败：{error}",
    errAuthState: "登录校验失败，请重试。",
    errMissingClientId: "缺少 Spotify Client ID。",
    errForbidden: "Spotify 拒绝访问：开发模式下只有应用用户名单中的账号可用。",
    errNotFound: "找不到该内容，或没有读取权限。",
    errPlaylistNotOwned: "无法读取他人的歌单「{name}」。在 Spotify 桌面版打开它，按 Ctrl/⌘+A、Ctrl/⌘+C 复制全部歌曲，再粘贴到这里。"
  },

  en: {
    pageTitle: "Groove · Music toolbox",
    collectionLabel: "Current collection",
    tracksUnit: "tracks",
    albumsUnit: "albums",
    artistsUnit: "artists",
    range_custom: "Custom",
    rangeFrom: "From",
    rangeTo: "To",
    methodHeading: "Ranking method",
    stabilityWeight: "Stability weight",
    dynamicToggle: "Dynamic stability",
    visitsCount: "{count} visits",
    stabilityHint: "Charted 1 of 4 weeks: × {factor} · every week: × 1.",
    methodExplain: "Each visit saves your 4-week chart, grouped by week. The steadier a song's weekly share (std ÷ mean), the bigger its boost.",
    weeksPresent: "{present}/{weeks} wk",
    steadinessTitle: "Coefficient of variation {cv} · stability × {factor}",
    rankTrend: "Daily rank",
    weeklyPresence: "Weekly share",
    notCharted: "not charted",
    customNote: "Based on {weeks} weeks of local data.",
    customEmpty: "No local data for this period (recording starts on your first visit).",
    topNoteStable: "Adjusted with {weeks} weeks of data.",
    topNoteCollecting: "{weeks}/{min} weeks recorded; using Spotify's order for now.",
    tagline: "Music toolbox",

    nav_wall: "Cover wall",
    nav_analysis: "Analysis",
    nav_top: "Top charts",

    savedAlbums: "Saved albums",
    likedSongs: "Liked songs",

    analysisEmpty: "Import something to see its analysis.",
    analysisNoTracks: "This import has no song data to analyze.",
    stat_tracks: "Tracks",
    stat_songs: "Unique songs",
    stat_artists: "Artists",
    stat_albums: "Albums",
    stat_duration: "Total length",
    stat_average: "Average length",
    stat_span: "Years",
    stat_explicit: "Explicit",
    durationHours: "{h} h {m} min",
    durationMinutes: "{m} min",
    songsMerged: "{count} duplicate versions merged.",
    concentration: "Top 10 artists: {share}% of songs · diversity ≈ {n} artists.",
    artistDist: "Artists",
    artistDistNote: "Songs credited, features included",
    albumDist: "Albums",
    decadeDist: "Decades",
    decadeLabel: "{decade}s",
    albumTypeDist: "Release types",
    addedDist: "Added over time",
    duplicatesHeading: "Merged song versions",
    songsCount: "{count} songs",
    leadCount: "{count} as lead",
    type_album: "Album",
    type_single: "Single / EP",
    type_compilation: "Compilation",

    topHeading: "Your top charts",
    topSignIn: "Sign in to Spotify to see your top charts.",
    signIn: "Sign in with Spotify",
    refresh: "Refresh",
    toWall: "Make a cover wall",
    top_tracks: "Songs",
    top_artists: "Artists",
    top_albums: "Albums",
    range_short_term: "Last 4 weeks",
    range_medium_term: "Last 6 months",
    range_long_term: "Last year",
    compareLabel: "Compare",
    compareNone: "No comparison",
    topMerged: "Merged versions of {count} songs.",
    topAlbumsNote: "Albums are derived from your top songs.",
    topEmpty: "No data.",
    spotifyRank: "Spotify rank #{rank}",
    changeNew: "NEW",
    trendNeedMore: "Visit on more days to see a trend.",
    historyHeading: "Ranking history",
    historySummary: "{count} snapshots · {from} to {to}",
    historyEmpty: "No snapshots yet. They're saved as you view the charts.",
    exportJson: "Export JSON",
    exportCsv: "Export CSV",
    importHistory: "Import",
    clearHistory: "Clear",
    clearConfirm: "Delete all ranking history? This can't be undone.",
    historyImported: "Imported {count} snapshots.",
    historyInvalid: "Invalid history file.",
    historyCleared: "Ranking history cleared.",
    topWallName: "Top albums · {range}",
    switchLanguage: "中文",
    switchLanguageTitle: "切换到中文",
    spotifyConnected: "Spotify connected",

    playlistPlaceholder: "Paste Spotify playlist, album, song or artist links (one or more)",
    importButton: "Import",
    sampleButton: "Sample playlist",
    importNote: "Importing needs a Spotify sign-in.",
    useOwnClientId: "Use my own Client ID",
    editOwnClientId: "Custom Client ID (change)",
    disconnect: "Disconnect Spotify",

    undo: "Undo",
    redo: "Redo",

    wallHeading: "Cover wall",
    shapeLabel: "Shape",
    shape_classic: "Classic",
    shape_heart: "Heart",
    shape_circle: "Circle",
    shape_diamond: "Diamond",
    shape_hexagon: "Hexagon",
    shuffle: "Shuffle",
    mergeSimilar: "Merge similar albums",
    grid: "{columns} × {rows}",

    editHeading: "Edit",
    editEmpty: "Click a cover to edit it.",
    weight: "Weight",
    areaInfo: "{percent}% of area · {count} tracks",
    coverVersion: "Cover version",
    versionTracks: "{count} tracks",
    splitVersions: "Split versions",
    resetWeight: "Reset to track count",
    hide: "Hide",
    show: "Show",

    settingsHeading: "Display",
    showLabels: "Show labels",
    resetAll: "Reset all",

    albumListHeading: "Albums",
    shownCount: "{shown} of {total} shown",
    hidden: "Hidden",
    versionsBadge: "{count} versions",

    exportHeading: "Export",
    exportPng: "Export PNG",
    saveJson: "Save layout (JSON)",
    loadJson: "Load layout (JSON)",

    footer: "Artwork belongs to its respective owners. Not affiliated with Spotify.",

    loading: "Loading…",
    loadingProgress: "Loading {done}/{total}",
    exporting: "Exporting…",
    merging: "Comparing…",

    invalidUrl: "No Spotify link found.",
    redirecting: "Redirecting to Spotify…",
    imported: "Imported “{name}”.",
    importedSkipped: "Imported “{name}”, skipped {count} unreadable playlists.",
    defaultCollectionName: "My cover wall",
    noCovers: "No album covers found.",
    connected: "Connected to Spotify.",
    disconnected: "Disconnected from Spotify.",
    clientIdPrompt: "Your Spotify app Client ID (empty = built-in). Add {uri} to its Redirect URIs.",
    clientIdSet: "Using your own Client ID.",
    clientIdReset: "Using the built-in Client ID.",
    layoutLoaded: "Layout loaded.",
    invalidLayout: "Invalid layout file.",
    nothingToExport: "Nothing to export.",
    exported: "Exported a {width} × {height} PNG.",
    exportedWithFailures: "Exported; {count} covers failed and were replaced.",
    pngFailed: "Could not create the image.",
    merged: "Merged {count} album groups.",
    nothingToMerge: "No similar albums found.",
    split: "Split into {count} versions.",

    errNotConnected: "Please sign in to Spotify first.",
    errAuthCancelled: "Spotify sign-in was cancelled.",
    errAuthFailed: "Spotify sign-in failed: {error}",
    errAuthState: "Sign-in check failed, please try again.",
    errMissingClientId: "Missing Spotify Client ID.",
    errForbidden: "Spotify denied access: in development mode only allow-listed accounts can sign in.",
    errNotFound: "Not found, or you don't have access to it.",
    errPlaylistNotOwned: "Can't read someone else's playlist (“{name}”). Open it in the Spotify desktop app, press Ctrl/⌘+A then Ctrl/⌘+C, and paste here."
  }
};

function detectLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && messages[saved]) return saved;
  } catch {
    // Storage unavailable.
  }

  const preferred = globalThis.navigator?.language || "";

  return preferred.toLowerCase().startsWith("zh") ? "zh" : "en";
}

let lang = detectLanguage();
const listeners = new Set();

export function t(key, params = {}) {
  const text = messages[lang][key] ?? messages.en[key] ?? key;

  return text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? "");
}

export function getLanguage() {
  return lang;
}

export function setLanguage(next) {
  if (!messages[next] || next === lang) return;

  lang = next;
  localStorage.setItem(LANG_KEY, next);

  applyTranslations();
  listeners.forEach(listener => listener(lang));
}

export function toggleLanguage() {
  setLanguage(lang === "zh" ? "en" : "zh");
}

export function onLanguageChange(listener) {
  listeners.add(listener);
}

export function applyTranslations(root = document) {
  for (const el of root.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.dataset.i18n);
  }

  for (const el of root.querySelectorAll("[data-i18n-placeholder]")) {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  }

  for (const el of root.querySelectorAll("[data-i18n-title]")) {
    el.title = t(el.dataset.i18nTitle);
    el.setAttribute("aria-label", el.title);
  }

  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.title = t("pageTitle");
}
