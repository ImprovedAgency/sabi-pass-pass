// La balle. Elle n'a pas de trajectoire dessinée d'avance : elle a une vitesse, un effet, un poids, et les lois de physique.js.
// Elle ne bouge jamais toute seule. Quelqu'un l'a lancée, tapée, portée, ou cognée, et ça se voit.

import { svg } from "./commun.js";
import { Personnage, calme, borner, mettre } from "./personnage.js";
import { son } from "./sons.js";
import { BALLES, PAS, avancer, toucheCorps } from "./physique.js";

export const RAYON = 11;
const { abs, hypot, PI, min, max, exp } = Math;
const mel = (a, b, k) => a + (b - a) * k;
const doux = k => k * k * (3 - 2 * k);

// La couleur monte avec la série : la sienne, orange, en feu, plasma, puis arc-en-ciel.
const CHALEURS = [
  { de: 0 },
  { de: 4, tons: ["#fff0c2", "#ffab3a", "#dd5207"], trace: "#ff9a2e" },
  { de: 8, tons: ["#fff3b0", "#ff7a2e", "#c81e10"], trace: "#ff6426", flamme: ["#ffd23e", "#ff7a2e", "#ff3d1f"] },
  { de: 13, tons: ["#ffffff", "#7ad7ff", "#2b55ff"], trace: "#5cc4ff", flamme: ["#d6f4ff", "#62c8ff", "#5a6bff"] },
  { de: 19, tons: ["#ffffff", "#ff8ad8", "#7a4bff"], trace: "#ff7fd8", flamme: ["#ffd047", "#ff6fae", "#6bcaff", "#69e2b2"], arc: true },
];
const chemin = (d, plus = {}) => svg("path", { d, ...plus });
const penta = (x, y, r, a) => "M" + Array.from({ length: 5 }, (_, i) => { const t = a + i * 2 * PI / 5; return (x + Math.cos(t) * r).toFixed(1) + " " + (y + Math.sin(t) * r).toFixed(1); }).join("L") + "Z";
// Quatre balles, quatre dessins. Leur façon de rebondir est dans physique.js.
export const PEAUX = {
  basket: { nom: "Basket", tons: ["#fff6cf", "#ffd047", "#e08a00"], trace: "#ffc93c", dessin: () => [chemin("M0 -10.6V10.6M-10.6 0H10.6M-7.8 -7.2Q-2.4 0 -7.8 7.2M7.8 -7.2Q2.4 0 7.8 7.2")] },
  foot: { nom: "Foot", tons: ["#ffffff", "#f1effa", "#a7a2c9"], trace: "#dcd8ff", dessin: () => [chemin(penta(0, 0, 3.9, -PI / 2), { fill: "#2c2768" }), ...Array.from({ length: 5 }, (_, i) => { const t = -PI / 2 + i * 2 * PI / 5; return chemin(`M${Math.cos(t) * 3.9} ${Math.sin(t) * 3.9}L${Math.cos(t) * 7.4} ${Math.sin(t) * 7.4}` + penta(Math.cos(t) * 9.6, Math.sin(t) * 9.6, 2.9, t + PI), { fill: "#2c2768" }); })] },
  plage: { nom: "Ballon de plage", tons: ["#ffffff", "#ffffff", "#cfd6ee"], trace: "#9fd8ff", dessin: () => [...["#ff5d7d", "#35a7ff", "#ffc93c"].map((c, i) => chemin("M0 0C3 -3.500 4.500 -7.200 3.200 -10.400A11 11 0 0 1 10.400 -3.200C7.200 -4.500 3.500 -3 0 0Z", { fill: c, stroke: "none", transform: `rotate(${i * 120})` })), svg("circle", { r: 1.900, fill: "#fff", stroke: "none" })] },
  super: { nom: "Super balle", tons: ["#eafff2", "#4fe39a", "#0a8a63"], trace: "#7dffc0", dessin: () => [chemin("M-9.500 -5C-4 -8 -1 -2 3 -4S9 -7 10 -3M-10.500 1C-5 -2 -2 4 3 1.500S9 0 10.500 2.500M-7.500 7.500C-3 5 0 9.500 4 7.500", { stroke: "#fff", "stroke-opacity": .75, "stroke-width": 1.700, "stroke-linecap": "round" })] },
};

