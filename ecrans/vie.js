// La vie : où chacun regarde, ce qu'il pense de ta souris, et ce qui lui passe par la tête quand il ne se passe rien.
// Personne ne regarde la même chose au même moment : chacun remarque à sa vitesse, s'intéresse, se lasse, et passe à autre chose.

import { calme, hasard, borner } from "./personnage.js";
import { son } from "./sons.js";

const { abs, hypot, sign, max, min, PI, atan2 } = Math;
const parmi = l => l[Math.floor(Math.random() * l.length)];

// ------------------------------------------------------------------ la souris, ou le doigt

export class Souris {
  constructor(hote) { Object.assign(this, { hote, x: 0, y: 0, v: 0, vx: 0, vy: 0, la: false, bougee: -1e9, entree: -1e9, partie: -1e9, points: [] }); }
  bouger(cx, cy) {
    const t = performance.now(), c = this.hote.getBoundingClientRect(), x = cx - c.left, y = cy - c.top;
    if (!this.la) { this.la = true; this.absence = t - this.partie; this.entree = t; this.points = []; }
    if (hypot(x - this.x, y - this.y) > 1.5) this.bougee = t;
    Object.assign(this, { x, y });
    this.points = [...this.points.filter(p => t - p.t < 1600), { x, y, t }];
    const d = this.points.find(p => t - p.t < 90);
    if (d && t > d.t) { this.vx = (x - d.x) / (t - d.t) * 1000; this.vy = (y - d.y) / (t - d.t) * 1000; this.v = hypot(this.vx, this.vy); }
  }
  partir() { if (this.la) { this.la = false; this.partie = performance.now(); this.v = 0; } }
  // Quand elle ne bouge plus, aucun événement ne le dit : on le constate.
  figer(t) { if (t - this.bougee > 110) this.v = this.vx = this.vy = 0; }
  get dedans() { return this.la && this.y > 0 && this.y < this.hote.clientHeight && this.x > 0 && this.x < this.hote.clientWidth; }
  // Combien de tours autour du même point, dans la dernière seconde et demie. Le signe donne le sens.
  get tours() {
    const p = this.points, n = p.length;
    if (n < 10) return 0;
    const mx = p.reduce((s, q) => s + q.x, 0) / n, my = p.reduce((s, q) => s + q.y, 0) / n;
    let total = 0, rayon = 0, avant = null;
    for (const q of p) { const a = atan2(q.y - my, q.x - mx); if (avant !== null) total += atan2(Math.sin(a - avant), Math.cos(a - avant)); avant = a; rayon += hypot(q.x - mx, q.y - my) / n; }
    return rayon > 12 && rayon < 170 ? total / (2 * PI) : 0;
  }
  // Combien d'allers-retours, dans les neuf derniers dixièmes de seconde.
  get zigzag() {
    const t = performance.now(), p = this.points.filter(q => t - q.t < 900);
    let n = 0, sens = 0, tete = p[0]?.x;
    for (const q of p) { const d = q.x - tete; if (abs(d) < 9) continue; if (sens && sign(d) !== sens) n++; sens = sign(d); tete = q.x; }
    return n;
  }
}

// ------------------------------------------------------------------ des gestes tout prêts
// { p, a, s, c, v, sens } : le personnage, l'acteur, la scène, le caractère, la vie, et le côté d'où ça vient.

