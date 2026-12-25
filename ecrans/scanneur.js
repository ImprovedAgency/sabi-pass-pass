// Le lecteur de code : la caméra, un cadre qui se referme sur le code, et le téléphone perché dessus qui regarde avec toi.
// Sans page sécurisée, Safari refuse la caméra en direct : on prend alors le code en photo.

import { $, el, svg, icone } from "./commun.js";
import { Personnage, calme, hasard } from "./personnage.js";
import { griser, lireQR, REGARDS } from "./qr.js";

const COTE = 440, ZONE = 1.32; // taille de l'image étudiée, et ce qu'elle montre autour du cadre
const pause = ms => new Promise(r => setTimeout(r, ms));
const DIRECT = !!navigator.mediaDevices?.getUserMedia;

export class Scanneur {
  // surCode(texte) dit quoi en faire : { titre, detail, url } pour y aller, { titre, detail, reste } pour continuer à viser.
  constructor(hote, { genre, surCode }) {
    Object.assign(this, { hote, genre, surCode });
    hote.addEventListener("close", () => this.eteindre());
    addEventListener("resize", () => hote.open && this.mesurer());
    document.addEventListener("visibilitychange", () => { if (!document.hidden && hote.open && this.video && !this.fini) this.filmer(); });
  }

  batir() {
    this.video = el("video", { playsinline: true, muted: true, autoplay: true, "aria-hidden": "true" });
    this.video.muted = true;
    this.voile = svg("path", { class: "voile", "fill-rule": "evenodd" });
    this.coins = svg("path", { class: "coins" });
    this.balle = svg("g", { class: "bille" }, svg("circle", { r: 9 }), svg("circle", { class: "reflet", r: 2.6, cx: -3, cy: -3.4 }));
    this.perso = new Personnage(this.genre, { membres: true });
    this.perche = svg("g", { class: "app eveille c-corail" }, this.perso.manege);
    this.dessin = svg("svg", { "aria-hidden": "true" }, this.voile, this.coins, this.balle);
    this.devant = svg("svg", { class: "devant", "aria-hidden": "true" }, this.perche); // il reste visible quand la balle remplit l'écran
    this.titre = el("h2", { id: "scan-titre", tabindex: "-1" });
    this.detail = el("p");
    this.champ = el("input", { type: "file", accept: "image/*", capture: "environment", id: "scan-photo", onchange: e => { const [f] = e.target.files; e.target.value = ""; if (f) this.photo(f); } });
    this.declic = el("label", { class: "bouton fort", for: "scan-photo" }, "Prendre le code en photo");
    this.hote.replaceChildren(this.video, this.dessin, this.devant,
      el("button", { type: "button", class: "croix", "aria-label": "Fermer", onclick: () => this.hote.close() }, icone("fermer")),
      el("div", { class: "scan-dit", role: "status" }, this.titre, this.detail), el("div", { class: "scan-bas" }, this.champ, this.declic));
  }

  ouvrir() {
    if (this.hote.open) return;
    this.batir();
    Object.assign(this, { fini: false, vu: null, rejete: null, coup: 0, tour: 0, t: performance.now(), jusqua: 0, eclat: 0, lance: false, photographe: false });
    this.hote.className = "scan";
    this.hote.showModal();
    this.mesurer();
    this.pts = this.cadre().map(([x, y]) => ({ x, y, vx: 0, vy: 0 }));
    this.acte = this.t + 1400;
    this.clin = this.t + 1200;
    this.viser();
    this.perso.sauter(170);
    this.image(this.t);
    if (DIRECT) this.filmer(); else this.sansCamera();
  }
  eteindre() {
    this.fini = true;
    this.flux?.getTracks().forEach(p => p.stop());
    this.flux = null;
    if (this.video) this.video.srcObject = null;
    this.hote.replaceChildren();
    this.video = null;
  }
  mesurer() {
    this.l = this.hote.clientWidth;
    this.h = this.hote.clientHeight;
    this.c = Math.min(this.l * .72, this.h * .42, 340);
    this.x = (this.l - this.c) / 2;
    this.y = Math.max(150, this.h * .43 - this.c / 2);
    for (const d of [this.dessin, this.devant]) d.setAttribute("viewBox", `0 0 ${this.l} ${this.h}`);
    this.hote.style.setProperty("--bas", this.y + this.c + "px");
  }
  cadre() { const { x, y, c } = this; return [[x, y], [x + c, y], [x + c, y + c], [x, y + c]]; }

