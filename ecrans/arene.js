// Le terrain de la balle brûlante, sur les téléphones comme sur le grand écran : les joueurs, la balle, et l'explosion.
// Il reçoit l'état de la partie et le met en scène. Il ne décide de rien : c'est le PC qui tient la montre.

import { el, svg } from "./commun.js";
import { Personnage, borner, calme, hasard } from "./personnage.js";
import { son } from "./sons.js";

const VOL = 500; // le trajet de la balle, égal à celui de jeu.py
const OR = ["#ffe9a8", "#ffc93c", "#ff9a2e", "#ff5a2b"], FETE = ["#ffc93c", "#ff9f7d", "#93a4ff", "#69e2b2", "#ff93c6"];
const monter = (x, a, b) => { const t = borner((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const f = x => x.toFixed(2);
let numero = 0;

// Une bouffée de fumée aux bords doux, dessinée une fois pour toutes.
let bouffee = null;
function fumee() {
  if (bouffee) return bouffee;
  bouffee = el("canvas", { width: 96, height: 96 });
  const c = bouffee.getContext("2d"), g = c.createRadialGradient(48, 48, 4, 48, 48, 47);
  [[0, .62], [.45, .4], [1, 0]].forEach(([o, a]) => g.addColorStop(o, `rgb(156 149 188 / ${a})`));
  c.fillStyle = g;
  c.fillRect(0, 0, 96, 96);
  return bouffee;
}

// ------------------------------------------------------------------ la balle, qui a de plus en plus chaud

export class Braise {
  constructor() {
    const n = ++numero, u = x => `url(#${x}-br-${n})`, rond = (nom, cx, cy, r, ...arrets) => svg("radialGradient", { id: `${nom}-br-${n}`, cx, cy, r }, ...arrets.map(([o, c, a = 1]) => svg("stop", { offset: o, "stop-color": c, "stop-opacity": a })));
    this.aura = svg("circle", { r: 78, fill: u("aura") });
    this.brasier = svg("circle", { r: 96, fill: u("brasier"), opacity: 0 });
    this.chaud = svg("circle", { r: 30, fill: u("chaud"), opacity: 0 });
    this.fissures = svg("path", { d: "M-29 4L-17 1L-20 -9M29 -3L19 -8L20 -17M-8 29L-4 19L5 22M22 20L15 14", fill: "none", stroke: "#fff3c4", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0 });
    const oeil = s => svg("g", { transform: `translate(${s * 9.5} -4)` }, svg("ellipse", { rx: 3.7, ry: 5.8, fill: "#3a1900" }), svg("circle", { cx: 1.2, cy: -2.2, r: 1.3, fill: "#fff" }));
    this.yeux = svg("g", {}, oeil(-1), oeil(1));
    this.sourcils = svg("path", { fill: "none", stroke: "#3a1900", "stroke-width": 2.4, "stroke-linecap": "round" });
    this.bouche = svg("path", { fill: "#3a1900", stroke: "#3a1900", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    this.sueur = svg("path", { d: "M0 -6C3 -1.6 4 .4 4 2.2A4 4 0 0 1 -4 2.2C-4 .4 -3 -1.6 0 -6Z", fill: "#a9e4ff", opacity: 0 });
    this.visage = svg("g", {}, this.sourcils, this.yeux, this.bouche);
    this.corps = svg("g", {}, svg("circle", { r: 30, fill: u("or") }), this.chaud, this.fissures, svg("ellipse", { cx: -11, cy: -17, rx: 8.5, ry: 4.6, transform: "rotate(-32 -11 -17)", fill: "#fff", "fill-opacity": .62 }), this.visage, this.sueur);
    this.g = svg("g", { class: "braise" }, svg("defs", {}, rond("or", .34, .26, .95, [0, "#fff3c9"], [.35, "#ffd049"], [1, "#e8920a"]), rond("chaud", .38, .3, .9, [0, "#ffe0a0"], [.4, "#ff6a32"], [1, "#b3141b"]),
      rond("aura", .5, .5, .5, [.3, "#ffc93c", .5], [1, "#ffc93c", 0]), rond("brasier", .5, .5, .5, [.24, "#ff4a1f", .85], [.6, "#ff6a2b", .3], [1, "#ff6a2b", 0])), this.aura, this.brasier, this.corps);
    this.clin = 0;
    this.prochain = 1500;
  }
  // c : chaleur de 0 à 1. pouls : 1 au battement, puis redescend. (rx, ry) : où elle regarde.
  peindre(t, c, pouls = 0, rx = 0, ry = 0) {
    const peur = monter(c, .55, .92), tremble = calme.matches ? 0 : c * c * 2.6, w = 6.5 + peur * 1.5, s = 5.5 - monter(c, .28, .6) * 8, bee = peur * 9, y = 9 - peur * 2;
    if (t > this.prochain) { this.clin = t; this.prochain = t + hasard(1400, 4200); }
    const q = (t - this.clin) / 160, ouvert = (q < 1 && c < .7 ? Math.max(.1, Math.abs(2 * q - 1)) : 1) * (1 + peur * .32);
    this.corps.setAttribute("transform", `translate(${f(hasard(-tremble, tremble))} ${f(hasard(-tremble, tremble))}) scale(${f(1 + pouls * (.05 + c * .11))})`);
    this.brasier.setAttribute("opacity", f(monter(c, .12, .85) * (.72 + pouls * .28)));
    this.brasier.setAttribute("r", f(74 + c * 34 + pouls * 14));
    this.chaud.setAttribute("opacity", f(monter(c, .15, .78)));
    this.fissures.setAttribute("opacity", f(monter(c, .5, .92) * (.55 + pouls * .45)));
    this.visage.setAttribute("transform", `translate(${f(rx * 5)} ${f(ry * 4)})`);
    this.yeux.setAttribute("transform", `translate(0 -4) scale(${f(1 + peur * .22)} ${f(ouvert)}) translate(0 4)`);
    const haut = 13.5 + peur * 3, pente = monter(c, .35, .7) * 4;
    this.sourcils.setAttribute("d", `M-14 ${f(-haut + pente)}L-6 ${f(-haut - pente * .5)}M14 ${f(-haut + pente)}L6 ${f(-haut - pente * .5)}`);
    this.sourcils.setAttribute("opacity", f(monter(c, .3, .5)));
    this.bouche.setAttribute("d", `M${f(-w)} ${f(y)}C${f(-w * .5)} ${f(y + s - bee * .35)} ${f(w * .5)} ${f(y + s - bee * .35)} ${f(w)} ${f(y)}C${f(w * .75)} ${f(y + s + bee * 1.25)} ${f(-w * .75)} ${f(y + s + bee * 1.25)} ${f(-w)} ${f(y)}Z`);
    this.bouche.setAttribute("fill-opacity", f(borner(bee, 0, 1)));
    const chute = t / 900 % 1;
    this.sueur.setAttribute("opacity", c > .42 && !calme.matches ? f(Math.min(1, 3 - chute * 3)) : 0);
    this.sueur.setAttribute("transform", `translate(${f(21 + chute * 7)} ${f(-17 + chute * chute * 30)})`);
  }
}

// ------------------------------------------------------------------ le terrain

export class Arene {
  // grand : l'écran de la soirée, sans « moi ». surLancer(id) : la personne lance à quelqu'un. surToucher() : elle touche la balle sans la lancer.
  constructor(hote, { grand = false, surLancer, surToucher } = {}) {
    Object.assign(this, { hote, grand, surLancer, surToucher, e: null, recu: 0, W: 0, H: 0, acteurs: new Map(), grains: [], pouls: 0, battement: 0, coups: 0, secousse: 0, marche: false });
    this.balle = { mode: "absente", x: 0, y: 0, r: 20, o: 0 };
    this.braise = new Braise();
    this.marches = svg("g", { class: "a-marches" });
    this.couche = svg("g");
    this.dessin = svg("svg", { class: "a-dessin", "aria-hidden": "true" }, this.marches, this.couche);
    this.dessus = svg("svg", { class: "a-dessin", "aria-hidden": "true" }, this.braise.g); // la balle passe devant ses étincelles
    this.bord = grand ? [0, 0] : [260, 240]; // sur un téléphone, la fumée et les éclats débordent du terrain
    this.toile = el("canvas", { class: "a-grains", "aria-hidden": "true" });
    this.crayon = this.toile.getContext("2d");
    this.boutons = el("div", { class: "a-cibles" });
    this.eclair = el("div", { class: "a-eclair" });
    hote.classList.add("arene");
    hote.append(el("div", { class: "a-lueur" }), this.dessin, this.toile, this.dessus, this.boutons, this.eclair);
    this.oeil = new ResizeObserver(() => this.mesurer());
    this.oeil.observe(hote);
    if (surLancer) this.ecouterDoigt();
  }

  mesurer() {
    const { clientWidth: W, clientHeight: H } = this.hote, d = Math.min(2, devicePixelRatio || 1);
    if (!W || !H) return;
    const premier = !this.W;
    Object.assign(this, { W, H, d });
    for (const s of [this.dessin, this.dessus]) s.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const [haut, bas] = this.bord;
    this.toile.width = W * d;
    this.toile.height = (H + haut + bas) * d;
    this.toile.style.cssText = `top:${-haut}px;height:${H + haut + bas}px`;
    if (this.e) this.placer(premier);
  }
  lancerBoucle() {
    if (this.marche) return;
    this.marche = true;
    this.avant = performance.now();
    const tour = t => { if (!this.marche) return; this.image(t); requestAnimationFrame(tour); };
    requestAnimationFrame(tour);
  }
  arreterBoucle() { this.marche = false; }

  chaleur() { return this.e?.phase === "vive" ? borner((this.e.ecoule + performance.now() - this.recu) / this.e.pire, 0, 1) : 0; }
  get seuil() { return Math.min(44, 7 + 5 * (this.acteurs.size - 1)); } // les gouttes qu'il faut pour éteindre quelqu'un

  // ---------------------------------------------------------- l'état arrive

  maj(e) {
    const avant = this.e;
    this.e = e;
    this.recu = performance.now();
    const ids = new Set(e.joueurs.map(j => j.id));
    for (const [id, a] of this.acteurs) if (!ids.has(id)) { this.acteurs.delete(id); a.g.classList.add("part"); setTimeout(() => a.g.remove(), 400); }
    let neufs = false;
    for (const j of e.joueurs) {
      let a = this.acteurs.get(j.id);
      if (!a) { this.acteurs.set(j.id, a = this.creer(j)); neufs = true; }
      a.j = j;
      a.g.classList.toggle("absent", !j.la);
    }
    const nouvelle = avant?.phase !== e.phase || avant.manche !== e.manche;
    if (nouvelle) this.changerPhase(avant, e);
    else if (e.phase === "vive" && avant.n !== e.n) this.passe(e);
    if (e.phase === "boum" && avant?.phase === "boum" && e.coups > this.coups) this.gicler(Math.min(6, e.coups - this.coups));
    if (e.phase === "boum") this.coups = Math.max(this.coups, e.coups);
    this.placer(neufs && !avant);
    this.roles();
  }

  changerPhase(avant, e) {
    const b = this.balle;
    if (e.phase !== "boum") { this.coups = 0; for (const a of this.acteurs.values()) a.g.classList.remove("cendre"); }
    if (e.phase !== "podium") for (const a of this.acteurs.values()) a.p.coiffer(null);
    if (e.phase === "salon") Object.assign(b, { mode: "salon", prochain: 0 });
    if (e.phase === "pret") {
      Object.assign(b, { x: this.W / 2, y: -70, r: 20, o: 1 });
      this.voler(e.porteur, 760);
    }
    if (e.phase === "vive") {
      this.anticipe = null;
      if (b.mode !== "vol") b.mode = "tenue";
      b.chez = e.porteur;
      if (avant && e.de) this.passe(e);
    }
    if (e.phase === "boum") {
      const a = this.acteurs.get(e.perdant);
      if (avant?.phase === "vive") this.exploser(a);
      else b.mode = "absente";
      a?.g.classList.add("cendre");
    }
    if (e.phase === "podium") {
      b.mode = "absente";
      const premier = this.acteurs.get(e.podium[0]);
      premier?.p.coiffer("couronne");
      if (avant) setTimeout(() => { son("trouve"); this.confettis(); premier?.p.sauter(330); }, 500);
    }
  }

  passe(e) {
    if (this.anticipe === e.n) { this.anticipe = null; if (this.balle.chez === e.porteur) return; }
    this.voler(e.porteur, Math.max(180, VOL - Math.max(0, e.tenu + VOL)));
  }
  // La personne vient de lancer : la balle part tout de suite, sans attendre la réponse du PC.
  partir(id) { this.anticipe = this.e.n + 1; this.voler(id, VOL); }
  revenir() { this.anticipe = null; this.balle.chez = this.e.porteur; this.balle.mode = "tenue"; }
  voler(id, duree) {
    const b = this.balle;
    Object.assign(b, { mode: "vol", chez: id, de: { x: b.x, y: b.y, r: b.r }, t0: performance.now(), duree, o: 1, lien: this.acteurs.get(this.e.de) });
    son("passe");
  }

  exploser(a) {
    const b = this.balle, x = b.o ? b.x : a?.x ?? this.W / 2, y = b.o ? b.y : this.H / 2, k = this.grand ? 1.7 : 1;
    b.mode = "absente";
    son("boum");
    if (calme.matches) return;
    this.eclair.style.setProperty("--x", x + "px");
    this.eclair.style.setProperty("--y", y + "px");
    this.eclair.animate([{ opacity: 1 }, { opacity: .8, offset: .15 }, { opacity: 0 }], { duration: 620, easing: "ease-out" });
    this.secousse = 1;
    for (const [taille, vie] of [[420, .6], [260, .8]]) this.grains.push({ genre: "onde", x, y, vx: 0, vy: 0, vie, max: vie, t: taille * k });
    for (let i = 0; i < 62; i++) { const g = hasard(0, 7), v = hasard(90, 620) * k; this.semer("eclat", x, y, Math.cos(g) * v, Math.sin(g) * v - 120, hasard(.5, 1.3), hasard(3, 9) * k, OR[i % 4]); }
    for (let i = 0; i < 16; i++) { const g = hasard(0, 7), v = hasard(20, 130) * k; this.semer("fumee", x, y, Math.cos(g) * v, Math.sin(g) * v - 40, hasard(.9, 1.9), hasard(16, 34) * k); }
    for (const q of this.acteurs.values()) { q.p.sauter(q === a ? 430 : hasard(170, 300)); q.p.secouer(hasard(-1, 1) * (q === a ? 700 : 260)); if (q !== a) q.p.prendre("surpris", 1100); }
    a?.p.prendre("etourdi", 2800);
  }

  // Quelqu'un arrose qui vient d'exploser. De (x, y) si c'est ici, sinon des bords.
  gicler(n = 1, x, y) {
    const a = this.acteurs.get(this.e?.perdant);
    if (!a) return;
    for (let i = 0; i < n; i++) {
      const dx = a.x + hasard(-20, 20) * a.s, dy = a.y - hasard(30, 100) * a.s, d = hasard(.38, .56), ici = x !== undefined;
      const x0 = ici ? x : hasard(0, 1) < .5 ? -10 : this.W + 10, y0 = ici ? y : this.H * hasard(.5, .95);
      for (let k = 0; k < 4; k++) this.semer("goutte", x0 + hasard(-6, 6), y0 + hasard(-6, 6), (dx - x0) / d + hasard(-26, 26), (dy - y0) / d - 450 * d + hasard(-26, 26), d, hasard(3, 6) * (this.grand ? 1.8 : 1));
      setTimeout(() => {
        for (let k = 0; k < 7; k++) this.semer("goutte", dx, dy, hasard(-170, 170), hasard(-230, -30), hasard(.25, .55), hasard(2, 4) * (this.grand ? 1.8 : 1));
        a.p.secouer(hasard(-1, 1) * 170);
        a.p.tasser(.8);
        son("goutte");
        this.roles();
      }, d * 1000);
    }
  }
  arroser(x, y) { this.coups++; this.gicler(1, x, y); } // compté ici tout de suite, le PC suivra

  confettis(n = this.grand ? 150 : 70) {
    if (calme.matches) return;
    for (let i = 0; i < n; i++) this.semer("confetti", this.W * hasard(.2, .8), this.H * hasard(.2, .45), hasard(-260, 260), hasard(-520, -120), hasard(1.8, 3.2), hasard(5, 10) * (this.grand ? 1.5 : 1), FETE[i % 5]);
  }
  semer(genre, x, y, vx, vy, vie, t, couleur) {
    if (calme.matches || this.grains.length > 340) return;
    this.grains.push({ genre, x, y, vx, vy, vie, max: vie, t, couleur, a: hasard(0, 7), va: hasard(-9, 9) });
  }

  // ---------------------------------------------------------- les acteurs

  creer(j) {
    const p = new Personnage(j.genre), corps = svg("g", {}, p.ombre, p.manege), nom = svg("text", { class: "a-nom" }), points = svg("text", { class: "a-points" });
    const anneau = svg("ellipse", { class: "a-anneau", cy: 2, rx: 40, ry: 9 });
    const g = svg("g", { class: `app eveille acteur c-${j.couleur}` }, svg("g", { class: "a-corps" }, anneau, corps), nom, points);
    this.couche.append(g);
    return { j, p, g, corps: g.firstChild, nom, points, x: this.W / 2, y: this.H + 160, s: 1, o: 0, but: { x: this.W / 2, y: this.H, s: 1, o: 1 }, neuf: true };
  }
  viser(a, x, y, s, o = 1, largeur = 96, marques = true, nomme = true) {
    if (!a) return;
    a.but = { x, y, s, o };
    const t = this.grand ? borner(15 * s, 17, 32) : borner(13 * s, 13, 17), n = a.j.id === this.e.moi ? "Toi" : a.j.nom, max = Math.max(4, Math.floor(largeur / t / .56));
    a.nom.textContent = !nomme ? "" : n.length > max ? n.slice(0, max - 1).trimEnd() + "…" : n;
    a.nom.setAttribute("font-size", f(t));
    a.nom.setAttribute("y", f(t * 1.42 + 5 * s));
    const pts = marques && this.e.phase !== "salon" ? String(a.j.points) : "";
    if (a.points.textContent !== pts) a.points.textContent = pts;
    a.points.setAttribute("font-size", f(t * .95));
    a.points.setAttribute("y", f(t * 2.6 + 5 * s));
  }
  // Des rangées bien réparties dans un rectangle, un peu en arc. Trop serrées, elles perdent les points, puis les prénoms.
  rangees(liste, x0, x1, y0, y1, max) {
    const n = liste.length;
    if (!n) return;
    const r = n <= 3 ? 1 : n <= 8 ? 2 : n <= 15 ? 3 : 4, par = Math.ceil(n / r), l = (x1 - x0) / par, h = (y1 - y0) / r, s = borner(Math.min(l / 80, (h - (this.grand ? 64 : this.e.phase === "salon" ? 26 : 42)) / 116), .36, max);
    const t = this.grand ? borner(15 * s, 17, 32) : borner(13 * s, 13, 17), points = h >= 104 * s + t * 2.75, nomme = h >= 104 * s + t * 1.8, pied = 5 * s + t * (points && this.e.phase !== "salon" ? 2.75 : nomme ? 1.6 : .4);
    liste.forEach((a, i) => {
      const rang = Math.floor(i / par), dans = rang < r - 1 ? par : n - par * (r - 1), k = i % par - (dans - 1) / 2;
      this.viser(a, (x0 + x1) / 2 + k * l, y0 + h * rang + (h + 108 * s - pied) / 2 + (r < 3 ? k * k * Math.min(9, h * .04) : 0), s, 1, l, points, nomme);
    });
  }
  file(liste, y, max) { const l = Math.min((this.W - (this.grand ? 400 : 0)) / (liste.length + .4), 210); // le code à scanner garde son coin
    liste.forEach((a, i) => this.viser(a, this.W / 2 + (i - (liste.length - 1) / 2) * l, y, Math.min(max, l / 82), 1, l)); }

  placer(net) {
    const { W, H, e } = this;
    if (!W || !e) return;
    const tous = e.joueurs.map(j => this.acteurs.get(j.id)), moi = this.acteurs.get(e.moi), autres = tous.filter(a => a !== moi), tient = e.phase === "vive" && moi && e.porteur === e.moi;
    this.marches.replaceChildren();
    if (e.phase === "podium") this.placerPodium(tous);
    else if (e.phase === "boum") {
      const a = this.acteurs.get(e.perdant), reste = tous.filter(q => q !== a);
      if (this.grand) {
        const s = Math.min(H / 330, 3);
        this.viser(a, W * (e.gage === "fait" ? .29 : .5), H * .67, s, 1, 500, false);
        this.file(reste, H - 74, .9);
      } else {
        const s = borner(Math.min(W / 150, (H - 70) / 150), .8, 2.4);
        this.viser(a, W / 2, Math.min(H - 40, H / 2 + 62 * s), s, 1, W * .8, false);
        for (const q of reste) this.viser(q, q.but.x, q.but.y, q.but.s, 0);
      }
    } else if (moi) {
      // En jeu, on ne voit de soi que la tête, tout en bas : la place va aux autres, et la balle tombe sous le pouce.
      const salon = e.phase === "salon", s = salon ? borner(H / 420, .72, 1) : 1.15, sol = salon ? H - 34 : H + 30, cibles = tient ? e.cibles : null, beaucoup = autres.length > 6;
      if (salon && (beaucoup || H < 230)) this.rangees([moi, ...autres], 8, W - 8, 6, H - 6, 1.2); // peu de place : tout le monde ensemble
      else {
      const vus = cibles && beaucoup ? autres.filter(a => cibles.includes(a.j.id)) : autres;
      this.rangees(vus, 8, W - 8, salon ? 26 : 32, sol - 106 * s - (salon ? 34 : 84), 1.35);
      for (const a of autres) if (!vus.includes(a)) this.viser(a, a.but.x, a.but.y, a.but.s, 0);
      else if (cibles && !cibles.includes(a.j.id)) a.but.o = .4; // on ne rend pas la balle à qui vient de la lancer
      this.viser(moi, W / 2, sol, s, 1, 140);
      }
    } else if (e.phase === "salon") this.rangees(tous, 20, W - 20, H * .36, H - 34, 1.7);
    else this.anneau(tous);
    const ordre = [...tous].sort((a, b) => a.but.y - b.but.y);
    if (ordre.some((a, i) => this.couche.children[i] !== a.g)) this.couche.append(...ordre.map(a => a.g));
    for (const a of tous) if (net || a.neuf) { Object.assign(a, { x: a.but.x, y: net ? a.but.y : a.but.y - 60, s: a.but.s, o: net ? a.but.o : 0, neuf: false }); if (!net) a.p.sauter(210); }
    this.poserCibles(tient ? e.cibles : []);
  }
  anneau(tous) {
    const { W, H } = this, n = tous.length, rx = W * .38, ry = H * .29, tour = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2), s = borner(Math.min(tour / Math.max(n, 3) / 118, H / 470), .62, 2);
    const bas = H - 90, haut = Math.min(bas - 60, H * .085 + 160 * s), milieu = (haut + bas) / 2, demi = (bas - haut) / 2; // il faut la place de la balle au-dessus des têtes
    tous.forEach((a, i) => {
      if (n === 1) return this.viser(a, W / 2, H * .8, s, 1, 300);
      if (n > 10) { // beaucoup de monde : deux arcs qui se font face, pour que personne ne se cache sur les côtés
        const enBas = Math.ceil(n / 2), devant = i < enBas, m = devant ? enBas : n - enBas, u = m < 2 ? 0 : ((devant ? i : n - 1 - i) / (m - 1)) * 2 - 1, y = Math.sqrt(1 - .62 * u * u) * (devant ? 1 : -1);
        return this.viser(a, W * (devant ? .47 : .5) + u * W * (devant ? .37 : .41), milieu + y * demi, s * (1 + y * .08), 1, W * .76 / m);
      }
      const g = Math.PI / 2 + (i + .5) * 2 * Math.PI / n, y = Math.sin(g);
      this.viser(a, W / 2 + Math.cos(g) * rx, milieu + y * demi, s * (1 + y * .08), 1, tour / n);
    });
  }
  placerPodium(tous) {
    const { W, H, e } = this, rang = e.podium.map(id => this.acteurs.get(id)).filter(Boolean), reste = [...rang.slice(3), ...tous.filter(a => !rang.includes(a))], l = Math.min(W * .3, this.grand ? 250 : 130);
    const bas = H - (reste.length ? this.grand ? 168 : 112 : 16), dispo = bas - (this.grand ? H * .235 : 8), s = borner(Math.min(l / 74, dispo / 215), .55, 2.2), h = [.36, .23, .14].map(k => Math.max(this.grand ? 84 : 46, dispo * k));
    [[1, -1], [0, 0], [2, 1]].forEach(([i, cote]) => {
      const a = rang[i];
      if (!a) return;
      const x = W / 2 + cote * (l + 6), y = bas - h[i], t = this.grand ? 30 : 17;
      this.viser(a, x, y - 3, s * (i ? .86 : 1), 1, l, false);
      a.nom.textContent = a.points.textContent = "";
      const nom = a.j.id === e.moi ? "Toi" : a.j.nom, max = Math.floor(l / t / .58);
      this.marches.append(svg("path", { class: `c-${a.j.couleur}`, d: `M${x - l / 2} ${bas}V${y + 14}q0 -14 14 -14H${x + l / 2 - 14}q14 0 14 14V${bas}Z`, fill: "color-mix(in oklab, var(--vif) 26%, #1d1947)" }),
        svg("text", { class: "a-nom", x, y: y + t * 1.35, "font-size": t }, nom.length > max ? nom.slice(0, max - 1).trimEnd() + "…" : nom), svg("text", { class: "a-points", x, y: y + t * 2.5, "font-size": t * .92 }, String(a.j.points)));
    });
    this.file(reste, H - (this.grand ? 74 : 46), this.grand ? .85 : .5);
  }

  // De vrais boutons par-dessus les visages : larges à toucher, et utilisables au clavier.
  poserCibles(ids) {
    const cle = ids.join() + this.W + this.H;
    if (cle === this.cleCibles || !this.surLancer) return;
    this.cleCibles = cle;
    for (const [id, a] of this.acteurs) a.g.classList.toggle("cible", ids.includes(id));
    this.boutons.replaceChildren(...ids.map(id => this.acteurs.get(id)).filter(Boolean).map(a => {
      const l = Math.max(84, 76 * a.but.s), h = 106 * a.but.s + 48;
      return el("button", { type: "button", "aria-label": `Lancer à ${a.j.nom}`, style: `left:${a.but.x - l / 2}px;top:${a.but.y - 106 * a.but.s - 8}px;width:${l}px;height:${h}px`, onclick: () => this.surLancer(a.j.id) });
    }));
  }

  roles() {
    const { e } = this, c = this.chaleur();
    for (const [id, a] of this.acteurs) {
      const tient = id === e.porteur, rang = e.podium?.indexOf(id);
      a.p.poserBase(!a.j.la ? "dort" : e.phase === "vive" ? tient ? c < .28 ? "malin" : c < .55 ? "concentre" : "peur" : c < .6 ? "curieux" : "peur"
        : e.phase === "pret" ? tient ? "surpris" : "curieux"
          : e.phase === "boum" ? id === e.perdant ? this.coups >= this.seuil ? "rire" : "etourdi" : "rire"
            : e.phase === "podium" ? rang === 0 ? "etoiles" : rang < 3 ? "content" : "boude" : "content");
    }
  }

  // ---------------------------------------------------------- le doigt

  ecouterDoigt() {
    const { hote } = this, ici = ev => { const r = hote.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, t: performance.now() }; };
    let doigt = null, trace = [];
    hote.addEventListener("pointerdown", ev => {
      const p = ici(ev), b = this.balle;
      if (doigt !== null || this.e?.phase !== "vive" || this.e.porteur !== this.e.moi || b.mode !== "tenue" || Math.hypot(p.x - b.x, p.y - b.y) > Math.max(64, b.r * 1.7)) return;
      ev.preventDefault();
      doigt = ev.pointerId;
      try { hote.setPointerCapture(doigt); } catch { /* doigt déjà levé */ }
      trace = [p];
      Object.assign(b, { mode: "doigt", fx: p.x, fy: p.y });
    });
    hote.addEventListener("pointermove", ev => {
      if (ev.pointerId !== doigt) return;
      const p = ici(ev);
      trace.push(p);
      if (this.balle.mode === "doigt") Object.assign(this.balle, { fx: p.x, fy: p.y });
      const v = this.vise(trace);
      for (const [id, a] of this.acteurs) a.g.classList.toggle("vise", id === v);
    });
    const lacher = ev => {
      if (ev.pointerId !== doigt) return;
      doigt = null;
      for (const a of this.acteurs.values()) a.g.classList.remove("vise");
      if (this.balle.mode !== "doigt") return;
      this.balle.mode = "tenue";
      const cible = ev.type === "pointerup" ? this.vise(trace) : null, loin = Math.hypot(trace.at(-1).x - trace[0].x, trace.at(-1).y - trace[0].y);
      if (cible) this.surLancer(cible);
      else if (loin < 14 && ev.type === "pointerup") { this.pouls = 1.6; this.surToucher?.(); }
    };
    hote.addEventListener("pointerup", lacher);
    hote.addEventListener("pointercancel", lacher);
  }
  // À qui va ce geste : la personne sous le doigt, sinon celle qui est le plus dans l'axe.
  vise(trace) {
    const a = trace[0], z = trace.at(-1), cibles = (this.e.cibles || []).map(id => this.acteurs.get(id)).filter(Boolean);
    if (Math.hypot(z.x - a.x, z.y - a.y) < 14) return null;
    const dessus = cibles.find(q => Math.abs(z.x - q.x) < 44 * q.s && z.y < q.y + 30 && z.y > q.y - 120 * q.s);
    if (dessus) return dessus.j.id;
    const recent = trace.find(p => z.t - p.t < 110) || a, vif = Math.hypot(z.x - recent.x, z.y - recent.y) > 16 ? recent : a, g = Math.atan2(z.y - vif.y, z.x - vif.x);
    const ecart = q => { const d = Math.abs(Math.atan2(q.y - 60 * q.s - a.y, q.x - a.x) - g) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
    const [mieux] = [...cibles].sort((p, q) => ecart(p) - ecart(q));
    return mieux && ecart(mieux) < .75 ? mieux.j.id : null;
  }

  // ---------------------------------------------------------- une image

  main(a) { const r = a.j.id === this.e.moi && this.e.phase !== "salon" ? 38 : (this.grand ? 25 : 21) * a.s; return { x: a.x + a.p.r.dx.x, y: a.y - (a.p.haut + a.p.hauteur) * a.s - r * .86, r }; }

  image(t) {
    const dt = Math.min(.05, (t - this.avant) / 1000);
    this.avant = t;
    if (!this.e || !this.W) return;
    const { e, balle: b } = this, c = this.chaleur(), vite = 1 - Math.exp(-dt * 9);
    // le cœur de la balle bat de plus en plus vite
    if (e.phase === "vive" && t - this.battement > 960 - 770 * c) { this.battement = t; this.pouls = 1; if (this.grand || e.porteur === e.moi) son("tic"); this.roles(); }
    this.pouls = Math.max(0, this.pouls - dt * 4.2);
    this.hote.style.setProperty("--c", f(c));
    this.hote.style.setProperty("--b", f(this.pouls));
    if (this.secousse > 0) {
      this.secousse = Math.max(0, this.secousse - dt * 2.1);
      const k = this.secousse ** 2 * (this.grand ? 24 : 13);
      this.dessin.style.transform = k ? `translate(${f(hasard(-k, k))}px, ${f(hasard(-k, k))}px)` : "";
    }
    this.bouger(t, dt, b);
    for (const a of this.acteurs.values()) {
      const v = calme.matches ? 1 : vite;
      for (const q of ["x", "y", "s", "o"]) a[q] += (a.but[q] - a[q]) * v;
      a.g.setAttribute("transform", `translate(${f(a.x)} ${f(a.y)})`);
      a.g.style.opacity = f(a.o * (a.j.la ? 1 : .4));
      a.corps.setAttribute("transform", `scale(${f(a.s)})`);
      if (b.o > .1 && !(e.phase === "vive" && a.j.id === e.porteur && b.mode === "tenue")) { const dx = b.x - a.x, dy = b.y - (a.y - 60 * a.s), d = Math.hypot(dx, dy) || 1; a.p.regarderVers(dx / d * a.p.amplitude, dy / d * a.p.amplitude * .8); }
      else a.p.regarderVers(0, b.o > .1 ? -a.p.amplitude * .9 : 0);
      if (Math.random() < dt * .3) a.p.cligner();
      if (a.p.vivant) { for (let r = dt; r > 0; r -= .012) a.p.pas(Math.min(r, .012)); a.p.peindre(t); }
    }
    this.braise.g.setAttribute("opacity", f(b.o));
    if (b.o > .02) { this.braise.g.setAttribute("transform", `translate(${f(b.x)} ${f(b.y)}) rotate(${f(b.tourne || 0)}) scale(${f(b.r / 30)})`); this.braise.peindre(t, c, this.pouls); }
    if (e.phase === "boum" && this.coups < this.seuil && Math.random() < dt * 13) {
      const a = this.acteurs.get(e.perdant), k = 1 - this.coups / this.seuil;
      if (a) this.semer("fumee", a.x + hasard(-14, 14) * a.s, a.y - 100 * a.s, hasard(-16, 16), hasard(-70, -34) * a.s, hasard(.9, 1.7), hasard(5, 12) * a.s * (.4 + k * .6));
    }
    this.peindreGrains(dt);
  }

  bouger(t, dt, b) {
    const { e } = this;
    if (b.mode === "salon" && t > (b.prochain || 0)) { // en attendant la partie, elle saute de tête en tête
      const la = [...this.acteurs.values()].filter(a => a.j.la), vers = la.filter(a => a.j.id !== b.chez), a = (vers.length ? vers : la)[Math.floor(Math.random() * (vers.length || la.length))];
      if (!a) { // personne encore : elle s'occupe toute seule
        const saut = calme.matches ? .5 : Math.abs(Math.sin(t / 420));
        Object.assign(b, { x: this.W / 2, y: this.H * .72 - saut * this.H * .17, r: Math.min(76, this.H * .085), o: this.grand ? 1 : 0, chez: null });
        return;
      }
      if (!b.o) { const m = this.main(a); Object.assign(b, { x: m.x, y: -50, r: m.r }); }
      Object.assign(b, { chez: a.j.id, de: { x: b.x, y: b.y, r: b.r }, t0: t, duree: 820, o: 1, prochain: t + (calme.matches ? 4000 : 880), vole: true });
    }
    const a = this.acteurs.get(b.chez);
    if (b.mode === "absente" || !a) { b.o = 0; return; }
    const m = this.main(a);
    if (b.mode === "vol" || b.mode === "salon" && b.vole) {
      const p = borner((t - b.t0) / b.duree, 0, 1), loin = Math.hypot(m.x - b.de.x, m.y - b.de.y), haut = Math.min(this.H * .3, 46 + loin * .3), bosse = 4 * p * (1 - p);
      b.x = b.de.x + (m.x - b.de.x) * p;
      b.y = Math.max(b.r, b.de.y + (m.y - b.de.y) * p - haut * bosse);
      b.r = (b.de.r + (m.r - b.de.r) * p) * (1 + bosse * .16);
      b.tourne = (calme.matches ? 0 : 360) * p * Math.sign(m.x - b.de.x || 1);
      if (b.mode === "vol") for (let i = 0; i < 2; i++) this.semer("etincelle", b.x + hasard(-.5, .5) * b.r, b.y + hasard(-.5, .5) * b.r, hasard(-30, 30), hasard(-30, 30), hasard(.25, .6), b.r * hasard(.14, .34), OR[Math.floor(hasard(0, 4))]);
      if (p < 1) return;
      b.tourne = 0;
      a.p.tasser(b.mode === "vol" ? 3 : 1.6);
      if (b.mode === "salon") { b.vole = false; return; }
      b.mode = "tenue";
      this.pouls = 1;
      son("rebond");
      if (e.phase === "vive") a.p.prendre("surpris", 420);
    } else if (b.mode === "doigt") {
      const k = 1 - Math.exp(-dt * 34);
      b.x += (b.fx - b.x) * k;
      b.y += (b.fy - b.y) * k;
    } else {
      const k = 1 - Math.exp(-dt * 20);
      b.x += (m.x - b.x) * k;
      b.y += (m.y + (calme.matches ? 0 : Math.sin(t / 260) * 2.4) - b.y) * k;
      b.r += (m.r - b.r) * k;
      if (e.phase === "vive" && Math.random() < dt * (3 + this.chaleur() * 40)) this.semer("etincelle", b.x + hasard(-.7, .7) * b.r, b.y - b.r * .5, hasard(-26, 26), hasard(-150, -50), hasard(.35, .8), hasard(1.5, 4) * (this.grand ? 1.7 : 1), OR[Math.floor(hasard(1, 4))]);
    }
  }

  peindreGrains(dt) {
    const c = this.crayon, { grains, d } = this;
    if (!grains.length && !this.sale) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.toile.width, this.toile.height);
    c.setTransform(d, 0, 0, d, 0, this.bord[0] * d);
    this.sale = grains.length > 0;
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grains[i];
      if ((g.vie -= dt) <= 0) { grains[i] = grains.at(-1); grains.pop(); continue; }
      const q = g.vie / g.max;
      g.vy += { eclat: 760, goutte: 900, confetti: 420 }[g.genre] * dt || 0;
      if (g.genre === "confetti") { g.vx *= 1 - dt * 1.4; g.vy = Math.min(g.vy, 170); }
      if (g.genre === "fumee") g.vx *= 1 - dt;
      g.x += g.vx * dt; g.y += g.vy * dt; g.a += g.va * dt;
      c.globalAlpha = Math.min(1, q * (g.genre === "fumee" ? 1 : 2));
      if (g.genre === "onde") { c.globalAlpha = q * .8; c.strokeStyle = "#ffe2a0"; c.lineWidth = 2 + q * 14; c.beginPath(); c.arc(g.x, g.y, g.t * (1 - q * q), 0, 7); c.stroke(); }
      else if (g.genre === "fumee") { const r = g.t * (2.3 - q * 1.1); c.drawImage(fumee(), g.x - r, g.y - r, 2 * r, 2 * r); }
      else if (g.genre === "goutte") { c.fillStyle = "#8fdcff"; c.save(); c.translate(g.x, g.y); c.rotate(Math.atan2(g.vy, g.vx)); c.beginPath(); c.ellipse(0, 0, g.t * 1.5, g.t * .8, 0, 0, 7); c.fill(); c.restore(); }
      else if (g.genre === "etincelle") { c.fillStyle = g.couleur; c.beginPath(); c.arc(g.x, g.y, g.t * q, 0, 7); c.fill(); }
      else { c.fillStyle = g.couleur; c.save(); c.translate(g.x, g.y); c.rotate(g.a); if (g.genre === "confetti") c.fillRect(-g.t / 2, -g.t * .8 * Math.abs(Math.cos(g.a * 1.7)), g.t, g.t * 1.6 * Math.abs(Math.cos(g.a * 1.7))); else { c.beginPath(); c.moveTo(-g.t, g.t * .6); c.lineTo(g.t, 0); c.lineTo(-g.t * .5, -g.t * .8); c.fill(); } c.restore(); }
    }
    c.globalAlpha = 1;
  }
}
