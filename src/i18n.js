// src/i18n.js
//
// Two UI languages. Static markup uses data-i18n attributes:
//   data-i18n="key"              -> textContent
//   data-i18n-placeholder="key"  -> placeholder
//   data-i18n-title="key"        -> title and aria-label

const LANG_KEY = "sat_lang";

const messages = {
  zh: {
    // App
    pageTitle: "Groove · 音乐工具箱",
    switchLanguage: "EN",
    switchLanguageTitle: "Switch to English",
    footer: "封面版权归各自所有者。本项目与 Spotify 无关。",
    close: "关闭",
    cancel: "取消",
    copy: "复制",
    copied: "已复制。",
    manage: "管理",
    loading: "加载中…",
    loadingProgress: "加载中 {done}/{total}",

    nav_home: "主页",
    nav_wall: "封面墙",
    nav_analysis: "分析",
    nav_top: "排行榜",

    // Home
    heroText: "封面墙、听歌分析和排行榜，全部在浏览器里完成。",
    toolWallText: "每张封面只出现一次，按曲目数定大小，可导出图片。",
    toolAnalysisText: "艺人、专辑和年代分布，多个版本自动合并。",
    toolTopText: "热门歌曲、艺人和专辑，稳定常听的歌排名更高。",
    homeSetupTitle: "先绑定你的 Spotify 应用",
    homeSetupText: "Spotify 只允许应用所有者（需 Premium）和最多 5 个添加的账号使用。",
    homeConnectedTitle: "已连接 Spotify",

    // Account / setup
    setUpSpotify: "设置 Spotify",
    signIn: "登录 Spotify",
    connectedShort: "已连接",
    connectedOwn: "正在使用你自己的 Client ID。",
    connectedBuiltin: "正在使用内置 Client ID。",
    disconnect: "断开",
    setupTitle: "绑定 Spotify",
    setupSubtitle: "需要你自己的 Spotify 应用（所有者需 Premium），几分钟即可完成。",
    step1Title: "创建应用",
    step1Text: "登录开发者后台，点击 Create app，API 选择 Web API。",
    openDashboard: "打开 Spotify 开发者后台",
    step2Title: "添加 Redirect URI",
    step2Text: "把下面的地址加入应用的 Redirect URIs。",
    step3Title: "（可选）添加朋友",
    step3Text: "在 User Management 中添加对方的 Spotify 邮箱，最多 5 人。",
    step4Title: "粘贴 Client ID",
    clientIdPlaceholder: "32 位 Client ID",
    saveAndSignIn: "保存并登录",
    clientIdInvalid: "Client ID 应为 32 位字母和数字。",
    builtinNote: "已被网站所有者加入名单？",
    useBuiltin: "改用内置 Client ID",
    redirecting: "正在跳转到 Spotify…",
    connected: "已连接 Spotify。",
    disconnected: "已断开 Spotify。",

    // Collection + import
    collectionLabel: "当前集合",
    tracksUnit: "首",
    albumsUnit: "张专辑",
    artistsUnit: "位艺人",
    importButton: "导入",
    importTitle: "导入",
    importSubtitle: "用于封面墙和分析。",
    playlistPlaceholder: "粘贴 Spotify 歌单、专辑、歌曲或艺人链接",
    importLinksHint: "可一次粘贴多个链接，公开歌单、专辑、歌曲和艺人都可以导入。",
    savedAlbums: "我收藏的专辑",
    likedSongs: "我喜欢的歌曲",
    sampleButton: "示例歌单",
    sampleNote: "无需登录",
    invalidUrl: "没有识别到 Spotify 链接。",
    imported: "已导入「{name}」。",
    importedSkipped: "已导入「{name}」，跳过 {count} 个无法读取的歌单。",
    defaultCollectionName: "我的封面墙",
    noCovers: "没有读取到专辑封面。",

    // Cover wall
    wallHeading: "封面墙",
    shapeLabel: "形状",
    shape_classic: "经典",
    shape_heart: "爱心",
    shape_circle: "圆形",
    shape_diamond: "菱形",
    shape_hexagon: "六边形",
    showLabels: "标签",
    shuffle: "打乱",
    mergeSimilar: "合并相似专辑",
    merging: "比较中…",
    grid: "{columns} × {rows}",
    undo: "撤销",
    redo: "重做",
    editHeading: "编辑",
    editEmpty: "点击一张封面进行编辑。",
    weight: "权重",
    areaInfo: "面积占比 {percent}% · {count} 首",
    coverVersion: "封面版本",
    versionTracks: "{count} 首",
    splitVersions: "拆分版本",
    resetWeight: "恢复",
    hide: "隐藏",
    show: "显示",
    resetAll: "全部重置",
    albumListHeading: "专辑",
    shownCount: "显示 {shown} / {total}",
    hidden: "已隐藏",
    versionsBadge: "{count} 个版本",
    exportHeading: "导出",
    exportPng: "导出 PNG",
    exporting: "导出中…",
    saveJson: "保存布局",
    loadJson: "载入布局",
    layoutLoaded: "布局已载入。",
    invalidLayout: "布局文件格式不正确。",
    nothingToExport: "没有可导出的封面。",
    exported: "已导出 {width} × {height} PNG。",
    exportedWithFailures: "已导出，{count} 张封面加载失败（已用占位图）。",
    pngFailed: "图片生成失败。",
    merged: "已合并 {count} 组专辑。",
    nothingToMerge: "没有找到可合并的专辑。",
    split: "已拆分为 {count} 个版本。",

    // Analysis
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
    artistDist: "艺人",
    artistDistNote: "按参与的歌曲计数",
    albumDist: "专辑",
    decadeDist: "年代",
    decadeLabel: "{decade} 年代",
    albumTypeDist: "发行类型",
    addedDist: "加入时间",
    duplicatesHeading: "已合并的多版本歌曲",
    songsCount: "{count} 首",
    leadCount: "主唱 {count}",
    type_album: "专辑",
    type_single: "单曲 / EP",
    type_compilation: "合辑",

    // Top charts
    topHeading: "我的排行榜",
    topSignIn: "登录 Spotify 查看你的排行榜。",
    refresh: "刷新",
    toWall: "生成封面墙",
    top_tracks: "歌曲",
    top_artists: "艺人",
    top_albums: "专辑",
    noun_tracks: "歌曲",
    noun_artists: "艺人",
    noun_albums: "专辑",
    range_short_term: "4 周",
    range_medium_term: "6 个月",
    range_long_term: "1 年",
    range_custom: "自定义",
    rangeFrom: "从",
    rangeTo: "到",
    compareLabel: "对比",
    compareNone: "不对比",
    topMerged: "合并了 {count} 首歌的多个版本。",
    topAlbumsNote: "专辑榜由歌曲榜推算。",
    topEmpty: "没有数据。",
    customNote: "基于 {weeks} 周本地数据。",
    customEmpty: "该时间段没有本地数据。",
    topNoteStable: "已按 {weeks} 周数据调整。",
    topNoteCollecting: "已记录 {weeks}/{min} 周，暂用 Spotify 排名。",
    changeNew: "新",
    changeOut: "落榜",
    notCharted: "未上榜",
    weeksPresent: "{present}/{weeks} 周",
    steadinessTitle: "变异系数 {cv} · 稳定性系数 ×{factor}",
    visitsCount: "{count} 次访问",
    topWallSongs: "我的热门歌曲 · {range}",
    topWallAlbums: "我的热门专辑 · {range}",
    wallCreated: "已生成封面墙「{name}」。",

    methodHeading: "排名方式",
    dynamicToggle: "动态稳定性",
    stabilityWeight: "强度",
    stabilityHint: "4 周里只有 1 周上榜：× {factor}；每周都上榜：× 1",
    methodExplain: "按周比较歌曲在「最近 4 周」榜单中的份额，波动越小，加分越多。",

    compareSongs: "选择比较",
    compareNow: "比较",
    pickedCount: "已选 {count} / {max}",
    pickAtLeastTwo: "至少选择 2 项。",
    pickLimit: "最多选择 {max} 项。",
    compareTitle: "比较 {count} 项",
    compareTable: "汇总",
    compareNote: "稳定性按所选时间段的每周数据计算。",

    itemSheetTitle: "{noun}排名",
    statCurrent: "当前",
    statBest: "最佳",
    statAverage: "平均",
    statCharted: "上榜天数",
    statStability: "稳定性",
    versionsHeading: "合并的版本",
    albumSongs: "上榜歌曲",
    weeklyPresence: "每周热度",
    rankTrend: "排名走势",
    trendNeedMore: "多访问几天后显示走势。",
    historyTable: "每日排名",
    colDate: "日期",
    colRank: "排名",
    colChange: "变化",
    colVersion: "版本",
    colAlbum: "专辑",
    colSpotifyRank: "Spotify 排名",

    historyHeading: "历史排名",
    historySummary: "{count} 份快照 · {from} 至 {to}",
    historyEmpty: "暂无快照，查看排行榜时自动保存。",
    browseHistory: "查看历史排行",
    historyMode: "历史排行",
    backToCurrent: "返回当前",
    weeksCount: "{count} 周",
    importModeLabel: "导入方式",
    importMode_replace: "替换当前",
    importMode_merge: "合并到当前",
    mergedInto: "已合并为「{name}」。",
    historyDate: "日期",
    historyComparedWith: "对比 {date}。",
    historyFirstDay: "这是最早的记录。",
    exportJson: "导出 JSON",
    exportCsv: "导出 CSV",
    importHistory: "导入",
    clearHistory: "清空",
    clearConfirm: "清空全部排名历史？此操作不能撤销。",
    historyCleared: "已清空排名历史。",
    historyInvalid: "历史文件格式不正确。",
    importHistoryTitle: "导入历史排名",
    importSummary: "{total} 份快照：{fresh} 份新增，{overlap} 份与本地同一天。",
    mergeKeep: "合并，保留本地",
    mergeKeepText: "同一天保留本地记录。",
    mergeOverwrite: "合并，以文件为准",
    mergeOverwriteText: "同一天使用文件中的记录。",
    mergeReplace: "替换全部",
    mergeReplaceText: "删除本地历史，只保留文件数据。",
    replaceConfirm: "这会删除本地的全部历史排名，确定吗？",
    historyImported: "已导入：新增 {added} 份，替换 {replaced} 份。",

    // Errors
    errNotConnected: "请先登录 Spotify。",
    errAuthCancelled: "已取消 Spotify 授权。",
    errAuthFailed: "Spotify 授权失败：{error}",
    errAuthState: "登录校验失败，请重试。",
    errMissingClientId: "缺少 Spotify Client ID。",
    errNotAllowed: "该账号不在当前 Client ID 的用户名单中，请绑定自己的 Client ID。",
    errForbidden: "Spotify 拒绝了这次请求。",
    errQuota: "已达到 Spotify 的请求配额，请稍后再试。",
    errNotFound: "找不到该内容，或没有读取权限。",
    errPlaylistNotOwned: "无法读取歌单「{name}」，它可能是私密歌单。可以在 Spotify 桌面版全选歌曲（Ctrl/⌘+A）复制后粘贴到这里。"
  },

  en: {
    // App
    pageTitle: "Groove · Music toolbox",
    switchLanguage: "中文",
    switchLanguageTitle: "切换到中文",
    footer: "Artwork belongs to its respective owners. Not affiliated with Spotify.",
    close: "Close",
    cancel: "Cancel",
    copy: "Copy",
    copied: "Copied.",
    manage: "Manage",
    loading: "Loading…",
    loadingProgress: "Loading {done}/{total}",

    nav_home: "Home",
    nav_wall: "Cover wall",
    nav_analysis: "Analysis",
    nav_top: "Top charts",

    // Home
    heroText: "Cover walls, listening analysis and top charts, all in your browser.",
    toolWallText: "Every cover once, sized by track count. Export as an image.",
    toolAnalysisText: "Artists, albums and decades, with song versions merged.",
    toolTopText: "Top songs, artists and albums; steady favourites rank higher.",
    homeSetupTitle: "Connect your own Spotify app first",
    homeSetupText: "Spotify only allows the app owner (with Premium) and up to 5 added accounts.",
    homeConnectedTitle: "Connected to Spotify",

    // Account / setup
    setUpSpotify: "Set up Spotify",
    signIn: "Sign in",
    connectedShort: "Connected",
    connectedOwn: "Using your own Client ID.",
    connectedBuiltin: "Using the built-in Client ID.",
    disconnect: "Disconnect",
    setupTitle: "Connect Spotify",
    setupSubtitle: "You need your own Spotify app (the owner needs Premium). It takes a few minutes.",
    step1Title: "Create an app",
    step1Text: "Sign in to the dashboard, click Create app and choose Web API.",
    openDashboard: "Open the Spotify dashboard",
    step2Title: "Add the Redirect URI",
    step2Text: "Add this address to the app's Redirect URIs.",
    step3Title: "(Optional) Add friends",
    step3Text: "Add their Spotify email under User Management (up to 5).",
    step4Title: "Paste the Client ID",
    clientIdPlaceholder: "32-character Client ID",
    saveAndSignIn: "Save and sign in",
    clientIdInvalid: "A Client ID is 32 letters and digits.",
    builtinNote: "Already allow-listed by the site owner?",
    useBuiltin: "Use the built-in Client ID",
    redirecting: "Redirecting to Spotify…",
    connected: "Connected to Spotify.",
    disconnected: "Disconnected from Spotify.",

    // Collection + import
    collectionLabel: "Current collection",
    tracksUnit: "tracks",
    albumsUnit: "albums",
    artistsUnit: "artists",
    importButton: "Import",
    importTitle: "Import",
    importSubtitle: "For the cover wall and the analysis.",
    playlistPlaceholder: "Paste Spotify playlist, album, song or artist links",
    importLinksHint: "Paste several links at once: public playlists, albums, songs and artists all work.",
    savedAlbums: "Saved albums",
    likedSongs: "Liked songs",
    sampleButton: "Sample playlist",
    sampleNote: "No sign-in needed",
    invalidUrl: "No Spotify link found.",
    imported: "Imported “{name}”.",
    importedSkipped: "Imported “{name}”, skipped {count} unreadable playlists.",
    defaultCollectionName: "My cover wall",
    noCovers: "No album covers found.",

    // Cover wall
    wallHeading: "Cover wall",
    shapeLabel: "Shape",
    shape_classic: "Classic",
    shape_heart: "Heart",
    shape_circle: "Circle",
    shape_diamond: "Diamond",
    shape_hexagon: "Hexagon",
    showLabels: "Labels",
    shuffle: "Shuffle",
    mergeSimilar: "Merge similar",
    merging: "Comparing…",
    grid: "{columns} × {rows}",
    undo: "Undo",
    redo: "Redo",
    editHeading: "Edit",
    editEmpty: "Click a cover to edit it.",
    weight: "Weight",
    areaInfo: "{percent}% of area · {count} tracks",
    coverVersion: "Cover version",
    versionTracks: "{count} tracks",
    splitVersions: "Split versions",
    resetWeight: "Reset",
    hide: "Hide",
    show: "Show",
    resetAll: "Reset all",
    albumListHeading: "Albums",
    shownCount: "{shown} of {total} shown",
    hidden: "Hidden",
    versionsBadge: "{count} versions",
    exportHeading: "Export",
    exportPng: "Export PNG",
    exporting: "Exporting…",
    saveJson: "Save layout",
    loadJson: "Load layout",
    layoutLoaded: "Layout loaded.",
    invalidLayout: "Invalid layout file.",
    nothingToExport: "Nothing to export.",
    exported: "Exported a {width} × {height} PNG.",
    exportedWithFailures: "Exported; {count} covers failed and were replaced.",
    pngFailed: "Could not create the image.",
    merged: "Merged {count} album groups.",
    nothingToMerge: "No similar albums found.",
    split: "Split into {count} versions.",

    // Analysis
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
    artistDistNote: "Songs credited",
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

    // Top charts
    topHeading: "Your top charts",
    topSignIn: "Sign in to Spotify to see your top charts.",
    refresh: "Refresh",
    toWall: "Make a cover wall",
    top_tracks: "Songs",
    top_artists: "Artists",
    top_albums: "Albums",
    noun_tracks: "Song",
    noun_artists: "Artist",
    noun_albums: "Album",
    range_short_term: "4 weeks",
    range_medium_term: "6 months",
    range_long_term: "1 year",
    range_custom: "Custom",
    rangeFrom: "From",
    rangeTo: "To",
    compareLabel: "Compare",
    compareNone: "None",
    topMerged: "Merged versions of {count} songs.",
    topAlbumsNote: "Albums are derived from your top songs.",
    topEmpty: "No data.",
    customNote: "Based on {weeks} weeks of local data.",
    customEmpty: "No local data for this period.",
    topNoteStable: "Adjusted with {weeks} weeks of data.",
    topNoteCollecting: "{weeks}/{min} weeks recorded; using Spotify's order for now.",
    changeNew: "NEW",
    changeOut: "OUT",
    notCharted: "not charted",
    weeksPresent: "{present}/{weeks} wk",
    steadinessTitle: "Coefficient of variation {cv} · stability × {factor}",
    visitsCount: "{count} visits",
    topWallSongs: "My top songs · {range}",
    topWallAlbums: "My top albums · {range}",
    wallCreated: "Created the cover wall “{name}”.",

    methodHeading: "Ranking method",
    dynamicToggle: "Dynamic stability",
    stabilityWeight: "Strength",
    stabilityHint: "On the chart in only 1 of 4 weeks: × {factor} · every week: × 1",
    methodExplain: "Compares each song's weekly share of your 4-week chart; the steadier, the bigger the boost.",

    compareSongs: "Compare",
    compareNow: "Compare",
    pickedCount: "{count} of {max} selected",
    pickAtLeastTwo: "Pick at least 2.",
    pickLimit: "You can pick up to {max}.",
    compareTitle: "Comparing {count}",
    compareTable: "Summary",
    compareNote: "Stability uses the weekly data of the selected period.",

    itemSheetTitle: "{noun} ranking",
    statCurrent: "Now",
    statBest: "Best",
    statAverage: "Average",
    statCharted: "Days charted",
    statStability: "Stability",
    versionsHeading: "Merged versions",
    albumSongs: "Charting songs",
    weeklyPresence: "Weekly share",
    rankTrend: "Rank over time",
    trendNeedMore: "Visit on more days to see a trend.",
    historyTable: "Daily ranks",
    colDate: "Date",
    colRank: "Rank",
    colChange: "Change",
    colVersion: "Version",
    colAlbum: "Album",
    colSpotifyRank: "Spotify rank",

    historyHeading: "Ranking history",
    historySummary: "{count} snapshots · {from} to {to}",
    historyEmpty: "No snapshots yet. They're saved as you view the charts.",
    browseHistory: "Browse past charts",
    historyMode: "Past chart",
    backToCurrent: "Back to now",
    weeksCount: "{count} weeks",
    importModeLabel: "Import as",
    importMode_replace: "Replace",
    importMode_merge: "Merge",
    mergedInto: "Merged into “{name}”.",
    historyDate: "Date",
    historyComparedWith: "Compared with {date}.",
    historyFirstDay: "This is the earliest saved day.",
    exportJson: "Export JSON",
    exportCsv: "Export CSV",
    importHistory: "Import",
    clearHistory: "Clear",
    clearConfirm: "Delete all ranking history? This can't be undone.",
    historyCleared: "Ranking history cleared.",
    historyInvalid: "Invalid history file.",
    importHistoryTitle: "Import ranking history",
    importSummary: "{total} snapshots: {fresh} new, {overlap} on days already saved.",
    mergeKeep: "Merge, keep local",
    mergeKeepText: "Same day: keep the local one.",
    mergeOverwrite: "Merge, prefer the file",
    mergeOverwriteText: "Same day: use the file's.",
    mergeReplace: "Replace everything",
    mergeReplaceText: "Delete local history; keep only the file.",
    replaceConfirm: "This deletes all local ranking history. Continue?",
    historyImported: "Imported: {added} added, {replaced} replaced.",

    // Errors
    errNotConnected: "Please sign in to Spotify first.",
    errAuthCancelled: "Spotify sign-in was cancelled.",
    errAuthFailed: "Spotify sign-in failed: {error}",
    errAuthState: "Sign-in check failed, please try again.",
    errMissingClientId: "Missing Spotify Client ID.",
    errNotAllowed: "This account isn't allowed for the current Client ID. Connect your own Client ID.",
    errForbidden: "Spotify refused the request.",
    errQuota: "Spotify's request quota is used up. Please try again later.",
    errNotFound: "Not found, or you don't have access to it.",
    errPlaylistNotOwned: "Can't read the playlist “{name}”; it may be private. You can copy all its songs in the desktop app (Ctrl/⌘+A) and paste them here."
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

// Exposed for the key-coverage check in the tests.
export const _messages = messages;
