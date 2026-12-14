// Panel: arama, oyun + sunucu listesi, profil + rozetler, item + Rolimons, istek listesi, cevirici, ayarlar
(() => {
  const OVERLAY = new URLSearchParams(location.search).has("overlay");
  const REPO = "featurecan/RBXstacked-mobile";
  document.body.classList.toggle("overlay", OVERLAY);
  document.documentElement.lang = rbxLang();

  // --- yardimcilar ---
  const $ = (s, r = document) => r.querySelector(s);
  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el[k] = v;
      else if (k in el && k !== "list") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
  };
  const T = rbxT;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = () => rbxGetSettings();
  const setS = (obj) => chrome.storage.sync.set(obj);
  const local = async (k, d) => (await chrome.storage.local.get({ [k]: d }))[k];
  const setLocal = (k, v) => chrome.storage.local.set({ [k]: v });
  const getJson = (url) => rbxGetCached(url, 5 * 60e3);
  const postJson = (url, body) => rbxPost(url, body).catch(() => null);
  const toast = (msg) => {
    $("#toast")?.remove();
    const d = h("div", { id: "toast" }, msg);
    document.body.append(d);
    setTimeout(() => d.remove(), 2800);
  };
  const loading = () => h("div", { class: "empty" }, T("Loading..."));
  const errBox = (e) => h("div", { class: "card err" }, T("Couldn't load: {e}", { e: e?.message || e }));
  const li = ({ img, title, sub, value, onClick }) =>
    h("div", { class: "li", onclick: onClick }, img !== undefined && h("img", { src: img || "", alt: "", loading: "lazy" }), h("div", { class: "t" }, h("b", {}, title), sub && h("span", {}, sub)), value != null && h("div", { class: "v" }, value));
  const chip = (text, o = {}) => h(o.onClick ? "button" : "span", { class: "chip" + (o.on ? " on" : ""), onclick: o.onClick }, o.dot != null && h("span", { class: "dot " + o.dot }), text);
  const stat = (label, value) => h("div", { class: "stat" }, h("b", {}, value), h("span", {}, label));
  const toggleRow = (label, sub, on, onChange) => {
    const sw = h("button", { class: "switch" + (on ? " on" : ""), "aria-pressed": String(!!on) });
    sw.onclick = () => {
      const now = !sw.classList.contains("on");
      sw.classList.toggle("on", now);
      sw.setAttribute("aria-pressed", String(now));
      onChange(now);
    };
    return h("div", { class: "toggle" }, h("div", { class: "t" }, label, sub && h("span", {}, sub)), sw);
  };
  const select = (options, value, onChange) => {
    const s = h("select", { onchange: () => onChange(s.value) }, options.map(([v, l]) => h("option", { value: v }, l)));
    s.value = value;
    return s;
  };

  // gorunum degisince calisan zamanlayicilar durur
  let timers = [];
  const every = (fn, ms) => timers.push(setInterval(fn, ms));

  // son bakilanlar
  const remember = (item) => {
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem("rbxs-recent") || "[]");
    } catch {}
    list = [item, ...list.filter((x) => !(x.kind === item.kind && x.id === item.id))].slice(0, 12);
    localStorage.setItem("rbxs-recent", JSON.stringify(list));
  };
  const recent = () => {
    try {
      return JSON.parse(localStorage.getItem("rbxs-recent") || "[]");
    } catch {
      return [];
    }
  };

  // --- katil ---
  const LAST = "rbxs-last-server";
  const lastServer = () => {
    try {
      const l = JSON.parse(localStorage.getItem(LAST) || "null");
      return l && Date.now() - l.t < 12 * 3600e3 ? l : null;
    } catch {
      return null;
    }
  };
  const join = (placeId, jobId, name) => {
    if (jobId) localStorage.setItem(LAST, JSON.stringify({ placeId: String(placeId), jobId, name, t: Date.now() }));
    rbxOpen(rbxJoinUrl(placeId, jobId));
  };

  // --- gezinme ---
  const views = {};
  let stack = [];
  const main = $("#main");
  const go = (name, args = {}) => {
    stack.push({ name, args });
    show();
  };
  const show = () => {
    timers.forEach(clearInterval);
    timers = [];
    const v = stack[stack.length - 1];
    const r = views[v.name](v.args);
    $("#title").textContent = r.title;
    main.replaceChildren(r.el);
    main.scrollTop = 0;
    $("#back").hidden = stack.length < 2;
    for (const b of $("#tabs").children) b.classList.toggle("on", b.dataset.view === stack[0].name);
  };
  window.rbxBack = () => {
    if (stack.length > 1) {
      stack.pop();
      show();
      return true;
    }
    if (OVERLAY) window.Native?.closePanel();
    return false;
  };
  $("#back").onclick = rbxBack;
  $("#backdrop").onclick = () => window.Native?.closePanel();
  $("#close").hidden = !OVERLAY;
  $("#close").onclick = () => window.Native?.closePanel();

  const ICON = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    wish: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>',
    tools: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  };
  for (const [view, label] of [["search", T("Search")], ["wish", T("Wishlist")], ["tools", T("Converter")], ["settings", T("Settings")]]) {
    const b = h("button", { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[view]}</svg>` }, label);
    b.dataset.view = view;
    b.onclick = () => {
      stack = [{ name: view, args: {} }];
      show();
    };
    $("#tabs").append(b);
  }

  // --- surum kontrolu (gunde bir) ---
  const newer = (a, b) => {
    const pa = String(a).replace(/^v/, "").split(".").map(Number);
    const pb = String(b).replace(/^v/, "").split(".").map(Number);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    return false;
  };
  const latest = async (force) => {
    let c = null;
    try {
      c = JSON.parse(localStorage.getItem("rbxs-update") || "null");
    } catch {}
    if (!force && c && Date.now() - c.t < 864e5) return c;
    const d = await (await fetch(`https://api.github.com/repos/${REPO}/releases/latest`)).json();
    c = { t: Date.now(), tag: d.tag_name, url: d.html_url };
    localStorage.setItem("rbxs-update", JSON.stringify(c));
    return c;
  };
  const version = () => window.Native?.appVersion() || "dev";

  // ================= ARA =================
  const sessionId = crypto.randomUUID();
  const searchGames = async (q) => {
    const d = await rbxGet(`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&sessionId=${sessionId}&pageType=all`);
    const games = (d.searchResults || []).filter((g) => /game/i.test(g.contentGroupType)).flatMap((g) => g.contents || []).slice(0, 6);
    const icons = await rbxThumbs("Game", games.map((g) => g.universeId), "150x150");
    return games.map((g) =>
      li({
        img: icons.get(g.universeId),
        title: g.name,
        sub: T("Game · {n} playing", { n: rbxShort(g.playerCount) }) + (g.totalUpVotes ? " · " + T("{p}% liked", { p: Math.round((g.totalUpVotes * 100) / (g.totalUpVotes + g.totalDownVotes || 1)) }) : ""),
        onClick: () => go("game", { placeId: g.rootPlaceId }),
      })
    );
  };
  const searchUsers = async (q) => {
    const d = await rbxGet(`https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(q)}&limit=10`);
    const users = (d.data || []).slice(0, 6);
    const heads = await rbxThumbs("User", users.map((u) => u.id), "150x150");
    return users.map((u) => li({ img: heads.get(u.id), title: u.displayName, sub: "@" + u.name, onClick: () => go("user", { id: u.id }) }));
  };
  const searchLimiteds = async (q) => {
    const roli = await rbxRolimons();
    if (!roli) return [];
    const ql = q.toLowerCase();
    const hits = Object.entries(roli)
      .filter(([, it]) => it[0]?.toLowerCase().includes(ql) || it[1]?.toLowerCase() === ql)
      .map(([id, it]) => ({ id: +id, it, v: it[3] > 0 ? it[3] : it[2] }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 6);
    const icons = await rbxThumbs("Asset", hits.map((x) => x.id), "150x150");
    return hits.map(({ id, it, v }) => li({ img: icons.get(id), title: it[0], sub: `Limited · RAP ${rbxShort(it[2])}`, value: rbxShort(v) + " R$", onClick: () => go("item", { type: "Asset", id }) }));
  };
  const searchItems = async (q) => {
    const d = await rbxGet(`https://catalog.roblox.com/v1/search/items?keyword=${encodeURIComponent(q)}&limit=10`);
    const refs = (d.data || []).slice(0, 6).map((x) => ({ itemType: x.itemType, id: x.id }));
    if (!refs.length) return [];
    const [items, a, b] = await Promise.all([
      rbxCatalogDetails(refs),
      rbxThumbs("Asset", refs.filter((x) => x.itemType === "Asset").map((x) => x.id), "150x150"),
      rbxThumbs("Bundle", refs.filter((x) => x.itemType === "Bundle").map((x) => x.id), "150x150"),
    ]);
    return items.map((x) => {
      const price = rbxPriceOf(x);
      return li({
        img: (x.itemType === "Bundle" ? b : a).get(x.id),
        title: x.name,
        sub: x.creatorName || "",
        value: price ? rbxNum(price) + " R$" : x.priceStatus === "Off Sale" ? T("Off sale") : T("Free"),
        onClick: () => go("item", { type: x.itemType, id: x.id }),
      });
    });
  };
  // yapistirilan link ya da ID
  const linkHits = (q) => {
    const m = (re) => q.match(re)?.[1];
    const game = m(/roblox\.com\/(?:[a-z]{2}\/)?games\/(\d+)/i) || m(/placeId=(\d+)/i);
    const user = m(/roblox\.com\/(?:[a-z]{2}\/)?users\/(\d+)/i);
    const item = m(/roblox\.com\/(?:[a-z]{2}\/)?catalog\/(\d+)/i);
    const bundle = m(/roblox\.com\/(?:[a-z]{2}\/)?bundles\/(\d+)/i);
    const id = /^\d{3,}$/.test(q) ? q : null;
    const out = [];
    if (game || id) out.push(li({ title: T("Open game {id}", { id: game || id }), sub: T("Server list, stats"), onClick: () => go("game", { placeId: game || id }) }));
    if (user || id) out.push(li({ title: T("Open user {id}", { id: user || id }), sub: T("Profile, badges"), onClick: () => go("user", { id: user || id }) }));
    if (item || id) out.push(li({ title: T("Open item {id}", { id: item || id }), sub: T("Price, value"), onClick: () => go("item", { type: "Asset", id: item || id }) }));
    if (bundle) out.push(li({ title: T("Open bundle {id}", { id: bundle }), onClick: () => go("item", { type: "Bundle", id: bundle }) }));
    return out;
  };

  views.search = () => {
    const input = h("input", { type: "search", placeholder: T("Search games, limiteds, users or items..."), enterKeyHint: "search", autocomplete: "off" });
    const list = h("div");
    const group = (label, rows) => (rows.length ? [h("div", { class: "sec" }, label), ...rows] : []);

    const home = async () => {
      const s = S();
      const out = [];
      if (!s.myId) {
        out.push(
          h("div", { class: "banner" }, h("b", {}, T("Set your Roblox username")), h("div", { class: "muted" }, T("Needed for your avatar pet and mutual friends.")), h("div", { style: "margin-top:10px" }, h("button", { class: "btn small", onclick: () => go("settings") }, T("Settings"))))
        );
      }
      if (window.Native && !Native.overlayRunning()) {
        out.push(h("div", { class: "banner" }, h("b", {}, T("Overlay is off")), h("div", { class: "muted" }, T("Turn it on to get the pet and the RBX button over Roblox.")), h("div", { style: "margin-top:10px" }, h("button", { class: "btn small", onclick: () => go("settings") }, T("Turn on")))));
      }
      const l = lastServer();
      const shortcuts = [];
      if (s.myId) shortcuts.push(li({ title: T("My profile"), sub: "@" + (s.myName || s.myId), onClick: () => go("user", { id: s.myId }) }));
      if (l) shortcuts.push(li({ title: T("Last server"), sub: (l.name || l.placeId) + " · " + rbxAgo(new Date(l.t).toISOString()), value: T("Join"), onClick: () => join(l.placeId, l.jobId, l.name) }));
      out.push(...group(T("Shortcuts"), shortcuts));
      const kinds = { game: ["game", (x) => ({ placeId: x.id })], user: ["user", (x) => ({ id: x.id })], item: ["item", (x) => ({ type: x.type || "Asset", id: x.id })] };
      out.push(...group(T("Recently viewed"), recent().map((x) => li({ img: x.img || "", title: x.title, sub: T({ game: "Game", user: "User", item: "Item" }[x.kind]), onClick: () => go(kinds[x.kind][0], kinds[x.kind][1](x)) }))));
      if (!input.value.trim()) list.replaceChildren(...out);
      latest()
        .then((u) => {
          if (u?.tag && newer(u.tag, version()) && !input.value.trim())
            list.prepend(h("div", { class: "banner" }, h("b", {}, T("New version: {v}", { v: u.tag })), h("div", { style: "margin-top:10px" }, h("button", { class: "btn small", onclick: () => rbxOpen(u.url) }, T("Download")))));
        })
        .catch(() => {});
    };

    let seq = 0;
    let t = 0;
    input.oninput = () => {
      clearTimeout(t);
      const q = input.value.trim();
      const my = ++seq;
      if (!q) return home();
      const links = linkHits(q);
      list.replaceChildren(...group(T("Open"), links), q.length >= 2 ? loading() : "");
      if (q.length < 2) return;
      t = setTimeout(async () => {
        const [games, limiteds, items, users] = await Promise.all([
          searchGames(q).catch(() => []),
          searchLimiteds(q).catch(() => []),
          searchItems(q).catch(() => []),
          q.length >= 3 ? searchUsers(q).catch(() => []) : [],
        ]);
        if (my !== seq) return;
        const out = [...group(T("Open"), links), ...group(T("Games"), games), ...group(T("Limiteds"), limiteds), ...group(T("Items"), items), ...group(T("Users"), users)];
        list.replaceChildren(...(out.length ? out : [h("div", { class: "empty" }, T("No results"))]));
      }, 350);
    };
    home();
    return { title: "RBXstacked", el: h("div", {}, input, list) };
  };

  // ================= OYUN =================
  const PAGE = 10;
  const SORTS = {
    full: (a, b) => b.playing - a.playing,
    empty: (a, b) => a.playing - b.playing,
    ping: (a, b) => (a.ping ?? 9999) - (b.ping ?? 9999),
    fps: (a, b) => (b.fps ?? 0) - (a.fps ?? 0),
  };
  const slPrefs = () => {
    try {
      return { sort: "full", hideFull: true, ...JSON.parse(localStorage.getItem("rbxs-sl-prefs") || "{}") };
    } catch {
      return { sort: "full", hideFull: true };
    }
  };
  // Roblox bu API'de sik 429 veriyor: Retry-After kadar bekleyip tekrar dene
  const serverPage = async (url) => {
    for (let i = 0; ; i++) {
      const r = await fetch(url);
      if (r.ok) return r.json();
      if (r.status !== 429 || i >= 3) throw new Error(r.status === 429 ? T("Roblox rate limit hit, wait 1 min and press ↻") : T("Roblox API error") + " " + r.status);
      await sleep((+r.headers.get("retry-after") || 3 * (i + 1)) * 1000);
    }
  };

  const serverList = (placeId, gameName) => {
    const prefs = slPrefs();
    const save = () => localStorage.setItem("rbxs-sl-prefs", JSON.stringify(prefs));
    const box = h("div", { class: "card" });
    let st;
    let shown = PAGE;
    const reset = () => {
      st = { order: prefs.sort === "empty" ? "Asc" : "Desc", servers: [], cursor: "", ended: false, loading: null, error: "" };
      shown = PAGE;
    };
    const visible = () => (prefs.hideFull ? st.servers.filter((s) => s.playing < s.maxPlayers) : st.servers.slice()).sort(SORTS[prefs.sort] || SORTS.full);
    const fetchMore = async (s) => {
      const d = await serverPage(`https://games.roblox.com/v1/games/${placeId}/servers/Public?sortOrder=${s.order}&excludeFullGames=false&limit=100${s.cursor ? "&cursor=" + encodeURIComponent(s.cursor) : ""}`);
      const seen = new Set(s.servers.map((x) => x.id));
      s.servers.push(...(d.data || []).filter((x) => x.id && !seen.has(x.id)));
      s.cursor = d.nextPageCursor || "";
      if (!s.cursor || !d.data?.length) s.ended = true;
    };
    const ensure = (count) => {
      const s = st;
      if (s.loading) return s.loading;
      s.loading = (async () => {
        await null;
        try {
          while (visible().length < count && !s.ended && s === st) await fetchMore(s);
          s.error = "";
        } catch (e) {
          s.error = e.message;
        }
        s.loading = null;
      })();
      return s.loading;
    };
    // ping/fps: ilk 300 server arasindan sirala, araliklarla yukle (429)
    const widen = async () => {
      const s = st;
      if (s.wide || !["ping", "fps"].includes(prefs.sort)) return;
      s.wide = true;
      try {
        while (!s.ended && s.servers.length < 300 && s === st && box.isConnected) {
          await sleep(1200);
          while (s.loading) await s.loading;
          await fetchMore(s);
          if (s === st) draw();
        }
      } catch (e) {
        s.error = e.message;
        if (s === st) draw();
      }
    };

    const list = h("div");
    const info = h("span", { class: "muted" });
    const err = h("div", { class: "err" });
    const more = h("button", { class: "btn ghost", style: "width:100%;margin-top:8px" }, T("Load more"));
    const draw = () => {
      const all = visible();
      info.textContent = `${all.length}${st.ended ? "" : "+"} server`;
      err.textContent = st.error;
      list.replaceChildren();
      const slice = all.slice(0, shown);
      if (!slice.length) list.append(h("div", { class: "empty" }, st.loading ? T("Loading...") : st.error || T("No servers found")));
      for (const s of slice) {
        const fill = Math.min(100, Math.round((s.playing / s.maxPlayers) * 100));
        const full = s.playing >= s.maxPlayers;
        list.append(
          h(
            "div",
            { class: "srv" },
            h("div", { class: "grow" }, h("b", {}, T("{n}/{max} players", { n: s.playing, max: s.maxPlayers })), h("div", { class: "bar" }, h("i", { class: fill >= 85 ? "hi" : "", style: `width:${fill}%` })), h("div", { class: "muted" }, `ping ${Math.round(s.ping ?? 0)} · fps ${Math.round(s.fps ?? 0)}`)),
            h("button", { class: "btn ghost small", onclick: () => (rbxCopy(`https://www.roblox.com/games/start?placeId=${placeId}&gameInstanceId=${s.id}`), toast(T("Copied"))) }, "Link"),
            h("button", { class: "btn small", disabled: full, onclick: () => join(placeId, s.id, gameName) }, full ? T("Full") : T("Join"))
          )
        );
      }
      more.hidden = st.ended && all.length <= shown;
      more.disabled = !!st.loading;
    };
    const load = async () => {
      const p = ensure(shown + 1);
      draw();
      await p;
      draw();
      widen();
    };
    more.onclick = () => {
      shown += PAGE;
      load();
    };

    const sort = select(
      [["full", T("Most full")], ["empty", T("Most empty")], ["ping", T("Lowest ping")], ["fps", T("Highest FPS")]],
      prefs.sort,
      (v) => {
        prefs.sort = v;
        save();
        reset();
        load();
      }
    );
    sort.style.flex = "1";
    const hide = toggleRow(T("Hide full"), null, prefs.hideFull, (on) => {
      prefs.hideFull = on;
      save();
      shown = PAGE;
      load();
    });
    const random = h("button", { class: "btn green small" }, T("Random join"));
    random.onclick = async () => {
      random.disabled = true;
      await ensure(PAGE);
      random.disabled = false;
      const pool = visible().filter((s) => s.playing < s.maxPlayers).slice(0, 30);
      if (!pool.length) return toast(T("No servers"));
      join(placeId, pool[Math.floor(Math.random() * pool.length)].id, gameName);
    };
    const refresh = h("button", { class: "btn ghost small", onclick: () => st.loading || (reset(), load()) }, "↻");
    const l = lastServer();
    box.append(
      h("div", { class: "row" }, h("h2", { class: "grow", style: "margin:0" }, T("Server list"), " ", info), refresh),
      h("div", { class: "row wrap", style: "margin:8px 0" }, random, l?.placeId === String(placeId) && h("button", { class: "btn ghost small", onclick: () => join(l.placeId, l.jobId, gameName) }, T("Last server"))),
      h("div", { class: "row" }, sort),
      hide,
      list,
      more,
      err
    );
    reset();
    load();
    return box;
  };

  views.game = ({ placeId }) => {
    const el = h("div", {}, loading());
    (async () => {
      const { universeId } = await rbxGet(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`);
      if (!universeId) throw new Error(T("Game not found"));
      const fetchStats = () =>
        Promise.all([rbxGet(`https://games.roblox.com/v1/games?universeIds=${universeId}`), rbxGet(`https://games.roblox.com/v1/games/votes?universeIds=${universeId}`)]).then(([g, v]) => ({ game: g.data?.[0], votes: v.data?.[0] }));
      const [{ game, votes }, icons] = await Promise.all([fetchStats(), rbxThumbs("Game", [universeId], "256x256")]);
      if (!game) throw new Error(T("Game not found"));
      const icon = icons.get(universeId);
      remember({ kind: "game", id: String(placeId), title: game.name, img: icon });

      const grid = h("div", { class: "stats" });
      const fill = ({ game: g, votes: v }) => {
        const total = (v?.upVotes || 0) + (v?.downVotes || 0);
        grid.replaceChildren(
          stat(T("Playing"), rbxNum(g.playing)),
          stat(T("Visits"), rbxShort(g.visits)),
          stat(T("Liked"), total ? ((v.upVotes * 100) / total).toFixed(1) + "%" : "-"),
          stat(T("Favorites"), rbxShort(g.favoritedCount)),
          stat(T("Updated"), g.updated ? rbxAgo(g.updated) : "-"),
          stat(T("Created"), g.created ? new Date(g.created).toLocaleDateString(rbxLocale()) : "-"),
          stat(T("Max players"), String(g.maxPlayers || "-")),
          stat(T("Likes / dislikes"), `${rbxShort(v?.upVotes)} / ${rbxShort(v?.downVotes)}`)
        );
      };
      fill({ game, votes });
      // canli: 20 sn'de bir
      every(async () => {
        const d = await fetchStats().catch(() => null);
        if (d?.game) fill(d);
      }, 20000);

      const desc = h("div", { class: "desc", onclick: () => desc.classList.toggle("open") }, game.description || "");
      el.replaceChildren(
        h(
          "div",
          { class: "card" },
          h("div", { class: "hero" }, h("img", { src: icon || "", alt: "" }), h("div", { class: "grow" }, h("b", {}, game.name), h("div", { class: "muted" }, T("by {name}", { name: game.creator?.name || "?" })))),
          h("div", { class: "row wrap", style: "margin-top:12px" }, h("button", { class: "btn green grow", onclick: () => join(placeId, null, game.name) }, "▶ " + T("Play")), h("button", { class: "btn ghost", onclick: () => (rbxCopy(`https://www.roblox.com/games/${placeId}`), toast(T("Copied"))) }, "Link")),
          grid,
          game.description && desc
        ),
        serverList(placeId, game.name)
      );
    })().catch((e) => el.replaceChildren(errBox(e)));
    return { title: T("Game"), el };
  };

  // ================= PROFIL =================
  const STATUS = [[T("Offline"), ""], [T("Online"), "b"], [T("In game"), "g"], [T("In Studio"), "o"]];
  const friendsOf = async (id) => {
    const d = await getJson(`https://friends.roblox.com/v1/users/${id}/friends`);
    if (d?.data?.length) return d.data.map((x) => x.id);
    const ids = [];
    let cursor = "";
    for (let i = 0; i < 6; i++) {
      const p = await getJson(`https://friends.roblox.com/v1/users/${id}/friends/find?limit=50${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`);
      ids.push(...(p?.PageItems || []).map((x) => x.id));
      cursor = p?.NextCursor;
      if (!cursor) break;
    }
    return ids;
  };

  const userList = async (ids) => {
    const [users, heads] = await Promise.all([postJson("https://users.roblox.com/v1/users", { userIds: ids.slice(0, 100), excludeBannedUsers: false }), rbxThumbs("User", ids.slice(0, 100), "150x150")]);
    return (users?.data || []).map((u) => li({ img: heads.get(u.id), title: u.displayName, sub: "@" + u.name, onClick: () => go("user", { id: u.id }) }));
  };

  views.user = ({ id }) => {
    id = +id;
    const el = h("div", {}, loading());
    (async () => {
      const [user, hist, avatars] = await Promise.all([
        getJson(`https://users.roblox.com/v1/users/${id}`),
        getJson(`https://users.roblox.com/v1/users/${id}/username-history?limit=100&sortOrder=Desc`),
        rbxThumbs("Avatar", [id], "420x420"),
      ]);
      if (!user) throw new Error(T("User not found"));
      const img = avatars.get(id);
      remember({ kind: "user", id: String(id), title: user.displayName, img });
      const s = S();
      const chips = h("div", { class: "chips" });
      const actions = h("div", { class: "row wrap", style: "margin-top:12px" });
      const slot = (p) => {
        const sp = h("span");
        chips.append(sp);
        p.then((c) => (c ? sp.replaceWith(c) : sp.remove())).catch(() => sp.remove());
      };

      chips.append(chip(`${T("Joined:")} ${new Date(user.created).toLocaleDateString(rbxLocale())} (${rbxAgo(user.created)})`));
      const names = (hist?.data || []).map((x) => x.name).filter((x) => x !== user.name);
      if (names.length) chips.append(chip(`${T("Past names:")} ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` (+${names.length - 5})` : ""}`));
      if (user.hasVerifiedBadge) chips.append(chip(T("Verified"), { dot: "b" }));

      // durum ve oyunundaysa ayni servera katil
      slot(
        postJson("https://presence.roblox.com/v1/presence/users", { userIds: [id] }).then((d) => {
          const p = d?.userPresences?.[0];
          if (!p) return null;
          const [label, dot] = STATUS[p.userPresenceType] || STATUS[0];
          const place = p.rootPlaceId || p.placeId;
          if (p.userPresenceType === 2 && place) {
            actions.prepend(h("button", { class: "btn green", onclick: () => join(p.placeId || place, p.gameId, p.lastLocation) }, T("Join their game")));
            return chip(`${label}: ${p.lastLocation || "?"}`, { dot, onClick: () => go("game", { placeId: place }) });
          }
          return chip(label, { dot });
        })
      );
      if (s.myId && +s.myId !== id) {
        slot(
          (async () => {
            const [mine, theirs] = await Promise.all([friendsOf(s.myId), friendsOf(id)]);
            const set = new Set(mine);
            const both = theirs.filter((x) => set.has(x));
            return both.length ? chip(T("{n} mutual friends", { n: both.length }) + " ›", { onClick: () => go("users", { title: T("Mutual friends"), ids: both }) }) : null;
          })()
        );
      }
      slot(
        (async () => {
          const ids = (await getJson(`https://avatar.roblox.com/v1/users/${id}/currently-wearing`))?.assetIds || [];
          if (!ids.length) return null;
          const { total, offsale } = await rbxOutfitCost(ids);
          return chip(`Avatar: ${rbxNum(total)} R$` + (offsale ? " " + T("(+{n} off sale)", { n: offsale }) : ""));
        })()
      );
      slot(
        (async () => {
          const list = await rbxCollectibles(id);
          if (!list.length) return null;
          const rap = list.reduce((a, x) => a + (x.recentAveragePrice || 0), 0);
          const roli = await rbxRolimons();
          const value = roli ? list.reduce((a, x) => a + (rbxRoliValue(roli, x.assetId)?.value ?? x.recentAveragePrice ?? 0), 0) : 0;
          return chip(T("Limiteds: {n} · {rap} R$ RAP", { n: list.length, rap: rbxNum(rap) }) + (value ? " · " + T("{n} value", { n: rbxNum(value) }) : "") + " ›", { onClick: () => go("limiteds", { id }) });
        })()
      );
      slot(
        (async () => {
          const b = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges?limit=10&sortOrder=Desc`))?.data?.[0];
          if (!b) return null;
          const when = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges/awarded-dates?badgeIds=${b.id}`))?.data?.[0]?.awardedDate;
          const place = b.awardingUniverse?.rootPlaceId;
          return chip(`${T("Last badge:")} ${b.awardingUniverse?.name || b.name}${when ? ` (${rbxAgo(when)})` : ""}`, { onClick: place ? () => go("game", { placeId: place }) : null });
        })()
      );
      slot(
        (async () => {
          const d = (await getJson(`https://groups.roblox.com/v1/users/${id}/groups/roles`))?.data;
          if (!d?.length) return null;
          const owned = d.filter((g) => g.group?.owner?.userId === id).length;
          return chip(T("{n} groups", { n: d.length }) + (owned ? " " + T("(owns {n})", { n: owned }) : ""));
        })()
      );
      slot(
        (async () => {
          const d = (await getJson(`https://games.roblox.com/v2/users/${id}/games?accessFilter=Public&limit=50`))?.data;
          if (!d?.length) return null;
          const visits = d.reduce((a, g) => a + (g.placeVisits || 0), 0);
          return chip(T("{n} games · {v} visits", { n: d.length + (d.length === 50 ? "+" : ""), v: rbxNum(visits) }) + " ›", { onClick: () => go("userGames", { id, name: user.displayName }) });
        })()
      );
      slot(getJson(`https://premiumfeatures.roblox.com/v1/users/${id}/validate-membership`).then((p) => (p === true ? chip("Plus / Premium", { dot: "o" }) : null)));

      actions.append(
        h("button", { class: "btn ghost", onclick: () => rbxOpen(`https://www.roblox.com/users/${id}/profile`) }, T("Open in Roblox")),
        h("button", { class: "btn ghost", onclick: () => (rbxCopy(String(id)), toast(T("Copied"))) }, "ID")
      );
      if (!s.myId)
        actions.append(
          h("button", {
            class: "btn ghost",
            onclick: async () => {
              await setS({ myId: id, myName: user.name });
              toast(T("Saved as your account"));
              show();
            },
          }, T("This is me"))
        );

      const badgeRow = h("div", { class: "badges" });
      const rows = achievements(id);
      for (const p of rows) {
        const sp = h("span");
        badgeRow.append(sp);
        p.then((r) => (r.tier < 0 ? sp.remove() : sp.replaceWith(h("span", { html: badgeSvg(r.d.icon, colorsOf(r.d, r.tier), r.d.special ? 0 : r.tier + 1, 34) }))));
      }

      el.replaceChildren(
        h(
          "div",
          { class: "card" },
          h("div", { class: "hero" }, h("img", { src: img || "", alt: "" }), h("div", { class: "grow" }, h("b", {}, user.displayName), h("div", { class: "muted" }, "@" + user.name))),
          actions,
          chips
        ),
        h("div", { class: "card", onclick: () => go("badges", { id, name: user.displayName }) }, h("div", { class: "row" }, h("h2", { class: "grow", style: "margin:0" }, T("Badges")), h("span", { class: "muted" }, "›")), badgeRow),
        user.description && h("div", { class: "card" }, h("div", { class: "desc open", style: "margin:0" }, user.description))
      );
    })().catch((e) => el.replaceChildren(errBox(e)));
    return { title: T("Profile"), el };
  };

  views.users = ({ title, ids }) => {
    const el = h("div", { class: "card" }, loading());
    userList(ids).then((rows) => el.replaceChildren(...(rows.length ? rows : [h("div", { class: "empty" }, T("No results"))])), (e) => el.replaceChildren(errBox(e)));
    return { title: `${title} (${ids.length})`, el };
  };

  views.userGames = ({ id, name }) => {
    const el = h("div", { class: "card" }, loading());
    (async () => {
      const d = (await getJson(`https://games.roblox.com/v2/users/${id}/games?accessFilter=Public&limit=50`))?.data || [];
      const icons = await rbxThumbs("Game", d.map((g) => g.id), "150x150");
      el.replaceChildren(...d.sort((a, b) => (b.placeVisits || 0) - (a.placeVisits || 0)).map((g) => li({ img: icons.get(g.id), title: g.name, sub: T("{n} visits", { n: rbxShort(g.placeVisits) }), onClick: () => go("game", { placeId: g.rootPlace?.id }) })));
      if (!d.length) el.replaceChildren(h("div", { class: "empty" }, T("No results")));
    })().catch((e) => el.replaceChildren(errBox(e)));
    return { title: name, el };
  };

  views.limiteds = ({ id }) => {
    const el = h("div", {}, loading());
    (async () => {
      const list = await rbxCollectibles(id);
      const [roli, thumbs] = await Promise.all([rbxRolimons(), rbxThumbs("Asset", [...new Set(list.map((x) => x.assetId))], "150x150")]);
      const rows = list.map((x) => ({ ...x, roli: rbxRoliValue(roli, x.assetId) }));
      const val = (x) => x.roli?.value ?? x.recentAveragePrice ?? 0;
      const totalRap = rows.reduce((a, x) => a + (x.recentAveragePrice || 0), 0);
      const totalVal = rows.reduce((a, x) => a + val(x), 0);
      let sort = "value";
      const body = h("div", { class: "card" });
      const btns = h("div", { class: "row" });
      const draw = () => {
        btns.replaceChildren(
          ...[["value", T("Value")], ["rap", "RAP"], ["name", T("Name")]].map(([k, label]) => h("button", { class: "btn small" + (sort === k ? "" : " ghost"), onclick: () => ((sort = k), draw()) }, label))
        );
        const cmp = { value: (a, b) => val(b) - val(a), rap: (a, b) => (b.recentAveragePrice || 0) - (a.recentAveragePrice || 0), name: (a, b) => a.name.localeCompare(b.name) }[sort];
        body.replaceChildren(
          ...[...rows].sort(cmp).map((x) =>
            li({
              img: thumbs.get(x.assetId),
              title: x.name,
              sub: [`RAP ${rbxNum(x.recentAveragePrice)}`, x.serialNumber && `#${x.serialNumber}`, x.roli?.demand && `${T("Demand")}: ${x.roli.demand}`, x.roli?.projected && T("inflated")].filter(Boolean).join(" · "),
              value: `${rbxShort(val(x))} R$`,
              onClick: () => go("item", { type: "Asset", id: x.assetId }),
            })
          )
        );
        if (!rows.length) body.replaceChildren(h("div", { class: "empty" }, T("No limiteds or inventory is private")));
      };
      el.replaceChildren(h("div", { class: "card" }, h("b", {}, T("Total value: {n} R$", { n: rbxNum(totalVal) })), h("div", { class: "muted" }, `RAP: ${rbxNum(totalRap)} R$${roli ? " · " + T("values from Rolimons") : ""}`), h("div", { style: "margin-top:10px" }, btns)), body);
      draw();
    })().catch((e) => el.replaceChildren(errBox(e)));
    return { title: T("Limiteds"), el };
  };

  // --- Rozetler (achievements.js ile ayni kurallar; eklentinin oynama verisine dayananlar mobilde yok) ---
  const TIERS = [[T("Bronze"), "#b8733a", "#7e4b23"], [T("Silver"), "#9aa6b2", "#646f7b"], [T("Gold"), "#e0a91c", "#9c7409"], [T("Diamond"), "#3fb7e0", "#1c7696"]];
  const LOCKED = [T("Locked"), "#3a3d41", "#2a2c30"];
  const ICONS = {
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    gem: '<path d="M6 9l3-4h6l3 4-6 10z"/><path d="M6 9h12M10 5l2 4 2-4"/>',
    medal: '<circle cx="12" cy="15" r="5"/><path d="M8.5 3l2.5 7M15.5 3L13 10"/>',
    hammer: '<path d="M7 4h9l2 4H7z"/><path d="M12 8v12"/>',
    crown: '<path d="M4 17V8l4.5 4L12 6l3.5 6L20 8v9z"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
    people: '<circle cx="9" cy="9" r="3"/><circle cx="16" cy="10" r="2.5"/><path d="M3.5 19c.5-3.5 3-5 5.5-5s5 1.5 5.5 5M14.5 14.5c2.6-.3 5.2 1 5.5 4.5"/>',
    check: '<circle cx="12" cy="12" r="8"/><path d="M8 12.5l2.7 2.7L16.5 9.5"/>',
    spark: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
  };
  const badgeSvg = (icon, colors, dots, size) => {
    const [, fill, dark] = colors;
    const locked = colors === LOCKED;
    let pips = "";
    for (let i = 0; i < dots; i++) pips += `<circle cx="${20 - (dots - 1) * 2.5 + i * 5}" cy="33.5" r="1.5" fill="#fff"/>`;
    return `<svg width="${size}" height="${Math.round(size * 1.1)}" viewBox="0 0 40 44" xmlns="http://www.w3.org/2000/svg"><path d="M20 1l17.3 10v22L20 43 2.7 33V11z" fill="${dark}"/><path d="M20 4.5l14.3 8.25v18.5L20 39.5 5.7 31.25v-18.5z" fill="${fill}"/><path d="M20 4.5l14.3 8.25V22H5.7v-9.25z" fill="#fff" opacity="${locked ? 0.04 : 0.14}"/><g transform="translate(10.4 6.5) scale(.8)" fill="none" stroke="${locked ? "#85888c" : "#fff"}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</g>${pips}</svg>`;
  };
  const badgeCount = async (id) => {
    let n = 0;
    let cursor = "";
    for (let i = 0; i < 10; i++) {
      const d = await getJson(`https://badges.roblox.com/v1/users/${id}/badges?limit=100&sortOrder=Desc${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`);
      if (!d) return i ? n : null;
      n += d.data?.length || 0;
      cursor = d.nextPageCursor;
      if (!cursor) break;
    }
    return n;
  };
  const userOf = (id) => getJson(`https://users.roblox.com/v1/users/${id}`);
  const DEFS = [
    { name: T("Veteran"), icon: "clock", steps: [1, 3, 5, 10], unit: (v) => T("{n}-year-old account", { n: Math.floor(v) }), val: async (id) => {
      const u = await userOf(id);
      return u?.created ? (Date.now() - new Date(u.created)) / 31557600000 : null;
    } },
    { name: T("Collector"), icon: "gem", steps: [1000, 10000, 100000, 1000000], unit: (v) => T("{n} R$ limited value (RAP)", { n: rbxShort(v) }), val: async (id) => (await rbxCollectibles(id)).reduce((a, x) => a + (x.recentAveragePrice || 0), 0) },
    { name: T("Badge hunter"), icon: "medal", steps: [100, 300, 600, 1000], unit: (v) => T("{n} game badges", { n: v >= 1000 ? "1000+" : v }), val: badgeCount },
    { name: T("Creator"), icon: "hammer", steps: [1000, 100000, 1000000, 100000000], unit: (v) => T("{n} visits on their games", { n: rbxShort(v) }), val: async (id) => {
      const d = (await getJson(`https://games.roblox.com/v2/users/${id}/games?accessFilter=Public&limit=50`))?.data;
      return d ? d.reduce((a, g) => a + (g.placeVisits || 0), 0) : null;
    } },
    { name: T("Group leader"), icon: "crown", steps: [10, 1000, 10000, 100000], unit: (v) => T("owns a group with {n} members", { n: rbxShort(v) }), val: async (id) => {
      const d = (await getJson(`https://groups.roblox.com/v1/users/${id}/groups/roles`))?.data;
      return d ? Math.max(0, ...d.filter((g) => g.group?.owner?.userId === +id).map((g) => g.group.memberCount || 0)) : null;
    } },
    { name: T("Famous"), icon: "star", steps: [100, 1000, 10000, 100000], unit: (v) => T("{n} followers", { n: rbxShort(v) }), val: async (id) => (await getJson(`https://friends.roblox.com/v1/users/${id}/followers/count`))?.count ?? null },
    { name: T("Social"), icon: "people", steps: [25, 50, 100, 200], unit: (v) => T("{n} friends", { n: v }), val: async (id) => (await getJson(`https://friends.roblox.com/v1/users/${id}/friends/count`))?.count ?? null },
    { name: T("Subscriber"), icon: "spark", special: [T("Special"), "#8b5cf6", "#5631b8"], desc: T("Roblox Plus or Premium member"), val: async (id) => ((await getJson(`https://premiumfeatures.roblox.com/v1/users/${id}/validate-membership`)) === true ? 1 : 0) },
    { name: T("Verified"), icon: "check", special: [T("Special"), "#335fff", "#1f3fb5"], desc: T("Has the Roblox verified badge"), val: async (id) => ((await userOf(id))?.hasVerifiedBadge ? 1 : 0) },
  ];
  const tierOf = (d, v) => (v == null ? -1 : d.special ? (v ? 0 : -1) : d.steps.reduce((t, s, i) => (v >= s ? i : t), -1));
  const colorsOf = (d, tier) => (tier < 0 ? LOCKED : d.special || TIERS[tier]);
  const achvCache = new Map();
  const achievements = (id) => {
    if (!achvCache.has(id)) achvCache.set(id, DEFS.map((d) => d.val(id).catch(() => null).then((v) => ({ d, v, tier: tierOf(d, v) }))));
    return achvCache.get(id);
  };

  views.badges = ({ id, name }) => {
    const el = h("div", { class: "card" }, loading());
    Promise.all(achievements(id)).then((rows) => {
      const earned = rows.filter((r) => r.tier >= 0).length;
      el.replaceChildren(
        h("div", { class: "muted", style: "margin-bottom:6px" }, T("{n} / {total} badges · tiers: Bronze, Silver, Gold, Diamond", { n: earned, total: rows.length })),
        ...rows.map(({ d, v, tier }) => {
          const sub = h("span");
          const t = h("div", { class: "t" }, h("b", {}, d.special ? d.name : `${d.name}${tier >= 0 ? " · " + TIERS[tier][0] : ""}`), sub);
          if (d.special) sub.textContent = tier >= 0 ? d.desc : `${T("Not earned")} · ${d.desc}`;
          else if (v == null) sub.textContent = T("Couldn't load (private or not logged in)");
          else {
            const next = d.steps[tier + 1];
            sub.textContent = next == null ? `${d.unit(v)} · ${T("top tier")}` : `${d.unit(v)} · ${T("next {tier}:", { tier: TIERS[tier + 1][0] })} ${d.unit(next)}`;
            if (next != null) t.append(h("div", { class: "bar" }, h("i", { style: `width:${Math.min(100, (v / next) * 100)}%` })));
          }
          return h("div", { class: "achv" + (tier < 0 ? " off" : "") }, h("span", { html: badgeSvg(d.icon, colorsOf(d, tier), d.special ? 0 : tier + 1, 40) }), t);
        })
      );
    });
    return { title: `${T("Badges")} · ${name}`, el };
  };

  // ================= ITEM =================
  const cash = (r) => {
    const s = S();
    const [cent, rbx] = String(s.cashRate || "499-500").split("-").map(Number);
    const cur = s.cashCurrency || "USD";
    const v = ((r * cent) / 100 / rbx) * (cur === "USD" ? 1 : s.cashFx || 1);
    try {
      return v.toLocaleString(rbxLocale(), { style: "currency", currency: cur, maximumFractionDigits: 2 });
    } catch {
      return "$" + v.toFixed(2);
    }
  };

  const wishKey = (type, id) => `${type}:${id}`;

  views.item = ({ type = "Asset", id }) => {
    id = +id;
    const el = h("div", {}, loading());
    (async () => {
      const [x] = await rbxCatalogDetails([{ itemType: type, id }]);
      if (!x) throw new Error(T("Item not found"));
      const [thumbs, eco, roliAll] = await Promise.all([
        rbxThumbs(type, [id], "420x420"),
        type === "Asset" ? rbxGet(`https://economy.roblox.com/v2/assets/${id}/details`).catch(() => null) : null,
        type === "Asset" && rbxIsLimited(x) ? rbxRolimons() : null,
      ]);
      const img = thumbs.get(id);
      remember({ kind: "item", id: String(id), type, title: x.name, img });
      const price = rbxPriceOf(x);
      const roli = roliAll && rbxRoliValue(roliAll, id);

      const grid = h("div", { class: "stats" });
      grid.append(stat(rbxIsLimited(x) ? T("Lowest price") : T("Price"), price ? `${rbxNum(price)} R$` : x.priceStatus === "Off Sale" ? T("Off sale") : T("Free")));
      if (price) grid.append(stat(T("Cash"), cash(price)));
      if (roli) grid.append(stat(T("Value"), `${rbxNum(roli.value)} R$`), stat("RAP", `${rbxNum(roli.rap)} R$`));
      if (roli?.demand) grid.append(stat(T("Demand"), roli.demand));
      if (roli?.trend) grid.append(stat("Trend", roli.trend));
      if (x.favoriteCount != null) grid.append(stat(T("Favorites"), rbxShort(x.favoriteCount)));
      if (Number.isSafeInteger(eco?.Sales) && eco.Sales > 0) grid.append(stat(T("Sales"), rbxNum(eco.Sales)));
      if (eco?.Created) grid.append(stat(T("Created"), new Date(eco.Created).toLocaleDateString(rbxLocale())));
      if (eco?.Updated) grid.append(stat(T("Updated"), new Date(eco.Updated).toLocaleDateString(rbxLocale())));

      const warn = roli ? rbxRoliWarn(roli) : [];
      const chips = h("div", { class: "chips" }, rbxIsLimited(x) && chip("Limited", { dot: "o" }), roli?.rare && chip(T("Rare")), ...warn.map((w) => chip(w, { dot: "o" })));

      // istek listesi + hedef fiyat
      const key = wishKey(type, id);
      const wish = await local("wishlist", {});
      const target = h("input", { type: "number", inputMode: "numeric", placeholder: T("Target price (R$)"), value: wish[key]?.target || "" });
      const wbtn = h("button", { class: "btn" });
      const drawWish = (on) => {
        wbtn.textContent = on ? "♥ " + T("On your wishlist") : "♡ " + T("Add to wishlist");
        wbtn.className = "btn grow" + (on ? "" : " ghost");
        target.hidden = !on;
      };
      drawWish(!!wish[key]);
      wbtn.onclick = async () => {
        const list = await local("wishlist", {});
        if (list[key]) delete list[key];
        else list[key] = { type, id, name: x.name, price, onSale: price > 0 && x.priceStatus !== "Off Sale", target: 0, added: Date.now() };
        await setLocal("wishlist", list);
        drawWish(!!list[key]);
        toast(list[key] ? T("Added to wishlist") : T("Removed from list"));
      };
      target.onchange = async () => {
        const list = await local("wishlist", {});
        if (!list[key]) return;
        list[key].target = Math.max(0, Math.floor(+target.value || 0));
        await setLocal("wishlist", list);
        toast(T("Saved"));
      };

      el.replaceChildren(
        h(
          "div",
          { class: "card" },
          h("div", { class: "hero" }, h("img", { src: img || "", alt: "" }), h("div", { class: "grow" }, h("b", {}, x.name), h("div", { class: "muted" }, T("by {name}", { name: x.creatorName || "?" })))),
          chips,
          grid,
          h("div", { class: "row", style: "margin-top:12px" }, wbtn, h("button", { class: "btn ghost", onclick: () => rbxOpen(`https://www.roblox.com/${type === "Bundle" ? "bundles" : "catalog"}/${id}`) }, T("Open"))),
          h("div", { style: "margin-top:8px" }, target),
          x.description && h("div", { class: "desc", onclick: (e) => e.currentTarget.classList.toggle("open") }, x.description)
        )
      );
    })().catch((e) => el.replaceChildren(errBox(e)));
    return { title: type === "Bundle" ? T("Bundle") : T("Item"), el };
  };

  // ================= ISTEK LISTESI =================
  views.wish = () => {
    const el = h("div");
    const draw = async (fresh) => {
      const list = await local("wishlist", {});
      const rows = Object.entries(list).sort((a, b) => (b[1].added || 0) - (a[1].added || 0));
      if (!rows.length) return el.replaceChildren(h("div", { class: "empty" }, T("Your list is empty. Open an item and press “Add to wishlist”.")));
      const refresh = h("button", { class: "btn ghost", style: "width:100%;margin-bottom:12px" }, "↻ " + T("Refresh prices"));
      refresh.onclick = () => ((refresh.disabled = true), draw(true));
      const body = h("div", { class: "card" });
      el.replaceChildren(refresh, body, h("div", { class: "muted" }, T("Prices are checked when you open this list.")));
      const refs = rows.map(([, w]) => ({ itemType: w.type, id: +w.id }));
      const [a, b] = await Promise.all([rbxThumbs("Asset", refs.filter((r) => r.itemType === "Asset").map((r) => r.id), "150x150"), rbxThumbs("Bundle", refs.filter((r) => r.itemType === "Bundle").map((r) => r.id), "150x150")]);
      let now = null;
      if (fresh || !sessionStorage.getItem("rbxs-wish-checked")) {
        now = new Map((await rbxCatalogDetails(refs)).map((x) => [`${x.itemType}:${x.id}`, x]));
        sessionStorage.setItem("rbxs-wish-checked", "1");
        for (const [k, w] of rows) {
          const x = now.get(k);
          if (x) w.now = rbxPriceOf(x) || 0;
        }
        await setLocal("wishlist", Object.fromEntries(rows));
      }
      body.replaceChildren(
        ...rows.map(([k, w]) => {
          const cur = w.now ?? w.price;
          const hit = w.target > 0 && cur > 0 && cur <= w.target;
          const drop = cur > 0 && w.price > 0 && cur < w.price;
          const sub = [w.price ? T("added at {n} R$", { n: rbxNum(w.price) }) : T("off sale when added"), w.target ? T("target {n} R$", { n: rbxNum(w.target) }) : "", hit ? "✓ " + T("target hit") : drop ? "↓ " + T("price dropped") : ""].filter(Boolean).join(" · ");
          return li({ img: (w.type === "Bundle" ? b : a).get(+w.id), title: w.name, sub, value: cur ? rbxNum(cur) + " R$" : T("Off sale"), onClick: () => go("item", { type: w.type, id: w.id }) });
        })
      );
    };
    el.append(loading());
    draw(false).catch((e) => el.replaceChildren(errBox(e)));
    return { title: T("Wishlist"), el };
  };

  // ================= CEVIRICI =================
  views.tools = () => {
    const s = S();
    const out = h("div", { class: "out" });
    const back = h("div", { class: "muted" });
    const robux = h("input", { type: "number", inputMode: "numeric", value: localStorage.getItem("rbxs-conv") || "1000" });
    const calc = () => {
      localStorage.setItem("rbxs-conv", robux.value);
      const r = Math.max(0, +robux.value || 0);
      out.textContent = cash(r);
      const one = (() => {
        const st = S();
        const [cent, rbx] = String(st.cashRate || "499-500").split("-").map(Number);
        return (cent / 100 / rbx) * (st.cashCurrency === "USD" ? 1 : st.cashFx || 1);
      })();
      back.textContent = T("1 {cur} ≈ {n} R$", { cur: S().cashCurrency || "USD", n: one ? rbxNum(1 / one) : "-" });
    };
    robux.oninput = calc;
    const rate = select([["499-500", "$4.99 / 500"], ["999-1000", "$9.99 / 1000"], ["1999-2000", "$19.99 / 2000"], ["380-1000", "DevEx $3.80 / 1000"]], s.cashRate || "499-500", async (v) => {
      await setS({ cashRate: v });
      calc();
    });
    const cur = select(["USD", "TRY", "EUR", "GBP", "AZN", "BRL", "RUB", "PLN"].map((c) => [c, c]), s.cashCurrency || "USD", async (v) => {
      if (v === "USD") {
        await setS({ cashCurrency: "USD", cashFx: 1 });
        return calc();
      }
      try {
        const d = await (await fetch("https://open.er-api.com/v6/latest/USD")).json();
        const fx = d?.rates?.[v];
        if (!fx) throw new Error("-");
        await setS({ cashCurrency: v, cashFx: fx });
        calc();
      } catch {
        toast(T("Couldn't get exchange rate"));
        cur.value = S().cashCurrency || "USD";
      }
    });
    calc();
    return {
      title: T("Robux converter"),
      el: h(
        "div",
        { class: "card stack" },
        h("label", { class: "muted" }, "Robux"),
        robux,
        h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "muted" }, T("Package")), rate), h("div", { style: "width:110px" }, h("div", { class: "muted" }, T("Currency")), cur)),
        out,
        back,
        h("div", { class: "muted" }, T("Rates By Exchange Rate API. DevEx is what creators get, packages are what players pay."))
      ),
    };
  };

  // ================= AYARLAR =================
  views.settings = () => {
    const s = S();
    const el = h("div");

    // hesap
    const name = h("input", { placeholder: T("Roblox username"), value: s.myName || "", autocapitalize: "off", autocomplete: "off" });
    const who = h("div", { class: "muted" }, s.myId ? T("Saved: @{name} (ID {id})", { name: s.myName, id: s.myId }) : T("Not set"));
    const saveName = h("button", { class: "btn" }, T("Save"));
    saveName.onclick = async () => {
      const q = name.value.trim().replace(/^@/, "");
      if (!q) {
        await setS({ myId: 0, myName: "" });
        who.textContent = T("Not set");
        return;
      }
      saveName.disabled = true;
      const d = await postJson("https://users.roblox.com/v1/usernames/users", { usernames: [q], excludeBannedUsers: false });
      saveName.disabled = false;
      const u = d?.data?.[0];
      if (!u) return toast(T("User not found"));
      await setS({ myId: u.id, myName: u.name });
      who.textContent = T("Saved: @{name} (ID {id})", { name: u.name, id: u.id });
      toast(T("Saved"));
    };

    // overlay
    const ov = h("div");
    const drawOverlay = () => {
      if (!window.Native) return ov.replaceChildren(h("div", { class: "muted" }, "Android only"));
      const allowed = Native.overlayAllowed();
      const on = Native.overlayRunning();
      ov.replaceChildren(
        h("div", { class: "muted", style: "margin-bottom:10px" }, T("The pet walks over Roblox and the RBX button opens this panel without leaving the game.")),
        allowed
          ? h("button", { class: "btn" + (on ? " ghost" : " green"), style: "width:100%", onclick: () => (Native.setOverlay(!on), setTimeout(drawOverlay, 400)) }, on ? T("Stop overlay") : T("Start overlay"))
          : h("button", { class: "btn", style: "width:100%", onclick: () => Native.requestOverlay() }, T("Allow display over other apps"))
      );
    };
    window.rbxResume = drawOverlay;
    drawOverlay();

    const set = (k) => (v) => setS({ [k]: v });
    const size = h("input", { type: "range", min: 90, max: 260, step: 10, value: s.petSize });
    const sizeLabel = h("span", { class: "muted" }, s.petSize + " px");
    size.oninput = () => (sizeLabel.textContent = size.value + " px");
    size.onchange = () => setS({ petSize: +size.value });

    // yedek
    const box = h("textarea", { rows: 4, placeholder: T("Paste a backup here") });
    const exportAll = async () => {
      const data = { app: "RBXstacked-mobile", v: 1, settings: await chrome.storage.sync.get(null), local: await chrome.storage.local.get(null) };
      rbxCopy(JSON.stringify(data));
      toast(T("Backup copied to clipboard"));
    };
    const importAll = async () => {
      try {
        const d = JSON.parse(box.value);
        if (!d?.settings) throw new Error();
        await chrome.storage.sync.set(d.settings);
        if (d.local) await chrome.storage.local.set(d.local);
        toast(T("Backup restored"));
        box.value = "";
      } catch {
        toast(T("Invalid backup"));
      }
    };

    const upd = h("div", { class: "muted" }, T("Version {v}", { v: version() }));
    const checkUpd = async () => {
      upd.textContent = T("Checking...");
      try {
        const u = await latest(true);
        if (u?.tag && newer(u.tag, version())) upd.replaceChildren(T("New version: {v}", { v: u.tag }), " ", h("button", { class: "btn small", onclick: () => rbxOpen(u.url) }, T("Download")));
        else upd.textContent = T("Version {v} · up to date", { v: version() });
      } catch {
        upd.textContent = T("Couldn't check for updates");
      }
    };

    el.append(
      h("div", { class: "card stack" }, h("h2", {}, T("Your account")), h("div", { class: "muted" }, T("Only your public username is used. No password, no login.")), h("div", { class: "row" }, name, saveName), who),
      h("div", { class: "card" }, h("h2", {}, "Overlay"), ov),
      h(
        "div",
        { class: "card" },
        h("h2", {}, T("Pets")),
        toggleRow(T("Your avatar"), T("Your own Roblox avatar walks the screen (needs your username)"), s.petAvatar, set("petAvatar")),
        toggleRow(T("Pixel cat"), null, s.petCat, set("petCat")),
        toggleRow(T("Ladybug"), null, s.petBug, set("petBug")),
        toggleRow(T("Touchable pet"), T("Off: touches always go to the game under it"), s.petTouch !== false, set("petTouch")),
        h("div", { class: "row", style: "margin-top:8px" }, h("span", { class: "grow" }, T("Avatar size")), sizeLabel),
        size
      ),
      h("div", { class: "card stack" }, h("h2", {}, T("Language")), select([["auto", T("Auto")], ["tr", "Türkçe"], ["en", "English"]], s.lang || "auto", async (v) => (await setS({ lang: v }), location.reload()))),
      h("div", { class: "card stack" }, h("h2", {}, T("Backup")), h("div", { class: "row" }, h("button", { class: "btn ghost grow", onclick: exportAll }, T("Copy backup")), h("button", { class: "btn ghost grow", onclick: importAll }, T("Restore"))), box),
      h("div", { class: "card stack" }, h("h2", {}, "RBXstacked"), upd, h("div", { class: "row wrap" }, h("button", { class: "btn ghost small", onclick: checkUpd }, T("Check for updates")), h("button", { class: "btn ghost small", onclick: () => rbxOpen(`https://github.com/${REPO}`) }, "GitHub")), h("div", { class: "muted" }, T("Not affiliated with Roblox. Roblox is not modified; this app only draws on top of it.")))
    );
    return { title: T("Settings"), el };
  };

  stack = [{ name: "search", args: {} }];
  show();
})();
