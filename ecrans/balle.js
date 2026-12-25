// La balle. Elle roule, rebondit, s'écrase, s'enflamme avec la série, et elle a son petit caractère.
// En vol, chaque passe a sa figure. Le numéro du coup vient du PC : les deux écrans jouent la même.

import { svg } from "./commun.js";
import { calme, hasard, borner } from "./personnage.js";
import { son } from "./sons.js";

export const RAYON = 11;
const PESANTEUR = 1250;
const { sin, cos, abs, hypot, PI, min, max, sign, exp } = Math;
const mel = (a, b, k) => a + (b - a) * k;
const doux = k => k * k * (3 - 2 * k);
// La couleur monte avec la série : dorée, orange, en feu, plasma, puis arc-en-ciel.
const CHALEURS = [
  { de: 0, tons: ["#fff6cf", "#ffd047", "#e08a00"], trace: "#ffc93c" },
  { de: 4, tons: ["#fff0c2", "#ffab3a", "#dd5207"], trace: "#ff9a2e" },
  { de: 8, tons: ["#fff3b0", "#ff7a2e", "#c81e10"], trace: "#ff6426", flamme: ["#ffd23e", "#ff7a2e", "#ff3d1f"] },
  { de: 13, tons: ["#ffffff", "#7ad7ff", "#2b55ff"], trace: "#5cc4ff", flamme: ["#d6f4ff", "#62c8ff", "#5a6bff"] },
  { de: 19, tons: ["#ffffff", "#ff8ad8", "#7a4bff"], trace: "#ff7fd8", flamme: ["#ffd047", "#ff6fae", "#6bcaff", "#69e2b2"], arc: true },
];

// ------------------------------------------------------------------ les figures
// a, b : départ et arrivée. o : { sol, ciel, large, tete, sens }. Chaque figure rend [x, y, grossissement] pour k de 0 à 1.

const cloche = (a, b, haut, k) => [mel(a.x, b.x, k), mel(a.y, b.y, k) - ((a.y + b.y) / 2 - haut) * 4 * k * (1 - k)];
// Un bout de trajet entre deux hauteurs, en passant par un sommet : ce que fait une balle entre deux rebonds.
const saut = (x1, y1, x2, y2, haut, k) => {
  const u = Math.sqrt(max(1, y1 - haut)), v = Math.sqrt(max(1, y2 - haut)), s = u / (u + v), z = (k - s) / (k < s ? s : 1 - s);
  return [mel(x1, x2, k), haut + (k < s ? y1 - haut : y2 - haut) * z * z];
};

