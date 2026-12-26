// Un personnage : un appareil avec un visage, une humeur, et un corps monté sur ressorts.
// Rien n'est joué d'avance : une humeur donne des buts, les ressorts y vont, et un choc se propage tout seul.

import { svg } from "./commun.js";

export const calme = matchMedia("(prefers-reduced-motion: reduce)");
export const hasard = (a, b) => a + Math.random() * (b - a);
export const borner = (x, a, b) => Math.min(b, Math.max(a, x));
let compteur = 0;

export const degrade = (id, x2, y2, ...arrets) => svg("linearGradient", { id, x1: 0, y1: 0, x2, y2 },
  ...arrets.map(([o, c, a = 1]) => svg("stop", { offset: o, "stop-color": c, "stop-opacity": a })));

// Écrire un attribut seulement s'il change : au repos, presque rien ne bouge, et le navigateur n'a rien à refaire.
export function mettre(e, nom, valeur) { const m = e.mis ??= {}; if (m[nom] !== valeur) { m[nom] = valeur; e.setAttribute(nom, valeur); } }
// La poitrine à l'instant q d'une respiration : elle monte, tient un peu, redescend plus lentement, et attend.
const doux = x => x * x * (3 - 2 * x), poitrine = q => q < .38 ? doux(q / .38) : q < .48 ? 1 : q < .93 ? 1 - doux((q - .48) / .45) : 0;

export const FORMES = {
  coeur: "M0 4.6C-6.6 .4 -5.6 -4.8 -2.5 -4.8C-.9 -4.8 0 -3.7 0 -2.8C0 -3.7 .9 -4.8 2.5 -4.8C5.6 -4.8 6.6 .4 0 4.6Z",
  etoile: "M" + Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 2.4 : 5.4, a = -Math.PI / 2 + i * Math.PI / 5; return (Math.cos(a) * r).toFixed(2) + " " + (Math.sin(a) * r).toFixed(2); }).join("L") + "Z",
  spirale: "M0 0" + Array.from({ length: 26 }, (_, i) => { const r = i * .21, a = i * .62; return "L" + (Math.cos(a) * r).toFixed(2) + " " + (Math.sin(a) * r).toFixed(2); }).join(""),
  goutte: "M0 -5C2.6 -1.4 3.4 .4 3.4 1.8A3.4 3.4 0 0 1 -3.4 1.8C-3.4 .4 -2.6 -1.4 0 -5Z",
};

// ------------------------------------------------------------------ humeurs

// ouvert : paupières. arc : œil en arc, 1 joyeux, -1 fermé. large, sourire, bee : la bouche.
// sourcil, pente (1 fâché, -1 inquiet), leve, doute (un seul sourcil monte) ; travers : le sourire en coin ;
// penche : la tête ; tasse : le corps qui se ramasse.
const NEUTRE = { ouvert: 1, arcG: 0, arcD: 0, taille: 1, large: .42, sourire: .3, bee: 0, travers: 0, joues: 0, sourcil: 0, pente: 0, leve: 0, doute: 0, penche: 0, tasse: 0, special: null };
const HUMEURS = {
  calme: {},
  content: { arcG: 1, arcD: 1, sourire: .44, large: .5, joues: .4 },
  rire: { arcG: 1, arcD: 1, sourire: .3, large: .62, bee: .62, joues: .65 },
  surpris: { ouvert: 1.12, taille: 1.16, large: .22, sourire: 0, bee: .46, sourcil: 1, leve: 1 },
  curieux: { ouvert: 1.1, taille: 1.05, sourire: .24, penche: 7 },
  concentre: { ouvert: .68, sourire: .05, large: .34, sourcil: .9, pente: .34 },
  gourmand: { ouvert: 1.1, taille: 1.08, large: .62, sourire: .1, bee: 1, joues: .35 },
  repu: { arcG: -1, arcD: -1, sourire: .42, large: .52, joues: .85, tasse: .05 },
  triste: { ouvert: .8, sourire: -.3, large: .36, sourcil: 1, pente: -.44, tasse: .035 },
  ennui: { ouvert: .4, sourire: -.05, large: .34, penche: -4 },
  somnole: { ouvert: .28, sourire: .12, large: .3, tasse: .025 },
  baille: { arcG: -1, arcD: -1, sourire: 0, large: .32, bee: 1.15, penche: -5 },
  dort: { arcG: -1, arcD: -1, sourire: .1, large: .22, bee: .06, tasse: .03 },
  clin: { arcD: 1, sourire: .44, large: .5, joues: .35, penche: 6, travers: .35 },
  malin: { ouvert: .6, sourire: .42, large: .52, sourcil: .9, pente: .26, travers: .5 },
  boude: { ouvert: .5, sourire: -.12, large: .26, sourcil: 1, pente: .5, joues: .5 },
  peur: { ouvert: 1.15, taille: 1.14, large: .42, sourire: -.2, bee: .34, sourcil: 1, pente: -.32, leve: .8 },
  atchoum: { arcG: -1, arcD: -1, sourire: 0, large: .3, bee: .5, sourcil: 1, pente: .5 },
  amoureux: { special: "coeur", sourire: .46, large: .52, joues: .95 },
  etourdi: { special: "spirale", sourire: -.04, large: .36, bee: .28 },
  etoiles: { special: "etoile", sourire: .3, large: .62, bee: .58, joues: .45 },
  gene: { ouvert: .82, sourire: .2, large: .3, joues: 1, sourcil: .8, pente: -.3, travers: -.3, penche: 5 },
  fier: { ouvert: .52, sourire: .5, large: .54, sourcil: .7, leve: .5, penche: -5, travers: .25 },
  blase: { ouvert: .38, sourire: -.04, large: .4, sourcil: .85, doute: .5 },
  doute: { ouvert: .8, sourire: 0, large: .3, sourcil: 1, doute: 1, travers: -.4, penche: 6 },
  serein: { arcG: -1, arcD: -1, sourire: .34, large: .44, joues: .2 },
  reve: { ouvert: .84, taille: 1.04, sourire: .26, large: .3, penche: -7 },
  fou: { arcG: 1, arcD: 1, sourire: .2, large: .7, bee: 1.05, joues: .9, penche: -6 },
  vexe: { ouvert: .42, sourire: -.34, large: .32, sourcil: 1, pente: .42, joues: .55, travers: .4 },
  attentif: { ouvert: 1.06, taille: 1.03, sourire: .14, large: .32 },
};

class Ressort {
  constructor(x = 0, raideur = 260, frein = 26) { Object.assign(this, { x, v: 0, but: x, raideur, frein, raideur0: raideur, frein0: frein }); }
  regler(k) { this.raideur = this.raideur0 * k; this.frein = this.frein0 * Math.sqrt(k); } // plus nerveux, ou plus mou
  pas(dt) { this.v += ((this.but - this.x) * this.raideur - this.v * this.frein) * dt; this.x += this.v * dt; }
  get bouge() { return Math.abs(this.but - this.x) > .003 || Math.abs(this.v) > .02; }
  poser() { this.x = this.but; this.v = 0; }
}

// ------------------------------------------------------------------ les mains