const G = {
  sursaute: ({ p }) => { p.prendre("surpris", 650); p.sauter(240); p.mimer("stop", 520); son("hop"); },
  hoche: ({ p }) => { p.prendre("curieux", 1200); p.tasser(-.8); },
  recule: ({ p, v, a, sens }) => { p.prendre("peur", 900); p.mimer("stop", 800); v.ecarter(a, -sens * hasard(24, 40), 230); },
  sauteHaut: ({ p }) => { p.prendre("rire", 900); p.sauter(430); p.mimer("lever", 600); son("hop"); },
  cacheYeux: ({ p, v, a }) => { p.prendre("peur", 2100); p.mimer("yeux", 1200); v.plusTard(a, 1200, () => { p.mimer("mirettes", 800); p.prendre("gene", 900); }); },
  rougit: ({ p, v, a, sens }) => { p.prendre("gene", 2000); p.mimer("jointes", 1800); v.fixer(a, [a.px - sens * 150, 1e3], 800); v.plusTard(a, 900, () => v.fixer(a, "souris", 900)); },
  dos: ({ p, v, a }) => { p.prendre("vexe", 2800); p.retourner(true); v.plusTard(a, hasard(1500, 2600), () => { p.retourner(false); p.prendre("doute", 1100); }); son("soupir"); },
  grogne: ({ p, s, a }) => { p.prendre("vexe", 1300); p.mimer("hanches", 1200); s.dit(a, parmi(["hé !", "quoi ?", "hmpf", "doucement"])); son("non"); },
  soupire: ({ p }) => { p.prendre("blase", 1500); p.tasser(1.2); p.mimer("epaules", 700); son("soupir"); },
  cligneLent: ({ p }) => { p.cligner(620); p.prendre("serein", 1300); },
  incline: ({ p }) => { p.prendre("serein", 1400); p.mimer("jointes", 1300); p.r.rot.v += 60; p.tasser(1.6); },
  coucou: ({ p, sens }) => { p.prendre("content", 1400); p.mimer("saluer", 1300); p.secouer(sens * 60); },
  petitCoucou: ({ p }) => { p.prendre("gene", 1500); p.mimer("menotte", 1200); },
  clin: ({ p }) => { p.prendre("clin", 900); p.mimer("pouce", 900); },
  pose: ({ p, v, a }) => { p.prendre("fier", 1900); p.mimer(parmi(["muscles", "dab", "hanche"]), 1300); p.secouer(90); v.briller(a); },
  pirouette: ({ p }) => { p.prendre("content", 1300); p.retourner(false, Math.random() < .5 ? 1 : -1); p.sauter(180); son("file"); },
  tombe: ({ p, v, a, s, sens }) => { p.prendre("etourdi", 1500); p.trebucher(-sens); son("chute"); v.plusTard(a, 260, () => s.poussiere(a)); v.plusTard(a, 1500, () => { p.prendre("rire", 1300); p.mimer("pouffer", 1200); son("rire"); }); },
  renifle: ({ p, v, a, sens }) => { p.prendre("curieux", 1700); p.r.rot.but = sens * 9; v.fixer(a, "souris", 1700); v.plusTard(a, 1300, () => p.r.rot.but = 0); for (const d of [200, 420, 640]) v.plusTard(a, d, () => p.tasser(.55)); },
  touche: ({ p, v, a, s }) => { v.fixer(a, "souris", 1400); p.prendre("malin", 1300); const m = s.souris; p.mimer("tenir", 420, [(m.x - a.px) / s.echelle, (s.y - m.y) / s.echelle, m.x > a.px ? 1 : -1]); v.plusTard(a, 260, () => { if (s.souris.dedans) { s.onde(m.x, m.y); son("tic"); } }); },
  saisit: ({ p, v, a, s }) => { // il essaie de l'attraper, et la rate
    const m = s.souris;
    v.fixer(a, "souris", 1500);
    p.prendre("malin", 600);
    p.tasser(2);
    v.plusTard(a, 240, () => { p.sauter(borner((s.y - m.y) * 4 - p.haut * 2, 170, 480)); p.mimer("tenir", 460, [(m.x - a.px) / s.echelle, (s.y - m.y) / s.echelle, 0, .3]); son("hop"); });
    v.plusTard(a, 800, () => { p.prendre(parmi(["rire", "doute", "vexe"]), 1100); s.dit(a, parmi(["raté", "presque", "encore !"])); });
  },
  montre: ({ p, v, a, s, sens }) => { v.fixer(a, "souris", 1500); p.prendre("surpris", 900); const g = sens < 0 ? -1 : 1; p.mimer("tenir", 1200, [g * (p.epaule + 12), p.haut * .62, g]); for (const b of s.la) if (b !== a) v.fixer(b, "souris", 1300, b.c.delai()); },
  suitDuNez: ({ p, v, a }) => { v.fixer(a, "souris", 2600); p.prendre("attentif", 2400); p.r.penche.v += 60; },
  leveLaMain: ({ p, v, a }) => { p.prendre("content", 1000); p.mimer("lever", 700); v.plusTard(a, 650, () => p.prendre("fou", 700)); },
  regardeAilleurs: ({ p, v, a, sens }) => { p.prendre("blase", 1500); v.fixer(a, [a.px - sens * 220, hasard(20, 90)], 1600); },
  siffle: ({ p, v, a, s }) => { p.prendre("malin", 1700); p.mimer("frottees", 1500); v.fixer(a, [a.px + hasard(-90, 90), 0], 1500); s.symbole(a, "♪"); v.plusTard(a, 600, () => s.symbole(a, "♫")); },
  frissonne: ({ p, v, a }) => { p.prendre("peur", 900); for (let i = 0; i < 6; i++) v.plusTard(a, i * 70, () => p.secouer(i % 2 ? 90 : -90)); },
  approche: ({ p, v, a, sens }) => { v.fixer(a, "souris", 2200); p.prendre("curieux", 1900); v.ecarter(a, sens * hasard(16, 34), 80); },
};

// Ce que chacun fait, selon ce que fait la souris. Le même geste ne revient pas deux fois de suite.
const REACTIONS = {
  // Elle lui fonce dessus.
  surgit: {
    pile: ["sauteHaut", "sursaute", "saisit"], reveur: ["sursaute", "hoche"], curieux: ["sursaute", "suitDuNez", "saisit"], timide: ["cacheYeux", "recule", "frissonne", "dos"],
    farceur: ["tombe", "saisit", "sauteHaut"], grognon: ["grogne", "dos", "soupire"], star: ["sursaute", "pose", "grogne"], zen: ["cligneLent", "hoche"],
  },
  // Elle s'approche doucement et reste là.
  approche: {
    pile: ["coucou", "leveLaMain", "saisit", "pirouette", "touche"], reveur: ["hoche", "petitCoucou", "regardeAilleurs", "suitDuNez"], curieux: ["renifle", "touche", "approche", "suitDuNez", "montre"], timide: ["rougit", "recule", "petitCoucou", "cacheYeux"],
    farceur: ["saisit", "clin", "siffle", "touche", "tombe"], grognon: ["regardeAilleurs", "grogne", "soupire", "dos"], star: ["pose", "clin", "pirouette", "coucou"], zen: ["incline", "cligneLent", "petitCoucou"],
  },
  // Elle s'agite sans raison.
  secoue: {
    pile: ["leveLaMain", "pirouette", "sauteHaut"], reveur: ["hoche"], curieux: ["suitDuNez", "montre"], timide: ["frissonne", "cacheYeux"],
    farceur: ["leveLaMain", "tombe", "saisit"], grognon: ["soupire", "grogne", "dos"], star: ["regardeAilleurs", "soupire"], zen: ["cligneLent"],
  },
  // Elle s'en va, après s'être occupée d'eux.
  part: {
    pile: ["coucou"], reveur: ["petitCoucou"], curieux: ["suitDuNez", "coucou"], timide: ["petitCoucou"], farceur: ["clin", "siffle"], grognon: ["regardeAilleurs", "petitCoucou"], star: ["dos", "soupire"], zen: ["incline"],
  },
  revient: {
    pile: ["leveLaMain", "sauteHaut"], reveur: ["hoche", "petitCoucou"], curieux: ["coucou", "montre"], timide: ["petitCoucou", "rougit"], farceur: ["coucou", "clin"], grognon: ["regardeAilleurs", "hoche"], star: ["pose", "coucou"], zen: ["incline"],
  },
};
// Timide mais apprivoisé, grognon mais conquis : la confiance change le répertoire.
const CONFIANT = { timide: ["petitCoucou", "approche", "rougit", "coucou"], grognon: ["petitCoucou", "hoche", "soupire", "touche"], reveur: ["coucou", "approche", "suitDuNez"], zen: ["incline", "coucou"], curieux: ["touche", "coucou", "renifle"] };
const MEFIANT = ["recule", "dos", "regardeAilleurs", "cacheYeux"];

