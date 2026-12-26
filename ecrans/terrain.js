// Le terrain : qui lance, qui rattrape, qui court après la balle quand elle s'échappe.
// Une passe est un vrai lancer. On choisit une façon de jouer, physique.js calcule la vitesse qu'il faut, et la balle fait le reste.

import { calme, hasard, borner } from "./personnage.js";
import { RAYON } from "./balle.js";
import { G, viser, rouler, prevoir } from "./physique.js";
import { son } from "./sons.js";

const { abs, sign, min, max, sqrt, hypot } = Math;

// ------------------------------------------------------------------ les façons de jouer
// Chacune rend ses étapes, ou null si la balle ne peut pas le faire ici. f : tout va plus vite quand la partie s'emballe.
// o.main : là où le lanceur la tient. o.but : là où l'autre l'attend. o.sens : 1 vers la droite.

const FIGURES = {
  cloche: { faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: .8, w: -4 })] },
  tendue: { cri: "Missile !", faire: o => [o.pied(o.ici, o.but, { duree: .4, w: -14 })] },
  lob: { cri: "Chandelle !", faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: o.plafond, w: -8, net: true })] },
  rebond: { cri: "Rebond !", faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: .86, rebonds: 1, w: 6 })] },
  ricochet: { cri: "Ricochet !", faire: o => [o.prendre(), o.tir(o.main, { x: o.but.x, y: o.sol - 24 }, { duree: 1.05, rebonds: 2, w: 10 })] },
  retro: { cri: "Effet rétro !", faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: 1, rebonds: 1, w: -55 })] },
  lift: { cri: "Liftée !", faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: .78, rebonds: 1, w: 60 })] },
  bande: { cri: "Par la bande !", faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: .95, mur: o.sens, w: 0 })] },
  rase: { cri: "Au ras du sol !", faire: o => o.ici.y > o.sol - 4 && [{ ...rouler(o.depart(o.ici), o.but.x, o.monde, .62 * o.f), debut: () => o.taper() }] },
  jongle: { cri: "Jonglage !", faire: o => { const p = { x: o.ici.x + o.sens * 3, y: o.sol - 7 }; return [o.pied(o.ici, p, { duree: .46 }), o.pied(p, p, { duree: .36 }), o.pied(p, o.but, { duree: .56, w: -10 })]; } },
  feinte: { cri: "Feinte !", faire: o => {
    const loin = { x: o.main.x + o.sens * 24, y: o.main.y - 14 }, moins = { x: o.main.x - o.sens * 6, y: o.main.y + 4 };
    return [o.prendre(), { porte: true, a: loin, duree: .1, debut: () => { o.a.perso.secouer(o.sens * 220); o.dupe(); } }, { porte: true, a: moins, duree: .16 }, { porte: true, a: moins, duree: .12, debut: () => o.a.perso.prendre("malin", 900) }, o.tir(moins, o.but, { duree: .42, w: -10 })];
  } },
  talon: { cri: "Sans regarder !", faire: o => { const t = o.pied(o.ici, o.but, { duree: .74, w: 8 }); return t && [{ porte: true, a: o.ici, duree: .2, debut: () => o.a.perso.retourner(true) }, { ...t, debut: () => { t.debut(); setTimeout(() => o.a.perso.retourner(false), 420); } }]; } },
  ralenti: { cri: "Au ralenti…", lent: true, faire: o => [o.prendre(), o.tir(o.main, o.but, { duree: .72, w: -22 })] },
  tete: { cri: "De la tête !", faire: o => {
    if (!o.tete) return null;
    const t = o.tir(o.tete, o.but, { duree: .58, w: 0 });
    return t && [o.prendre(), o.tir(o.main, o.tete, { duree: .62, w: -6 }), { ...t, debut: () => o.coupDeTete() }];
  } },
  smash: { cri: "Smash !", faire: o => {
    const p = { x: o.main.x + o.sens * 8, y: max(20, o.main.y - 78 * o.e) }, t = o.tir(p, o.but, { duree: .5, rebonds: 1, force: 240, w: 18 }) || o.tir(p, o.but, { duree: .36, w: 0 });
    return t && [o.prendre(.1), { ...o.tir(o.main, p, { duree: .36, w: 0, net: true }), debut: () => setTimeout(() => { o.a.perso.sauter(430); o.a.perso.mimer("lever", 420); }, 120) }, { ...t, debut: () => { o.taper(true); son("file"); } }];
  } },
};
const DEBUT = ["cloche", "rebond", "lob"], FACILES = ["cloche", "rebond", "tendue", "lob", "jongle"], TOUTES = ["rebond", "bande", "lob", "retro", "tendue", "rase", "jongle", "feinte", "ralenti", "lift", "ricochet", "talon"];
export const JEUX = Object.keys(FIGURES);