export class Balle {
  constructor(scene, id) {
    Object.assign(this, { scene, id, mode: "pose", x: 0, y: 0, vx: 0, vy: 0, w: 0, r: RAYON, reste: 0, rot: 0, ecrase: 0, vEcrase: 0, normale: -90, etire: 0, angle: 0, sillage: [], chaleur: -1, genre: "basket", matiere: BALLES.basket, main: null, porteur: null, pesanteur: 0, etat: { r: RAYON } });
    const g = (o, ...x) => svg("g", o, ...x), oeil = s => g({ transform: `translate(${s * 3.7} -.8)` }, g({ class: "b-oeil" }, svg("ellipse", { rx: 2.7, ry: 3.4, fill: "#fff" }), svg("circle", { class: "b-pupille", r: 1.5, fill: "#2b1c00" })));
    this.aura = svg("circle", { r: RAYON * 2.5, fill: `url(#aura${id})`, opacity: 0 });
    this.coutures = g({ class: "b-coutures" });
    this.yeux = g({ class: "b-yeux" }, oeil(-1), oeil(1));
    this.corps = g({}, svg("circle", { r: RAYON, fill: `url(#${id})` }), this.coutures, svg("circle", { r: RAYON, fill: `url(#rond${id})` }), svg("ellipse", { cx: -3.8, cy: -4.9, rx: 3.1, ry: 2, fill: "#fff", opacity: .8, transform: "rotate(-36 -3.8 -4.9)" }), this.yeux);
    this.prise = svg("circle", { r: 24, fill: "transparent" });
    this.g = g({ class: "balle" }, this.aura, this.corps, this.prise);
    this.trace = g({ class: "b-trace" }, svg("path", { opacity: .34 }), svg("path", { opacity: .5 }));
    this.ombre = svg("ellipse", { rx: 10, ry: 2.6, fill: "#000", opacity: .38 });
    this.dit = (...x) => this.toucher(...x);
    this.habiller("basket");
  }
  static defs(id) {
    const arret = (o, c, a = 1) => svg("stop", { offset: o, style: `stop-color:${c};stop-opacity:${a}` });
    return [svg("radialGradient", { id, cx: .36, cy: .3, r: .78 }, arret(0, "var(--b1)"), arret(.38, "var(--b2)"), arret(1, "var(--b3)")),
      svg("radialGradient", { id: "rond" + id, cx: .36, cy: .3, r: .78 }, arret(.45, "#1a0f3a", 0), arret(1, "#1a0f3a", .34)), // l'ombre reste en bas quand elle tourne
      svg("radialGradient", { id: "aura" + id }, arret(.25, "var(--b4)", .55), arret(1, "var(--b4)", 0))];
  }
  get sol() { return this.scene.y - RAYON + 1; }
  get large() { return this.scene.hote.clientWidth; }
  get bouge() { return this.mode !== "pose" || abs(this.ecrase) > .004 || abs(this.vEcrase) > .03 || this.sillage.length > 0; }
  get auSol() { return this.y > this.sol - 3; }
  get vitesse() { return hypot(this.vx, this.vy); }
  monde(corps = false) { return { sol: this.sol, gauche: RAYON, droite: this.large - RAYON, corps: corps ? this.scene.corps() : [] }; }

  habiller(genre) {
    if (!PEAUX[genre]) genre = "basket";
    this.genre = genre;
    this.matiere = BALLES[genre];
    this.coutures.replaceChildren(...PEAUX[genre].dessin());
    this.chaleur = -1;
    this.chauffer(0);
  }
  chauffer(serie) {
    const n = CHALEURS.findLastIndex(c => serie >= c.de);
    if (n === this.chaleur) return;
    this.chaleur = n;
    const c = n ? CHALEURS[n] : PEAUX[this.genre], s = this.scene.dessin?.style;
    this.scene.dessin?.classList.toggle("arc", !!c.arc);
    c.tons.forEach((t, i) => s?.setProperty("--b" + (i + 1), t));
    s?.setProperty("--b4", c.trace);
    this.aura.setAttribute("opacity", n ? .45 + n * .13 : 0);
  }
  regard(oui, x = 0, y = 0) {
    this.g.classList.toggle("eveillee", !!oui);
    this.yeux.style.setProperty("--px", x * 1.1 + "px");
    this.yeux.style.setProperty("--py", y * 1.3 + "px");
  }
  cligner() { this.g.classList.add("cligne"); setTimeout(() => this.g.classList.remove("cligne"), 110); }

  // ---------------------------------------------------------- ce qui lui arrive

  poser(x = this.x, y = this.sol) {
    Object.assign(this, { mode: "pose", x, y, vx: 0, vy: 0, w: 0, reste: 0, etire: 0, vol: null, porteur: null, main: null });
    this.sillage = [];
    this.peindre();
  }
  // Laissée à elle-même, avec l'élan qu'elle a.
  lacher(vx = 0, vy = 0, w = this.w) {
    if (calme.matches) return this.poser(this.scene.placeBalle(this.scene.balle.chez)[0]);
    Object.assign(this, { mode: "libre", vx, vy, w, reste: 0, fait: 0, vol: null, porteur: null, main: null });
    this.scene.tourner();
  }
  // Dans la main de quelqu'un. ou : [x, y] dans le repère du porteur, y vers le haut.
  porter(a, ou) { Object.assign(this, { mode: "tenue", vol: null, main: null, porteur: { a, x: ou[0], y: ou[1] } }); this.scene.tourner(); }
  // Au bout du doigt, ou de la souris : elle suit avec un peu de retard, comme un vrai poids.
  tenir(x, y) { this.main = { x, y }; if (this.mode !== "main") Object.assign(this, { mode: "main", vol: null, porteur: null }); this.scene.tourner(); }

