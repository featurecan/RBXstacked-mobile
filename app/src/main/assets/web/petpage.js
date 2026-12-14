// Overlay pet sayfasi: dokunulabilir alanlari Android'e bildirir, uzun basinca emote menusu acar
(() => {
  // Sadece karakterin govdesi dokunulsun: kanvasin bos kalan ust ve yan kisimlari alttaki oyuna gecsin
  const bodyRect = (r) => {
    const P = r.width / 1.3;
    const w = P * 0.75;
    const h = P * 1.05;
    return [r.left + (r.width - w) / 2, r.bottom - h, w, h];
  };

  let last = "";
  const tick = () => {
    const out = [];
    if (rbxGetSettings().petTouch !== false) {
      for (const el of document.querySelectorAll("#rbxs-pet3d canvas, img[id^='rbxs-pet-'], #rbxs-pet-menu, #rbxs-pet3d .bubble.on")) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
        out.push((el.tagName === "CANVAS" ? bodyRect(r) : [r.left, r.top, r.width, r.height]).map(Math.round));
      }
    }
    const j = JSON.stringify(out);
    if (j !== last) {
      last = j;
      window.Native?.petRects(j);
    }
  };
  setInterval(tick, 80);

  // Uzun bas = sag tik menusu. Ardindan gelen birakma ziplatmasin diye basma iptal edilir.
  let timer = 0;
  let start = null;
  addEventListener(
    "pointerdown",
    (e) => {
      const canvas = e.target.closest?.("#rbxs-pet3d canvas");
      if (!canvas) return;
      start = { x: e.clientX, y: e.clientY };
      clearTimeout(timer);
      timer = setTimeout(() => {
        canvas.dispatchEvent(new PointerEvent("pointercancel", { pointerId: e.pointerId, bubbles: true }));
        canvas.dispatchEvent(new MouseEvent("contextmenu", { clientX: start.x, clientY: start.y, bubbles: true, cancelable: true }));
        menuAt = Date.now();
      }, 550);
    },
    true
  );
  addEventListener("pointermove", (e) => start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 && clearTimeout(timer), true);
  addEventListener("pointerup", () => clearTimeout(timer), true);
  addEventListener("pointercancel", (e) => e.isTrusted && clearTimeout(timer), true);

  // Menunun disina dokunus oyuna gider, menu kendiliginden kapansin
  let menuAt = 0;
  setInterval(() => {
    const m = document.getElementById("rbxs-pet-menu");
    if (m && Date.now() - menuAt > 8000) m.remove();
  }, 1000);
  addEventListener("click", (e) => e.target.closest?.("#rbxs-pet-menu button") && (menuAt = 0), true);
})();