// Le numéro du coup vient du PC : les deux écrans jouent la même chose. Un smash tous les cinq échanges.
export function figure({ serie = 1, coup = 0 }, tiers) {
  if (serie <= 1) return DEBUT[coup % DEBUT.length];
  if (serie % 5 === 0) return "smash";
  if (tiers && coup % 3 === 0) return "tete";
  const choix = serie < 4 ? FACILES : TOUTES;
  return choix[coup % choix.length];
}

export class Terrain {
  constructor(scene) { Object.assign(this, { scene, jeton: 0, prochain: 0, loinDepuis: 0 }); }
  get b() { return this.scene.bille; }
  get maison() { return this.scene.placeBalle(this.scene.balle.chez)[0]; }
  get match() { return this.scene.balle.serie > 0 && this.scene.finJeu > performance.now(); }
  // Le côté où il tient la balle : celui de sa place à elle.
  cote(a) { return a.id === this.scene.moi ? -1 : 1; }
  prise(a) { const e = this.scene.echelle; return [this.cote(a) * (a.perso.demi + 22 / e), 44]; }

  // ---------------------------------------------------------- la passe

  planifier(nom, a, b, f = 1) {
    const s = this.scene, bille = this.b, e = s.echelle, sens = sign(b.x - a.x) || 1, monde = bille.monde(), sol = bille.sol, coup = s.balle.coup || 0;
    const [bx] = s.placeBalle(b.id), ici = { x: bille.x, y: bille.y }, tiers = this.tiers(a, b), vite = f < .62;
    const but = { x: bx, y: s.y - [52, 44, 60, 36][coup % 4] * e }, main = { x: a.px + sens * (a.perso.demi * e + 9), y: s.y - (62 + a.perso.hauteur) * e };
    const depart = p => ({ ...bille.etatPhysique, x: p.x, y: p.y });
    const taper = fort => { a.perso.shooter(sens, fort ? 1.5 : 1); if (fort) { a.perso.mimer("tenir", 260, [sens * a.perso.epaule * 1.2, a.perso.haut * .8, sens]); a.perso.secouer(sens * 330); } son("passe"); };
    const o = { a, b, e, f, sens, sol, but, main, ici, monde, depart, taper, coupDeTete: () => tiers && this.tete(tiers), dupe: () => { b.perso.sauter(190); b.perso.prendre("surpris", 420); },
      plafond: min(1.12, sqrt(8 * max(20, main.y - 4) / G)), // le plus haut qu'elle puisse monter sans sortir par le haut
      tete: tiers && { x: tiers.px, y: s.y - (tiers.perso.haut + tiers.perso.jambes + 15) * e - RAYON },
      prendre: (d = .17) => ({ porte: true, a: main, duree: vite || !bille.auSol ? .06 : d, arc: vite ? 0 : 8, debut: () => { a.perso.mimer("tenir", 200, [(bille.x - a.px) / e, (s.y - bille.y) / e, sens]); s.elan(a.perso, sens); setTimeout(() => a.perso.mimer("tenir", 320, [sens * a.perso.epaule * 1.2, a.perso.haut * 1.02, sens]), vite ? 40 : 130); } }),
      tir: (de, vers, { duree, w = 0, net, ...x }) => { const v = viser(depart(de), vers, monde, { ...x, w: w * sens, duree: net ? duree * max(.72, f) : duree * f }); return v && { ...v, debut: () => son(x.rebonds || duree < .5 ? "file" : "passe") }; },
      pied: (de, vers, x) => { const t = o.tir(de, vers, x); return t && { ...t, debut: () => taper() }; } };
    // La balle est loin de lui : il court d'abord la chercher.
    const ecart = abs(ici.x - a.px) - a.perso.demi * e - 34, etapes = FIGURES[nom].faire(o);
    if (!etapes || etapes.some(x => !x)) return null;
    if (ecart > 8) {
      const t = min(.5, .12 + ecart / 900);
      etapes.unshift({ porte: true, a: ici, duree: t, debut: () => { a.perso.marcher((ici.x - sens * (a.perso.demi * e + 16) - a.x) / e, 1.5 * abs(ici.x - a.px) / t / e / a.perso.allure.vitesse); } });
      main.x = ici.x; // il la relance de là où elle est
      const refait = FIGURES[nom].faire(o);
      if (refait && refait.every(Boolean)) return [etapes[0], ...refait];
    }
    return etapes;
  }
  tiers(a, b) { return this.scene.la.find(c => c !== a && c !== b && c.x > min(a.x, b.x) && c.x < max(a.x, b.x)); }