const FIGURES = {
  cloche: { duree: .74, pos: (a, b, o, k) => cloche(a, b, o.ciel, k + .06 * sin(k * 2 * PI)) },
  tendue: { duree: .44, nom: "Missile !", pos: (a, b, o, k) => cloche(a, b, min(a.y, b.y) - 26, k) },
  rebond: { duree: .92, nom: "Rebond !", chocs: [.44, .78], pos: (a, b, o, k) => {
    const x1 = mel(a.x, b.x, .46), x2 = mel(a.x, b.x, .82);
    return k < .44 ? saut(a.x, a.y, x1, o.sol, o.ciel + 14, k / .44) : k < .78 ? saut(x1, o.sol, x2, o.sol, mel(o.ciel, o.sol, .3), (k - .44) / .34) : saut(x2, o.sol, b.x, b.y, b.y - 9, (k - .78) / .22);
  } },
  looping: { duree: 1.05, nom: "Looping !", pos: (a, b, o, k) => {
    const r = min(46, (o.sol - o.ciel) / 2.5), au = q => cloche(a, b, o.ciel, q);
    if (k < .3) return au(k / .3 * .5);
    if (k > .7) return au(.5 + (k - .7) / .3 * .5);
    const t = -PI / 2 + (k - .3) / .4 * 2 * PI, [x, y] = au(.5);
    return [x + o.sens * cos(t) * r, y + r + sin(t) * r];
  } },
  vrille: { duree: .86, nom: "Vrille !", pos: (a, b, o, k) => {
    const [x, y] = cloche(a, b, mel(o.ciel, min(a.y, b.y), .55), k), t = k * 6 * PI, f = sin(k * PI);
    return [x + cos(t) * 9 * f, y + sin(t) * 25 * f, 1 + .34 * cos(t) * f];
  } },
  smash: { duree: 1.2, nom: "Smash !", brutal: true, pos: (a, b, o, k) => {
    if (k < .28) { const q = k / .28; return [mel(a.x, mel(a.x, b.x, .5), q), mel(a.y, -60, 1 - (1 - q) * (1 - q)), 1 - .3 * q]; }
    if (k < .66) return [b.x - o.sens * 70, -60, 1];
    const q = ((k - .66) / .34) ** 2;
    return [mel(b.x - o.sens * 96, b.x, q), mel(-60, o.sol, q), mel(1.9, 1.15, q)];
  } },
  boomerang: { duree: 1.05, nom: "Boomerang !", chocs: [], mur: .6, pos: (a, b, o, k) => {
    const xm = o.sens > 0 ? o.large - RAYON : RAYON, ym = mel(o.ciel, o.sol, .22);
    return k < .6 ? cloche(a, { x: xm, y: ym }, o.ciel - 6, k / .6) : saut(xm, ym, b.x, b.y, ym - 14, (k - .6) / .4);
  } },
  ralenti: { duree: 1.35, nom: "Au ralenti…", lent: [.24, .72], pos: (a, b, o, k) => {
    const q = k < .24 ? mel(0, .4, doux(k / .24) * .35 + k / .24 * .65) : k < .72 ? mel(.4, .6, (k - .24) / .48) : mel(.6, 1, ((k - .72) / .28) ** 1.4), f = sin(borner((k - .2) / .56, 0, 1) * PI);
    const [x, y] = cloche(a, b, o.ciel + 10, q);
    return [x, y + 12 * f, 1 + 1.1 * f];
  } },
  portail: { duree: 1, nom: "Téléporté !", trou: [.34, .52], pos: (a, b, o, k) => {
    const p = portes(a, b, o);
    return k < .34 ? cloche(a, p[0], p[0].y - 20, k / .34) : k < .52 ? [p[k < .43 ? 0 : 1].x, p[k < .43 ? 0 : 1].y, 0] : saut(p[1].x, p[1].y, b.x, b.y, p[1].y - 6, (k - .52) / .48);
  } },
  clones: { duree: .95, nom: "Laquelle ?", doubles: 3, pos: (a, b, o, k) => cloche(a, b, mel(o.ciel, min(a.y, b.y), .4), k + .05 * sin(k * 2 * PI)) },
  tete: { duree: 1.1, nom: "De la tête !", pos: (a, b, o, k) => k < .5 ? saut(a.x, a.y, o.tete.x, o.tete.y, o.ciel, k / .5) : saut(o.tete.x, o.tete.y, b.x, b.y, o.ciel, (k - .5) / .5) },
};
const portes = (a, b, o) => [{ x: mel(a.x, b.x, .3), y: mel(o.ciel, o.sol, .42) }, { x: mel(a.x, b.x, .74), y: mel(o.ciel, o.sol, .1) }];
const FACILES = ["cloche", "rebond", "tendue", "vrille"], TOUTES = ["looping", "rebond", "boomerang", "vrille", "portail", "tendue", "clones", "ralenti", "smash"];

// La figure d'une passe : simple au début, folle ensuite, et un smash tous les cinq échanges.
export function figure({ serie = 1, coup = 0 }, tete) {
  if (serie <= 1) return "cloche";
  if (serie % 5 === 0) return "smash";
  if (tete && coup % 3 === 0) return "tete";
  const choix = serie < 4 ? FACILES : TOUTES;
  return choix[coup % choix.length];
}

// ------------------------------------------------------------------ la balle

