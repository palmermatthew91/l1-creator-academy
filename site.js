/* ===== Launch settings (shared by every page) ===== */
const CONFIG = {
  videoUrl: "",       // Creator Academy video: MP4 or HLS link. Blank shows the placeholder.
  waitlistWebhook: "" // Google Apps Script web-app URL (or Zapier / Make webhook). Receives every form as a JSON body with a "type" field.
};

/* Shared page behaviour. Every block checks that its elements exist, so each page only includes the parts it uses. */
(() => {
  const $ = id => document.getElementById(id);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  if ($("yr")) $("yr").textContent = new Date().getFullYear();

  /* Video */
  const vsl = $("vsl");
  if (vsl) vsl.addEventListener("click", () => {
    if (!CONFIG.videoUrl) { $("vsl-cap").textContent = "Video coming soon"; return; }
    const v = document.createElement("video");
    v.src = CONFIG.videoUrl; v.controls = true; v.autoplay = true; v.playsInline = true;
    vsl.replaceChildren(v); vsl.style.cursor = "default";
  });

  /* Brand logos: knock out each logo's background and recolor it navy, so all eight read as one set. Falls back to the original image if processing fails. */
  const track = document.querySelector(".marquee-track");
  function monochrome(img) {
    try {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h), p = d.data;
      const at = (i, j) => { const k = (j * w + i) * 4; return [p[k], p[k + 1], p[k + 2], p[k + 3]]; };
      const corners = [at(2, 2), at(w - 3, 2), at(2, h - 3), at(w - 3, h - 3)];
      const transparentBg = corners.every(b => b[3] < 16);
      let minX = w, minY = h, maxX = 0, maxY = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 4;
        let a;
        if (transparentBg) a = p[k + 3];
        else {
          let dist = Infinity;
          for (const b of corners) dist = Math.min(dist, Math.hypot(p[k] - b[0], p[k + 1] - b[1], p[k + 2] - b[2]));
          a = Math.max(0, Math.min(255, (dist - 40) * 3)) * (p[k + 3] / 255);
        }
        p[k] = 13; p[k + 1] = 27; p[k + 2] = 51; p[k + 3] = a;
        if (a > 60) { if (i < minX) minX = i; if (i > maxX) maxX = i; if (j < minY) minY = j; if (j > maxY) maxY = j; }
      }
      if (maxX <= minX || maxY <= minY) throw 0;
      x.putImageData(d, 0, 0);
      const out = document.createElement("canvas"), cw = maxX - minX + 1, ch = maxY - minY + 1;
      out.width = cw; out.height = ch;
      out.getContext("2d").drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
      img.src = out.toDataURL("image/png");
    } catch { img.classList.add("raw"); }
  }
  if (track) {
    const logos = [...track.querySelectorAll("img")];
    const loaded = img => new Promise(r => { if (img.complete && img.naturalWidth) r(); else { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); } });
    Promise.all(logos.map(loaded)).then(() => {
      logos.forEach(monochrome);
      logos.forEach(n => { const c = n.cloneNode(true); c.setAttribute("aria-hidden", "true"); c.alt = ""; track.appendChild(c); });
    });
  }

  /* Forms: fields declare their own rule (data-check) and error message (data-msg).
     Rules: name (2+ chars), email, phone (10+ digits), long (20+ chars), req (any value). */
  const rules = {
    name: v => v.trim().length > 1,
    email: (v, el) => v.trim() && el.checkValidity(),
    phone: v => v.replace(/\D/g, "").length >= 10,
    long: v => v.trim().length >= 20,
    req: v => v.trim().length > 0
  };
  const form = $("wl-form");
  if (form) {
    const msg = $("form-msg"), send = $("send"), label = send.innerHTML;
    const fields = [...form.querySelectorAll("[data-check]")];
    const good = el => !!rules[el.dataset.check](el.value, el);

    /* Character counter */
    const why = form.querySelector("textarea[maxlength]"), count = $("count");
    if (why && count) why.addEventListener("input", () => count.textContent = why.value.length + " / " + why.maxLength);

    /* Progress meter + per-field checks */
    const meter = () => {
      let n = 0;
      fields.forEach(el => { const ok = good(el); el.closest(".f").classList.toggle("ok", ok); n += ok; });
      if ($("meter-txt")) $("meter-txt").textContent = n === fields.length ? "Ready to send" : n + " of " + fields.length;
      if ($("meter-fill")) $("meter-fill").style.transform = `scaleX(${n / fields.length})`;
    };
    form.addEventListener("input", meter);
    form.addEventListener("change", meter);
    meter();

    /* Shake on a validation miss */
    new MutationObserver(() => { if (msg.textContent && !calm) { form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake"); } })
      .observe(msg, { childList: true, characterData: true, subtree: true });

    form.addEventListener("submit", async e => {
      e.preventDefault();
      form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
      const miss = fields.find(el => !good(el));
      if (miss) { msg.textContent = miss.dataset.msg; miss.setAttribute("aria-invalid", "true"); miss.focus(); return; }
      msg.textContent = "";
      const data = Object.fromEntries(new FormData(form).entries());
      data.type = form.dataset.form || "academy";
      data.submittedAt = new Date().toISOString();
      send.disabled = true; send.textContent = "Sending…";
      if (CONFIG.waitlistWebhook) {
        try { await fetch(CONFIG.waitlistWebhook, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data) }); }
        catch { send.disabled = false; send.innerHTML = label; msg.textContent = "Couldn't send. Check your connection and try again."; return; }
      }
      $("fields").hidden = true;
      if ($("done-email")) $("done-email").textContent = data.email;
      $("done").hidden = false;
      confetti(form.querySelector(".tick"));
    });
  }

  /* Wins strip: arrows + position dots */
  const strip = $("strip");
  if (strip) {
    const step = dir => strip.scrollBy({ left: dir * (strip.querySelector("figure").offsetWidth + 26), behavior: "smooth" });
    $("strip-prev").addEventListener("click", () => step(-1));
    $("strip-next").addEventListener("click", () => step(1));
    const figs = [...strip.querySelectorAll("figure")], dots = $("dots");
    figs.forEach((f, i) => {
      const d = document.createElement("button"); d.type = "button"; d.setAttribute("aria-label", "Go to win " + (i + 1));
      d.addEventListener("click", () => strip.scrollTo({ left: f.offsetLeft - strip.offsetLeft - 12, behavior: "smooth" }));
      dots.append(d);
    });
    const syncDots = () => {
      const mid = strip.scrollLeft + 12;
      let best = 0, bestD = Infinity;
      figs.forEach((f, i) => { const d = Math.abs(f.offsetLeft - strip.offsetLeft - mid); if (d < bestD) { bestD = d; best = i; } });
      if (strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4) best = figs.length - 1;
      [...dots.children].forEach((d, i) => d.classList.toggle("on", i === best));
    };
    strip.addEventListener("scroll", syncDots, { passive: true }); syncDots();
  }

  /* Headline: split into words for a staggered entrance */
  const h1 = document.querySelector(".hero h1");
  if (h1 && !calm) {
    let i = 0;
    const frag = document.createDocumentFragment();
    [...h1.childNodes].forEach(node => {
      if (node.nodeType === 3) {
        node.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement("span"); w.className = "w"; w.style.setProperty("--i", i++); w.textContent = part; frag.append(w);
        });
      } else {
        const w = document.createElement("span"); w.className = "w"; w.style.setProperty("--i", i++); w.append(node); frag.append(w);
      }
    });
    h1.replaceChildren(frag);
  }

  /* Nav: shadow + reading progress */
  const nav = document.querySelector(".nav"), bar = $("progress");
  const onScroll = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    nav.classList.toggle("scrolled", y > 8);
    if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* Count-up numbers */
  /* Creator math: 500 dots, one lit (about 1 in 500 creators is L3+) */
  const dots = $("dots");
  if (dots) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 500; i++) { const d = document.createElement("i"); if (i === 287) d.className = "lit"; frag.appendChild(d); }
    dots.appendChild(frag);
  }

  /* Nav: underline the link for the section in view */
  const navLinks = [...document.querySelectorAll('.tabs a[href^="#"]')];
  if (navLinks.length && "IntersectionObserver" in window) {
    const byId = new Map(navLinks.map(a => [a.getAttribute("href").slice(1), a]));
    const spy = new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      navLinks.forEach(a => a.classList.toggle("on", a === byId.get(en.target.id)));
    }), { rootMargin: "-45% 0px -50% 0px" });
    byId.forEach((a, id) => { const sec = document.getElementById(id); if (sec) spy.observe(sec); });
    const hero = document.getElementById("hero");
    if (hero) new IntersectionObserver(([en]) => { if (en.isIntersecting) navLinks.forEach(a => a.classList.remove("on")); }, { rootMargin: "-45% 0px -50% 0px" }).observe(hero);
  }

  const countUp = el => {
    const end = +el.dataset.count, dec = +(el.dataset.dec || 0), t0 = performance.now(), dur = end > 999 ? 1800 : 1300;
    const tick = t => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = (end * e).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /* Scroll reveal: elements marked data-reveal="group" fade up, staggered within their group */
  if (!calm && "IntersectionObserver" in window) {
    document.querySelectorAll("[data-count]").forEach(el => el.textContent = "0");
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add("in");
      en.target.querySelectorAll("[data-count]").forEach(el => setTimeout(() => countUp(el), 250));
      io.unobserve(en.target);
    }), { threshold: .15, rootMargin: "0px 0px -6% 0px" });
    const stagger = {};
    document.querySelectorAll("[data-reveal]").forEach(el => {
      const g = el.dataset.reveal; stagger[g] = (stagger[g] ?? -1) + 1;
      el.classList.add("rv"); el.style.setProperty("--d", (stagger[g] * 0.12) + "s"); io.observe(el);
    });
  }

  if (!calm && fine) {
    /* Hero: dot grid follows the cursor */
    const hero = $("hero"), grid = $("grid");
    if (hero && grid) hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect();
      grid.style.setProperty("--mx", (e.clientX - r.left) + "px");
      grid.style.setProperty("--my", (e.clientY - r.top) + "px");
    });

    /* Video: light follows the cursor */
    if (vsl) vsl.addEventListener("pointermove", e => {
      const r = vsl.getBoundingClientRect();
      vsl.style.setProperty("--vx", (e.clientX - r.left) + "px");
      vsl.style.setProperty("--vy", (e.clientY - r.top) + "px");
    });

    /* Cards: glare follows the cursor */
    document.querySelectorAll(".jcard, .glare").forEach(card => card.addEventListener("pointermove", e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--gx", (e.clientX - r.left) + "px");
      card.style.setProperty("--gy", (e.clientY - r.top) + "px");
    }));

    /* Magnetic buttons */
    document.querySelectorAll(".btn:not(.dock)").forEach(b => {
      b.addEventListener("pointermove", e => {
        const r = b.getBoundingClientRect();
        b.style.translate = `${(e.clientX - r.left - r.width / 2) * .18}px ${(e.clientY - r.top - r.height / 2) * .28}px`;
      });
      b.addEventListener("pointerleave", () => b.style.translate = "");
    });
  }

  /* Journey rail: spans node to node and fills as you scroll; nodes light up as the fill reaches them */
  const journey = $("journey");
  if (journey) {
    const rail = $("rail"), railFill = $("rail-fill"), jsteps = [...journey.querySelectorAll(".jstep")];
    const centers = () => jsteps.map(li => { const n = li.querySelector(".node"); return li.offsetTop + n.offsetTop + n.offsetHeight / 2; });
    const layoutRail = () => { const c = centers(); rail.style.top = c[0] + "px"; rail.style.height = (c[c.length - 1] - c[0]) + "px"; };
    const fillRail = () => {
      const c = centers(), r = journey.getBoundingClientRect();
      const reach = calm ? Infinity : innerHeight * .62 - r.top;
      const p = Math.max(0, Math.min(1, (reach - c[0]) / (c[c.length - 1] - c[0])));
      railFill.style.transform = `scaleY(${p})`;
      jsteps.forEach((li, i) => li.classList.toggle("on", reach >= c[i] - 2));
    };
    layoutRail(); fillRail();
    addEventListener("resize", () => { layoutRail(); fillRail(); });
    addEventListener("scroll", fillRail, { passive: true });
  }

  /* Mobile dock: show after the hero, hide over the form */
  const dock = $("dock");
  if (dock && $("hero") && form && "IntersectionObserver" in window) {
    let heroIn = true, formIn = false;
    const upd = () => dock.classList.toggle("show", !heroIn && !formIn);
    new IntersectionObserver(([e]) => { heroIn = e.isIntersecting; upd(); }).observe($("hero"));
    new IntersectionObserver(([e]) => { formIn = e.isIntersecting; upd(); }, { rootMargin: "0px 0px -35% 0px" }).observe(form);
  }

  /* Confetti burst on submit */
  function confetti(origin) {
    if (calm || !origin) return;
    const c = document.createElement("canvas"); c.className = "confetti"; document.body.append(c);
    const dpr = devicePixelRatio || 1; c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    const x = c.getContext("2d"); x.scale(dpr, dpr);
    const r = origin.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    const cols = ["#1a8cf0", "#0a6bd0", "#7cc4ff", "#bfe2ff", "#ffd166", "#0d1b33"];
    const P = Array.from({ length: 160 }, () => {
      const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
      return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0] };
    });
    const t0 = performance.now();
    const frame = t => {
      const age = t - t0;
      x.clearRect(0, 0, innerWidth, innerHeight);
      x.globalAlpha = Math.max(0, 1 - age / 2600);
      P.forEach(p => {
        p.vy += .28; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.cos(p.r * 2));
        x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore();
      });
      if (age < 2600) requestAnimationFrame(frame); else c.remove();
    };
    requestAnimationFrame(frame);
  }
})();