  // Déjà en l'air : on ne la rattrape pas pour la relancer, on corrige sa course du plus petit coup possible.
  volee(b, f) {
    const s = this.scene, bille = this.b, [bx] = s.placeBalle(b.id), but = { x: bx, y: s.y - 50 * s.echelle }, monde = bille.monde();
    let mieux = null;
    for (let T = .24; T <= 1.15; T += .07) {
      const v = viser(bille.etatPhysique, but, monde, { duree: T, w: bille.w });
      if (!v) continue;
      const cout = hypot(v.vx - bille.vx, v.vy - bille.vy) + max(0, T - .7 * f) * 500;
      if (!mieux || cout < mieux.cout) mieux = { ...v, cout };
    }
    return mieux && [{ ...mieux, debut: () => {} }];
  }

  lancer(de, vers) {
    const s = this.scene, bille = this.b, a = s.acteurs.get(de), b = s.acteurs.get(vers), sens = sign(b.x - a.x) || 1, f = borner((s.balle.delai || 2.7) / 2.7, .42, 1);
    s.activer();
    s.theatre.couper();
    this.oublier();
    s.la.forEach(c => { c.perso.asseoir(false); c.perso.retourner(false); s.rappeler(c); });
    bille.chauffer(s.balle.serie);
    if (calme.matches) return s.poserBalle();
    const enAir = bille.mode === "libre" && (bille.y < bille.sol - 20 || bille.vitesse > 260), tiers = this.tiers(a, b);
    let nom = enAir ? "volee" : figure(s.balle, tiers), etapes = enAir ? this.volee(b, f) : this.planifier(nom, a, b, f);
    const long = x => x.reduce((t, y) => t + y.duree, 0), limite = max(.5, (s.balle.delai || 2.7) * .62);
    if (!etapes || long(etapes) > limite && !enAir) for (const n of ["cloche", "tendue"]) { const x = this.planifier(n, a, b, f); if (x && (!etapes || long(x) < long(etapes))) { nom = n; etapes = x; } }
    if (!etapes) return s.poserBalle();
    this.derniere = nom;
    const total = long(etapes), bx = s.placeBalle(vers)[0], point = [(bx - b.x) / s.echelle, 50, -sens], F = FIGURES[nom];
    if (F?.cri) s.crier(F.cri, (a.px + bx) / 2);
    const avis = [[min(total, .42), () => { b.perso.mimer("pretes", 700, point); b.perso.r.poids.but = -sens * .8; }], [min(total, .16), () => { if (nom === "lob" || nom === "smash") b.perso.sauter(170); }]];
    if (tiers && nom === "tete") avis.push([.58 * f + .15, () => tiers.perso.sauter(270)]);
    if (nom === "rase" && tiers) avis.push([total * .5 + .16, () => { tiers.perso.sauter(260); tiers.perso.prendre("surpris", 500); }]); // elle lui passe entre les pieds
    if (F?.lent) { const T = etapes.at(-1).duree; avis.push([T * .74, () => s.ralentir(.3)], [T * .4, () => s.ralentir(1)]); }
    bille.passer(etapes, { nom, sens, avis, fini: v => this.recevoir(b, v) });
    b.perso.prendre(nom === "smash" ? "peur" : nom === "feinte" ? "attentif" : ["attentif", "gourmand", "concentre", "malin"][(s.balle.coup || 0) % 4], total * 1000);
    s.vie?.assister(a, b, total);
    s.suivreBouton();
  }
  // Elle arrive avec toute sa vitesse : ce sont les mains qui l'arrêtent, et le corps recule.
  recevoir(b, v) {
    const s = this.scene, bille = this.b, p = b.perso, e = s.echelle, force = bille.vitesse, [bx] = s.placeBalle(b.id), jeton = ++this.jeton, bas = bille.auSol;
    s.ralentir(1);
    p.r.poids.but = 0;
    p.r.rot.v += v.sens * min(260, force * .2);
    p.r.dx.v += v.sens * min(150, force * .13);
    p.r.ecrase.v += min(2.6, force * .0026);
    if (v.nom === "smash") { p.prendre("etourdi", 800); p.marcher(v.sens * 20, 300).then(() => s.rappeler(b, 110)); }
    else p.prendre(force > 900 ? "surpris" : v.nom === "cloche" ? "content" : ["content", "etoiles", "fier", "rire"][(s.balle.coup || 0) % 4], 900);
    s.gerbe(bille.x, bille.y, ["#fff", "var(--b4)"], 5, 16);
    son("attrape");
    s.suivreBouton();
    if (bas) { bille.lacher(0, 0, 0); return; } // arrêtée du pied
    const point = [(bx - b.px) / e, (s.y - bille.y) / e];
    bille.porter(b, point);
    p.mimer("tenir", 420, [...point, 0, .34]);
    setTimeout(() => { if (this.jeton === jeton && bille.mode === "tenue") bille.lacher(0, 0, 0); }, 300 * borner((s.balle.delai || 2.7) / 2.7, .3, 1));
  }
  // Il la prend en main, du côté où il la garde.
  saisir(a) {
    const b = this.b, p = a.perso, ou = this.prise(a), pc = p.demi > 60, v = b.mode === "libre" ? b.vitesse : 0;
    p.r.rot.v += sign(b.vx) * min(200, v * .16);
    p.r.ecrase.v += min(2, v * .002);
    b.fait = 0;
    b.porter(a, ou);
    p.mimer("tenir", 60000, pc ? [ou[0], ou[1] - 12, this.cote(a)] : [ou[0], ou[1] - 3, 0, 12 / p.epaule]);
    if (v > 60) son("attrape");
  }
  tete(c) { c.perso.r.ecrase.v += 2.4; c.perso.secouer(hasard(-90, 90)); c.perso.prendre("rire", 900); this.scene.etincelles(this.b.x, this.b.y + RAYON, 6); son("boing"); }

