// Mobil uyum katmani: eklentinin kullandigi chrome.* ve fetch, Android koprusu (window.Native) uzerinden calisir.
// settings.js ve i18n.js'den sonra, common.js'den once yuklenir.
Object.assign(RBX_DEFAULTS, {
  petAvatar: true,
  petCat: true,
  petSize: 120,
  petTouch: true, // pet'e dokunulabilsin (kapaliysa dokunuslar hep alttaki oyuna gider)
  myId: 0,
  myName: "",
});

// Roblox API'leri bu sayfaya CORS izni vermiyor: istekler Android tarafindan, cerezsiz atilir
(() => {
  if (!window.Native) return;
  const pending = new Map();
  let seq = 0;
  window.__rbxHttpDone = (id, status, headers, body) => {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    if (!status) return p.no(new TypeError("Network error: " + body));
    try {
      p.ok(new Response([101, 204, 205, 304].includes(status) ? null : body, { status, headers }));
    } catch (e) {
      p.no(e);
    }
  };
  const orig = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = String(input?.url || input);
    if (!/^https:/.test(url) || url.startsWith(location.origin)) return orig(input, init);
    return new Promise((ok, no) => {
      const id = String(++seq);
      pending.set(id, { ok, no });
      const h = {};
      new Headers(init.headers || {}).forEach((v, k) => (h[k] = v));
      Native.http(id, init.method || "GET", url, JSON.stringify(h), init.body == null ? null : String(init.body));
    });
  };
})();

// chrome.storage: sync = ayarlar (rbxstacked-settings), local = kalici veri, session = sekme suresince
(() => {
  const listeners = [];
  const area = (name, store, key) => {
    const read = () => {
      try {
        return JSON.parse(store.getItem(key) || "{}");
      } catch {
        return {};
      }
    };
    const pick = (keys) => {
      const all = name === "sync" ? { ...RBX_DEFAULTS, ...read() } : read();
      if (keys == null) return all;
      if (typeof keys === "string") keys = [keys];
      if (Array.isArray(keys)) return Object.fromEntries(keys.filter((k) => k in all).map((k) => [k, all[k]]));
      return Object.fromEntries(Object.entries(keys).map(([k, d]) => [k, k in all ? all[k] : d]));
    };
    const write = (next, changes) => {
      store.setItem(key, JSON.stringify(next));
      for (const fn of listeners) fn(changes, name);
      if (name === "sync") {
        dispatchEvent(new Event("rbxs-settings"));
        window.Native?.changed();
      }
    };
    const done = (v, cb) => (cb && cb(v), Promise.resolve(v));
    return {
      get: (keys, cb) => (typeof keys === "function" ? done(pick(null), keys) : done(pick(keys), cb)),
      set(obj, cb) {
        const cur = read();
        const changes = {};
        for (const [k, v] of Object.entries(obj)) changes[k] = { oldValue: cur[k], newValue: v };
        write({ ...cur, ...obj }, changes);
        return done(undefined, cb);
      },
      remove(keys, cb) {
        const cur = read();
        const changes = {};
        for (const k of [].concat(keys)) {
          changes[k] = { oldValue: cur[k] };
          delete cur[k];
        }
        write(cur, changes);
        return done(undefined, cb);
      },
    };
  };

  // Rolimons deger listesi: 30 dk onbellek
  const ROLI_T = "rbxs-roli-t";
  const rolimons = async () => {
    const c = await caches.open("rbxs-roli").catch(() => null);
    const fresh = Date.now() - (+localStorage.getItem(ROLI_T) || 0) < 30 * 60e3;
    const cached = c && (await c.match("/roli"));
    if (fresh && cached) return (await cached.json()).items;
    for (const url of ["https://api.rolimons.com/items/v1/itemdetails", "https://www.rolimons.com/itemapi/itemdetails"]) {
      try {
        const text = await (await fetch(url)).text();
        const d = JSON.parse(text);
        if (d?.items) {
          await c?.put("/roli", new Response(text));
          localStorage.setItem(ROLI_T, String(Date.now()));
          return d.items;
        }
      } catch {}
    }
    return cached ? (await cached.json()).items : null;
  };

  const loadThree = () =>
    new Promise((ok) => {
      if (typeof THREE !== "undefined") return ok({ ok: true });
      const s = document.createElement("script");
      s.src = "three.min.js";
      s.onload = () => ok({ ok: typeof THREE !== "undefined" });
      s.onerror = () => ok({ ok: false });
      document.head.append(s);
    });

  const handle = async (msg) => {
    if (msg?.type === "rbxs-rolimons") return { items: await rolimons().catch(() => null) };
    if (msg?.type === "rbxs-three") return loadThree();
    return {};
  };

  window.chrome = Object.assign(window.chrome || {}, {
    storage: {
      sync: area("sync", localStorage, "rbxstacked-settings"),
      local: area("local", localStorage, "rbxs-local"),
      session: area("session", sessionStorage, "rbxs-session"),
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
    runtime: {
      lastError: undefined,
      sendMessage(msg, cb) {
        const p = handle(msg);
        if (cb) p.then(cb);
        return p;
      },
      onMessage: { addListener() {} },
      getURL: (p) => new URL(p, location.href).href,
      getManifest: () => ({ version: window.Native?.appVersion() || "dev" }),
    },
  });
})();