export class Balle {
  constructor(scene, id) {
    Object.assign(this, { scene, id, mode: "pose", x: 0, y: 0, vx: 0, vy: 0, rot: 0, ecrase: 0, vEcrase: 0, etire: 0, angle: 0, gros: 1, sillage: [], chaleur: -1, pesanteur: PESANTEUR });
    this.prochaine = performance.now() + hasard(5000, 9000);
    const g = (o, ...x) => svg("g", o, ...x), oeil = s => g({ transform: `translate(${s * 3.7} -.8)` }, g({ class: "b-oeil" }, svg("ellipse", { rx: 2.7, ry: 3.4, fill: "#fff" }), svg("circle", { class: "b-pupille", r: 1.5, fill: "#2b1c00" })));
    this.aura = svg("circle", { r: RAYON * 2.5, fill: `url(#aura${id})`, opacity: 0 });
    this.coutures = g({ class: "b-coutures" }, svg("path", { d: "M0 -10.6V10.6M-10.6 0H10.6M-7.8 -7.2Q-2.4 0 -7.8 7.2M7.8 -7.2Q2.4 0 7.8 7.2" }));
    this.yeux = g({ class: "b-yeux" }, oeil(-1), oeil(1));
    this.corps = g({}, svg("circle", { r: RAYON, fill: `url(#${id})` }), this.coutures, svg("ellipse", { cx: -3.8, cy: -4.9, rx: 3.1, ry: 2, fill: "#fff", opacity: .8, transform: "rotate(-36 -3.8 -4.9)" }), this.yeux);
    this.prise = svg("circle", { r: 24, fill: "transparent" });
    this.g = g({ class: "balle" }, this.aura, this.corps, this.prise);
    this.trace = g({ class: "b-trace" }, svg("path", { opacity: .34 }), svg("path", { opacity: .5 }));
    this.ombre = svg("ellipse", { rx: 10, ry: 2.6, fill: "#000", opacity: .38 });
    this.chauffer(0);
  }
  static defs(id) {
    const arret = (o, c, a = 1) => svg("stop", { offset: o, style: `stop-color:${c};stop-opacity:${a}` });
    return [svg("radialGradient", { id, cx: .36, cy: .3, r: .78 }, arret(0, "var(--b1)"), arret(.38, "var(--b2)"), arret(1, "var(--b3)")),
      svg("radialGradient", { id: "aura" + id }, arret(.25, "var(--b4)", .55), arret(1, "var(--b4)", 0))];
  }
  get sol() { return this.scene.y - RAYON + 1; }
  get large() { return this.scene.hote.clientWidth; }
  get maison() { return this.scene.placeBalle(this.scene.balle.chez)[0]; }
  get bouge() { return this.mode !== "pose" || abs(this.ecrase) > .004 || abs(this.vEcrase) > .03 || this.sillage.length > 0; }

