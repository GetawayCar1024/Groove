# Groove · 音乐工具箱

**在线使用 / Live:** https://getawaycar1024.github.io/Groove/

一个纯前端的 Spotify 工具箱（原名 Coverwall）。A browser-only Spotify toolbox (formerly Coverwall).

- **封面墙 / Cover wall**：把歌单变成一面专辑封面墙，每张封面只出现一次，面积随曲目数变化，排列随机但始终连通、对称。
- **分析 / Analysis**：任意导入（歌单、收藏、粘贴的歌曲…）的艺人分布、专辑分布、年代、发行类型、加入时间；同一首歌的不同版本先合并再统计。
- **排行榜 / Top charts**：你最常听的歌曲、艺人和专辑（4 周 / 6 个月 / 1 年 / 自定义时间段）；单曲版与专辑版等多个版本会合并；**稳定常听的歌加分，只在某一周集中听的歌加分少**；历史排名保存在本地，可对比、可导出。

原生 JavaScript + Vite，无后端。界面支持中文 / English 切换。

## 功能 / Features

- 从 Spotify 导入：歌单、专辑、歌曲、艺人链接（可一次粘贴多个、混合粘贴），以及**我收藏的专辑**、**我喜欢的歌曲**（OAuth PKCE，浏览器端，无需 client secret）
- 封面墙形状预设：经典（近似长方形）、爱心、圆形、菱形、六边形；打乱排列，同一随机种子结果相同
- **合并相似专辑**：同一艺人的不同版本（Deluxe、Remastered、Anniversary…）按标题或封面相似度合并，曲目数相加；可选择封面版本，也可拆分
- 手动调整权重、隐藏专辑、撤销 / 重做
- 导出 PNG（约 2400 px 宽，空白处透明）；保存 / 载入布局 JSON（含分析所需的歌曲数据）
- 分析：曲目数、不同歌曲数、艺人、专辑、总时长、平均时长、年份跨度、露骨内容比例、艺人集中度与多样性
- 排行榜：版本合并、名次变化、排名走势、历史导出 JSON / CSV、由热门专辑一键生成封面墙
- 不登录也能用示例歌单体验封面墙和分析

## 本地运行 / Development

需要 Node.js 18+。

```bash
npm install
npm run dev      # http://127.0.0.1:5173/
npm test         # 排版、合并、导入、分析、排行与历史的测试
npm run build    # 构建到 dist/
```

请使用 `http://127.0.0.1:5173/` 而不是 `localhost`，Spotify 不接受 `localhost` 作为 Redirect URI。

## 导入 / Import

在输入框粘贴任意 Spotify 链接（或 `spotify:` URI），可以多个、混合：

| 来源 | 导入方式 |
|---|---|
| 自己创建或协作的歌单 | 读取全部歌曲，按专辑聚合 |
| 他人的歌单 | Spotify 不开放内容（见下），会提示改用复制粘贴 |
| 歌曲（可多首） | 逐首查询，按专辑聚合 |
| 专辑（可多张） | 每张专辑按其总曲目数计入 |
| 艺人 | 该艺人的所有专辑 |
| 我收藏的专辑 / 我喜欢的歌曲 | 读取整个资料库（按钮导入） |

**导入别人的歌单**：自 2026 年 2 月起，开发模式的应用只能读取用户自己创建或协作的歌单内容，无法绕过。替代方法：在 Spotify 桌面版打开该歌单，按 Ctrl/⌘+A 全选、Ctrl/⌘+C 复制（得到每首歌的链接），然后直接粘贴到 Groove（逐首查询，较慢），或粘贴到你自己的新歌单再导入那个歌单（更快）。

## 排行榜算法 / Top charts

Spotify 的 `GET /me/top/{tracks,artists}` 只给名次（每个时间段最多取 100 个），不给播放次数，并且把同一首歌的单曲版、专辑版、重制版当作不同的歌分别排名：一首歌的收听被拆散，还会重复占位。Groove 的处理（`src/songs.js`、`src/stats.js`）：