// Quand on le touche, coup après coup : l'humeur, le geste, et ce qu'il dit parfois.
const TAPES = {
  pile: [["content", "lever"], ["rire", "ventre"], ["fou", "rouler", "encore !"], ["etoiles", "lever"], ["surpris", "stop", "ouh là"]],
  reveur: [["surpris", "joues", "hein ?"], ["content", "saluer"], ["rire", "ventre"], ["doute", "gratter"], ["boude", "hanches"]],
  curieux: [["curieux", "menton"], ["content", "saluer"], ["rire", "ventre"], ["surpris", "montrer"], ["malin", "frotter"]],
  timide: [["surpris", "joues"], ["gene", "jointes"], ["gene", "yeux"], ["peur", "stop"], ["triste", "yeux"]],
  farceur: [["clin", "pouce"], ["rire", "pouffer"], ["fou", "ventre"], ["malin", "frotter", "à moi"], ["surpris", "joues"]],
  grognon: [["doute", "hanches", "oui ?"], ["blase", "croises"], ["vexe", "hanches", "ça suffit"], ["rire", "pouffer"], ["vexe", "stop", "stop !"]],
  star: [["clin", "saluer"], ["fier", "hanche"], ["malin", "dab"], ["vexe", "stop", "pas la coque"], ["boude", "croises"]],
  zen: [["serein", "jointes"], ["content", "menotte"], ["content", "jointes"], ["rire", "ventre"], ["serein", "stop"]],
};
const CHOCS = { pile: ["rire", "encore !"], reveur: ["surpris", "hein ?"], curieux: ["surpris", null], timide: ["peur", null], farceur: ["fou", null], grognon: ["vexe", "hé !"], star: ["vexe", "ma coque !"], zen: ["serein", null] };

// ------------------------------------------------------------------ la vie de la troupe

export class Vie {
  constructor(scene) { Object.assign(this, { scene, souris: scene.souris, prochain: 0 }); }

  // Attendre un peu, sauf si on l'a dérangé entre-temps.
  plusTard(a, ms, faire) { const n = a.no; setTimeout(() => { if (a.no === n && a.g.isConnected && !a.perso.tenu && !a.perso.jet) faire(); }, ms); }
  deranger(a) { a.no = (a.no || 0) + 1; a.perso.r.rot.but = a.perso.tenu ? a.perso.r.rot.but : 0; a.perso.retourner(false); }
  // Regarder quelque chose un moment. quoi : [x, y], "souris", "balle", "toi", ou un autre acteur.
  fixer(a, quoi, ms = 1200, delai = 0) { if (delai) return void setTimeout(() => this.fixer(a, quoi, ms), delai); a.att = { quoi, fin: performance.now() + ms, force: true }; this.scene.tourner(); }
  ecarter(a, d, vitesse) {
    const p = a.perso, [g, dr] = p.bornes || [-60, 60];
    p.marcher(borner(p.route.x + d, max(-60, g + p.demi), min(60, dr - p.demi)), vitesse);
    this.plusTard(a, 1700 + a.c.patience * 1500, () => this.scene.rappeler(a, 80));
  }
  briller(a) { const s = this.scene; if (calme.matches) return; s.etincelles(a.px + a.perso.demi * s.echelle * hasard(.4, .9), s.y - a.perso.haut * s.echelle * hasard(.7, 1), 4); }

  jouer(a, nom, sens = 1) {
    if (!G[nom] || !a.present || calme.matches) return;
    this.deranger(a);
    if (a.perso.assis && nom !== "cligneLent" && nom !== "suitDuNez") a.perso.asseoir(false);
    G[nom]({ a, p: a.perso, s: this.scene, c: a.c, v: this, sens });
  }
  reagir(a, quoi, sens) {
    const c = a.c;
    let liste = REACTIONS[quoi][c.cle] || ["hoche"];
    if (quoi === "approche") liste = c.confiance > .66 && CONFIANT[c.cle] ? CONFIANT[c.cle] : c.confiance < .16 ? MEFIANT : liste;
    const pris = c.choisir(liste.map(n => [1, n]));
    if (pris) this.plusTard(a, c.delai(quoi === "surgit" ? .5 : .9), () => this.jouer(a, pris[1], sens));
  }

  // ---------------------------------------------------------- le regard