// Où vont les mains, selon le geste. x : 1 = le bord du corps, y : 0 au sol et 1 en haut de la tête, puis l'angle.
// Main gauche d'abord. t : secondes depuis le début du geste. Un geste qui bouge tout seul est noté dans REMUE.
const { sin, cos, abs, max, min, sign, sqrt, PI } = Math;
const GESTES = {
  repos: () => [-1, .34, 8, 1, .34, -8],
  basses: () => [-.94, .13, 0, .94, .13, 0],
  ouvertes: () => [-1.12, .52, 28, 1.12, .52, -28],
  joues: () => [-.72, .5, 14, .72, .5, -14],
  bouche: t => [-.96, .3, 8, .12, .43 + .012 * sin(t * 24), -34],
  ventre: t => [-.3, .24 + .02 * sin(t * 22), 30, .3, .24 - .02 * sin(t * 22), -30],
  hanches: () => [-.86, .26, -52, .86, .26, 52],
  menton: t => [.1, .2, 62, .36, .37 + .012 * sin(t * 3.4), -24],
  frotter: t => [-.13 + .05 * sin(t * 15), .3, 40, .13 + .05 * sin(t * 15 + PI), .32, -40],
  pretes: t => [-1.08, .8 + .02 * sin(t * 13), 16, 1.08, .8 + .02 * sin(t * 13 + 1), -16],
  lever: t => [-1.02, 1.05 + .05 * sin(t * 14), -14, 1.02, 1.05 + .05 * sin(t * 14 + 1.4), 14],
  saluer: t => [-1, .34, 8, 1.16, .92, 26 * sin(t * 13)],
  applaudir: t => [-.1 - .3 * abs(sin(t * 10)), .44, 18, .1 + .3 * abs(sin(t * 10)), .44, -18],
  yeux: () => [-.38, .585, 20, .38, .585, -20],
  coeur: t => [-.17, .3 + .02 * sin(t * 8), 58, .17, .3 + .02 * sin(t * 8), -58],
  taper: t => [-.42, .13 + .09 * max(0, sin(t * 19)), 0, .42, .13 + .09 * max(0, sin(t * 19 + PI)), 0],
  danse: t => [-1.06, .5 + .42 * sin(t * 6.54), 10, 1.06, .5 - .42 * sin(t * 6.54), -10],
  gratter: t => [-1, .3, 8, .52, 1.0 + .03 * sin(t * 26), -30],
  muscles: t => [-1.2, .74 + .03 * sin(t * 5), -40, 1.2, .74 + .03 * sin(t * 5), 40],
  dab: () => [-1.34, 1.02, -44, -.16, .72, -62],
  porter: () => [-.46, 1.12, -10, .46, 1.12, 10],
  frapper: t => [-1, .34, 8, .5 - .3 * max(0, sin(t * 17)) * (t < .56), .58, -70],
  pouce: () => [-1, .34, 8, 1.2, .62, 0],
  tenir: () => [-.9, .3, 8, .66, .4, -30],
  livre: () => [-.36, .27, 24, .36, .27, -24],
  equilibre: t => [-1.34, .66 + .1 * sin(t * 9), -20, 1.34, .66 - .1 * sin(t * 9), 20],
  tomber: t => [-1.16, .96 + .08 * sin(t * 30), -20, 1.16, .96 + .08 * sin(t * 30 + 2), 20],
  // Les façons de se tenir quand rien ne se passe.
  poings: t => [-.9, .42 + .025 * sin(t * 9), 26, .9, .42 + .025 * sin(t * 9 + PI), -26],
  elan: t => [-1.04, .36 + .05 * sin(t * 3.1), 12, 1.04, .36 - .05 * sin(t * 3.1), -12],
  ballants: t => [-1.02 + .03 * sin(t * 1.7), .24, 4, 1.02 + .03 * sin(t * 1.7), .24, -4],
  jointes: () => [-.15, .25, 58, .15, .25, -58],
  coude: () => [-.98, .24, 4, -.52, .3, 40],
  croises: () => [.3, .33, 66, -.3, .39, -66],
  hanche: () => [-1, .32, 8, .86, .26, 52],
  frottees: t => [-.12 + .03 * sin(t * 5), .3, 40, .12 + .03 * sin(t * 5 + PI), .31, -40],
  // D'autres gestes.
  etirer: t => [-.62, 1.26 + .03 * sin(t * 5), -24, .62, 1.26 + .03 * sin(t * 5 + .6), 24],
  stop: t => [-.56, .62 + .012 * sin(t * 16), 0, .56, .62 + .012 * sin(t * 16 + 1), 0],
  epaules: () => [-1.26, .56, 62, 1.26, .56, -62],
  essuyer: t => [-1, .34, 8, .42 * sin(t * 8), .56 + .11 * sin(t * 13), -14],
  menotte: t => [-1, .34, 8, 1.04, .5, 30 * sin(t * 12)],
  paume: () => [-1, .32, 8, .1, .58, -30],
  pouffer: t => [-.16, .43 + .012 * sin(t * 26), 30, .16, .43 + .012 * sin(t * 26 + 1), -30],
  chef: () => [-1, .32, 8, .56, .9, -46],
  compter: t => [-1, .34, 8, .9 + .12 * sin(t * 4), 1.05 + .05 * sin(t * 9), 10],
  montrer: () => [-1, .34, 8, 1.3, .62, 60],
  bercer: t => [-.42, .3 + .02 * sin(t * 2.4), 40, .42, .3 + .02 * sin(t * 2.4), -40],
  rouler: t => [-1.1 * cos(t * 7), .55 + .3 * sin(t * 7), 0, 1.1 * cos(t * 7), .55 - .3 * sin(t * 7), 0],
  mirettes: () => [-.52, .66, -30, .52, .66, 30],
};
const REMUE = new Set(["bouche", "ventre", "menton", "frotter", "pretes", "lever", "saluer", "applaudir", "coeur", "taper", "danse", "gratter", "muscles", "frapper", "equilibre", "tomber",
  "poings", "elan", "ballants", "frottees", "etirer", "stop", "essuyer", "menotte", "pouffer", "compter", "bercer", "rouler"]);
// Chaque humeur a sa façon de tenir les mains.
const TENUE = { content: "ouvertes", rire: "ventre", surpris: "joues", gourmand: "pretes", repu: "ventre", triste: "basses", ennui: "menton", somnole: "basses", baille: "bouche", dort: "basses",
  clin: "pouce", malin: "frotter", boude: "hanches", peur: "joues", atchoum: "bouche", amoureux: "coeur", etourdi: "equilibre", etoiles: "lever", concentre: "taper",
  gene: "jointes", fier: "hanche", blase: "croises", doute: "menton", fou: "ventre", vexe: "croises", serein: "jointes" };

// ------------------------------------------------------------------ dessins