1. **识别同一首歌**：ISRC（录音编码）相同，或者去掉版本标记（Remaster、Single Version、Radio Edit、feat. …）后标题与主艺人相同。Remix、Live、Acoustic 等是不同的录音，不合并。
2. **名次换算成估计份额**：收听分布接近幂律，第 r 名记为 w(r) = r^-0.8。合并后的歌把各版本的份额相加，再重新排名。例如两个版本分别排第 2、第 5，合计约 0.85，高于第 3 名（约 0.42），低于第 1 名（1）。
3. **专辑榜**由歌曲榜推算：专辑得分为其歌曲份额之和；以单曲形式听的歌计入它所在的专辑；同一专辑的标准版与豪华版合并。艺人榜直接使用 Spotify 的结果（艺人没有版本问题）。
4. **稳定性加权**：Spotify 不提供播放次数，所以 Groove 每天保存一次「最近 4 周」榜单，并按周各取一份。一首歌每周的值 x_w 为它当周的份额 w(名次)，未上榜为 0；用变异系数 CV = σ / μ 衡量它在各周之间的波动：每周都一样为 0，只在一周出现则很大。最终得分 = 份额 × 1 / (1 + κ·CV)，κ 为页面上可调的「稳定性权重」（0 即 Spotify 原排名）。例如 κ = 0.5 时，4 周里只有 1 周上榜的歌得分 × 0.54。CV 除以了平均值，衡量的是「是否均匀」而不是「是否热门」（热门程度已经在份额里）。没有打开网站的周是「未知」而不是 0，不参与计算；满 3 周数据后才开始调整。
5. **自定义时间段**：用本地保存的、落在该时间段内的每周数据计算：基础分为平均每周份额，再乘以稳定性系数。数据从你第一次打开排行榜开始积累。
6. **历史**：每次查看自动把快照存进 `localStorage`（每个榜单每天一份；条目信息只存一份，几个月的数据也很小）。名次变化（▲ / ▼ / 新）对比的是 Groove 在那一天的排名；点开条目可看每周热度和每日排名走势；支持导出 JSON（可再导入合并）和 CSV。
开发模式下 Spotify 已不再提供流派（genres）、热度（popularity）和播放次数，所以分析与排行不包含这些，稳定性只能依靠本地积累的每周数据。

## Spotify 登录

只有导入和排行榜需要登录。未登录时会跳转到 Spotify 授权，回来后自动继续刚才的操作。申请的权限均为只读：`playlist-read-private`、`playlist-read-collaborative`、`user-library-read`、`user-top-read`。旧版本登录过的用户在第一次使用新功能时需要重新授权一次。

项目内置了 Client ID（`src/spotify.js`，可在构建时用 `VITE_SPOTIFY_CLIENT_ID` 覆盖）。PKCE 流程中 Client ID 是公开信息，不是密钥。用户也可以在页面上改用自己的 Client ID（只保存在本地浏览器）。

Spotify 开发模式的限制：

- 只有在 Developer Dashboard → **User Management** 中添加的账号可以登录；
- 只能读取当前用户创建或协作的歌单内容（专辑、歌曲、艺人、资料库不受此限制）；
- 请求配额较小，遇到限流（HTTP 429）时会按 `Retry-After` 自动等待重试；
- 每个部署地址都要加入 **Redirect URIs**，例如 `http://127.0.0.1:5173/` 和 `https://getawaycar1024.github.io/Groove/`。

## 排版算法 / Layout

`src/layout.js`：

1. 每张专辑是一个正方形，边长与权重的平方根成正比；
2. 生成目标轮廓：经典模式为接近正方形的矩形（可在底部两角或四角挖去相同缺口），预设模式为按面积缩放的爱心 / 圆形 / 菱形 / 六边形栅格；
3. 逐格填充，优先放置“落后于整体进度”的尺寸，使大封面均匀分布；个别封面可以 ±1～2 格补缝，并用有限回溯搜索寻找完美填充；
4. 按最终外形打分（内部空洞、不对称、偏离轮廓都会扣分），不连通的结果直接淘汰，并有一个保证连通的兜底排法。

## 目录结构

- `src/layout.js` 封面墙排版算法与形状预设
- `src/merge.js` 相似专辑识别（标题归一化 + 封面差异哈希）与合并 / 拆分
- `src/songs.js` 同一首歌的不同版本识别
- `src/spotify.js` PKCE 登录、token 刷新、导入、资料库与排行榜 API
- `src/analysis.js` / `src/analysis-view.js` 集合分析
- `src/stats.js` / `src/top-view.js` 排行榜合并算法与本地历史
- `src/export.js` PNG 导出
- `src/i18n.js` 中英文文案；`src/icons.js` 界面线性图标
- `src/main.js` 视图切换、封面墙界面与交互
- `public/` 应用图标（`icon.svg` 为唯一源文件）与 Web App Manifest
- `test/` `node --test` 测试

## 许可 / License

代码以 [MIT License](LICENSE) 开源。

MIT 许可只覆盖本项目的代码。专辑封面的版权归各自所有者：导出的图片包含 Spotify 提供的封面，请仅用于个人用途，并遵守 Spotify 与版权方的条款。本项目与 Spotify 无隶属关系。

The code is released under the [MIT License](LICENSE). The license covers the code only — album artwork belongs to its respective owners. Not affiliated with Spotify.
