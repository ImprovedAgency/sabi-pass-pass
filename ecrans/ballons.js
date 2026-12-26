// Ce que la troupe fait avec la balle quand on ne lui demande rien : courir après, la ramener, jongler, se faire des passes.
// Personne ne déplace la balle par magie : on la tape, on la porte, ou on la laisse tomber.

import { hasard } from "./personnage.js";
import { RAYON } from "./balle.js";
import { G, viser } from "./physique.js";
import { figure } from "./terrain.js";
import { son } from "./sons.js";

const { abs, sign, sqrt, sin, max, min } = Math;
const parmi = l => l[Math.floor(Math.random() * l.length)];
const VEUT = { pile: "etoiles", reveur: "surpris", curieux: "attentif", timide: "attentif", farceur: "malin", grognon: "blase", star: "fier", zen: "serein" };

export const BALLONS = {
  // Elle vient d'être lancée : il court, il calcule où elle va tomber, et il l'attrape. Ou pas.
  async chasse(o, a) {
    const { c, perso: p } = a;
    p.prendre(VEUT[c.cle], 3000);
    if (c.nerf > .75) o.scene.dit(a, parmi(["à moi !", "je l'ai !", "j'y vais !"]));
    if (!await o.chercher(a)) { p.prendre(c.cle === "grognon" ? "vexe" : "triste", 1200); await o.pause(900); return o.rentrer(a, 130); }
    await o.feter(a);
    await o.ramener(a);
  },
  // Elle traîne loin de chez elle : quelqu'un va la chercher.
  async rapporte(o, a) {
    const { c, perso: p } = a;
    p.prendre(c.cle === "grognon" ? "blase" : "curieux", 1500);
    if (c.cle === "grognon") { son("soupir"); o.scene.dit(a, "toujours moi"); await o.pause(500); }
    if (!await o.chercher(a)) return o.rentrer(a, 130);
    await o.ramener(a);
  },
  // Du pied, puis de la tête, en suivant la balle. Il finit par la rater ou par la garder dans la main.
  async jongle(o, a) {
    const s = o.scene, b = s.bille, p = a.perso, c = a.c, e = s.echelle, cote = s.terrain.cote(a), sommet = p.haut + p.jambes, but = 4 + Math.floor((.4 + Math.random()) * c.adresse * 14);
    if (b.mode !== "pose" || abs(b.x - a.px) > p.demi * e + 60) return;
    const pied = () => a.px + cote * (p.demi * e + 19), autres = s.la.filter(x => x !== a), dessus = () => (s.y - b.y) / e;
    let n = 0, fin = null, sourd = 0, tete = false;
    p.prendre("concentre", 60000);
    a.cherche = true;
    o.menage(() => { a.cherche = false; b.guet = null; });
    for (const x of autres) s.vie.fixer(x, "balle", 6000, x.c.delai());
    const taper = () => {
      n++;
      sourd = performance.now() + 150;
      p.shooter(cote, .8);
      son("passe");
      if (n % 5 === 0) { s.symbole(a, String(n), 17); for (const x of autres) if (s.libre(x)) { x.perso.prendre(x.c.cle === "grognon" ? "blase" : "etoiles", 1100); if (x.c.audace > .5) x.perso.mimer("applaudir", 900); } }
      const haute = c.adresse > .5 && n % 4 === 0 && viser(b.etatPhysique, { x: a.px, y: s.y - (sommet + 13) * e }, b.monde(), { duree: .66, w: 0 });
      tete = !!haute;
      if (haute) return Object.assign(b, { vx: haute.vx, vy: haute.vy, w: haute.w });
      const vy = -hasard(400, 530), air = -2 * vy / G, ecart = pied() - b.x;
      Object.assign(b, { vx: ecart / air + hasard(-95, 95) * (1.05 - c.adresse), vy, w: -cote * hasard(4, 10) });
      if (abs(ecart) > 13) p.marcher(((b.x + b.vx * air) - cote * (p.demi * e + 19) - a.x) / e, 190 / p.allure.vitesse); // il se replace dessous
    };
    b.lacher(0, 0, 0);
    taper();
    b.guet = () => {
      if (performance.now() < sourd || b.vy <= 0) return false;
      if (tete && abs(b.x - a.px) < p.demi * e + 6 && dessus() < sommet + p.hauteur + 15) {
        const v = viser(b.etatPhysique, { x: pied(), y: s.y - 24 * e }, b.monde(), { duree: .78, w: cote * 4 });
        tete = false;
        sourd = performance.now() + 200;
        s.terrain.tete(a);
        if (v) Object.assign(b, { vx: v.vx, vy: v.vy, w: v.w });
        return false;
      }
      if (dessus() > 21) return false;
      if (abs(b.x - pied()) > 34 * e) { fin = "rate"; return true; } // trop loin du pied
      if (n >= but) { fin = Math.random() < c.adresse ? "garde" : "rate"; if (fin === "rate") { p.shooter(cote, 1.3); Object.assign(b, { vx: cote * hasard(150, 320), vy: -hasard(330, 480), w: cote * 20 }); son("passe"); } return true; }
      taper();
      return false;
    };
    await o.quand(() => fin || b.mode !== "libre", 15000);
    b.guet = null;
    if (fin === "garde") {
      s.terrain.saisir(a);
      p.prendre(c.cle === "star" ? "fier" : "content", 1500);
      await o.pause(500);
      p.r.penche.v += 90; // il salue
      p.mimer("ouvertes", 900);
      for (const x of autres) if (s.libre(x) && x.c.cle !== "grognon") x.perso.mimer("applaudir", 1100);
      await o.pause(600);
      b.lacher(0, 0, 0);
      return void await o.quand(() => b.mode === "pose", 2500);
    }
    p.prendre({ grognon: "vexe", star: "vexe", farceur: "rire", zen: "serein" }[c.cle] || "surpris", 1200);
    p.mimer(c.cle === "farceur" ? "epaules" : "joues", 1000);
    s.dit(a, parmi(["oups", "ah non", n + ", pas mal"]));
    for (const x of autres) if (x.c.malice > .6) x.perso.prendre("rire", 1300);
    await o.pause(1100);
    if (await o.chercher(a)) await o.ramener(a);
  },
  // Des passes pour le plaisir, sans compter. Celui qui rate va la chercher.
  async passes(o, a, b) {
    const s = o.scene, chez = s.acteurs.get(s.balle.chez);
    if (s.bille.mode !== "pose" || abs(s.bille.x - s.terrain.maison) > 40) return;
    if (chez === b) [a, b] = [b, a];
    if (chez !== a) return;
    o.face(a, b, 1600);
    a.perso.prendre("malin", 1200);
    s.dit(a, parmi(["on joue ?", "attrape !", "prêt ?"]));
    await o.pause(700);
    b.perso.prendre(b.c.cle === "grognon" ? "doute" : "content", 900);
    if (b.c.cle === "grognon") s.dit(b, "si tu veux"); else b.perso.mimer("pretes", 1500);
    await o.pause(700);
    let de = a, vers = b;
    const n = 3 + Math.floor(Math.random() * 5), hasards = Math.floor(Math.random() * 900);
    for (let i = 0; i < n || de !== a; i++) {
      if (i > n + 4) break;
      if (!await o.passe(de, vers, figure({ serie: i < 2 ? i + 1 : 2 + i + i % 3, coup: hasards + i * 7 }))) {
        de.perso.prendre(de.c.malice > .55 ? "rire" : "surpris", 1400);
        if (!await o.chercher(vers)) break;
        vers.perso.prendre("content", 1200);
        await o.rentrer(vers, 220);
      } else if (Math.random() < .3) await o.pause(hasard(200, 900));
      [de, vers] = [vers, de];
    }
    a.c.sympathiser(b.id, .05);
    b.c.sympathiser(a.id, .05);
    await o.quand(() => s.bille.mode === "pose", 2500);
    a.perso.prendre("content", 1200);
    b.perso.prendre(b.c.cle === "grognon" ? "gene" : "content", 1200);
    if (b.c.cle === "grognon" && Math.random() < .5) s.dit(b, "c'était pas mal");
    await o.pause(700);
  },
  // Tête contre tête, sans que la balle touche le sol.
  async tetes(o, a, b) {
    const s = o.scene, t = s.terrain, bille = s.bille, chez = s.acteurs.get(s.balle.chez), monde = bille.monde(), e = s.echelle;
    if (bille.mode !== "pose" || chez !== a && chez !== b) return;
    const duo = chez === b ? [b, a] : [a, b], haut = c => ({ x: c.px, y: s.y - (c.perso.haut + c.perso.jambes + 14) * e - RAYON }), n = 3 + Math.floor(Math.random() * 3) * 2, etapes = [], avis = [];
    const sens = sign(duo[1].x - duo[0].x), main = { x: duo[0].px + sens * (duo[0].perso.demi * e + 9), y: s.y - 62 * e };
    let ici = main;
    for (let i = 0; i < n; i++) {
      const c = duo[(i + 1) % 2], v = viser({ ...bille.etatPhysique, ...ici }, haut(c), monde, { duree: i ? .74 : .8, w: hasard(-6, 6) });
      if (!v) return;
      etapes.push({ ...v, debut: i ? () => t.tete(duo[i % 2]) : () => son("passe") });
      ici = haut(c);
    }
    const fin = viser({ ...bille.etatPhysique, ...ici }, { x: t.maison, y: s.y - 46 * e }, monde, { duree: .7 });
    if (!fin) return;
    etapes.push({ ...fin, debut: () => t.tete(duo[n % 2]) });
    let reste = etapes.reduce((q, x) => q + x.duree, 0);
    for (let i = 0; i < n; i++) { reste -= etapes[i].duree; const c = duo[(i + 1) % 2]; avis.push([reste + .13, () => c.perso.sauter(170)], [reste + .5, () => { c.perso.mimer("equilibre", 600); c.perso.prendre("attentif", 700); }]); }
    duo[0].perso.prendre("malin", 900);
    let arrive = false;
    bille.passer([{ porte: true, a: main, duree: .2, arc: 8, debut: () => duo[0].perso.mimer("tenir", 500, [sens * duo[0].perso.epaule * 1.2, duo[0].perso.haut * .9, sens]) }, ...etapes], { nom: "tetes", sens: -sens, pourRire: true, avis, fini: v => { arrive = true; t.recevoir(duo[0], v); } });
    o.menage(() => { if (bille.vol?.nom === "tetes") bille.lacher(bille.vx, bille.vy); });
    await o.quand(() => arrive, 12000);
    for (const c of duo) c.perso.mimer("applaudir", 1000);
    await o.pause(1100);
  },
  // La balle posée sur la tête, il ne bouge plus. Enfin, il essaie.
  async equilibre(o, a) {
    const s = o.scene, b = s.bille, p = a.perso, c = a.c, e = s.echelle, sommet = p.haut + p.jambes + RAYON / e;
    if (b.mode !== "pose" || abs(b.x - a.px) > p.demi * e + 60 || p.chapeau) return;
    s.terrain.saisir(a);
    p.prendre("concentre", 60000);
    await o.pause(420);
    const v = viser(b.etatPhysique, { x: a.px, y: s.y - sommet * e }, b.monde(), { duree: .5, w: 0 });
    let la = false;
    if (v) { b.passer([{ ...v, debut: () => { p.mimer("lever", 300); son("passe"); } }], { nom: "tete", pourRire: true, fini: () => la = true }); await o.quand(() => la, 1500); }
    b.porter(a, [0, sommet - .5]);
    p.tasser(1.2);
    p.mimer("equilibre", 60000);
    for (const x of s.la) if (x !== a) s.vie.fixer(x, "balle", 4500, x.c.delai());
    const debut = performance.now(), dure = 2600 + c.adresse * 3600, tient = Math.random() < c.adresse;
    let ecart = 0;
    while (performance.now() - debut < dure) {
      const t = (performance.now() - debut) / 1000, k = t * 1000 / dure;
      ecart = sin(t * 2.6) * p.demi * (.1 + (1 - c.adresse) * .3 + (tient ? 0 : k * k * .42));
      b.porteur.x = ecart;
      p.r.rot.but = -ecart * .16; // il compense
      p.r.poids.but = max(-1, min(1, ecart / 14));
      o.vise(a, a.px + ecart, 0, 200);
      await o.pause(50);
    }
    p.r.rot.but = 0;
    if (tient) {
      p.prendre("fier", 1500);
      s.dit(a, "facile");
      await o.pause(700);
      b.lacher(s.terrain.cote(a) * 95, -190, 0);
      p.sauter(110);
    } else {
      const d = sign(ecart) || 1;
      b.lacher(d * 95, -40, d * 8);
      p.prendre("surpris", 900);
      p.mimer("joues", 900);
      s.dit(a, "oups");
    }
    await o.pause(900);
    if (await o.chercher(a)) await o.ramener(a);
  },
};