  chauffer(serie) {
    const n = CHALEURS.findLastIndex(c => serie >= c.de);
    if (n === this.chaleur) return;
    this.chaleur = n;
    const c = CHALEURS[n], s = this.scene.dessin?.style;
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

  // ---------------------------------------------------------- où elle est

  poser(x = this.maison, y = this.sol) {
    Object.assign(this, { mode: "pose", x, y, vx: 0, vy: 0, etire: 0, gros: 1, pesanteur: PESANTEUR, vol: null });
    this.sillage = [];
    this.peindre();
  }
  // Laissée à elle-même : elle tombe, rebondit, puis rentre chez elle.
  lacher(vx = 0, vy = 0) {
    if (calme.matches) return this.poser();
    Object.assign(this, { mode: "libre", vx, vy, tranquille: 0, tetes: 0, etire: 0, gros: 1, vol: null, rentre: false });
    this.scene.tourner();
  }
  sauter(v = 230) { if (this.mode === "pose") this.lacher(0, -v); }

  lancer(nom, a, b, facteur, fini) {
    const s = this.scene, f = FIGURES[nom], o = { sol: this.sol, ciel: s.ciel, large: this.large, sens: sign(b.x - a.x) || 1, tete: s.teteLibre };
    if (nom === "tete" && !o.tete) nom = "cloche";
    this.regard(false);
    this.pourRire = false; // une histoire entre eux : elle peut s'interrompre
    this.vol = { nom, f, a, b, o, debut: performance.now(), duree: f.duree * 1000 * facteur, fini, avant: -1 };
    this.mode = "vol";
    if (f.doubles) this.doubles = Array.from({ length: f.doubles }, () => { const c = this.corps.cloneNode(true); s.ciels.append(c); return c; });
    if (f.trou) s.ouvrirPortails(portes(a, b, o), this.vol.duree, f.trou);
    if (f.lent) setTimeout(() => this.vol?.nom === "ralenti" && s.ralentir(true, this.vol.duree * (f.lent[1] - f.lent[0])), this.vol.duree * f.lent[0]);
    if (f.brutal) s.viserCible(b.x, this.vol.duree);
    if (f.nom) s.crier(f.nom, mel(a.x, b.x, .5));
    if (nom !== "cloche") son(f.brutal ? "fusee" : "file");
    s.tourner();
  }

  impact(force, x = this.x) { // elle s'écrase au sol, et la poussière vole
    this.vEcrase += min(9, force * .011);
    if (force > 160) this.scene.anneauAuSol(x, min(1, force / 700));
    son(force > 420 ? "choc" : "rebond");
  }

  // ---------------------------------------------------------- le temps qui passe

  pas(dt, t) {
    const x0 = this.x, y0 = this.y;
    if (this.mode === "vol") this.voler(t);
    else if (this.mode === "libre") this.tomber(dt);
    if (this.mode !== "pose") {
      const vx = (this.x - x0) / dt, vy = (this.y - y0) / dt, v = hypot(vx, vy);
      this.rot += (this.mode === "vol" ? sign(vx || 1) * (260 + v * .5) : vx / RAYON * 57.3) * dt;
      if (v > 5 && v < 6000) this.angle = Math.atan2(vy, vx) * 180 / PI;
      this.etire = mel(this.etire, v < 6000 ? min(.42, max(0, v - 260) / 2400) : 0, min(1, dt * 22));
    } else this.etire = 0;
    this.vEcrase += (-this.ecrase * 620 - this.vEcrase * 17) * dt;
    this.ecrase = borner(this.ecrase + this.vEcrase * dt, -.28, .42);
    this.suivreTrace(t);
  }
  voler(t) {
    const v = this.vol, k = borner((t - v.debut) / v.duree, 0, 1), [x, y, g = 1] = v.f.pos(v.a, v.b, v.o, k), passe = q => v.avant < q && k >= q;
    if (v.f.trou && passe(v.f.trou[0]) || v.f.trou && passe(v.f.trou[1]) || v.f.brutal && passe(.66)) this.sillage = [];
    Object.assign(this, { x, y, gros: g });
    for (const c of v.f.chocs || []) if (passe(c)) this.impact(520, x);
    if (v.f.mur && passe(v.f.mur)) { this.scene.etincelles(x, y, 9); son("choc"); this.vEcrase -= 5; }
    if (v.nom === "tete" && passe(.5)) this.scene.coupDeTete();
    this.doubles?.forEach((c, i) => {
      const q = k * PI, d = (i - 1) * 2 * PI / 3 + k * 7, f = sin(q);
      c.setAttribute("transform", `translate(${(x + cos(d) * 30 * f).toFixed(1)} ${(y + sin(d) * 34 * f).toFixed(1)}) rotate(${this.rot.toFixed(0)})`);
      c.setAttribute("opacity", (.75 * min(1, f * 3)).toFixed(2));
    });
    v.avant = k;
    if (k < 1) return;
    this.doubles?.forEach(c => c.remove());
    this.doubles = null;
    this.vol = null;
    this.gros = 1;
    this.lacher(v.f.brutal ? -v.o.sens * 30 : 0, v.f.brutal ? -470 : -90);
    if (v.f.brutal) this.impact(900);
    v.fini?.(v);
  }
  tomber(dt) {
    const s = this.scene, sol = this.sol, avant = this.y;
    this.vy += this.pesanteur * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.vy > 0 && !s.solo) for (const a of s.la) { // sur une tête, ça repart
      const haut = s.y - (a.perso.haut + a.perso.jambes + a.perso.hauteur) * s.echelle - RAYON, large = a.perso.demi * s.echelle * .92 + 3;
      if (avant <= haut + 2 && this.y > haut && abs(this.x - a.px) < large) {
        this.y = haut;
        this.vy = -max(230, this.vy * .82);
        this.vx = (this.vx + (this.x - a.px) * 3.4 + hasard(-20, 20)) * .9;
        if (++this.tetes > 2) this.vx += (sign(this.maison - this.x) || 1) * 90 * this.tetes; // elle ne va pas y passer la nuit
        this.vEcrase += 4;
        s.touchee(a, -this.vy);
      }
    }
    if (this.y >= sol) {
      this.y = sol;
      const v = this.vy;
      if (s.solo && v > 0) s.finirJongle();
      if (v > 85) { this.vy = -v * .64; this.vx *= .88; this.impact(v); } else { this.vy = 0; this.vx *= exp(-(this.rentre ? 0 : 1.7) * dt); }
    }
    const mur = this.x < RAYON ? 1 : this.x > this.large - RAYON ? -1 : 0;
    if (mur) {
      this.x = mur > 0 ? RAYON : this.large - RAYON;
      if (abs(this.vx) > 140) { s.etincelles(this.x, this.y, 5); son("rebond"); }
      this.vx = mur * abs(this.vx) * .74;
      this.vEcrase -= 3;
    }
    if (this.y < sol || this.vy) { this.tranquille = 0; return; }
    const reste = this.maison - this.x; // au sol : elle rentre en roulant, comme un petit chien
    if (this.rentre) {
      if (abs(reste) < 2.5) return this.arriver();
      const but = sign(reste) * min(230, 46 + abs(reste) * 3.2);
      this.vx += (but - this.vx) * min(1, dt * 7);
      if (abs(reste) > 120 && Math.random() < dt * 1.3) this.vy = -170;
    } else if (abs(this.vx) < 26) {
      this.tranquille += dt;
      if (abs(reste) < 5 && this.tranquille > .05) this.arriver();
      else if (this.tranquille > (this.attend ?? .4)) { this.rentre = true; if (abs(reste) > 60) { this.regard(true, sign(reste), 0); this.vy = -150; } }
    }
  }
  arriver() { this.attend = undefined; this.regard(false); this.poser(this.maison); this.vEcrase = 1.4; this.scene.poserBalle(); }