  // Ce qu'il va regarder maintenant : ça dépend de ce qui se passe, de ses goûts, et de sa lassitude.
  choisir(a, t) {
    const s = this.scene, c = a.c, m = this.souris, gout = { souvent: 2.1, parfois: 1, jamais: 0 }[s.reglages.souris] ?? 1, recente = m.la ? max(0, 1 - (t - m.bougee) / 5200) : 0;
    const pres = m.la ? max(0, 1 - hypot(m.x - a.px, m.y - s.y + 50) / 420) : 0, eux = s.la.filter(b => b !== a), acteur = s.theatre.piece?.acteurs.find(b => b !== a);
    const choix = [
      ["souris", (.25 + c.flair * 2.1) * recente * (1 - (a.lasse || 0)) * (.55 + pres * 1.7 + (m.dedans ? .4 : 0)) * gout, [700, 2600]],
      ["balle", .34 + c.nerf * .25, [500, 1500]],
      ["toi", .3 + c.coeur * .3 + (c.cle === "star" ? .8 : 0) - (c.cle === "timide" ? .2 : 0) + c.confiance * .4, [700, 2300]],
      ["loin", .45 + (c.cle === "reveur" ? 1.7 : 0) + c.ennui * .5, [700, 2800]],
      ["titre", t - (s.titreChange || -1e9) < 2600 ? 1.5 : .1, [600, 1300]],
      ...eux.map(b => [b, .22 + c.amitie(b.id) * .5 + (b === acteur ? 1.6 : 0) + (b.perso.passager ? .5 : 0), [600, 1900]]),
    ];
    let n = Math.random() * choix.reduce((q, [, p]) => q + max(0, p), 0);
    const [quoi, , [bas, haut]] = choix.find(([, p]) => (n -= max(0, p)) <= 0) || choix[1];
    const avant = a.att?.quoi;
    a.att = { quoi: quoi === "loin" ? [borner(a.px + hasard(-260, 260), 0, s.hote.clientWidth), hasard(0, s.y - 60)] : quoi, fin: t + hasard(bas, haut) * (.6 + c.patience * .9) };
    if (avant !== quoi && Math.random() < .4) a.perso.cligner(hasard(120, 190)); // on cligne souvent en changeant de regard
  }
  point(a) {
    const s = this.scene, q = a.att?.quoi;
    if (Array.isArray(q)) return q;
    if (q === "souris") return [this.souris.x, this.souris.y];
    if (q === "balle") return s.xyBalle;
    if (q === "titre") return [s.hote.clientWidth / 2, s.ciel * .45];
    if (q?.perso) return q.present ? [q.px, s.y + (q.perso.oeilY - q.perso.hauteur) * s.echelle] : null;
    return null; // « toi » : droit devant
  }

  // À chaque image : chacun a ses yeux.
  viser(t) {
    const s = this.scene, bille = s.bille, vol = s.vols.at(-1), objet = vol ? vol.pos : bille.mode !== "pose" && bille.vitesse > 45 ? s.xyBalle : null, cle = vol || (objet && bille.mode + (bille.vol?.nom || ""));
    if (cle !== this.enVol) { this.enVol = cle; if (cle) for (const a of s.la) a.voit = t + a.c.delai(.55) + (a.c.cle === "reveur" && Math.random() < .4 ? 900 : 0); }
    for (const a of s.acteurs.values()) {
      const p = a.perso;
      if (p.base === "dort" && !p.passager) { p.regarderVers(0, 2); continue; }
      const coup = a.coup?.fin > t ? a.coup.point : null, force = a.att?.force && a.att.fin > t;
      p.fixe = !!(coup || objet || force); // sinon il regarde où il marche
      if (p.enRoute && !p.fixe) continue;
      if (t > (a.prochainPoint || 0)) { // l'œil suit par petits bonds
        a.prochainPoint = t + 40 + (1 - a.c.nerf) * 110;
        if (!coup && !(objet && t > (a.voit || 0)) && !(a.att?.fin > t)) this.choisir(a, t);
        a.vu = coup || (s.salive ? [this.souris.x, this.souris.y] : objet && t > (a.voit || 0) ? objet : this.point(a));
        if (t > (a.prochainFremi || 0)) { a.prochainFremi = t + hasard(350, 1300); a.fremi = [hasard(-7, 7), hasard(-5, 5)]; }
      }
      if (!a.vu) { p.regarderVers((a.fremi?.[0] || 0) * .06, (a.fremi?.[1] || 0) * .06); continue; }
      const [fx, fy] = a.fremi || [0, 0], dx = a.vu[0] + fx - a.px, dy = a.vu[1] + fy - (s.y + (p.oeilY - p.hauteur) * s.echelle), n = hypot(dx, dy) || 1, k = min(1, n / 90);
      p.regarderVers(dx / n * k * p.amplitude, dy / n * k * p.amplitude * .8);
    }
  }

  // ---------------------------------------------------------- la souris vue par eux