function telephone(n, tablette, android) {
  const l = tablette ? 78 : 52, h = 106, r = tablette ? 10 : 13;
  return {
    demi: l / 2, haut: h, oeilY: -h * .58, amplitude: tablette ? 10 : 5.5, tete: { ecart: tablette ? 13 : 9.5, l: 7, h: 13, trait: 2.6 },
    chapeau: tablette ? "translate(-19 -103) rotate(-14)" : "translate(-7 -103) rotate(-11)",
    defs: [
      degrade("m" + n, 1, 1, [0, "color-mix(in oklab, var(--vif), white 55%)"], [.45, "var(--vif)"], [1, "color-mix(in oklab, var(--vif), black 45%)"]),
      degrade("v" + n, .7, 1, [0, "#2a2560"], [.5, "#14112f"], [1, "#0c0a20"]),
      degrade("r" + n, 1, .9, [0, "#fff", .2], [.42, "#fff", .03], [.43, "#fff", 0])],
    avant: [
      svg("rect", { x: -l / 2 - 1.4, y: -h * .76, width: 2.4, height: 12, rx: 1.2, fill: "color-mix(in oklab, var(--vif), black 35%)" }),
      svg("rect", { x: l / 2 - 1, y: -h * .72, width: 2.4, height: 18, rx: 1.2, fill: "color-mix(in oklab, var(--vif), black 45%)" }),
      svg("rect", { x: -l / 2, y: -h, width: l, height: h, rx: r, fill: `url(#m${n})` }),
      svg("rect", { x: -l / 2 + 2.6, y: -h + 2.6, width: l - 5.2, height: h - 5.2, rx: r - 2.6, fill: `url(#v${n})` }),
      ...tablette ? [] : android ? [svg("circle", { cx: 0, cy: -h + 9.4, r: 2.3, fill: "#05040f" })] : [svg("rect", { x: -7.5, y: -h + 7.5, width: 15, height: 4.6, rx: 2.3, fill: "#05040f" })]],
    apres: [svg("rect", { x: -l / 2 + 2.6, y: -h + 2.6, width: l - 5.2, height: h - 5.2, rx: r - 2.6, fill: `url(#r${n})` })],
    dos: [
      svg("rect", { x: -l / 2, y: -h, width: l, height: h, rx: r, fill: `url(#m${n})` }),
      svg("rect", { x: -l / 2 + 5, y: -h + 5, width: tablette ? 13 : 23, height: tablette ? 13 : 23, rx: tablette ? 6 : 7, fill: "color-mix(in oklab, var(--vif), black 30%)", "fill-opacity": .75 }),
      ...(tablette ? [[11.5, 11.5]] : android ? [[16.5, 11.5], [16.5, 21.5]] : [[11.5, 11.5], [21, 16.5], [11.5, 21.5]]).flatMap(([x, y]) => [svg("circle", { cx: -l / 2 + x, cy: -h + y, r: 4, fill: "#0c0a20" }), svg("circle", { cx: -l / 2 + x - 1, cy: -h + y - 1.200, r: 1.200, fill: "#8d86d8" })]),
      svg("circle", { cy: -h * .44, r: 5.500, fill: "#fff", "fill-opacity": .32 })],
  };
}

function ordinateur(n) {
  return {
    demi: 78, haut: 90, oeilY: -49, amplitude: 12, tete: { ecart: 17, l: 9.5, h: 17.5, trait: 3.2 },
    chapeau: "translate(-37 -87) rotate(-15) scale(1.12)",
    defs: [
      degrade("m" + n, 1, 1, [0, "#f0effb"], [.5, "#a9a6cf"], [1, "#6f6b9d"]),
      degrade("b" + n, 0, 1, [0, "#dcdaf0"], [.35, "#a29fca"], [1, "#5b5788"]),
      degrade("v" + n, .8, 1, [0, "#2c2768"], [.55, "#14112f"], [1, "#0c0a20"]),
      degrade("r" + n, 1, .9, [0, "#fff", .17], [.4, "#fff", .03], [.41, "#fff", 0])],
    avant: [
      svg("rect", { x: -62, y: -90, width: 124, height: 84, rx: 9, fill: `url(#m${n})` }),
      svg("rect", { x: -59, y: -87, width: 118, height: 77, rx: 6.5, fill: `url(#v${n})` }),
      svg("circle", { cx: 0, cy: -83.4, r: 1.2, fill: "#3d3875" })],
    apres: [
      svg("rect", { x: -59, y: -87, width: 118, height: 77, rx: 6.5, fill: `url(#r${n})` }),
      svg("path", { d: "M-78 -7H78V-4.5Q78 0 70 0H-70Q-78 0 -78 -4.5Z", fill: `url(#b${n})` }),
      svg("path", { d: "M-13 -7H13Q12.4 -4.2 9 -4.2H-9Q-12.4 -4.2 -13 -7Z", fill: "#5b5788" })],
    dos: [
      svg("rect", { x: -62, y: -90, width: 124, height: 84, rx: 9, fill: `url(#m${n})` }),
      svg("circle", { cy: -49, r: 9, fill: "#fff", "fill-opacity": .42 }),
      svg("path", { d: "M-78 -7H78V-4.5Q78 0 70 0H-70Q-78 0 -78 -4.5Z", fill: `url(#b${n})` }),
      svg("rect", { x: -44, y: -9, width: 88, height: 4, rx: 2, fill: "#5b5788" })],
  };
}

const forme = (d, fill, plus = {}) => svg("path", { d, fill, ...plus });
const bonnet = (tissu, laine) => [
  forme("M-17 -5Q-13 -29 5 -32Q21 -32 25 -13Q15 -23 11 -17Q15 -11 16.5 -5Z", tissu),
  forme("M-10 -8Q-7 -22 3 -27", "none", { stroke: "#fff", "stroke-opacity": .22, "stroke-width": 2.6, "stroke-linecap": "round" }),
  svg("rect", { x: -20, y: -8, width: 40, height: 10, rx: 5, fill: laine }), svg("circle", { cx: 25.5, cy: -11, r: 5.6, fill: laine })];
const CHAPEAUX = {
  noel: () => bonnet("#e2383f", "#fffafa"),
  nuit: () => bonnet("#5664e0", "#ffe6a1"),
  fete: () => [forme("M-14 1L1 -34L14 1Q0 6 -14 1Z", "#ff6fae"), forme("M-10 -8L8.6 -16L6 -22L-7 -15.6Z", "#ffd047"), forme("M-13.4 0L11.4 -8L13.6 -1Q6 3.6 -4 3.2Z", "#6bcaff"), svg("circle", { cx: 1, cy: -35, r: 4.6, fill: "#fff" })],
  sorciere: () => [svg("ellipse", { cx: 0, cy: 0, rx: 25, ry: 4.6, fill: "#4b3a86" }), forme("M-14 -1Q-8 -18 -3 -30Q4 -40 16 -33Q7 -31 8 -23Q10 -10 14 -1Q0 4 -14 -1Z", "#5b479f"), forme("M-13 -5Q0 0 12.8 -5L13.8 -.8Q0 4 -14 -.8Z", "#ff9a3c")],
  couronne: () => [forme("M-17 1L-20 -18L-9.5 -9L0 -23L9.5 -9L20 -18L17 1Q0 6 -17 1Z", "#ffcf4a", { stroke: "#d98f00", "stroke-width": 1.2, "stroke-linejoin": "round" }), svg("circle", { cx: 0, cy: -5, r: 3, fill: "#ff5d7d" }), svg("circle", { cx: -10, cy: -3.6, r: 2, fill: "#5bd0ff" }), svg("circle", { cx: 10, cy: -3.6, r: 2, fill: "#69e2b2" })],
};

