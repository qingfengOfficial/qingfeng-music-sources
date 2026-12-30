# 清风工具箱 · 云端音源清单

本仓库存放「清风工具箱」Android 应用运行时读取的 `music-sources.json` 清单，以及用户在清单中指定、由用户提供并授权存放的 LX 音源脚本（`sources/` 目录）。

- 应用**不把脚本打包进 APK**：每次由用户选择后，才按清单里的 URL 经 GitHub 加速线路探活并下载到应用私有目录。
- 脚本版权与许可归原作者所有，原文件头部的 `@name/@version/@author/@license` 声明保持原样；未声明许可的脚本已在清单 `risk` 字段明确标注。
- 清单只记录元信息、原始/仓库地址与 sha256；脚本是否可用、是否被作者更新或后端是否失效均不保证，请自行判断。

## 在线监测站（GitHub Pages）

- 地址：<https://qingfengofficial.github.io/qingfeng-music-sources/>
- 页面把 `music-sources.json` 清单与公开音源监测快照（`status.json`）合并展示：每个音源的可用性、各平台通过情况、最近检测趋势、收录日期与风险提示，支持搜索和按状态筛选。
- **自动更新**：`.github/workflows/sync-status.yml` 每 4 小时运行一次 `scripts/update_status.py`，抓取监测页并重写 `status.json`；只有状态发生变化时才提交，GitHub Pages 随即重新发布。
- **清单与脚本变动**仍按原来的签名流程手动提交；自动任务不会修改 `music-sources.json`、`sources/` 或 `.sig`。
- `status-map.json` 保存「清单 id → 监测页路径」的映射，避免监测页地址 hash 变化或清单重新排序时错配。新导入的监测页音源可用 `python3 scripts/update_status.py --refresh-map anhe_cards.json` 按 sha256 重建映射；不在映射里或没有监测数据的清单条目会显示「暂无监测」。
- 本地预览：在仓库根目录运行 `python3 -m http.server 8080`，打开 <http://localhost:8080/>。手动同步一次：`python3 scripts/update_status.py`。

## 应用内读取顺序

1. `https://raw.githubusercontent.com/qingfengOfficial/qingfeng-music-sources/main/music-sources.json`
2. `https://cdn.jsdelivr.net/gh/qingfengOfficial/qingfeng-music-sources@main/music-sources.json`
3. 代码内兜底清单

两条地址都会先过一遍「GitHub 加速线路探活」，取最快的一条；应用打开音源面板与进入音乐页时会强制刷新（jsDelivr purge + cache-buster），实时显示清单里新增/变化的条目。

## 字段

| 字段 | 说明 |
| --- | --- |
| `schema` | 清单格式版本，目前 `1` |
| `updated` | 清单更新日期 |
| `sources[].id` | 稳定标识，决定覆盖更新的落点；不以 `lx_cloud_` 开头时应用自动补 |
| `sources[].name` / `version` / `author` / `license` | 展示与致谢信息 |
| `sources[].platforms` | 支持平台（展示用文本） |
| `sources[].note` | 实测情况与已知限制，显示在应用卡片上 |
| `sources[].urls` | 脚本地址，raw + jsDelivr 两条，按顺序尝试 |
| `sources[].sha256` | 脚本全文（UTF-8）的 SHA-256，64 位小写；应用下载后先比对，不符拒装 |
| `sources[].recommended` | 是否进入「一键获取推荐」 |
| `sources[].added` | 收录日期 `YYYY-MM-DD`，列表按此倒序 |
| `sources[].risk` | 可选风险提示（混淆/许可未声明等），应用原样红字显示 |

## 当前收录的脚本

| 文件 | 名称 | 版本 | 说明 |
| --- | --- | --- | --- |
| `sources/stellarwave-v4.0.2.js` | 星澜聚合音源 | 4.0.2 | 用户提供，MIT |
| `sources/molan-v2.4.1.js` | 墨澜聚合音源 | 2.4.1 | 用户提供，MIT，混淆保护 |
| `sources/qixian-dev-1.1.2.js` | 栖弦Dev1.1.2蛊 | 1.1.2 | 用户提供，许可未声明 |
| `sources/universe-v1.0.3.js` | 宇宙音源 | 1.0.3 | 用户提供，许可未声明 |
| `sources/yuxi-final.js` | 屿溪-终章 | 0.0.0 | 用户提供，许可未声明，混淆 |
| `sources/hywmusic-beta-0.74.0.js` | HYWmusic_beta_公益测试 | 0.74.0 | 用户提供，MIT |
| `sources/kxh-test-1.7.17.js` | K×H测试 | 1.7.17 | 用户提供，保留版权头 |
| `sources/changqing-svip-1.2.0.js` | 长青SVIP音源（二改修复版） | 1.2.0 | 用户提供，许可未声明，混淆 |
| `sources/luoxue-vip-v9.js` | 洛雪独家音源 V9 | 9 | 用户提供，许可未声明，混淆 |
| `sources/fish-music-v1.10.7.js` 等 27 个 | 2026-12-31 新增 | 见清单 | 来自 AnhePlayer 音源监测页（anhe-player.loc.cc/sources）的 LX 音源快照；清单 `note` 记录该站 2026-12-31 检测状态，`source` 记录来源页 |

保留的两条上游兜底：墨澜 2.4.0 / 2.3.0（`baiji6/molanyinyueyuan`，MIT），不复制到本仓库。

> 2026-12-31：从 AnhePlayer 音源监测页抓取了当时展示的 31 个 LX 音源，去重后新增 27 个脚本（`fish_music 1.10.07`、三音源融合 9.9.9、墨澜 2.5.0、六源合一 LX 1.7.6 等），全部写入清单并按 `added=2026-12-31` 排在前面。检测状态仅代表该站当日快照，不代表应用实测。

## 签名（自 v2.6 R115 起强制）

清单必须配一份分离签名 `music-sources.json.sig`（ECDSA P-256 / SHA-256，单行 base64）。

- 应用内置公钥，指纹 `faca2206`；**清单未签名或验签失败时整条线路作废**，回退到内置兜底清单（fail closed）。
- 信任链：App 内置公钥 → 验签清单 → 清单里的脚本 `sha256` → 下载到的脚本。
- **改动清单后必须重新签名并上传 `.sig`**：
  `bash deploy/sign_catalog.sh --publish`（在应用源码仓库执行，私钥只在本机 `~/.config/qingfeng/`）。
- 私钥绝不进任何仓库；更换私钥时在应用里把新公钥排到 `MusicCloudSignature.PUBLIC_KEYS` 最前、旧键保留一个版本过渡。

## 更新约定

- 改完直接提交到 `main`，应用打开「音源工作台」或进入音乐页时会强制刷新清单并实时显示新增条目；
- jsDelivr `@main` 可能缓存，所以应用强制刷新时会先 purge `music-sources.json` 并给请求加时间戳参数；脚本 URL 也带 cache-buster；
- 新增音源请保留原作者版权/许可头，并在清单 `note` / `risk` 中如实写明已知限制；不要删除无法维系的条目而不留说明。