  // ---------------------------------------------------------- la balle en liberté

  auSol() {
    const s = this.scene, v = this.b.vol;
    if (s.solo) return s.finirJongle();
    if (v?.nom === "smash" && !v.tape) { v.tape = true; s.trembler(); s.viserCible(this.b.x, 260); for (const c of s.la) if (c.perso.hauteur < 2) { c.perso.sauter(200); if (c !== s.acteurs.get(s.balle.chez)) c.perso.prendre("surpris", 700); } }
  }
  arretee() { this.scene.suivreBouton(); this.loinDepuis = performance.now(); }
  oublier() { this.jeton++; this.b.guet = null; this.b.fait = 0; this.chasseurs = null; }

  // Elle cogne quelqu'un. Il encaisse selon la force, et le côté.
  heurt(a, force, nx, ny) {
    if (force < 45) return;
    const p = a.perso, s = this.scene, t = performance.now(), dessus = ny < -.7;
    p.r.rot.v -= nx * min(420, force * .3);
    p.r.dx.v -= nx * min(220, force * .22);
    p.r.ecrase.v += dessus ? min(4, force * .006) : min(2, force * .002);
    p.reveiller?.();
    if (force > 230) s.etincelles(this.b.x - nx * RAYON, this.b.y - ny * RAYON, 5);
    son("boing", min(1, force / 420));
    if (t - (a.dernierHeurt || 0) < 380) return;
    a.dernierHeurt = t;
    if (a.cherche) return; // il est déjà occupé d'elle
    // Éveillé et adroit, il la reprend de la tête : elle repart vers sa place.
    if (a.present && dessus && !a.perso.tenu && force > 120 && (a.tetes = t - (a.derniereTete || 0) < 2500 ? (a.tetes || 0) + 1 : 1) < 4 && Math.random() < .25 + a.c.adresse * .6) {
      a.derniereTete = t;
      const bille = this.b, vers = borner((this.maison - bille.x) * 1.1, -260, 260);
      p.sauter(150);
      p.prendre("malin", 700);
      bille.apres = () => { bille.vy = -hasard(330, 430); bille.vx = vers + hasard(-40, 40); bille.w = vers / 40; };
      return;
    }
    s.vie?.heurte(a, force, dessus);
  }