// ------------------------------------------------------------------ le personnage

const PESANTEUR = 1400; // la même que pour la balle
const ALLURE = { nerf: 1, vitesse: 1, demarre: 7, foulee: 11, balance: 2.4, leve: 2.6, saut: 1, souffle: 1 };

export class Personnage {
  static lumiere = { dx: 0, long: 1 }; // d'où vient le soleil : il allonge les ombres
  // membres : des mains et des pieds. Le jeu à vingt s'en passe, pour rester léger.
  constructor(genre, { membres = false } = {}) {
    const n = ++compteur, f = genre === "pc" ? ordinateur(n) : telephone(n, genre === "ipad", genre === "android"), { l, h, trait } = f.tete;
    Object.assign(this, { n, demi: f.demi, haut: f.haut, oeilY: f.oeilY, amplitude: f.amplitude, tete: f.tete, base: "calme", passager: null, hauteur: 0, vh: 0, clin: -1e9, clinDuree: 170, mord: false, tenu: null, appuye: false, allure: ALLURE, posture: "repos", frappe: null });

    const cote = () => {
      const oeil = svg("rect", { class: "lueur", x: -l / 2, y: -h / 2, width: l, height: h, rx: l / 2 });
      const arc = svg("path", { class: "trait", "stroke-width": trait }), special = svg("g", { class: "special" });
      const sourcil = svg("path", { class: "trait", "stroke-width": trait * .85, d: `M${-l * .8} 0Q0 ${-l * .22} ${l * .8} 0` });
      return { oeil, arc, special, sourcil, g: svg("g", {}, oeil, arc, special, sourcil) };
    };
    this.gauche = cote();
    this.droite = cote();
    this.bouche = svg("path", { class: "trait bouche", "stroke-width": trait * .8 });
    const joue = s => svg("ellipse", { cx: s * (f.tete.ecart + l * .95), cy: h * .74, rx: l * .62, ry: l * .38, fill: "#ff7fae" });
    this.joues = svg("g", { opacity: 0 }, joue(-1), joue(1));
    this.lunettes = svg("g", { class: "lunettes" });
    this.visage = svg("g", { class: "visage" }, this.joues, this.gauche.g, this.droite.g, this.bouche, this.lunettes);
    this.affiche = svg("g", { class: "affiche" }); // ce que montre l'écran quand ce n'est pas un visage
    this.coiffe = svg("g", { transform: f.chapeau });
    this.flotte = svg("g", { class: "flotte" }, svg("defs", {}, ...f.defs), ...f.avant,
      svg("g", { transform: `translate(0 ${f.oeilY})`, class: "eclat" }, this.visage, this.affiche), ...f.apres, this.coiffe);
    this.dos = svg("g", { visibility: "hidden" }, ...f.dos); // ce qu'on voit quand il se retourne
    this.flotte.insertBefore(this.dos, this.coiffe);
    this.corps = svg("g", {}, this.flotte);
    this.manege = svg("g", {}, this.corps); // pour les grands numéros : danse, fusée, pirouette
    this.jambes = this.pivot = 0;
    this.route = { x: 0, but: 0, pas: 0, v: 0, vitesse: 95 }; // où il est allé, par rapport à sa place
    if (membres) this.pousserMembres(genre === "pc");
    this.ombre = svg("ellipse", { cy: 1, rx: f.demi * .92, ry: 4, fill: "#000", opacity: .4 });

    const R = (x, k, c) => new Ressort(x, k, c), t = HUMEURS.calme;
    this.r = Object.fromEntries(Object.entries({ ...NEUTRE, ...t }).filter(([, v]) => typeof v === "number").map(([k, v]) => [k, R(v)]));
    Object.assign(this.r, { special: R(0, 300, 20), rot: R(0, 130, 9), ecrase: R(0, 270, 12), dx: R(0, 120, 15), dy: R(0, 160, 18), gx: R(0, 150, 20), gy: R(0, 150, 20),
      ox: R(0, 900, 52), oy: R(0, 900, 52), // les yeux partent avant la tête
      poids: R(0, 26, 7), assis: R(0, 120, 17), tour: R(0, 74, 13.5) }); // l'appui d'un pied sur l'autre, assis, et de dos
    this.r.penche = R(0, 110, 12);
    this.r.bee.raideur = 420; this.r.bee.frein = 27;
    this.peindre(0);
  }

  // ---------------------------------------------------------- humeurs

  poserBase(nom) { if (this.base !== nom) { this.base = nom; if (!this.passager) this.viser(); } }
  pousserMembres(pc) {
    const g = pc ? 1.32 : 1;
    this.jambes = pc ? 6 : 7;
    this.epaule = pc ? 74 : this.demi + 10;
    this.ecartPieds = pc ? 40 : this.demi * .46;
    const main = s => svg("g", {}, svg("g", { class: "main", transform: `scale(${s * g} ${g})` },
      svg("path", { d: "M-5.8 1.500C-6.600 -4.500 -3 -7.200 .4 -7.200C4.600 -7.200 6.900 -4 6.600 .6C6.400 4.800 3.600 7 .2 6.900C-3.400 6.800 -5.500 4.900 -5.800 1.500Z" }),
      svg("path", { d: "M-4.600 1.800C-8 1.400 -9.400 -1.400 -8 -3.200C-6.700 -4.800 -4.400 -3.300 -3.700 -1" }),
      svg("path", { class: "pli", d: "M1 -6.800V-3.600M3.900 -5.700V-2.900" })));
    const pied = s => svg("path", { class: "pied", d: `M${-7 * g} 0C${-7.600 * g} ${-6 * g} ${s < 0 ? -1.500 * g : -4 * g} ${-7.500 * g} ${s * 1.500 * g} ${-7 * g}C${5 * g} ${-6.500 * g} ${7.800 * g} ${-4 * g} ${7.400 * g} 0Z` });
    this.mains = [main(-1), main(1)];
    this.pieds = [pied(-1), pied(1)];
    this.objet = svg("g", { class: "objet" }); // ce qu'il tient : une tasse, un livre
    this.bras = svg("g", {}, svg("g", { class: "flotte" }, this.objet, ...this.mains));
    this.chausses = svg("g", {}, ...this.pieds);
    this.manege.prepend(this.chausses);
    this.manege.append(this.bras);
    this.m = GESTES.repos().map((v, i) => new Ressort(v, i % 3 === 2 ? 260 : 210, i % 3 === 2 ? 22 : 17));
    this.tenue = "repos";
    this.debutTenue = 0;
  }