  // Huit fois par seconde.
  sentir(t) {
    const s = this.scene, m = this.souris, dt = min(.4, (t - (this.avant || t)) / 1000);
    this.avant = t;
    m.figer(t);
    if (calme.matches) return;
    let bouge = false;
    for (const a of s.la) {
      const suit = a.att?.quoi === "souris" && m.la;
      // À force de la suivre, il se lasse. Ailleurs, l'envie revient.
      a.lasse = borner((a.lasse || 0) + (suit ? dt / (3 + a.c.flair * 9 + a.c.patience * 4) : -dt / 9), 0, 1);
      if (suit && a.lasse > .96) { a.att.fin = 0; a.lasse = 1; if (a.perso.base === "calme" && !a.perso.passager && Math.random() < .25 && s.libre(a)) this.jouer(a, "regardeAilleurs", sign(m.x - a.px)); }
      if (!(a.att?.fin > t)) bouge = true;
    }
    if (bouge) s.tourner();
    if (s.reglages.souris === "jamais" || s.occupee) { m.dessus = null; return; }
    if (!m.la) { if (m.absence !== null && t - m.partie > 260 && !this.dite) { this.dite = true; this.auRevoir(t); } return; }
    if (this.dite) { this.dite = false; if (m.absence > 25000) this.bonjour(); }

    const tours = m.dedans ? m.tours : 0, zig = m.dedans ? m.zigzag : 0;
    for (const a of s.la) {
      const p = a.perso, e = s.echelle, dx = abs(m.x - a.px) - p.demi * e, dy = max((s.y - (p.haut + p.jambes + p.hauteur) * e) - m.y, m.y - s.y - 8), d = max(dx, dy), sens = sign(m.x - a.px) || 1;
      const avant = a.dSouris ?? 999, dessus = d < 2 && m.dedans;
      a.dSouris = d;
      if (d > 190) a.loinDepuis ||= t; else if (a.loinDepuis && t - a.loinDepuis < 60) a.loinDepuis = 0;
      if (!s.libre(a)) { a.pres = 0; continue; }
      // Chatouilles : des allers-retours rapides sur lui.
      if (dessus && zig >= 4) { this.chatouiller(a, sens, t); a.pres = 0; continue; }
      if (a.rire && t - a.rire > 700) this.finirRire(a);
      if (t < (a.tranquille || 0)) { if (d > 70) a.pres = 0; continue; }
      if (m.v > 1300 && d < 60 && avant > 90) { a.tranquille = t + hasard(1600, 3600); a.c.ressentir("peur"); this.reagir(a, "surgit", sens); continue; }
      if (d < 34 && m.v < 420 && m.dedans) {
        a.pres ||= t;
        if (t - a.pres > 260 + (1 - a.c.flair) * 700 && !a.salue) { a.salue = true; a.tranquille = t + 1800 + a.c.patience * 2200; this.reagir(a, "approche", sens); }
      } else if (d > 80) { a.pres = 0; a.salue = false; }
    }
    // Des ronds dans l'air : ceux qui suivent des yeux finissent par avoir le tournis.
    if (abs(tours) >= 2.3 && t > (this.apresTours || 0)) {
      this.apresTours = t + 5200;
      m.points = [];
      for (const a of s.la) if (s.libre(a)) this.plusTard(a, a.c.delai(), () => {
        if (a.c.cle === "zen") return this.jouer(a, "cligneLent");
        if (a.c.cle === "pile" || a.c.cle === "farceur") { this.deranger(a); a.perso.prendre("fou", 1600); a.perso.retourner(false, sign(tours) * 3); return; }
        a.perso.prendre("etourdi", 1700);
        for (let i = 0; i < 4; i++) this.plusTard(a, i * 260, () => a.perso.secouer(i % 2 ? 90 : -90));
      });
    } else if (zig >= 6 && t > (this.apresSecousse || 0) && !s.la.some(a => a.dSouris < 2)) {
      this.apresSecousse = t + 4200;
      for (const a of s.la) if (s.libre(a) && Math.random() < .8) this.reagir(a, "secoue", sign(m.x - a.px) || 1);
    }
    // Elle ne bouge plus, là, au milieu d'eux : ça intrigue.
    if (m.dedans && t - m.bougee > 4200 && t > (this.apresCurseur || 0) && !s.theatre.piece && m.y > 26) {
      const qui = s.la.filter(a => s.libre(a)).map(a => [a, a.c.flair * .6 + a.c.audace * .4 + a.c.malice * .3 + Math.random() * .6 - min(1, abs(a.px - m.x) / 700)]).sort((x, y) => y[1] - x[1])[0];
      this.apresCurseur = t + hasard(26000, 60000);
      if (qui && qui[1] > .35) s.theatre.jouer(qui[0].c.malice + qui[0].c.nerf > 1.15 && Math.random() < .6 ? "accroche" : "enquete", [qui[0]]);
    }
  }

  chatouiller(a, sens, t) {
    const p = a.perso, c = a.c;
    if (!a.rire) { this.deranger(a); a.debutRire = t; a.c.ressentir("chatouille"); }
    a.rire = t;
    const depuis = t - a.debutRire, tient = { grognon: 1100, zen: 900, star: 450 }[c.cle] || 0; // certains se retiennent
    if (depuis < tient) { p.prendre(c.cle === "zen" ? "serein" : "vexe", 500); p.mimer("croises", 500); p.secouer(hasard(-60, 60)); return; }
    p.prendre(depuis > 1500 ? "fou" : "rire", 520);
    p.mimer(depuis > 1500 ? "ventre" : parmi(["ventre", "stop", "pouffer"]), 480);
    p.secouer(hasard(120, 260) * (Math.random() < .5 ? -1 : 1));
    p.r.dx.v += -sens * hasard(30, 90);
    p.tasser(hasard(.4, 1.3));
    c.peiner(.05);
    if (t > (a.prochainHa || 0)) { a.prochainHa = t + hasard(420, 800); this.scene.symbole(a, parmi(["ha", "hi hi", "ha ha"]), 13); son("rire"); }
    if (depuis > 2600 && !a.couche) { a.couche = true; p.trebucher(-sens); son("chute"); this.scene.poussiere(a); this.scene.surSurprise?.("chatouilles"); }
  }
  finirRire(a) {
    const p = a.perso, long = a.rire - a.debutRire > 1500;
    a.rire = 0;
    a.couche = false;
    a.tranquille = performance.now() + 2600;
    a.salue = true;
    p.prendre(a.c.cle === "grognon" ? "gene" : long ? "repu" : "content", 1500);
    if (long) { p.mimer("ventre", 900); this.scene.dit(a, a.c.cle === "grognon" ? "même pas ri" : "ouf"); }
  }
  auRevoir(t) {
    const s = this.scene, m = this.souris;
    if (m.partie - m.entree < 6000) return;
    const vus = s.la.filter(a => s.libre(a) && (a.dSouris < 320 || a.c.cle === "star"));
    for (const a of vus) if (Math.random() < .3 + a.c.coeur * .4) this.reagir(a, "part", sign(m.x - a.px) || 1);
  }
  bonjour() { for (const a of this.scene.la) if (this.scene.libre(a) && Math.random() < .75) { a.c.ressentir("salut"); this.reagir(a, "revient", sign(this.souris.x - a.px) || 1); } }