  suivreTrace(t) {
    const v = hypot(this.vx, this.vy), s = this.sillage;
    if (this.gros > 0 && (this.mode === "vol" || this.mode === "libre" && v > 330 || this.mode === "main" && this.vite)) {
      s.unshift({ x: this.x, y: this.y, t, g: this.gros });
      const f = CHALEURS[this.chaleur].flamme;
      if (f && t - (this.derniereFlamme || 0) > 26) { this.derniereFlamme = t; this.scene.flamme(this.x, this.y, f[Math.floor(Math.random() * f.length)]); }
    }
    const duree = 150 + this.chaleur * 45;
    while (s.length && (t - s.at(-1).t > duree || s.length > 26)) s.pop();
  }
  peindre() {
    const f = x => x.toFixed(2), e = this.ecrase, haut = max(0, this.sol - this.y);
    this.g.setAttribute("transform", `translate(${f(this.x)} ${f(this.y + max(0, e) * RAYON * .8)})`);
    this.corps.setAttribute("transform", `scale(${f(this.gros * (1 + e * .8))} ${f(this.gros * (1 - e))}) rotate(${f(this.angle)}) scale(${f(1 + this.etire)} ${f(1 - this.etire * .55)}) rotate(${f(-this.angle)})`);
    this.coutures.setAttribute("transform", `rotate(${f(this.rot % 360)})`);
    this.ombre.setAttribute("transform", `translate(${f(this.x)} ${f(this.scene.y + 1.5)}) scale(${f(max(.3, 1 - haut / 210) * (1 + e * .5))})`);
    this.ombre.setAttribute("opacity", f(this.gros ? max(.08, .4 - haut / 420) : 0));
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
    this.trace.children[0].setAttribute("d", bord(.95));
    this.trace.children[1].setAttribute("d", bord(.45));
  }

  // ---------------------------------------------------------- son petit caractère

  vivre(t) {
    if (this.mode !== "pose" || t < this.prochaine) return;
    this.prochaine = t + hasard(7000, 15000);
    const aMoi = this.scene.balle.chez === this.scene.moi, n = Math.random();
    const yeux = (x, y, d) => setTimeout(() => this.mode === "pose" && this.regard(true, x, y), d);
    yeux(0, 0, 0); yeux(-1, -.2, 500); yeux(1, -.2, 1050); yeux(0, aMoi ? .9 : 0, 1600);
    [900, 1800].forEach(d => setTimeout(() => this.cligner(), d));
    setTimeout(() => this.mode === "pose" && this.regard(false), 3000);
    if (n < .4) [1700, 2150].forEach(d => setTimeout(() => this.sauter(190), d)); // « on joue ? »
    else if (n < .72) setTimeout(() => { if (this.mode === "pose") { this.attend = .9; this.lacher(hasard(70, 150) * (Math.random() < .5 ? -1 : 1), -110); } }, 1500); // elle va se promener
  }
}