  // Son allure à lui : ressorts plus ou moins nerveux, démarche, souffle. Voir caractere.js.
  tenirDe(allure) {
    this.allure = { ...ALLURE, ...allure };
    for (const [k, x] of Object.entries(this.r)) x.regler(["dx", "dy", "ox", "oy", "assis"].includes(k) ? 1 : this.allure.nerf);
    this.m?.forEach(x => x.regler(this.allure.nerf));
  }
  // Il respire : les épaules montent un peu après la poitrine, et il souffle plus longtemps qu'il n'inspire.
  // Une seule respiration tourne sans arrêt ; on en change le rythme et la profondeur, sans à-coup.
  souffler(rythme = 1, fond = 1) {
    if (calme.matches || !this.bras) return;
    if (!this.souffle) { this.souffle = { phase: Math.random(), rythme, fond }; for (const g of [this.flotte, this.bras.firstChild]) g.style.animation = "none"; }
    this.souffle.but = { rythme, fond };
  }
  respirer(dt) {
    const s = this.souffle, k = min(1, dt * 1.6);
    s.rythme += (s.but.rythme - s.rythme) * k;
    s.fond += (s.but.fond - s.fond) * k;
    s.phase = (s.phase + dt * s.rythme / 3.6) % 1;
  }

  // Un geste des mains, qui passe avant celui de l'humeur. vers : [x, y] dans son repère, pour attraper ou montrer.
  mimer(nom, duree = 1200, vers = null) {
    if (!this.mains) return;
    this.mime = { nom, fin: performance.now() + duree, vers };
    this.debutTenue = performance.now();
    this.reveiller?.();
  }
  lever(duree = 900) { this.mimer("lever", duree); }
  frapper() { this.mimer("frapper", 900); }
  prendreObjet(emoji, taille = 22, dx = 0, dy = 0) {
    if (!this.objet) return;
    const t = svg("text", { "font-size": taille, "text-anchor": "middle", x: dx, y: dy + taille * .35 });
    t.textContent = emoji || "";
    this.objet.replaceChildren(...emoji ? [svg("g", { class: "surgir" }, t)] : []);
  }

  // Une bulle au-dessus de la tête : un signe, une note, un mot.
  bulle(contenu, duree = 1400, taille = 19) {
    if (!this.bras) return;
    const t = svg("text", { "font-size": taille, "text-anchor": "middle", y: taille * .35 }), l = max(17, contenu.length * taille * .3 + 9);
    t.textContent = contenu;
    const b = svg("g", { transform: `translate(${this.demi * .55} ${-this.haut - (this.chapeau ? 46 : 26)})` }, svg("g", { class: "surgir" },
      svg("path", { class: "bulle", d: `M${-l + 9} -16H${l - 9}Q${l} -16 ${l} -7V6Q${l} 15 ${l - 9} 15H2L-7 23L-6 15H${-l + 9}Q${-l} 15 ${-l} 6V-7Q${-l} -16 ${-l + 9} -16Z` }), t));
    this.derniereBulle?.remove();
    this.derniereBulle = b;
    this.bras.append(b);
    setTimeout(() => b.remove(), duree);
    return b;
  }

  // Ce sont des écrans : ils savent afficher autre chose que leur tête.
  afficher(nom, duree = 3000, texte = "") {
    clearTimeout(this.finAffiche);
    const pc = this.demi > 60, l = pc ? 52 : this.demi - 5, h = pc ? 33 : 36, C = "var(--vif)";
    const grand = (t, taille) => { const x = svg("text", { "text-anchor": "middle", "font-size": taille, y: taille * .36, class: "a-texte" }); x.textContent = t; return x; };
    const DESSINS = {
      egaliseur: () => Array.from({ length: pc ? 9 : 5 }, (_, i, n = pc ? 9 : 5) => svg("rect", { class: "a-barre", x: (i - (n - 1) / 2) * (pc ? 10 : 8) - 3, y: -h * .7, width: pc ? 7 : 5.4, height: h * 1.4, rx: 2.5, style: `--d:${(.34 + (i * 7 % 5) * .09).toFixed(2)}s;--r:${-i * .13}s;--i:${i}` })),
      appel: () => [svg("circle", { class: "a-onde", r: h * .5 }), svg("circle", { class: "a-onde", r: h * .5, style: "animation-delay:-.5s" }), svg("circle", { r: h * .42, fill: "#34c759" }),
        svg("g", { class: "a-sonne" }, svg("path", { transform: `scale(${h / 38})`, d: "M-7 -8C-9 -6 -9 -3 -6 2C-3 6 2 9 6 9C8 9 9 7 9 5.500L5 2.500L2.500 4.200C0 3 -2 1 -3.200 -1.500L-1.500 -4L-4.500 -8Z", fill: "#fff" }))],
      veille: () => [svg("g", { class: "a-vx", style: `--l:${l - 13}px` }, svg("g", { class: "a-vy", style: `--h:${h - 9}px` }, svg("path", { d: "M-9 0A9 9 0 0 1 9 0Z", fill: "#ffd047" }), svg("path", { d: "M-9 1.500H9Q8 8 0 8T-9 1.500Z", fill: C })))],
      texte: () => [svg("g", { class: "surgir" }, grand(texte, texte.length > 3 ? (pc ? 26 : 14) : pc ? 36 : 25))],
      eclair: () => [svg("rect", { class: "a-flash", x: -l, y: -h * 1.05, width: l * 2, height: h * 2.1, rx: 6, fill: "#fff" })],
      charge: () => [svg("rect", { x: -13, y: -8, width: 24, height: 16, rx: 4, fill: "none", stroke: C, "stroke-width": 2 }), svg("rect", { x: 12.500, y: -3, width: 2.600, height: 6, rx: 1, fill: C }), svg("rect", { class: "a-charge", x: -10.500, y: -5.500, width: 19, height: 11, rx: 2, fill: "#69e2b2" })],
    };
    this.affiche.replaceChildren(...nom ? DESSINS[nom]() : []);
    this.flotte.classList.toggle("autre", !!nom);
    if (nom) this.finAffiche = setTimeout(() => this.afficher(null), duree);
  }

  // Marcher jusqu'à x, dans son repère. La promesse se tient quand il est arrivé.
  marcher(x, vitesse = 95) {
    this.route.fini?.();
    if (calme.matches || !this.mains) { this.route.x = this.route.but = 0; return Promise.resolve(); }
    this.asseoir(false);
    this.retourner(false);
    this.r.poids.but = 0;
    Object.assign(this.route, { but: x, vitesse: vitesse * this.allure.vitesse, stop: false });
    this.reveiller?.();
    return new Promise(ok => this.route.fini = ok);
  }
  // S'arrêter là, en freinant.
  arreter() { const r = this.route; r.fini?.(); r.fini = null; r.but = r.x; r.stop = abs(r.v) > 1; this.reveiller?.(); }
  // Le poser quelque part, sans marcher.
  placer(x) { Object.assign(this.route, { x, but: x, v: 0, stop: false }); }
  get enRoute() { return abs(this.route.but - this.route.x) > .5 || !!this.route.stop; }
  asseoir(oui) {
    if (!this.mains || !!this.assis === !!oui) return;
    this.assis = !!oui;
    this.r.assis.but = oui ? 1 : 0;
    this.r.ecrase.v += oui ? 1.6 : -1.4;
    oui ? this.bras.before(this.chausses) : this.manege.prepend(this.chausses); // assis, les pieds passent devant
    this.reveiller?.();
  }
  // De dos, de face. tours : une pirouette en plus.
  retourner(oui, tours = 0) {
    if (calme.matches) return;
    const t = this.r.tour, face = 2 * Math.round(t.but / 2), dos = abs(t.but % 2) === 1;
    if (!tours && dos === !!oui) return;
    t.but = (dos ? t.but - 1 : face) + (oui ? 1 : 0) + tours * 2;
    this.reveiller?.();
  }
  get deDos() { return cos(this.r.tour.x * PI) < 0; }
  // Un pied part vers l'avant, pour taper dans la balle.
  shooter(sens = 1, force = 1) { this.frappe = { debut: performance.now(), sens, force }; this.r.rot.v -= sens * 60 * force; this.reveiller?.(); }