  // Un clic par terre, là où il n'y a personne : on l'appelle.
  appeler(x) {
    const s = this.scene, o = s.theatre.piece, libres = s.la.filter(a => s.libre(a));
    s.onde(x, s.y);
    if (o?.nom === "viens") { o.cible = x; return; } // il est déjà en route : il change de cap
    for (const a of s.la) this.fixer(a, [x, s.y - 20], 1300, a.c.delai());
    const qui = libres.map(a => [a, a.c.confiance + a.c.flair * .5 + a.c.audace * .4 + Math.random() * .5 - abs(a.px - x) / 900]).sort((p, q) => q[1] - p[1])[0]?.[0];
    if (qui && !s.theatre.piece) s.theatre.jouer("viens", [qui], x);
  }
  // Un clic en l'air : tout le monde regarde, et les plus vifs essaient de toucher.
  montrer(x, y) {
    const s = this.scene;
    s.onde(x, y);
    for (const a of s.la) if (s.libre(a)) {
      this.fixer(a, [x, y], 1500, a.c.delai());
      if (abs(a.px - x) < 110 && Math.random() < a.c.nerf * a.c.audace) this.plusTard(a, a.c.delai(1.4), () => { a.perso.prendre("malin", 900); a.perso.sauter(330); a.perso.mimer("tenir", 420, [(x - a.px) / s.echelle, min(a.perso.haut * 1.5, (s.y - y) / s.echelle), sign(x - a.px) || 1]); });
      else if (a.c.flair > .6) this.plusTard(a, a.c.delai(2), () => a.perso.prendre("curieux", 1000));
    }
  }

  // ---------------------------------------------------------- les toucher, les cogner

  taper(a, n) {
    const p = a.perso, c = a.c, [humeur, geste, mot] = TAPES[c.cle][min(n, 5) - 1];
    this.deranger(a);
    c.ressentir(n > 4 ? "insiste" : "tapote");
    son(humeur === "vexe" || humeur === "boude" ? "non" : n < 3 ? "boing" : "rire");
    p.prendre(humeur, 1150);
    p.mimer(geste, 1050);
    if (c.cle === "zen") p.tasser(1.4); else { p.sauter((130 + n * 22) * (.7 + c.nerf * .5)); p.secouer((Math.random() < .5 ? -1 : 1) * (60 + c.nerf * 90)); }
    if (mot && Math.random() < .65) this.scene.dit(a, mot);
    this.fixer(a, "toi", 1100);
  }
  heurte(a, force, dessus) {
    const p = a.perso, [humeur, mot] = CHOCS[a.c.cle];
    if (p.base === "dort" || !a.present) { p.prendre("boude", 1000); return; }
    p.prendre(force > 620 ? "etourdi" : humeur, 1000);
    p.mimer(dessus ? "gratter" : humeur === "vexe" ? "hanches" : "joues", 900);
    if (mot && force > 200 && Math.random() < .5) this.scene.dit(a, mot);
  }
  // Ceux qui ne jouent pas regardent la passe à leur façon.
  assister(a, b, total) {
    for (const c of this.scene.la) if (c !== a && c !== b) this.plusTard(c, c.c.delai(), () => {
      c.perso.prendre(c.c.cle === "grognon" ? "blase" : c.c.nerf > .6 ? "etoiles" : "attentif", total * 1000 + 200);
      if (c.c.nerf > .5) this.plusTard(c, total * 1000, () => c.perso.mimer("applaudir", 700));
    });
  }

  // ---------------------------------------------------------- ce qui lui passe par la tête

  // Les petites choses du corps : un appui, une posture, s'asseoir. Elles ne coûtent rien et ne s'arrêtent jamais.
  remuer(a, t) {
    const p = a.perso, c = a.c;
    if (t > (a.prochainAppui || 0)) {
      a.prochainAppui = t + hasard(1700, 5200) * (.55 + c.patience * .8);
      if (!p.enRoute && !p.assis) { const x = Math.random() < .3 ? 0 : hasard(.55, 1) * (p.r.poids.but > 0 ? -1 : 1); p.r.poids.but = x; p.reveiller(); }
    }
    if (t > (a.prochainePosture || 0)) { a.prochainePosture = t + hasard(7000, 19000); p.posture = c.ennui > .7 && Math.random() < .5 ? "ballants" : parmi(c.postures); p.reveiller(); }
    // Fatigué ou patient, il finit par s'asseoir. Il se relève quand il a mieux à faire.
    if (!p.assis && !p.passager && t > (a.prochaineAssise || 0) && Math.random() < .014 * (1.6 - c.force) * (.4 + c.patience)) { a.prochaineAssise = t + hasard(30000, 70000); a.debout = t + hasard(9000, 26000) * (.5 + c.patience); p.asseoir(true); }
    if (p.assis && t > (a.debout || 0) && !p.passager) p.asseoir(false);
  }