  // Une passe : des étapes qui s'enchaînent. { porte, de, a, duree } : la main l'emmène. { vx, vy, w, duree } : elle vole.
  // avis : [[secondes avant l'arrivée, faire], …]
  passer(etapes, { fini, avis = [], ...plus }) {
    this.regard(false);
    for (const e of etapes) e.pas = max(1, Math.round(e.duree / PAS));
    const total = etapes.reduce((s, e) => s + e.pas * PAS, 0);
    Object.assign(this, { mode: "vol", porteur: null, main: null, reste: 0, vol: { ...plus, etapes, i: -1, n: 0, ecoule: 0, total, fini, avis: avis.map(([q, f]) => [max(0, total - q), f]).sort((a, b) => a[0] - b[0]) } });
    this.suite();
    this.scene.tourner();
    return total;
  }
  suite() {
    const v = this.vol, e = v.etapes[++v.i];
    v.n = 0;
    if (!e) { this.vol = null; this.mode = "libre"; v.fini?.(v); return; }
    e.debut?.();
    if (e.porte) { e.de = { x: this.x, y: this.y }; return; }
    Object.assign(this, { vx: e.vx, vy: e.vy, w: e.w });
    this.vEcrase += 3.2; // elle s'aplatit un peu sous le coup
    this.normale = Math.atan2(-e.vy, -e.vx) * 180 / PI;
  }

  // Un choc, d'où qu'il vienne : elle s'écrase dans le bon sens, et ça fait du bruit selon la force.
  toucher(quoi, force, nx, ny, c) {
    const s = this.scene;
    this.normale = Math.atan2(ny, nx) * 180 / PI;
    this.vEcrase += min(9, force * .0125) * (this.genre === "plage" ? 1.25 : this.genre === "super" ? .7 : 1);
    if (quoi === "sol") {
      if (force > 150) s.anneauAuSol(this.x, min(1, force / 800));
      if (force > 70) son(force > 620 ? "choc" : "rebond", min(1, force / 520));
      s.terrain.auSol(force);
    } else if (quoi === "mur") {
      if (force > 90) { s.etincelles(this.x + (nx < 0 ? RAYON : -RAYON), this.y, force > 400 ? 9 : 4); son("rebond", min(1, force / 520)); }
    } else s.terrain.heurt(c.acteur, force, nx, ny);
  }

  // ---------------------------------------------------------- le temps qui passe

  pas(dt, t) {
    const sim = this.mode === "vol" || this.mode === "libre";
    if (sim) {
      this.reste += dt;
      while (this.reste >= PAS && (this.mode === "vol" || this.mode === "libre")) { this.reste -= PAS; this.unPas(); }
      if (this.mode !== "vol" && this.mode !== "libre") this.reste = 0;
    } else if (this.mode === "main") this.suivre(dt, this.main.x, this.main.y, 1500, 66);
    else if (this.mode === "tenue") {
      const { a, x, y } = this.porteur, p = a.perso, e = this.scene.echelle;
      this.suivre(dt, a.px + x * e, this.scene.y - (y + p.hauteur + abs(Math.sin(p.route.pas)) * (p.enRoute ? p.allure.leve : 0)) * e, 2600, 88);
    }
    const v = this.vitesse;
    if (this.mode !== "pose") {
      this.rot += this.w * dt * 180 / PI;
      if (v > 5) this.angle = Math.atan2(this.vy, this.vx) * 180 / PI;
      this.etire = mel(this.etire, min(.24, max(0, v - 420) / 3600), min(1, dt * 22));
    } else this.etire = 0;
    this.vEcrase += (-this.ecrase * 760 - this.vEcrase * 21) * dt;
    this.ecrase = borner(this.ecrase + this.vEcrase * dt, -.2, .4);
    this.suivreTrace(t);
  }
  suivre(dt, x, y, k, c) {
    this.vx += ((x - this.x) * k - this.vx * c) * dt;
    this.vy += ((y - this.y) * k - this.vy * c) * dt;
    this.x = borner(this.x + this.vx * dt, RAYON, this.large - RAYON);
    this.y = min(this.sol, this.y + this.vy * dt);
    this.w += ((this.fait || this.vx * .012) - this.w) * min(1, dt * 5); // fait : quelqu'un la fait tourner sur son doigt
  }
  unPas() {
    const v = this.vol;
    if (v) {
      const e = v.etapes[v.i];
      v.n++;
      v.ecoule += PAS;
      if (e.porte) {
        const k = min(1, v.n / e.pas), q = doux(k), x = mel(e.de.x, e.a.x, q), y = mel(e.de.y, e.a.y, q) - (e.arc || 0) * 4 * k * (1 - k);
        this.vx = (x - this.x) / PAS; this.vy = (y - this.y) / PAS;
        Object.assign(this, { x, y });
      } else this.simuler(false);
      while (v.avis.length && v.avis[0][0] <= v.ecoule) v.avis.shift()[1]();
      if (this.vol === v && v.n >= e.pas) this.suite();
      return;
    }
    this.simuler(!this.scene.solo);
    if (this.mode !== "libre") return;
    if (this.guet?.(this)) this.guet = null; // quelqu'un attend le bon moment pour la toucher
    if (this.mode !== "libre") return;
    if (this.vx === 0 && this.vy === 0 && this.y >= this.sol - .01) { this.mode = "pose"; this.w = 0; this.scene.terrain.arretee(); }
  }
  simuler(corps) {
    const { etat } = this;
    Object.assign(etat, { x: this.x, y: this.y, vx: this.vx, vy: this.vy, w: this.w, matiere: this.matiere, g: this.pesanteur });
    avancer(etat, this.monde(corps), PAS, this.dit);
    Object.assign(this, { x: etat.x, y: etat.y, vx: etat.vx, vy: etat.vy, w: etat.w });
    const { apres } = this; // quelqu'un l'a frappée pendant ce choc
    this.apres = null;
    apres?.();
  }
  get etatPhysique() { return { x: this.x, y: this.y, vx: this.vx, vy: this.vy, w: this.w, r: RAYON, matiere: this.matiere }; }
  // Le corps qu'elle touche pendant qu'on la tient, s'il y en a un.
  contre() { return this.scene.corps().map(c => [c, toucheCorps(this, c)]).find(([, t]) => t); }

