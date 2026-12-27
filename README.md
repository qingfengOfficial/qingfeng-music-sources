# 清风工具箱 · 云端音源清单

本仓库存放「清风工具箱」Android 应用运行时读取的 `music-sources.json` 清单，以及用户在清单中指定、由用户提供并授权存放的 LX 音源脚本（`sources/` 目录）。

- 应用**不把脚本打包进 APK**：每次由用户选择后，才按清单里的 URL 经 GitHub 加速线路探活并下载到应用私有目录。
- 脚本版权与许可归原作者所有，原文件头部的 `@name/@version/@author/@license` 声明保持原样；未声明许可的脚本已在清单 `risk` 字段明确标注。
- 清单只记录元信息、原始/仓库地址与 sha256；脚本是否可用、是否被作者更新或后端是否失效均不保证，请自行判断。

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

保留的两条上游兜底：墨澜 2.4.0 / 2.3.0（`baiji6/molanyinyueyuan`，MIT），不复制到本仓库。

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