  // Lancée par la personne : ceux qui en ont envie et qui peuvent l'avoir partent la chercher.
  convoiter() {
    const s = this.scene, chez = s.balle.chez;
    this.oublier();
    this.chasseurs = s.la.filter(a => a.perso.base === "calme" && !a.perso.tenu && !a.perso.jet && !a.envol)
      .map(a => ({ a, envie: a.c.nerf * .45 + a.c.audace * .25 + a.c.ennui * .25 + (a.id === chez ? .35 : 0) - (a.c.cle === "reveur" ? .25 : 0) + hasard(-.15, .25), des: performance.now() + a.c.delai(1.1) }))
      .filter(x => x.envie > .42).sort((x, y) => y.envie - x.envie);
  }
  // Appelé une dizaine de fois par seconde.
  veiller(t) {
    if (t < this.prochain || calme.matches) return;
    this.prochain = t + 90;
    const s = this.scene, b = this.b;
    if (this.match || s.solo || s.sommeil === 2 || s.fete || s.vols.length || s.debits.length || s.visiteur || !s.la.length) { this.loinDepuis = t; return; }
    if (b.mode === "libre" && b.vitesse > 40 && this.chasseurs?.length) {
      const c = this.chasseurs[0];
      if (t < c.des) return;
      this.chasseurs.shift();
      if (s.theatre.piece) { if (["chasse", "rapporte", "jongle", "passes", "equilibre"].includes(s.theatre.piece.nom)) return; s.theatre.couper(); }
      s.theatre.jouer("chasse", [c.a]);
      return;
    }
    // Arrêtée loin de chez elle : quelqu'un finit par aller la chercher.
    if (b.mode !== "pose" || abs(b.x - this.maison) < 30) { this.loinDepuis = b.mode === "pose" ? t : this.loinDepuis; return; }
    if (s.theatre.piece) return;
    const a = s.acteurs.get(s.balle.chez), qui = a?.present && !a.perso.tenu && !a.perso.jet ? a : [...s.la].sort((x, y) => abs(x.px - b.x) - abs(y.px - b.x))[0];
    if (qui && !qui.perso.jet && !qui.perso.tenu && t - this.loinDepuis > 500 + qui.c.patience * 1300) { this.loinDepuis = t; s.theatre.jouer("rapporte", [qui]); }
  }
  // Là où elle sera dans un moment, si personne n'y touche.
  futur(duree, voir) { return prevoir(this.b.etatPhysique, this.b.monde(), duree, voir).b; }
}