  prendre(nom, duree = 1500) {
    clearTimeout(this.minuteur);
    this.passager = nom;
    this.viser();
    this.minuteur = setTimeout(() => { this.passager = null; this.viser(); this.reveiller?.(); }, duree);
    this.reveiller?.();
  }
  oublier() { clearTimeout(this.minuteur); this.passager = null; this.viser(); this.reveiller?.(); }
  get humeur() { return this.passager || this.base; }

  viser() {
    const h = { ...NEUTRE, ...this.humeur === "calme" ? this.repos : HUMEURS[this.humeur] };
    if (this.mord) Object.assign(h, { bee: 1.1, large: .6, sourire: .08, ...(h.arcG < 0 ? { arcG: 0, arcD: 0 } : {}) });
    for (const [k, v] of Object.entries(h)) if (typeof v === "number" && k !== "tasse") this.r[k].but = v;
    this.r.ecrase.but = h.tasse + (this.appuye ? .13 : 0);
    if (h.special && this.dessinSpecial !== h.special) {
      this.dessinSpecial = h.special;
      const k = this.tete.h / 10.5;
      for (const c of [this.gauche, this.droite]) c.special.replaceChildren(svg("g", { transform: `scale(${k})` },
        svg("path", { d: FORMES[h.special], class: "s-" + h.special, ...h.special === "spirale" ? { fill: "none", stroke: "var(--vif)", "stroke-width": 1.5, "stroke-linecap": "round" } : { fill: h.special === "coeur" ? "#ff6f9f" : "#ffd84d" } })));
    }
    this.r.special.but = h.special ? 1 : 0;
    if (calme.matches) { Object.values(this.r).forEach(r => r.poser()); this.peindre(performance.now()); }
  }

  // ---------------------------------------------------------- gestes

  cligner(duree = 170) { this.clin = performance.now(); this.clinDuree = duree; this.reveiller?.(); }
  sauter(v = 200) {
    if (calme.matches || this.tenu) return;
    if (this.assis) this.asseoir(false);
    v *= this.allure.saut;
    if (this.hauteur < 2) { this.vh = v; this.r.ecrase.v -= v * .006; this.peiner?.(v / 2600); }
    this.reveiller?.();
  }
  secouer(v = 220) { if (!calme.matches) this.r.rot.v += v; this.reveiller?.(); }
  tasser(v = 2) { if (!calme.matches) this.r.ecrase.v += v; this.reveiller?.(); }
  appuyer(oui) { this.appuye = oui; if (!oui) this.r.ecrase.v -= 2.4; this.viser(); this.reveiller?.(); }
  ouvrirBouche(oui) { if (this.mord !== oui) { this.mord = oui; this.viser(); this.reveiller?.(); } }
  avaler() {
    this.ouvrirBouche(false);
    if (calme.matches) return;
    this.r.bee.v -= 8;
    this.r.joues.v += 14;
    this.tasser(1.7);
  }
  parler() { if (!calme.matches) { this.r.bee.v += 9; this.r.large.v += hasard(-3, 3); this.reveiller?.(); } }
  // La tête fait l'essentiel du chemin, les yeux font le reste, et beaucoup plus vite.
  regarderVers(dx, dy) {
    const { gx, gy, ox, oy } = this.r, k = this.tete.l / 7;
    gx.but = dx * .8; gy.but = dy * .8;
    ox.but = borner(dx * .3, -2.4 * k, 2.4 * k); oy.but = borner(dy * .34, -2 * k, 2 * k);
    if (calme.matches) { [gx, gy, ox, oy].forEach(r => r.poser()); this.peindre(0); }
  }

  coiffer(nom) {
    if (this.chapeau === nom) return;
    this.chapeau = nom;
    const c = nom && svg("g", { class: "tombe" }, ...CHAPEAUX[nom]());
    c?.addEventListener("animationend", () => c.removeAttribute("class")); // sinon il retombe dès que son porteur change de plan
    this.coiffe.replaceChildren(...c ? [c] : []);
  }
  chausser(oui) {
    if (!!this.lunettes.firstChild === oui) return;
    const { ecart, l, h } = this.tete, w = l * 2.15, b = h * .74, verre = s => svg("path", { d: `M${s * ecart - w / 2} ${-b / 2}h${w}v${b * .4}q0 ${b * .6} ${-w * .5} ${b * .6}t${-w * .5} ${-b * .6}Z`, fill: "#06050f", stroke: "var(--vif)", "stroke-width": 1.1 });
    this.lunettes.replaceChildren(...oui ? [svg("g", { class: "tombe" }, verre(-1), verre(1), svg("path", { d: `M${-ecart + w / 2} ${-b * .32}H${ecart - w / 2}`, stroke: "var(--vif)", "stroke-width": 1.8 }),
      ...[-1, 1].map(s => svg("path", { d: `M${s * ecart - w * .28} ${b * .02}l${w * .22} ${-b * .3}`, stroke: "#fff", "stroke-opacity": .75, "stroke-width": 1.5, "stroke-linecap": "round" })))] : []);
  }

  // ---------------------------------------------------------- le temps qui passe

  pas(dt) {
    const { r, route } = this;
    if (this.jet) this.voler(dt);
    else if (!this.tenu && (route.but !== route.x || route.stop)) this.cheminer(dt);
    if (this.mains) this.bouger(dt);
    this.pivot += ((this.jet ? this.haut * .5 : 0) - this.pivot) * Math.min(1, dt * 9); // en vol, il tourne autour de son ventre
    if (this.tenu) {
      r.dx.but = this.tenu.x;
      r.dy.but = this.tenu.y;
      r.rot.but = borner(r.dx.v * -.045, -24, 24);
      r.dy.pas(dt);
      this.hauteur = Math.max(0, r.dy.x);
      this.vh = r.dy.v;
    } else if (this.hauteur > 0 || this.vh > 0) {
      this.vh -= PESANTEUR * dt;
      this.hauteur += this.vh * dt;
      if (this.hauteur <= 0) {
        const choc = -this.vh;
        this.hauteur = 0;
        r.ecrase.v += Math.min(4.6, choc * .0085);
        this.vh = choc > 190 ? choc * (this.jet ? .46 : .34) : 0;
        if (this.jet) this.rebondir(choc);
        this.atterrir?.(choc);
      }
    }
    for (const [k, x] of Object.entries(r)) if (k !== "dy" && !(this.jet && k === "rot")) x.pas(dt);
    if (this.souffle) this.respirer(dt);
  }