  dire(titre, detail = "") { this.titre.textContent = titre; this.detail.textContent = detail; }
  viser() {
    if (this.photographe) this.dire("Prends le code en photo", "Celui qui s'affiche sur le PC, dans le menu, puis Téléphones.");
    else this.dire("Vise le code", "Celui du PC est dans son menu, à Téléphones.");
  }

  async filmer() {
    if (this.flux?.active && this.flux.getVideoTracks()[0]?.readyState === "live") return this.video.play().catch(() => {});
    const video = this.video;
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (this.video !== video || this.fini) return flux.getTracks().forEach(p => p.stop()); // refermé entre-temps
      this.flux = flux;
      video.srcObject = flux;
      await video.play().catch(() => {});
      this.hote.classList.add("filme");
      this.regarder(video);
    } catch (e) { if (this.video === video) this.sansCamera(e.name === "NotAllowedError"); }
  }
  sansCamera(refus) {
    this.photographe = true;
    this.hote.classList.add("photographe");
    this.viser();
    if (refus) this.dire("L'appareil photo est bloqué", "Tu peux prendre le code en photo, ou autoriser l'appareil photo pour cette page dans les réglages de Safari.");
  }

  // Un coup d'œil toutes les 70 ms environ, en changeant de regard à chaque fois.
  async regarder(video) {
    const toile = document.createElement("canvas"), ctx = toile.getContext("2d", { willReadFrequently: true });
    toile.width = toile.height = COTE;
    while (this.video === video && !this.fini) {
      await pause(70);
      const { videoWidth: vl, videoHeight: vh } = video;
      if (this.video !== video || this.fini || document.hidden || !vl || video.readyState < 2) continue;
      const e = Math.max(this.l / vl, this.h / vh), c = this.c * ZONE, x0 = this.x + this.c / 2 - c / 2, y0 = this.y + this.c / 2 - c / 2;
      ctx.fillRect(0, 0, COTE, COTE);
      ctx.drawImage(video, (x0 - (this.l - vl * e) / 2) / e, (y0 - (this.h - vh * e) / 2) / e, c / e, c / e, 0, 0, COTE, COTE);
      const r = lireQR(griser(ctx.getImageData(0, 0, COTE, COTE).data), COTE, COTE, REGARDS[this.coup++ % REGARDS.length]);
      if (!r?.coins) continue;
      const [mx, my] = [0, 1].map(i => r.coins.reduce((s, p) => s + p[i], 0) / 4); // le cadre se pose juste autour du code
      this.vu = { quand: performance.now(), coins: r.coins.map(([x, y]) => [x0 + (mx + (x - mx) * 1.1) * c / COTE, y0 + (my + (y - my) * 1.1) * c / COTE]) };
      if (r.texte) await this.recevoir(r.texte);
    }
  }
  async photo(fichier) {
    this.dire("Je regarde ta photo", "");
    this.perso.prendre("concentre", 4000);
    let texte = null;
    try {
      const image = await createImageBitmap(fichier), toile = document.createElement("canvas"), ctx = toile.getContext("2d", { willReadFrequently: true });
      essais: for (const cote of [1000, 1600, 640]) {
        const e = Math.min(1, cote / Math.max(image.width, image.height)), l = toile.width = Math.round(image.width * e), h = toile.height = Math.round(image.height * e);
        ctx.drawImage(image, 0, 0, l, h);
        const g = griser(ctx.getImageData(0, 0, l, h).data);
        for (const regard of REGARDS) {
          texte = lireQR(g, l, h, regard)?.texte;
          if (texte) break essais;
          await pause(0);
        }
      }
    } catch { /* image illisible */ }
    if (!this.hote.open) return;
    this.perso.oublier();
    if (texte) return this.recevoir(texte);
    this.perso.prendre("triste", 1800);
    this.dire("Je ne vois pas de code sur cette photo", "Rapproche-toi pour qu'il la remplisse presque toute, sans reflet.");
  }

  async recevoir(texte) {
    const maintenant = performance.now();
    if (texte === this.rejete?.texte && maintenant < this.rejete.fin) return;
    const r = this.surCode(texte);
    navigator.vibrate?.(30);
    if (r.reste) { // pas pour nous : on le dit, et on continue à viser
      this.rejete = { texte, fin: maintenant + 3500 };
      this.jusqua = maintenant + 4500;
      this.dire(r.titre, r.detail);
      this.hote.classList.add("refuse");
      setTimeout(() => this.hote.classList.remove("refuse"), 500);
      this.perso.prendre(r.humeur || "surpris", 1600);
      this.perso.secouer(90);
      return;
    }
    this.fini = true;
    this.vu = this.vu && { ...this.vu, quand: Infinity };
    this.dire(r.titre, r.detail);
    this.hote.classList.add("trouve");
    this.perso.prendre("etoiles", 2200);
    this.perso.lever(1600);
    this.perso.sauter(300);
    this.eclat = performance.now() + 420; // le cadre se referme, puis la balle remplit l'écran
    await pause(calme.matches ? 900 : 1500);
    if (!this.hote.open) return;
    if (r.url) { location.href = r.url; await pause(4000); if (this.hote.open) this.hote.close(); } else { await pause(500); this.hote.close(); }
  }

  image(t) {
    if (!this.hote.open || !this.video) return;
    const dt = Math.max(0, Math.min(.05, (t - this.t) / 1000)), { pts, perso: p } = this, suivi = this.vu && t - this.vu.quand < 420;
    this.t = t;
    if (this.jusqua && t > this.jusqua && !this.fini) { this.jusqua = 0; this.viser(); }
    (suivi ? this.vu.coins : this.cadre()).forEach(([x, y], i) => { // le cadre est monté sur ressorts
      const q = pts[i];
      for (let k = 0; k < 4; k++) { q.vx += ((x - q.x) * 230 - q.vx * 24) * dt / 4; q.vy += ((y - q.y) * 230 - q.vy * 24) * dt / 4; q.x += q.vx * dt / 4; q.y += q.vy * dt / 4; }
      if (calme.matches) Object.assign(q, { x, y });
    });
    const f = v => v.toFixed(1), entre = (a, b, k) => [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k];
    this.voile.setAttribute("d", `M0 0H${this.l}V${this.h}H0ZM${pts.map(q => f(q.x) + " " + f(q.y)).join("L")}Z`);
    this.coins.setAttribute("d", pts.map((q, i) => `M${entre(q, pts[(i + 3) % 4], .17).map(f).join(" ")}L${f(q.x)} ${f(q.y)}L${entre(q, pts[(i + 1) % 4], .17).map(f).join(" ")}`).join(""));

    // La balle fait le tour du cadre tant qu'on cherche.
    if (!this.eclat) {
      this.tour = (this.tour + dt * (suivi ? 1.5 : .55)) % 4;
      const i = Math.floor(this.tour), k = this.tour - i, [x, y] = entre(pts[i], pts[(i + 1) % 4], calme.matches ? 0 : k);
      this.balle.setAttribute("transform", `translate(${f(x)} ${f(y)}) rotate(${f(this.tour * 360)})`);
    } else if (t > this.eclat) {
      const k = Math.min(1, (t - this.eclat) / 520), cx = pts.reduce((s, q) => s + q.x, 0) / 4, cy = pts.reduce((s, q) => s + q.y, 0) / 4;
      if (!this.lance) { this.lance = true; this.hote.classList.add("plein"); this.hote.style.setProperty("--cx", cx + "px"); this.hote.style.setProperty("--cy", cy + "px"); }
      this.balle.setAttribute("transform", `translate(${f(cx)} ${f(cy)}) scale(${f(1 + k * 2)})`);
      this.balle.setAttribute("opacity", k < 1 ? 1 : 0);
    }

    // Perché sur le bord du haut, il regarde ce que la caméra regarde.
    const [a, b] = pts, k = .5, px = a.x + (b.x - a.x) * k, py = a.y + (b.y - a.y) * k, pente = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    this.perche.setAttribute("transform", `translate(${f(px)} ${f(py - 1)}) rotate(${f(Math.max(-14, Math.min(14, pente)) * .6)}) scale(.92)`);
    if (suivi && !this.fini) p.regarderVers(Math.max(-5, Math.min(5, (this.vu.coins[2][0] + this.vu.coins[0][0]) / 2 - px) / 6), 5);
    else if (t > this.acte && !this.fini) {
      this.acte = t + hasard(1500, 3200);
      p.regarderVers(hasard(-5, 5), hasard(1, 5));
      if (Math.random() < .3) p.prendre("curieux", 1200);
    }
    if (t > this.clin) { this.clin = t + hasard(1700, 4200); p.cligner(); }
    for (let i = 0; i < 4; i++) p.pas(dt / 4);
    p.peindre(t);
    requestAnimationFrame(x => this.image(x));
  }
}
