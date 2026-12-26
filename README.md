# 清风工具箱 · 云端音源清单

本仓库只存放一份 JSON 清单 `music-sources.json`，供「清风工具箱」Android 应用在运行时实时读取。
**不托管、不分发任何第三方音源脚本**：清单里只有脚本的原始地址与元信息，应用在用户点击时才从上游仓库拉取。

## 为什么放云端

- 音源上下线频繁（上游改后端、换版本），清单放云端后增删条目、改推荐位、加新地址都不用重新发版；
- 应用内置兜底清单，网络不可达时退回兜底，功能不中断。

## 应用内读取顺序

1. `https://raw.githubusercontent.com/qingfengOfficial/qingfeng-music-sources/main/music-sources.json`
2. `https://cdn.jsdelivr.net/gh/qingfengOfficial/qingfeng-music-sources@main/music-sources.json`
3. 代码内兜底清单

两条地址都会先过一遍「GitHub 加速线路探活」，取最快的一条。

## 字段

| 字段 | 说明 |
| --- | --- |
| `schema` | 清单格式版本，目前 `1` |
| `updated` | 清单更新日期 |
| `sources[].id` | 稳定标识，决定覆盖更新的落点；不以 `lx_cloud_` 开头时应用自动补 |
| `sources[].name` / `version` / `author` / `license` | 展示与致谢信息 |
| `sources[].platforms` | 支持平台（展示用文本） |
| `sources[].note` | 实测情况与已知限制，显示在应用卡片上 |
| `sources[].urls` | 脚本地址，建议 raw + jsDelivr 两条，按顺序尝试 |
| `sources[].sha256` | 脚本全文（UTF-8）的 SHA-256，64 位小写；应用下载后先比对，不符拒装 |
| `sources[].recommended` | 是否进入「一键获取推荐」 |

## 签名（自 v2.6 R115 起强制）

清单必须配一份分离签名 `music-sources.json.sig`（ECDSA P-256 / SHA-256，单行 base64）。

- 应用内置公钥，指纹 `faca2206`；**清单未签名或验签失败时整条线路作废**，回退到内置兜底清单（fail closed）。
  这是刻意的：只靠清单里的 `sha256` 的话，能改本仓库的人就能把任意脚本写成「校验通过」。
- 信任链：App 内置公钥 → 验签清单 → 清单里的脚本 `sha256` → 下载到的脚本。
- **改动清单后必须重新签名并上传 `.sig`**，否则所有用户的云端清单都会失效（改完忘记签名 = 线上直接回退兜底）：
  `bash deploy/sign_catalog.sh --publish`（在应用仓库里执行，私钥只在本机 `~/.config/qingfeng/`）。
- 私钥绝不进任何仓库；更换私钥时在应用里把新公钥排到 `MusicCloudSignature.PUBLIC_KEYS` 最前、旧键保留一个版本过渡。

## 更新约定

- 改完直接提交到 `main`，应用下次打开「云端音源」或点「刷新清单」即可看到；
- **缓存**：`raw.githubusercontent.com` 改完可能有数分钟边缘缓存；`cdn.jsdelivr.net` 的 `@main` 最长 12 小时，想立刻生效就请求
  `https://purge.jsdelivr.net/gh/qingfengOfficial/qingfeng-music-sources@main/music-sources.json` 清一次；
- 新增音源请填可核验的原始地址与许可信息，不填来路不明的聚合接口；
- 无法维系的条目请下调 `recommended` 或在 `note` 写清限制，不要悄悄删掉留下失效卡片。