  // Il prend son élan, court, puis freine avant d'arriver. Il penche du côté où il pousse.
  cheminer(dt) {
    const { r, route, allure } = this, reste = route.but - route.x, sens = sign(reste), acc = max(260, route.vitesse * allure.demarre);
    const vise = route.stop ? 0 : sens * min(route.vitesse, max(16, sqrt(2 * acc * .8 * abs(reste)))), avant = route.v, m = acc * dt * (route.stop || sign(vise) !== sign(avant) ? 1.7 : 1);
    route.v += borner(vise - avant, -m, m);
    route.x += route.v * dt;
    route.pas += dt * abs(route.v) / allure.foulee;
    this.peiner?.(abs(route.v) * dt / 5200);
    if (route.stop) { route.but = route.x; if (abs(route.v) > 4) return void (r.rot.but = borner(route.v / 34, -8, 8)); }
    else if (sign(route.but - route.x) === sens && abs(route.but - route.x) > .4) {
      if (!this.fixe) { r.gx.but = sens * this.amplitude * .8; r.ox.but = sens * 2; } // il regarde où il va
      r.rot.but = borner(route.v / 30 + (route.v - avant) / dt * .004, -12, 12);
      return;
    }
    route.x = route.but;
    route.v = 0;
    route.stop = false;
    r.rot.but = 0;
    const fini = route.fini;
    route.fini = null;
    fini?.();
  }

  // Lancé à la main : il vole, tournoie, se cogne aux bords, puis se relève.
  jeter(vx, vh) {
    this.asseoir(false);
    this.retourner(false);
    this.route.v = 0;
    this.route.stop = false;
    this.jet = { vx, tour: borner(vx * 1.1, -640, 640) };
    this.vh = max(1, vh);
    this.mimer("tomber", 60000);
    this.reveiller?.();
  }
  voler(dt) {
    const { jet, route, r } = this, [gauche, droite] = this.bornes || [-400, 400];
    route.x += jet.vx * dt;
    r.rot.x += jet.tour * dt;
    if (route.x < gauche || route.x > droite) {
      route.x = borner(route.x, gauche, droite);
      jet.vx *= -.62;
      jet.tour *= -.7;
      r.ecrase.v -= 2.4;
      this.cogner?.();
    }
    route.but = route.x;
  }
  rebondir(choc) {
    const { jet, r } = this;
    jet.vx *= .62;
    jet.tour *= .5;
    if (choc > 190) return;
    this.jet = this.mime = null;
    r.rot.x -= 360 * Math.round(r.rot.x / 360);
    r.rot.v = r.rot.but = 0;
    this.relever?.();
  }
  trebucher(sens = 1) { this.r.rot.but = sens * 86; this.mimer("tomber", 500); setTimeout(() => { if (!this.jet) this.r.rot.but = 0; this.reveiller?.(); }, 1100); this.reveiller?.(); }

  bouger(dt) {
    const t = performance.now();
    if (this.mime && t > this.mime.fin) { this.mime = null; this.debutTenue = t; }
    const nom = this.mime?.nom || (this.tenu ? "tomber" : this.enRoute ? "repos" : TENUE[this.humeur] || this.posture);
    if (nom !== this.tenue) { this.tenue = nom; if (!this.mime) this.debutTenue = t; }
    const but = GESTES[nom]((t - this.debutTenue) / 1000), v = this.mime?.vers;
    if (v) { // une main, ou les deux, vont droit sur un point
      const x = v[0] / this.epaule, y = v[1] / this.haut;
      const e = v[3] ?? .16; // l'écart entre les deux mains
      if (v[2] !== 1) { but[0] = x - e; but[1] = y; }
      if (v[2] !== -1) { but[3] = x + e; but[4] = y; }
    }
    const { ecart, h } = this.tete, gx = this.r.gx.x, gy = this.r.gy.x; // les mains trouvent le visage, où qu'il regarde
    if (nom === "yeux") { but[0] = (gx - ecart) / this.epaule; but[3] = (gx + ecart) / this.epaule; but[1] = but[4] = (-this.oeilY - gy) / this.haut; }
    if (nom === "bouche") { but[3] = gx / this.epaule; but[4] = (-this.oeilY - gy - h) / this.haut; }
    if (nom === "paume") { but[3] = gx / this.epaule; but[4] = (-this.oeilY - gy) / this.haut; }
    if (nom === "pouffer") { but[0] = (gx - 6) / this.epaule; but[3] = (gx + 6) / this.epaule; but[1] = but[4] = (-this.oeilY - gy - h) / this.haut; }
    const lourd = this.enRoute ? .04 * this.allure.balance * sin(this.route.pas) : 0, vent = borner(-this.vh * .0007, -.2, .3) * (this.hauteur > 1);
    this.m.forEach((m, i) => { m.but = but[i] + (i % 3 === 1 ? (i < 3 ? lourd : -lourd) + vent : 0); m.pas(dt); });
  }
  get vivant() { return !!this.souffle || this.agite; }
  // Un vrai mouvement, qui mérite une image sur deux de plus que se balancer ou respirer.
  get remue() { const { r } = this; return !!(this.tenu || this.jet || this.enRoute || this.mime || this.passager || this.hauteur > 0 || this.vh > 0 || this.frappe) || performance.now() - this.clin < this.clinDuree + 20 || abs(r.rot.v) > 6 || abs(r.ecrase.v) > .12 || abs(r.tour.v) > .05 || abs(r.ox.v) > 14; }
  get agite() { return !!this.tenu || !!this.jet || this.enRoute || !!this.mime || this.mains && (REMUE.has(this.tenue) || (TENUE[this.humeur] || this.posture) !== this.tenue || this.m.some(m => m.bouge)) || this.hauteur > 0 || this.vh > 0 || performance.now() - this.clin < this.clinDuree + 20 || !!this.frappe || Object.entries(this.r).some(([k, r]) => k !== "dy" && r.bouge); }

