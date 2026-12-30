#!/usr/bin/env python3
"""同步音乐音源健康状态到 status.json（供 GitHub Pages 监测站读取）。

数据来源：AnhePlayer 公开音源监测页（https://anhe-player.loc.cc/sources/）。
监测页每 4 小时由上游自动检测一次，本脚本只负责抓取、解析、与
music-sources.json 清单按 sha256 / status-map.json 对齐，不改动清单与脚本。

用法：
  python3 scripts/update_status.py                 # 抓取线上监测页并写 status.json
  python3 scripts/update_status.py --html page.html # 用本地快照解析（测试用）
  --refresh-map <cards.json>                       # 按 sha256 重建 status-map.json（导入 Anhe 卡片时需要）
  python3 scripts/update_status.py --dry-run       # 只打印摘要，不写文件
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "music-sources.json"
MAP_PATH = ROOT / "status-map.json"
OUT_PATH = ROOT / "status.json"
SOURCE_PAGE = "https://anhe-player.loc.cc/sources/"

STATUS_LABEL = {
    "available": "可用",
    "partial": "部分可用",
    "unavailable": "检测未通过",
    "network_error": "检测环境异常",
    "unknown": "暂无检测",
}

CARD_RE = re.compile(
    r'<article\b[^>]*class="[^"]*\bsrc-card\b[^"]*"[^>]*>.*?</article>',
    re.S,
)


def clean_text(fragment: str) -> str:
    text = re.sub(r"<[^>]+>", " ", fragment or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def attr(tag: str, name: str) -> str:
    m = re.search(r'\b' + re.escape(name) + r'="([^"]*)"', tag or "")
    return html.unescape(m.group(1)) if m else ""


def parse_history(block: str) -> list[dict]:
    out: list[dict] = []
    for cls, title in re.findall(r'<span class="hist-cell ([^"]*)" title="([^"]*)"', block):
        title = html.unescape(title)
        parts = [p.strip() for p in title.split("·")]
        if len(parts) < 3:
            continue
        date_m = re.match(r"(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})", parts[0])
        if not date_m:
            continue
        at = "%s-%02d-%02d %02d:%s" % (
            date_m.group(1),
            int(date_m.group(2)),
            int(date_m.group(3)),
            int(date_m.group(4)),
            date_m.group(5),
        )
        score_m = re.match(r"(\d+)\s*/\s*(\d+)", parts[2])
        state = cls.strip()
        if state.startswith("is-"):
            state = state[3:]
        state = state.replace("_", "_")
        out.append(
            {
                "at": at,
                "status": state,
                "label": parts[1],
                "score": "%s/%s" % (score_m.group(1), score_m.group(2)) if score_m else "",
            }
        )
    return out


def parse_platforms(block: str) -> list[dict]:
    out: list[dict] = []
    pattern = re.compile(
        r'<span class="pill ([^"]*)" title="([^"]*)"[^>]*>(.*?)</span>',
        re.S,
    )
    for cls, title_attr, inner in pattern.findall(block):
        classes = cls.split()
        state = "idle"
        for item in classes:
            if item.startswith("is-"):
                state = item[3:].replace("-", "_")
                break
        em = re.search(r"<em[^>]*>(.*?)</em>", inner, re.S)
        label = clean_text(em.group(1)) if em else ""
        name_html = re.sub(r"<em[^>]*>.*?</em>", " ", inner, flags=re.S)
        name_html = re.sub(r"<i[^>]*>.*?</i>", " ", name_html, flags=re.S)
        name = clean_text(name_html)
        title_attr = html.unescape(title_attr)
        parts = [p.strip() for p in title_attr.split("·")]
        detail = " · ".join(parts[2:]) if len(parts) > 2 else title_attr
        out.append(
            {
                "name": name,
                "state": state,
                "label": label,
                "detail": detail,
            }
        )
    return out


def parse_page(page: str) -> dict:
    plain = clean_text(page[:60000])
    checked_m = re.search(
        r"最后检测\s*(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})",
        plain,
    )
    checked_at = ""
    if checked_m:
        checked_at = "%s-%02d-%02d %02d:%s" % (
            checked_m.group(1),
            int(checked_m.group(2)),
            int(checked_m.group(3)),
            int(checked_m.group(4)),
            checked_m.group(5),
        )

    cards: list[dict] = []
    for block in CARD_RE.findall(page):
        open_tag_m = re.match(r"<article\b[^>]*>", block)
        open_tag = open_tag_m.group(0) if open_tag_m else block[:400]
        status = attr(open_tag, "data-status") or "unknown"
        title_m = re.search(r'<h2[^>]*class="src-title"[^>]*>(.*?)</h2>', block, re.S)
        title = clean_text(title_m.group(1)) if title_m else ""
        tags = re.findall(r'<span class="tag ([^"]*)"[^>]*>(.*?)</span>', block, re.S)
        version = ""
        status_tag = ""
        for tag_cls, tag_html in tags:
            tag_text = clean_text(tag_html)
            if "tag-version" in tag_cls.split():
                version = tag_text.lstrip("v")
            elif tag_text:
                status_tag = status_tag or tag_text
        author_m = re.search(r'<span class="src-author"[^>]*>(.*?)</span>', block, re.S)
        author = clean_text(author_m.group(1)) if author_m else ""
        if author.lower().startswith("by "):
            author = author[3:].strip()
        score_m = re.search(
            r'<div class="src-score"[^>]*>\s*<b[^>]*>(\d+)</b>\s*<span[^>]*>\s*/\s*(\d+)\s*</span>',
            block,
            re.S,
        )
        score = int(score_m.group(1)) if score_m else 0
        total = int(score_m.group(2)) if score_m else 0
        desc_m = re.search(r'<p class="src-desc"[^>]*>(.*?)</p>', block, re.S)
        desc = clean_text(desc_m.group(1)) if desc_m else ""
        source_path = attr(block, "data-source-path")
        download_name = attr(block, "data-download-name")
        history = parse_history(block)
        platforms = parse_platforms(block)
        cards.append(
            {
                "name": title,
                "version": version,
                "author": author,
                "status": status if status in STATUS_LABEL else "unknown",
                "status_label": status_tag or STATUS_LABEL.get(status, "暂无检测"),
                "score": score,
                "total": total,
                "path": source_path,
                "download_name": download_name,
                "desc": desc,
                "platforms": platforms,
                "history": history,
                "checked_at": history[-1]["at"] if history else checked_at,
            }
        )
    if not checked_at:
        for card in cards:
            if card["checked_at"]:
                checked_at = max(checked_at, card["checked_at"])
    return {"checked_at": checked_at, "cards": cards}


def write_if_changed(path: Path, data: dict) -> bool:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == text:
        return False
    path.write_text(text, encoding="utf-8")
    return True


def fetch_page(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "qingfeng-music-sources-status/1.0 (+https://github.com/qingfengOfficial/qingfeng-music-sources)",
            "Accept": "text/html,application/xhtml+xml",
        },
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        return resp.read().decode("utf-8", "replace")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--html", help="本地 HTML 快照路径（不联网）")
    ap.add_argument("--dry-run", action="store_true", help="只打印摘要，不写文件")
    ap.add_argument("--refresh-map", help="用 anhe_cards.json（含 sha256）重建 catalog id -> 路径映射")
    args = ap.parse_args()

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    sources = catalog.get("sources", [])
    mapping = {"schema": 1, "note": "catalog id -> AnhePlayer monitor card identity", "items": {}}
    if MAP_PATH.exists():
        mapping = json.loads(MAP_PATH.read_text(encoding="utf-8"))
    map_items = mapping.setdefault("items", {})

    if args.refresh_map:
        cards_meta = json.loads(Path(args.refresh_map).read_text(encoding="utf-8"))
        by_sha = {c.get("sha256"): c for c in cards_meta if c.get("sha256")}
        built = {}
        for src in sources:
            c = by_sha.get(src.get("sha256"))
            if c:
                built[src.get("id", "")] = {
                    "anhe_path": c.get("path", ""),
                    "download_name": c.get("filename", ""),
                    "sha256": c.get("sha256", ""),
                }
        map_items.clear()
        map_items.update(built)
        changed = write_if_changed(MAP_PATH, mapping)
        print("rebuilt map from %s: %d entries, changed=%s" % (args.refresh_map, len(built), changed))
        if not args.html:
            return 0

    page = Path(args.html).read_text(encoding="utf-8", errors="replace") if args.html else fetch_page(SOURCE_PAGE)
    parsed = parse_page(page)
    cards = parsed["cards"]
    if not cards:
        print("没有从监测页解析到任何音源卡片，保留旧 status.json", file=sys.stderr)
        return 1

    by_path = {c["path"]: c for c in cards if c.get("path")}

    items = []
    summary = {k: 0 for k in ["available", "partial", "unavailable", "network_error", "unknown"]}
    for src in sources:
        cid = src.get("id", "")
        entry = map_items.get(cid) or {}
        card = by_path.get(entry.get("anhe_path", ""))
        if card:
            status = card["status"]
            label = card["status_label"] or STATUS_LABEL.get(status, "")
            item = {
                "catalog_id": cid,
                "name": src.get("name", ""),
                "version": src.get("version", ""),
                "added": src.get("added", ""),
                "recommended": bool(src.get("recommended")),
                "status": status,
                "status_label": label,
                "score": card["score"],
                "total": card["total"],
                "checked_at": card.get("checked_at", "") or parsed["checked_at"],
                "anhe_name": card["name"],
                "anhe_path": card["path"],
                "download_name": card["download_name"],
                "desc": card["desc"],
                "platforms": card["platforms"],
                "history": card["history"],
            }
        else:
            status = "unknown"
            item = {
                "catalog_id": cid,
                "name": src.get("name", ""),
                "version": src.get("version", ""),
                "added": src.get("added", ""),
                "recommended": bool(src.get("recommended")),
                "status": status,
                "status_label": STATUS_LABEL["unknown"],
                "score": 0,
                "total": 0,
                "checked_at": "",
                "anhe_name": "",
                "anhe_path": "",
                "download_name": "",
                "desc": "",
                "platforms": [],
                "history": [],
            }
        summary[status] = summary.get(status, 0) + 1
        items.append(item)

    out = {
        "schema": 1,
        "source_page": SOURCE_PAGE,
        "checked_at": parsed["checked_at"],
        "monitor_total": len(cards),
        "summary": summary,
        "items": items,
    }

    if args.dry_run:
        print(json.dumps({"checked_at": out["checked_at"], "monitor_total": len(cards), "summary": summary}, ensure_ascii=False))
        for it in items[:5]:
            print(" ", it["catalog_id"], it["status"], it["score"], "/", it["total"], it["checked_at"])
        return 0

    changed_status = write_if_changed(OUT_PATH, out)
    changed_map = write_if_changed(MAP_PATH, mapping)
    print(
        "checked_at=%s monitor=%d catalog=%d summary=%s status_changed=%s map_changed=%s"
        % (out["checked_at"], len(cards), len(items), summary, changed_status, changed_map)
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
