// Quand le PC ne répond pas : le téléphone le cherche dans la nuit, et une onde part à chaque vraie tentative.

import { $, el, svg, heure, jour } from "./commun.js";
import { Personnage, calme, hasard } from "./personnage.js";
import { souvenir } from "./trouver.js";

const pause = ms => new Promise(r => setTimeout(r, ms));
const ETOILES = [[24, 62, 1.5], [58, 24, 1], [96, 70, 1], [134, 18, 1.6], [171, 52, 1], [206, 20, 1.2], [238, 66, 1], [330, 84, 1.4], [346, 40, 1], [14, 118, 1]];

export class Perdu {
  constructor(genre, scanner, moi) {
    this.moi = moi;
    this.tel = new Personnage(genre, { membres: true });
    this.pc = new Personnage("pc", { membres: true });
    this.pc.poserBase("dort");
    this.ondes = svg("g", { class: "ondes" });
    const z = svg("g", { class: "zzz", transform: "translate(302 118)" }, ...["z", "z", "Z"].map((t, i) => { const x = svg("text", { style: `--i:${i}` }); x.textContent = t; return x; }));
    this.dormeur = svg("g", { class: "app c-indigo", transform: "translate(266 214) scale(.82)" }, this.pc.ombre, this.pc.manege);
    const dessin = svg("svg", { class: "qui", viewBox: "0 0 360 262", "aria-hidden": "true" },
      ...ETOILES.map(([cx, cy, r], i) => svg("circle", { class: "astre", cx, cy, r, style: `--i:${i}` })),
      svg("path", { class: "croissant", d: "M292 26A21 21 0 1 0 312 54A17 17 0 0 1 292 26Z" }),
      this.ondes, svg("path", { class: "colline", d: "M-600 1600V246C-380 246 -180 208 -20 207S190 216 270 208S520 214 640 226S880 240 960 240V1600Z" }), z, this.dormeur,
      svg("g", { class: "app eveille c-corail", transform: "translate(104 216)" }, this.tel.ombre, this.tel.manege));
    this.titre = el("h1");
    this.texte = el("p");
    this.vu = el("p", { class: "vu" });
    this.bouton = el("button", { type: "button", class: "bouton fort", onclick: scanner }, "Scanner le code du PC");
    this.derniere = el("a", { class: "lien", hidden: true }, "Essayer l'adresse du dernier scan");
    $("porte").replaceChildren(dessin, el("div", {}, this.titre, this.texte, this.bouton, this.derniere, this.vu));
    $("porte").classList.add("perdu");
    $("porte").hidden = false;
    this.dire();
    this.surReseau = () => this.dire();
    ["online", "offline"].forEach(e => addEventListener(e, this.surReseau));
    this.t = performance.now();
    this.acte = this.t + 900;
    this.clin = this.t + 1500;
    if (calme.matches) { this.tel.peindre(0); this.pc.peindre(0); } else this.image(this.t);
  }
  dire() {
    if (this.fini) return;
    const sans = navigator.onLine === false, { vu, derniere } = souvenir();
    this.titre.textContent = sans ? "Tu n'as pas de réseau" : "Je ne trouve pas ton PC";
    this.texte.textContent = sans ? "Allume le Wi‑Fi, celui du PC, ou bien ton partage de connexion."
      : "Ouvre Sabi Pass Pass dessus, et reste sur le même Wi‑Fi. Je le cherche sans arrêt.";
    this.vu.textContent = vu ? `Vu pour la dernière fois ${jour(vu / 1000).toLowerCase()} à ${heure(vu / 1000)}.` : "";
    const ailleurs = derniere && new URL(derniere).pathname === location.pathname && new URL(derniere).host !== location.host;
    this.derniere.hidden = !ailleurs;
    if (ailleurs) this.derniere.href = derniere + "#q=" + this.moi;
  }
  essai() { // une tentative part vraiment
    if (this.fini || calme.matches) return;
    const o = svg("circle", { cx: 104 + this.tel.route.x, cy: 146, r: 30 });
    this.ondes.append(o);
    o.addEventListener("animationend", () => o.remove());
  }
  jouer() {
    const p = this.tel, scenes = [
      () => { p.marcher(hasard(-34, 40), 60).then(() => { if (!this.fini) this.guetter(); }); return 4600; },
      () => { this.guetter(); return 3400; },
      () => { p.prendre("content", 1500); p.mimer("saluer", 1500); p.bulle("Ohé !", 1500, 17); this.remuer = performance.now() + 700; return 3800; },
      () => { p.prendre("curieux", 1800); p.regarderVers(5, 1); return 3000; },
      () => { p.sauter(230); p.regarderVers(5, -3); return 2600; },
    ];
    let k;
    do k = hasard(0, scenes.length) | 0; while (k === this.derniereScene);
    this.derniereScene = k;
    return scenes[k]();
  }
  guetter() { // la main en visière
    this.tel.mimer("repos", 2100, [9, this.tel.haut * .84, 1]);
    [[-5, -1, 0], [5, -1, 750], [2, 0, 1700]].forEach(([x, y, d]) => setTimeout(() => this.tel.regarderVers(x, y), d));
  }
  image(t) {
    if (this.eteint) return;
    const dt = Math.max(0, Math.min(.05, (t - this.t) / 1000));
    this.t = t;
    if (!this.fini && t > this.acte) this.acte = t + this.jouer();
    if (this.remuer && t > this.remuer) { this.remuer = 0; if (!this.fini) this.pc.secouer(26); } // il a entendu, mais il dort
    if (t > this.clin) { this.clin = t + hasard(1700, 4200); this.tel.cligner(); if (this.fini) this.pc.cligner(); }
    for (const p of [this.tel, this.pc]) { for (let i = 0; i < 4; i++) p.pas(dt / 4); p.peindre(t); }
    requestAnimationFrame(x => this.image(x));
  }
  async trouve() {
    this.fini = true;
    ["online", "offline"].forEach(e => removeEventListener(e, this.surReseau));
    $("porte").classList.add("trouve");
    this.titre.textContent = "Le voilà !";
    this.dormeur.classList.add("eveille");
    this.pc.poserBase("content");
    this.pc.prendre("surpris", 500);
    this.pc.sauter(280);
    this.tel.oublier();
    this.tel.prendre("etoiles", 1500);
    this.tel.marcher(56, 190);
    setTimeout(() => { this.tel.sauter(320); this.pc.lever(900); }, 420);
    await pause(calme.matches ? 500 : 1350);
  }
  retirer() { this.eteint = true; $("porte").classList.remove("perdu", "trouve"); $("porte").replaceChildren(); }
}