  peindre(t) {
    const r = Object.fromEntries(Object.entries(this.r).map(([k, x]) => [k, x.x])), { ecart, l, h } = this.tete;
    const e = borner(r.ecrase, -.22, .34), q = (t - this.clin) / this.clinDuree, clin = q > 0 && q < 1 ? Math.abs(2 * q - 1) : 1, ouvrir = 1 - borner(r.special, 0, 1);
    const f = x => x.toFixed(2), d1 = x => x.toFixed(1); // au dixième de point près, un corps immobile n'est pas redessiné
    if (this.souffle) {
      const { phase, fond } = this.souffle, p = poitrine(phase), q = poitrine((phase + .94) % 1);
      mettre(this.flotte, "transform", `scale(${(1 - .006 * fond * p).toFixed(3)} ${(1 + .02 * fond * p).toFixed(3)})`);
      mettre(this.bras.firstChild, "transform", `translate(0 ${d1(-1.7 * fond * q)})`);
    }
    const { balance, leve } = this.allure, assis = borner(r.assis, 0, 1.1), face = cos(r.tour * PI), plat = (abs(face) < .05 ? .05 : abs(face)) * (1 + .1 * (1 - abs(face)));
    const dx = r.dx + this.route.x, pas = this.enRoute ? this.route.pas : 0, v = this.pivot, appui = r.poids * (1 - assis), couche = max(0, abs(sin(r.rot * PI / 180)) - .3) * (this.demi + 4) * (1 - v / this.haut);
    const monte = this.hauteur + this.jambes * (1 - max(0, e) * 1.6) * (1 - assis) + abs(sin(pas)) * leve - abs(appui) * .5 + couche; // couché, il repose sur le côté
    const roulis = r.rot + sin(pas) * balance + appui * 1.5;
    mettre(this.corps, "transform", `translate(${d1(dx + appui * 2.6)} ${d1(-monte - v)}) rotate(${d1(roulis)}) translate(0 ${f(v)}) scale(${f((1 + e * .72) * plat)} ${f(1 - e)})`);
    if (this.vuDeDos !== face < 0) { this.vuDeDos = face < 0; mettre(this.dos, "visibility", face < 0 ? "visible" : "hidden"); }
    const jour = Personnage.lumiere;
    mettre(this.ombre, "transform", `translate(${f(dx + jour.dx * (this.demi * .34 + this.hauteur * .5))} 0) scale(${f(Math.max(.35, 1 - this.hauteur / 150) * jour.long)} 1)`);
    if (this.mains) this.peindreMembres(f, d1, dx, monte, r.rot + appui * 1.5, e, pas, appui, assis, plat, t);
    mettre(this.visage, "transform", `translate(${d1(r.gx)} ${d1(r.gy)}) rotate(${d1(r.penche)})`);
    for (const [c, s, arc] of [[this.gauche, -1, r.arcG], [this.droite, 1, r.arcD]]) {
      const force = Math.min(1, Math.abs(arc)), o = Math.max(.07, r.ouvert * clin * (1 - force)), sens = arc > 0 ? 1 : -.38;
      mettre(c.g, "transform", `translate(${f(s * ecart + r.ox)} ${f(r.oy)})`);
      mettre(c.oeil, "transform", `scale(${f(r.taille * (1.14 - .14 * Math.min(1, o)))} ${f(r.taille * o)})`);
      mettre(c.oeil, "opacity", f(force > .82 ? 0 : ouvrir));
      mettre(c.arc, "d", `M${f(-l * .72)} ${f(sens * 2.2)}q${f(l * .72)} ${f(-sens * h * .62)} ${f(l * 1.44)} 0`);
      mettre(c.arc, "opacity", f(borner((force - .45) * 2.6, 0, 1) * ouvrir));
      mettre(c.special, "transform", `scale(${f(Math.max(0, r.special))})`);
      mettre(c.sourcil, "transform", `translate(0 ${f(-h * .5 - 4.5 - r.leve * 2.6 - s * r.doute * 2.8)}) rotate(${f(-s * r.pente * 46)})`);
      mettre(c.sourcil, "opacity", f(borner(r.sourcil, 0, 1) * .9));
    }
    const w = Math.max(1.5, ecart * r.large), bee = Math.max(0, r.bee), y = h * (1.02 + (r.sourire < 0 ? .12 : 0) - bee * .1), c = r.sourire * h;
    const haut = y + (c - bee * h * .34) * .667, bas = y + (c + bee * h * 1.25) * .667, coin = w * (.62 + .3 * borner(bee, 0, 1));
    const k = r.travers * h * .16, bx = r.ox * .4, m = x => f(x + bx); // le sourire en coin
    mettre(this.bouche, "d", `M${m(-w)} ${f(y + k)}C${m(-w * .6)} ${f(haut + k * .6)} ${m(w * .6)} ${f(haut - k * .6)} ${m(w)} ${f(y - k)}C${m(coin)} ${f(bas - k * .6)} ${m(-coin)} ${f(bas + k * .6)} ${m(-w)} ${f(y + k)}Z`);
    mettre(this.bouche, "fill-opacity", f(borner(bee * 4, 0, .92)));
    mettre(this.joues, "opacity", f(borner(r.joues, 0, 1) * .72));
  }

  peindreMembres(f, d1, dx, monte, rot, e, pas, appui, assis, plat, t) {
    const v = this.pivot;
    mettre(this.bras, "transform", `translate(${d1(dx + appui * 2.6)} ${d1(-monte - v)}) rotate(${d1(rot)}) translate(0 ${f(v)})${plat < .98 ? ` scale(${f(plat)} 1)` : ""}`);
    this.mains.forEach((g, i) => {
      const [x, y, a] = this.m.slice(i * 3, i * 3 + 3).map(m => m.x);
      mettre(g, "transform", `translate(${d1(x * this.epaule * (1 + max(0, e) * .5))} ${d1(-y * this.haut * (1 - e * .6))}) rotate(${d1(a)})`);
    });
    const [, , , ox, oy] = this.m.map(m => m.x);
    mettre(this.objet, "transform", this.tenue === "livre" ? `translate(0 ${f(-.3 * this.haut)})` : `translate(${f(ox * this.epaule)} ${f(-oy * this.haut - 7)})`);
    if (this.jet || v > 2) { // en vol plané, les pieds suivent le corps
      this.pieds.forEach((p, i) => mettre(p, "transform", `translate(${f(dx)} ${f(-monte - v)}) rotate(${f(rot)}) translate(${f((i ? 1 : -1) * this.ecartPieds)} ${f(v + 7)}) rotate(${i ? 20 : -20})`));
      return;
    }
    // En l'air, les pieds pendent un peu plus bas que le corps ; couché, ils le suivent.
    const couche = Math.min(1, max(0, abs(rot) - 4) / 50), angle = rot * couche * PI / 180, tir = this.frappe, q = tir ? (t - tir.debut) / 300 : 1;
    if (q >= 1) this.frappe = null;
    const coup = q < 1 ? sin(min(1, q * 1.5) * PI) * tir.force : 0;
    this.pieds.forEach((p, i) => {
      const s = i ? 1 : -1, phase = pas + i * PI, tape = coup && s === tir.sens ? coup : 0, foulee = min(13, 3.4 + abs(this.route.v) * .032);
      const bx = s * this.ecartPieds * (1 + assis * .3) * (.35 + .65 * plat) + (pas ? cos(phase) * foulee * sign(this.route.v || 1) : 0) + tape * s * 17;
      const by = (pas ? max(0, sin(phase)) * (3 + this.allure.leve) : 0) + tape * 9 + (appui * s < -.5 ? (-appui * s - .5) * 3 : 0) + assis * 1.5;
      const haut = this.hauteur > 1 ? max(0, this.hauteur - 3) : 0;
      mettre(p, "transform", `translate(${f(dx + bx * Math.cos(angle))} ${f(-haut - by + bx * sin(angle) * .9)}) rotate(${f(rot * couche + (this.hauteur > 4 ? s * 14 : 0) + assis * s * 30 - tape * s * 34)})${assis > .05 ? ` scale(${f(1 + assis * .12)})` : ""}`);
    });
  }
}