  suivreTrace(t) {
    const v = this.vitesse, s = this.sillage;
    if ((this.mode === "vol" || this.mode === "libre" || this.mode === "main") && v > 300) {
      s.unshift({ x: this.x, y: this.y, t, g: min(1, (v - 260) / 260) });
      const f = CHALEURS[this.chaleur].flamme;
      if (f && t - (this.derniereFlamme || 0) > 26) { this.derniereFlamme = t; this.scene.flamme(this.x, this.y, f[Math.floor(Math.random() * f.length)]); }
    }
    const duree = 110 + this.chaleur * 50;
    while (s.length && (t - s.at(-1).t > duree || s.length > 26)) s.pop();
  }
  peindre() {
    const f = x => x.toFixed(2), e = this.ecrase, sim = this.mode === "vol" || this.mode === "libre", q = sim ? this.reste : 0;
    const n = this.normale * PI / 180, x = this.x + this.vx * q - Math.cos(n) * max(0, e) * RAYON * .8, y = min(this.sol + 2, this.y + this.vy * q - Math.sin(n) * max(0, e) * RAYON * .8), haut = max(0, this.sol - y);
    mettre(this.g, "transform", `translate(${f(x)} ${f(y)})`);
    mettre(this.corps, "transform", `rotate(${f(this.normale)}) scale(${f(1 - e)} ${f(1 + e * .75)}) rotate(${f(this.angle - this.normale)}) scale(${f(1 + this.etire)} ${f(1 - this.etire * .55)}) rotate(${f(-this.angle)})`);
    mettre(this.coutures, "transform", `rotate(${f(this.rot % 360)})`);
    mettre(this.ombre, "transform", `translate(${f(x + Personnage.lumiere.dx * (4 + haut * .4))} ${f(this.scene.y + 1.5)}) scale(${f(max(.3, 1 - haut / 210) * (1 + max(0, e) * .4))})`);
    mettre(this.ombre, "opacity", f(max(.08, .4 - haut / 420)));
    const s = this.sillage, bord = r => { // un ruban qui s'affine
      if (s.length < 3) return "";
      const g = [], d = [];
      s.forEach((p, i) => {
        const q = s[min(s.length - 1, i + 1)], m = s[max(0, i - 1)], dx = m.x - q.x, dy = m.y - q.y, n = hypot(dx, dy) || 1, l = RAYON * r * p.g * (1 - i / (s.length - 1));
        g.push(`${f(p.x - dy / n * l)} ${f(p.y + dx / n * l)}`);
        d.push(`${f(p.x + dy / n * l)} ${f(p.y - dx / n * l)}`);
      });
      return "M" + g.join("L") + "L" + d.reverse().join("L") + "Z";
    };
    this.trace.children[0].setAttribute("d", bord(.9));
    this.trace.children[1].setAttribute("d", bord(.42));
  }
}