  idee(a) {
    const s = this.scene, p = a.perso, c = a.c, h = new Date().getHours(), nuit = s.moment === "nuit", jour = s.moment === "jour";
    const amis = s.la.filter(b => b !== a && s.libre(b)).sort((x, y) => c.amitie(y.id) - c.amitie(x.id) + hasard(-.5, .5)), ami = amis[0];
    if (p.base === "somnole") { // la tête tombe, et se relève d'un coup
      if (Math.random() < .5) { p.prendre("baille", 1400); if (ami) this.plusTard(ami, 1500, () => ami.perso.base === "somnole" && ami.perso.prendre("baille", 1400)); }
      else { p.r.penche.v += 70; p.tasser(2.2); this.plusTard(a, 620, () => { p.prendre("surpris", 260); p.tasser(-1.6); }); }
      return;
    }
    if (p.base !== "calme") return;
    const debout = 1 - (p.assis ? .8 : 0), n = c.nerf, dit = (...x) => s.dit(a, parmi(x));
    const idees = [
      // Les gestes de tout le monde, en plus ou moins grand
      [1.1, "autour", () => { this.fixer(a, [a.px - 200, s.y - hasard(20, 150)], 650); this.plusTard(a, 650, () => this.fixer(a, [a.px + 200, s.y - hasard(20, 150)], 750)); }],
      [1 - n * .5, "etirer", () => { p.prendre("serein", 1700); p.mimer("etirer", 1500); p.tasser(-1.8); this.plusTard(a, 1500, () => { p.tasser(1.4); p.prendre("content", 700); }); c.force = min(1, c.force + .08); }],
      [.6, "gratter", () => { p.prendre("doute", 1300); p.mimer("gratter", 1200); }],
      [.7, "essuyer", () => { p.prendre("concentre", 1900); p.mimer("essuyer", 1700); this.plusTard(a, 1750, () => { p.prendre("fier", 900); this.briller(a); }); }],
      [.5, "heure", () => { const d = new Date(); p.afficher("texte", 1900, String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")); p.mimer("montrer", 1500); this.plusTard(a, 1950, () => { if (h >= 23 || h < 5) { p.prendre("surpris", 900); dit("si tard ?"); } }); }],
      [.35, "eternuer", () => s.eternuer(a)],
      [c.force < .45 ? 1.6 : .2, "bailler", () => { p.prendre("baille", 1300); p.tasser(-1.6); if (ami) this.plusTard(ami, 1300, () => Math.random() < .6 && ami.perso.prendre("baille", 1200)); }],
      [.7 * debout, "sautiller", () => { p.prendre("content", 1100); p.sauter(150); this.plusTard(a, 360, () => p.sauter(130)); }],
      [.8 * debout, "fredonner", () => { p.prendre(c.cle === "zen" ? "serein" : "content", 2300); for (let i = 0; i < 4; i++) this.plusTard(a, i * 480, () => { p.secouer(i % 2 ? -80 : 80); if (i % 2 === 0) s.symbole(a, parmi(["♪", "♫"])); }); }],
      // Le ciel
      [(jour ? 1 : 0) * (.3 + (c.cle === "reveur" ? 2.6 : 0)), "nuages", () => { p.prendre("reve", 3600); this.fixer(a, [a.px + 70, 12], 3400); this.plusTard(a, 1500, () => dit("un mouton", "un cœur", "un poisson", "une patate")); }],
      [(nuit ? 1 : 0) * (.4 + (c.cle === "reveur" ? 2.4 : 0) + c.coeur * .4), "etoiles", () => { p.prendre("reve", 3400); p.mimer("compter", 2600); for (let i = 0; i < 4; i++) this.plusTard(a, i * 640, () => { this.fixer(a, [a.px + hasard(-150, 150), hasard(6, 60)], 640); if (i < 3) dit(["un", "deux", "trois"][i]); }); }],
      // Ce qui ne ressemble qu'à lui
      [c.cle === "pile" ? 3 : 0, "courir", () => { const d = (Math.random() < .5 ? -1 : 1) * hasard(34, 56); p.prendre("fou", 1700); p.marcher(d, 330).then(() => p.marcher(-d * .6, 360)).then(() => p.marcher(0, 300)); }],
      [c.cle === "pile" ? 2.2 : 0, "tapeDuPied", () => { p.prendre("attentif", 1800); p.mimer("poings", 1700); for (let i = 0; i < 7; i++) this.plusTard(a, i * 190, () => p.shooter(1, .32)); }],
      [c.cle === "pile" || c.cle === "star" ? 1.6 * debout : .15, "pirouette", () => this.jouer(a, "pirouette")],
      [c.cle === "reveur" ? 1.8 : 0, "perdu", () => { p.prendre("reve", 2600); p.marcher(hasard(-46, 46), 45).then(() => { p.prendre("surpris", 700); dit("ah oui…", "où j'en étais ?"); this.plusTard(a, 900, () => s.rappeler(a, 60)); }); }],
      [c.cle === "curieux" ? 2.4 : 0, "loupe", () => { p.prendre("curieux", 2100); this.fixer(a, [a.px + hasard(-30, 30), s.y + 20], 2000); p.tasser(2); p.r.rot.but = hasard(-12, 12); this.plusTard(a, 1700, () => { p.r.rot.but = 0; p.prendre(parmi(["surpris", "content"]), 800); dit("oh !", "intéressant", "tiens"); }); }],
      [c.cle === "curieux" ? 1.6 : .2, "ecoute", () => { p.prendre("attentif", 1900); p.mimer("saluer", 1); p.mimer("chef", 1500); p.r.penche.v += 90; }],
      [c.cle === "timide" ? 2 : 0, "seCache", () => this.jouer(a, "cacheYeux", 1)],
      [c.cle === "timide" ? 1.6 : 0, "berce", () => { p.prendre("serein", 2600); p.mimer("bercer", 2500); for (let i = 0; i < 5; i++) this.plusTard(a, i * 500, () => p.secouer(i % 2 ? -44 : 44)); }],
      [c.cle === "farceur" ? 2.4 : 0, "mijote", () => { p.prendre("malin", 2100); p.mimer("frotter", 1900); this.fixer(a, ami || "toi", 1800); this.plusTard(a, 1300, () => dit("hé hé", "j'ai une idée")); }],
      [c.cle === "farceur" ? 1.8 * debout : 0, "fausseChute", () => this.jouer(a, "tombe", Math.random() < .5 ? -1 : 1)],
      [c.cle === "farceur" ? 1.4 : 0, "grimace", () => { p.prendre("fou", 1500); p.mimer("rouler", 1400); this.fixer(a, "toi", 1500); }],
      [c.cle === "grognon" ? 2.6 : 0, "soupir", () => this.jouer(a, "soupire")],
      [c.cle === "grognon" ? 1.6 : 0, "marmonne", () => { p.prendre("vexe", 1700); for (let i = 0; i < 6; i++) this.plusTard(a, i * 170, () => p.parler()); dit("gnagnagna", "de mon temps…", "et la lumière ?"); }],
      [c.cle === "grognon" && !(this.souris.la && this.souris.dedans) ? 2 : 0, "sourireSecret", () => { this.fixer(a, [a.px - 160, s.y - 40], 600); this.plusTard(a, 620, () => { this.fixer(a, "toi", 1900); p.prendre("content", 1500); this.plusTard(a, 1350, () => p.prendre("surpris", 260)); this.plusTard(a, 1650, () => p.prendre("vexe", 800)); }); }],
      [c.cle === "star" ? 2.6 : 0, "poser", () => this.jouer(a, "pose")],
      [c.cle === "star" ? 1.7 : 0, "miroir", () => { p.prendre("fier", 2100); p.mimer("coude", 1900); this.fixer(a, "toi", 2000); p.r.penche.v += 60; this.plusTard(a, 900, () => { p.r.penche.v -= 120; this.briller(a); }); }],
      [c.cle === "zen" ? 2.6 : 0, "mediter", () => { p.asseoir(true); a.debout = performance.now() + 9000; p.prendre("serein", 6500); p.mimer("jointes", 6500); this.plusTard(a, 3200, () => s.symbole(a, "om", 12)); }],
      [c.cle === "zen" ? 1.4 : 0, "respirer", () => { p.prendre("serein", 4200); p.mimer("bercer", 4000); p.souffler(.6, 2); this.plusTard(a, 4200, () => dit("ahh")); }],
      // Avec toi
      [.35 + c.confiance * .9 + c.coeur * .3, "bonjourToi", () => { this.fixer(a, "toi", 2200); p.prendre(c.confiance > .7 ? "amoureux" : "content", 1500); p.mimer(c.confiance > .7 ? "coeur" : c.audace < .3 ? "menotte" : "saluer", 1400); }],
      // Avec les autres
      ...ami ? [
        [1.2 + c.amitie(ami.id), "complices", () => { this.fixer(a, ami, 2000); this.fixer(ami, a, 1600, ami.c.delai(1.6)); this.plusTard(a, 800, () => p.prendre("content", 1100)); this.plusTard(ami, 1050, () => { ami.perso.prendre(ami.c.cle === "grognon" ? "blase" : "content", 1100); c.sympathiser(ami.id, .015); }); }],
        [c.malice * 1.5, "clinAmi", () => { this.fixer(a, ami, 1300); p.prendre("clin", 900); this.plusTard(ami, 640, () => { ami.perso.prendre(ami.c.cle === "timide" ? "gene" : "rire", 900); ami.perso.secouer(70); }); }],
        [.7 + c.flair * .4, "imite", () => { const g = parmi(["muscles", "danse", "hanches", "etirer", "lever"]); ami.perso.mimer(g, 1500); ami.perso.prendre("content", 1400); this.fixer(a, ami, 2400); this.plusTard(a, 520, () => { p.mimer(g, 1500); p.prendre("rire", 1400); }); this.plusTard(ami, 1200, () => { this.fixer(ami, a, 1100); ami.perso.prendre(ami.c.cle === "grognon" ? "vexe" : "rire", 1100); }); }],
        [c.coeur * .8, "bisou", () => { this.fixer(a, ami, 1500); p.prendre("amoureux", 1200); s.coeur(a.px, s.y - p.haut * s.echelle * .8); this.plusTard(ami, 900, () => { ami.perso.prendre(ami.c.audace < .4 || ami.c.cle === "grognon" ? "gene" : "amoureux", 1500); }); c.sympathiser(ami.id, .03); }],
        [c.cle === "grognon" ? 1 : 0, "rouspete", () => { this.fixer(a, ami, 1500); p.prendre("vexe", 1300); p.mimer("montrer", 1000); dit("chut", "du calme"); this.plusTard(ami, 500, () => { ami.perso.prendre(ami.c.audace > .7 ? "malin" : "peur", 1100); }); }],
      ] : [],
    ];
    const pris = c.choisir(idees);
    if (pris) { this.deranger(a); pris[2](); c.ennui = max(0, c.ennui - .12); }
  }
}
