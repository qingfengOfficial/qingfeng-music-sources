(() => {
  "use strict";

  const FILTERS = [
    { key: "all", label: "全部" },
    { key: "available", label: "可用" },
    { key: "partial", label: "部分可用" },
    { key: "unavailable", label: "未通过" },
    { key: "network_error", label: "环境异常" },
    { key: "unknown", label: "暂无监测" },
  ];

  const STATUS_PRIORITY = {
    available: 0,
    partial: 1,
    unknown: 2,
    unavailable: 3,
    network_error: 4,
  };

  const state = {
    catalog: null,
    status: null,
    items: [],
    filter: "all",
    query: "",
    sort: "default",
    loading: false,
    loadError: "",
    statusError: "",
  };

  const $ = (id) => document.getElementById(id);

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  function safeUrl(url) {
    const text = String(url || "").trim();
    return /^https?:\/\//i.test(text) ? text : "";
  }

  function shortSha(sha) {
    const text = String(sha || "");
    if (!text) return "未提供";
    return text.length > 16 ? `${text.slice(0, 12)}…` : text;
  }

  function platformState(raw) {
    const value = String(raw || "idle").replace(/-/g, "_");
    return ["ok", "fail", "network_error", "idle"].includes(value) ? value : "idle";
  }

  function mergeData(catalog, status) {
    const statusItems = Array.isArray(status && status.items) ? status.items : [];
    const statusById = new Map(statusItems.map((item) => [item.catalog_id, item]));
    const sources = Array.isArray(catalog && catalog.sources) ? catalog.sources : [];
    return sources.map((src) => {
      const info = statusById.get(src.id) || null;
      const statusKey = info && info.status ? info.status : "unknown";
      return {
        ...src,
        _info: info,
        _status: statusKey,
        _label: (info && info.status_label) || "暂无监测",
        _score: info && Number.isFinite(Number(info.score)) ? Number(info.score) : 0,
        _total: info && Number.isFinite(Number(info.total)) ? Number(info.total) : 0,
        _checkedAt: (info && info.checked_at) || "",
        _platforms: info && Array.isArray(info.platforms) ? info.platforms : [],
        _history: info && Array.isArray(info.history) ? info.history : [],
        _desc: (info && info.desc) || "",
      };
    });
  }

  function counts() {
    const result = { all: state.items.length, available: 0, partial: 0, unavailable: 0, network_error: 0, unknown: 0 };
    for (const item of state.items) {
      result[item._status] = (result[item._status] || 0) + 1;
    }
    return result;
  }

  function filteredItems() {
    const keyword = state.query.trim().toLowerCase();
    const list = state.items.filter((item) => {
      if (state.filter !== "all" && item._status !== state.filter) return false;
      if (!keyword) return true;
      const platformNames = item._platforms.map((p) => p.name || "").join(" ");
      const haystack = [
        item.name, item.version, item.author, item.license, item.note, item.risk,
        item._desc, item._label, platformNames, item.added,
      ].join(" ").toLowerCase();
      return haystack.includes(keyword);
    });

    const sorted = [...list];
    if (state.sort === "status") {
      sorted.sort((a, b) =>
        (STATUS_PRIORITY[a._status] ?? 9) - (STATUS_PRIORITY[b._status] ?? 9) ||
        b._score - a._score ||
        String(b.added || "").localeCompare(String(a.added || ""))
      );
    } else if (state.sort === "added") {
      sorted.sort((a, b) => String(b.added || "").localeCompare(String(a.added || "")) ||
        String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"));
    } else if (state.sort === "name") {
      sorted.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"));
    }
    return sorted;
  }

  function renderMeta() {
    const catalog = state.catalog;
    const status = state.status;
    const matched = state.items.filter((item) => item._status !== "unknown").length;
    const catalogUpdated = catalog && catalog.updated ? catalog.updated : "—";
    const checkedAt = status && status.checked_at ? status.checked_at : "—";
    const monitorTotal = status && status.monitor_total ? status.monitor_total : 0;

    const meta = $("meta-line");
    if (meta) {
      meta.innerHTML =
        `清单更新 <strong>${esc(catalogUpdated)}</strong> · 状态快照 <strong>${esc(checkedAt)}</strong>（北京时间）` +
        ` · 监测匹配 <strong>${matched}/${state.items.length}</strong>` +
        (monitorTotal ? ` · 监测页共 <strong>${monitorTotal}</strong> 个音源` : "");
    }
    const footer = $("footer-meta");
    if (footer) {
      footer.textContent = `清单 ${state.items.length} 条 · 状态 ${matched} 条 · 自动同步每 4 小时`;
    }
    const sourceLink = $("source-link");
    if (sourceLink && status && safeUrl(status.source_page)) {
      sourceLink.href = status.source_page;
    }
  }

  function renderNotice() {
    const box = $("notice");
    if (!box) return;
    const messages = [];
    if (state.loadError) {
      messages.push(state.loadError);
    } else if (state.statusError) {
      messages.push("监测快照 status.json 暂时读取失败，当前仅展示清单本身，状态统一显示为「暂无监测」。");
    }
    if (!messages.length) {
      box.hidden = true;
      box.textContent = "";
      box.classList.remove("error");
      return;
    }
    box.hidden = false;
    box.textContent = messages.join(" ");
    box.classList.toggle("error", Boolean(state.loadError));
  }

  function renderStats() {
    const grid = $("stat-grid");
    if (!grid) return;
    const c = counts();
    const recommended = state.items.filter((item) => item.recommended).length;
    const cards = [
      { tone: "total", label: "清单收录", value: c.all, sub: `${recommended} 个推荐音源` },
      { tone: "ok", label: "当前可用", value: c.available, sub: "已测平台全部通过" },
      { tone: "warn", label: "部分可用", value: c.partial, sub: "部分平台通过" },
      { tone: "bad", label: "检测未通过", value: c.unavailable, sub: "取流或拉流失败" },
      { tone: "error", label: "检测环境异常", value: c.network_error, sub: "监测环境网络失败" },
      { tone: "muted", label: "暂无监测", value: c.unknown, sub: "未出现在监测快照" },
    ];
    grid.innerHTML = cards.map((card) => `
      <div class="stat ${card.tone}">
        <div class="stat-label">${esc(card.label)}</div>
        <div class="stat-value">${Number(card.value) || 0}</div>
        <div class="stat-sub">${esc(card.sub)}</div>
      </div>
    `).join("");
  }

  function renderFilters() {
    const row = $("filter-row");
    if (!row) return;
    const c = counts();
    row.innerHTML = FILTERS.map((f) => `
      <button class="chip-btn${state.filter === f.key ? " active" : ""}" type="button"
        data-filter="${esc(f.key)}" aria-pressed="${state.filter === f.key ? "true" : "false"}">
        ${esc(f.label)}<b>${Number(c[f.key]) || 0}</b>
      </button>
    `).join("");
  }

  function renderSpark(item) {
    const history = item._history || [];
    const recent = history.slice(-24);
    if (!recent.length) {
      const cells = Array.from({ length: 24 }, () => '<span class="spark-cell unknown"></span>').join("");
      return `
        <div class="spark-wrap">
          <div class="spark" title="暂无历史检测记录">${cells}</div>
          <div class="spark-caption"><span>暂无历史检测记录</span><span>等待下次监测</span></div>
        </div>`;
    }
    const cells = recent.map((h) => {
      const st = String(h.status || "unknown").replace(/-/g, "_");
      const title = `${h.at || ""} · ${h.label || st}${h.score ? " · " + h.score : ""}`;
      return `<span class="spark-cell ${esc(st)}" title="${esc(title)}"></span>`;
    }).join("");
    return `
      <div class="spark-wrap">
        <div class="spark" title="最近 ${recent.length} 次检测结果">${cells}</div>
        <div class="spark-caption">
          <span>最近 ${recent.length} 次检测</span>
          <span>最新 ${esc(item._checkedAt || "—")}</span>
        </div>
      </div>`;
  }

  function renderPlatforms(item) {
    const platforms = item._platforms || [];
    if (!platforms.length) {
      return '<div class="platforms"><span class="plat none">暂无平台检测明细</span></div>';
    }
    const pills = platforms.map((p) => {
      const st = platformState(p.state);
      const title = p.detail ? `${p.name || ""} · ${p.detail}` : `${p.name || ""} · ${p.label || ""}`;
      return `<span class="plat ${esc(st)}" title="${esc(title)}">${esc(p.name || "平台")}<em>${esc(p.label || "")}</em></span>`;
    }).join("");
    return `<div class="platforms">${pills}</div>`;
  }

  function renderCard(item) {
    const rawUrl = safeUrl(item.urls && item.urls[0]);
    const time = item._total > 0 ? `<span class="chip score">${item._score}/${item._total} 平台</span>` : "";
    const rec = item.recommended ? '<span class="chip rec">推荐</span>' : "";
    const added = item.added ? `<span class="chip">收录 ${esc(item.added)}</span>` : "";
    const author = item.author ? `by ${esc(item.author)}` : "作者未声明";
    const license = item.license ? esc(item.license) : "许可未声明";
    const descText = item._desc || (item._status === "unknown" ? item.note : "") || "";
    const risk = item.risk ? `<p class="card-risk">⚠ ${esc(item.risk)}</p>` : "";
    const note = item.note && item._desc && item._status !== "unknown"
      ? `<p class="card-note">${esc(item.note)}</p>` : "";
    const actions = rawUrl ? `
      <div class="card-actions">
        <button class="mini-btn" type="button" data-copy="${esc(rawUrl)}">复制地址</button>
        <a class="mini-btn primary" href="${esc(rawUrl)}" target="_blank" rel="noopener">下载脚本</a>
      </div>` : `
      <div class="card-actions">
        <span class="mini-btn" aria-disabled="true">地址待补充</span>
      </div>`;

    return `
      <article class="card status-${esc(item._status)}">
        <div class="card-head">
          <div class="card-title-wrap">
            <div class="card-eyebrow">${rec}<span class="chip">v${esc(item.version || "?")}</span>${added}${time}</div>
            <h3>${esc(item.name || "未命名音源")}</h3>
            <div class="card-sub">${author} · ${license}</div>
          </div>
          <span class="status-badge ${esc(item._status)}"><i></i>${esc(item._label)}</span>
        </div>
        ${renderSpark(item)}
        ${renderPlatforms(item)}
        ${descText ? `<p class="card-desc">${esc(descText)}</p>` : ""}
        ${risk}
        ${note}
        <div class="card-foot">
          <span class="sha" title="${esc(item.sha256 || "")}">SHA-256 ${esc(shortSha(item.sha256))}</span>
          ${actions}
        </div>
      </article>`;
  }

  function render() {
    renderMeta();
    renderNotice();
    renderStats();
    renderFilters();

    const list = filteredItems();
    const countEl = $("result-count");
    if (countEl) {
      const total = state.items.length;
      countEl.textContent = list.length === total
        ? `共 ${total} 个音源`
        : `显示 ${list.length} / ${total} 个音源`;
    }

    const grid = $("cards");
    const empty = $("empty-state");
    if (!grid || !empty) return;
    if (!list.length) {
      grid.innerHTML = "";
      empty.hidden = false;
    } else {
      empty.hidden = true;
      grid.innerHTML = list.map(renderCard).join("");
    }
  }

  function renderLoading(loading) {
    const btn = $("refresh-btn");
    if (!btn) return;
    btn.disabled = loading;
    btn.textContent = loading ? "刷新中…" : "刷新数据";
  }

  async function fetchJson(path) {
    const url = `${path}?v=${Date.now()}`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`${path} HTTP ${response.status}`);
    return response.json();
  }

  async function loadData(force) {
    if (state.loading) return;
    state.loading = true;
    renderLoading(true);
    state.loadError = "";
    state.statusError = "";

    const [catalogResult, statusResult] = await Promise.allSettled([
      fetchJson("./music-sources.json"),
      fetchJson("./status.json"),
    ]);

    if (catalogResult.status === "fulfilled") {
      state.catalog = catalogResult.value;
    }
    if (statusResult.status === "fulfilled") {
      state.status = statusResult.value;
    } else {
      state.statusError = "status.json 读取失败";
    }

    if (catalogResult.status === "rejected") {
      state.loadError = "清单 music-sources.json 读取失败，请检查网络后点击「刷新数据」重试。";
      state.items = [];
    } else {
      state.items = mergeData(state.catalog, state.status);
    }

    state.loading = false;
    renderLoading(false);
    render();
    if (force) {
      const meta = $("meta-line");
      if (meta && !state.loadError) meta.title = `已刷新：${new Date().toLocaleString("zh-CN")}`;
    }
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    document.body.removeChild(area);
  }

  function bindEvents() {
    const search = $("search-input");
    if (search) {
      search.addEventListener("input", () => {
        state.query = search.value;
        render();
      });
    }
    const sort = $("sort-select");
    if (sort) {
      sort.addEventListener("change", () => {
        state.sort = sort.value;
        render();
      });
    }
    const filterRow = $("filter-row");
    if (filterRow) {
      filterRow.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-filter]");
        if (!btn) return;
        state.filter = btn.getAttribute("data-filter") || "all";
        render();
      });
    }
    const refresh = $("refresh-btn");
    if (refresh) {
      refresh.addEventListener("click", () => loadData(true));
    }
    const clear = $("clear-filters");
    if (clear) {
      clear.addEventListener("click", () => {
        state.filter = "all";
        state.query = "";
        state.sort = "default";
        if (search) search.value = "";
        if (sort) sort.value = "default";
        render();
      });
    }
    document.addEventListener("click", async (event) => {
      const btn = event.target.closest("[data-copy]");
      if (!btn) return;
      const original = btn.textContent;
      try {
        await copyText(btn.getAttribute("data-copy") || "");
        btn.textContent = "已复制 ✓";
      } catch (err) {
        btn.textContent = "复制失败";
      }
      window.setTimeout(() => { btn.textContent = original; }, 1500);
    });
  }

  bindEvents();
  loadData(false);
})();
