// Le directeur de la troupe : quelle histoire, avec qui, et les outils pour la jouer.
// Une histoire s'arrête net dès qu'il se passe quelque chose : chacun range ses affaires et rentre chez lui.

import { svg } from "./commun.js";
import { calme, hasard } from "./personnage.js";
import { RAYON } from "./balle.js";
import { intercepter } from "./physique.js";
import { son } from "./sons.js";
import { SEUL, DEUX, SOURIS } from "./histoires.js";
import { BALLONS } from "./ballons.js";

const { abs, sign, max, min, sqrt, sin } = Math;
const COUPE = Symbol("coupe");
const HISTOIRES = { ...SEUL, ...DEUX, ...SOURIS, ...BALLONS };
const A_DEUX = new Set([...Object.keys(DEUX), "passes", "tetes"]);
const BALLE = new Set(["jongle", "passes", "tetes", "equilibre"]); // il faut que la balle soit chez l'un d'eux

// ------------------------------------------------------------------ les outils d'une histoire

class Piece {
  constructor(theatre, scene) { Object.assign(this, { theatre, scene, finie: false, menages: [], cible: null }); }
  verifier() { if (this.finie) throw COUPE; }
  async pause(ms) { await new Promise(r => setTimeout(r, ms)); this.verifier(); }
  // Attendre que quelque chose devienne vrai. Faux si ça n'arrive pas à temps.
  async quand(vrai, delai = 3000) { const fin = performance.now() + delai; while (!vrai()) { if (performance.now() > fin) return false; await this.pause(16); } return true; }
  menage(faire) { this.menages.push(faire); }
  inviter(a) { if (!this.acteurs.includes(a)) { this.acteurs.push(a); this.scene.vie.deranger(a); a.perso.asseoir(false); } }
  // x en pixels de la scène, là où se tiendra son centre
  async aller(a, x, vitesse = 110) { await a.perso.marcher((x - a.x) / this.scene.echelle, vitesse); this.verifier(); }
  async rentrer(a, vitesse = 120) { await a.perso.marcher(0, vitesse); this.verifier(); }
  poser(noeud, couche = this.scene.ciels) { couche.append(noeud); this.menage(() => noeud.remove()); return noeud; }
  tenir(a, objet, nom = "tenir", duree = 5000) { a.perso.objet.replaceChildren(svg("g", { class: "surgir" }, objet)); a.perso.mimer(nom, duree); this.menage(() => a.perso.objet.replaceChildren()); }
  lacher(a) { a.perso.objet.replaceChildren(); a.perso.mime = null; }
  face(a, b, ms = 1600) { this.scene.jeterUnOeil(a, b, ms); this.scene.jeterUnOeil(b, a, ms); }
  vise(a, x, y, ms) { this.scene.jeterUnOeil(a, [x, y], ms); }
  // La place de a, collé à b, du côté d'où il vient.
  contre(a, b, ecart = 8) { const s = sign(a.x - b.x) || 1; return b.px + s * ((a.perso.demi + b.perso.demi) * this.scene.echelle + ecart); }
  yTete(a) { return this.scene.y - (a.perso.haut + a.perso.jambes) * this.scene.echelle; }
  // Quelque chose qui vole d'un point à un autre, en cloche.
  async voler(noeud, [x1, y1], [x2, y2], haut, ms, tours = 1) {
    this.poser(noeud);
    const images = Array.from({ length: 15 }, (_, i) => { const k = i / 14; return { transform: `translate(${x1 + (x2 - x1) * k}px, ${y1 + (y2 - y1) * k - haut * 4 * k * (1 - k)}px) rotate(${360 * tours * k}deg)` }; });
    noeud.animate(images, { duration: ms, fill: "both" });
    await this.pause(ms);
    noeud.remove();
  }

  // ---------------------------------------------------------- la balle

  // Aller chercher la balle, où qu'elle soit : il anticipe, il court, il tend les mains. Vrai quand il l'a.
  async chercher(a, delai = 8000) {
    const s = this.scene, b = s.bille, t = s.terrain, p = a.perso, c = a.c, e = s.echelle, l = s.hote.clientWidth, debut = performance.now(), course = 300 + c.nerf * 240, bord = p.demi * e * .8;
    let pris = false, rates = 0, sourd = 0;
    const portee = p.demi * e + RAYON + 13;
    a.cherche = true;
    this.menage(() => { a.cherche = false; b.guet = null; });
    // À chaque instant du vol : est-elle à portée de mains ?
    b.guet = () => {
      const haut = (s.y - b.y) / e;
      if (performance.now() < sourd || abs(b.x - a.px) > portee || haut > p.hauteur + p.haut + 24) return false;
      if (Math.random() < .36 + c.adresse * .62 - min(.4, b.vitesse / 3200) + rates * .2) { pris = true; t.saisir(a); return true; }
      rates++;
      sourd = performance.now() + 560;
      Object.assign(b, { vx: b.vx * -.25 + hasard(-110, 110), vy: -hasard(230, 390), w: hasard(-20, 20) }); // elle lui glisse des mains
      this.rater(a);
      return false;
    };
    while (!pris && performance.now() - debut < delai) {
      if (b.mode === "pose") { // par terre : il se place à côté et se baisse
        const cote = sign(a.px - b.x) || 1, serre = b.x - cote * 0 + cote * (p.demi * e + 15), x = serre < bord || serre > l - bord ? b.x - cote * (p.demi * e + 15) : serre;
        if (abs(a.px - x) < 7) {
          p.arreter();
          p.tasser(2.4);
          p.mimer("tenir", 420, [(b.x - a.px) / e, 12, 0, 13 / p.epaule]);
          await this.pause(210);
          if (b.mode !== "pose") continue;
          pris = true;
          t.saisir(a);
          break;
        }
        if (!p.enRoute || abs(p.route.but * e + a.x - x) > 5) p.marcher((x - a.x) / e, course * .55);
      } else if (b.mode === "libre") {
        const r = intercepter(b.etatPhysique, b.monde(), { x: a.px, vitesse: course * p.allure.vitesse * e * .8, bas: s.y, haut: s.y - (p.haut + 40) * e, portee }, 2.2), x = r ? r.x : t.futur(.9).x;
        const but = max(bord, min(l - bord, x - (sign(x - a.px) || 1) * p.demi * e * .55));
        if (!p.enRoute && abs(but - a.px) > 9 || p.enRoute && abs(p.route.but * e + a.x - but) > 16) p.marcher((but - a.x) / e, course);
        if (r && (s.y - r.y) / e > p.haut * .85 && r.t < .28 && abs(r.x - a.px) < portee + 20) p.sauter(260);
        if (abs(b.x - a.px) < 170 * e && !p.mime) p.mimer("pretes", 500);
      } else if (b.mode !== "vol") break; // quelqu'un d'autre l'a
      await this.pause(70);
    }
    b.guet = null;
    a.cherche = false;
    return pris;
  }
  rater(a) {
    const p = a.perso, s = this.scene, c = a.c;
    son("boing", .6);
    p.prendre({ grognon: "vexe", farceur: "rire", star: "gene", zen: "serein" }[c.cle] || "surpris", 700);
    p.secouer(hasard(-1, 1) > 0 ? 160 : -160);
    if (Math.random() < (1 - c.adresse) * .45) { p.trebucher(sign(p.route.v) || 1); son("chute"); s.poussiere(a); }
    else if (Math.random() < .4) s.dit(a, ["oups", "raté", "elle glisse !"][Math.floor(Math.random() * 3)]);
  }
  // Une petite joie, à sa manière, avant de la rapporter.
  async feter(a) {
    const p = a.perso, s = this.scene, b = s.bille, c = a.c, e = s.echelle, cote = s.terrain.cote(a);
    p.arreter();
    await this.pause(160);
    if ((c.cle === "star" || c.cle === "farceur" || c.adresse > .72) && Math.random() < .6) { // elle tourne sur un doigt
      const x = cote * (p.demi + 9), y = p.haut * 1.02;
      p.prendre(c.cle === "zen" ? "serein" : "fier", 1900);
      p.mimer("tenir", 1900, [x, y, cote]);
      b.porter(a, [x, y + 8 + RAYON / e]);
      b.fait = 30 * cote;
      for (const q of s.la) if (q !== a && s.libre(q)) { s.vie.fixer(q, "balle", 1500, q.c.delai()); if (q.c.audace < .7 && q.c.cle !== "grognon") q.perso.prendre("etoiles", 1500); }
      await this.pause(1700);
      b.fait = 0;
      s.terrain.saisir(a);
      return;
    }
    p.prendre({ grognon: "blase", timide: "gene", zen: "serein", reveur: "surpris" }[c.cle] || "content", 1100);
    if (c.cle === "reveur") s.dit(a, "je l'ai ?!");
    if (c.nerf > .6) { p.sauter(240); if (c.cle === "pile") { await this.pause(330); p.retourner(false, 1); p.sauter(200); } }
    await this.pause(500 + c.patience * 300);
  }
  // Il a la balle en main : il la rend à celui à qui elle est, ou la rapporte à sa place, à sa façon.
  async ramener(a) {
    const s = this.scene, b = s.bille, t = s.terrain, p = a.perso, c = a.c, e = s.echelle, chez = s.acteurs.get(s.balle.chez);
    if (chez && chez !== a && chez.present) {
      this.inviter(chez);
      if (c.adresse * .5 + c.audace * .5 > .45 && abs(chez.px - a.px) > 120) {
        s.dit(a, c.cle === "grognon" ? "tiens" : "attrape !");
        const recue = await this.passe(a, chez, c.nerf > .7 ? "tendue" : "cloche");
        this.rentrer(a, 130).catch(() => {});
        if (!recue && await this.chercher(chez)) { await this.rentrer(chez, 130); b.lacher(0, 0, 0); }
      } else {
        await this.aller(a, this.contre(a, chez, 30), 120);
        this.face(a, chez, 1200);
        s.dit(a, "tiens");
        await this.pause(350);
        t.saisir(chez);
        chez.perso.prendre("content", 1200);
        c.sympathiser(chez.id, .03);
        chez.c.sympathiser(a.id, .03);
        this.rentrer(a, 120).catch(() => {});
        await this.rentrer(chez, 110);
        await this.pause(300);
        b.lacher(0, 0, 0);
      }
      await this.quand(() => b.mode === "pose" && !p.enRoute, 4000);
      return;
    }
    const loin = abs(p.route.x) * e, choix = [[1, "porter"], [loin > 90 && b.genre !== "plage" ? c.adresse * c.nerf * 3 : 0, "dribble"], [loin > 60 && !p.chapeau ? c.adresse * (c.cle === "star" || c.cle === "zen" ? 2.4 : .7) : 0, "tete"]];
    let n = Math.random() * choix.reduce((q, [x]) => q + x, 0);
    const facon = choix.find(([x]) => (n -= x) <= 0)?.[1] || "porter", allure = 90 + c.nerf * 80;
    if (facon === "dribble") await this.dribbler(a, allure * 1.15);
    else if (facon === "tete") {
      p.prendre(c.cle === "zen" ? "serein" : "fier", 60000);
      p.mimer("equilibre", 60000);
      b.porter(a, [0, p.haut + p.jambes + RAYON / e]);
      const court = this.rentrer(a, allure * .7), debut = performance.now();
      court.catch(() => {});
      while (p.enRoute) { b.porteur && (b.porteur.x = sin((performance.now() - debut) / 260) * p.demi * .16); await this.pause(40); }
      await court;
      p.oublier();
      t.saisir(a);
      await this.pause(260);
    } else await this.rentrer(a, allure);
    if (b.mode !== "tenue") return;
    p.tasser(1.4);
    p.mime = null;
    p.prendre(c.cle === "grognon" ? "blase" : "content", 900);
    b.lacher(0, 0, 0); // elle tombe, rebondit deux ou trois fois, et se pose
    await this.quand(() => b.mode === "pose", 3000);
  }
  // En marchant, la main la renvoie au sol à chaque rebond.
  async dribbler(a, vitesse) {
    const s = this.scene, b = s.bille, p = a.perso, e = s.echelle, cote = s.terrain.cote(a), main = 46, k = 1 / b.matiere.e ** 2 - 1, pousse = sqrt(2800 * main * e * k) * 1.12 + 46;
    const place = () => a.px + cote * (p.demi * e + 22);
    let derniere = performance.now();
    const pousser = () => { derniere = performance.now(); Object.assign(b, { vx: p.route.v * e + (place() - b.x) * 3.4, vy: pousse, w: p.route.v * e / RAYON }); p.tasser(.35); son("pas"); };
    p.prendre("attentif", 60000);
    p.mimer("tenir", 60000, [cote * (p.demi + 22), main + 8, cote]);
    b.lacher(0, 0, 0);
    pousser();
    b.guet = () => {
      const haut = (s.y - b.y) / e;
      if (p.mime?.vers) p.mime.vers[1] = max(30, min(main + 12, haut + 11)); // la main l'accompagne
      if (haut > main - 4 && b.vy <= 0 || b.vy > 0 && b.vy < 60 && haut > main * .6) pousser();
      return false;
    };
    this.menage(() => b.guet = null);
    const court = this.rentrer(a, vitesse);
    court.catch(() => {});
    await this.quand(() => !p.enRoute || performance.now() - derniere > 1100 || b.mode !== "libre", 9000);
    b.guet = null;
    if (b.mode !== "libre" || abs(b.x - a.px) > p.demi * e + 60) { p.arreter(); p.mime = null; if (!await this.chercher(a)) return; await this.rentrer(a, vitesse); }
    s.terrain.saisir(a);
    await court;
    p.oublier();
    await this.pause(300);
  }
  // Une vraie passe, comme dans le jeu, mais pour rire. Faux s'il l'a ratée.
  async passe(a, b, nom) {
    const s = this.scene, t = s.terrain, bille = s.bille, e = s.echelle, sens = sign(b.x - a.x) || 1;
    let etapes = t.planifier(nom, a, b);
    if (!etapes) { nom = "cloche"; etapes = t.planifier(nom, a, b); }
    if (!etapes) return false;
    const total = etapes.reduce((q, x) => q + x.duree, 0), manque = Math.random() < .05 + (1 - b.c.adresse) * .3;
    let fin = null;
    this.face(a, b, 500);
    b.perso.prendre("attentif", total * 1000);
    if (nom === "ralenti") nom = "tir"; // le ralenti, on le garde pour les vrais matchs
    bille.passer(etapes, { nom, sens, pourRire: true, avis: [[min(total, .42), () => b.perso.mimer("pretes", 700, [(s.placeBalle(b.id)[0] - b.x) / e, 50, -sens])]], fini: v => { fin = manque ? "rate" : "la"; if (manque) this.rater(b); else t.recevoir(b, v); } });
    const vol = bille.vol;
    this.menage(() => { if (bille.vol === vol) bille.lacher(bille.vx, bille.vy); });
    for (const q of s.la) if (q !== a && q !== b && s.libre(q)) s.vie.fixer(q, "balle", total * 1000 + 300, q.c.delai());
    await this.quand(() => fin, total * 1000 + 1500);
    await this.pause(fin === "la" ? 430 : 250);
    return fin === "la";
  }
}

// ------------------------------------------------------------------ le directeur

// Ce qui ressemble à chacun. c : son caractère. Plus c'est haut, plus il a de chances d'avoir ce rôle.
const GOUTS = {
  musique: c => .4 + c.nerf, cafe: c => 1.3 - c.force * .5 + (c.cle === "grognon" ? .8 : 0), lecture: c => c.patience + (c.cle === "curieux" ? .8 : 0), muscles: c => c.cle === "star" || c.cle === "pile" ? 2 : c.audace * .4, trebuche: c => 1.4 - c.adresse,
  veille: c => .3 + c.patience, papillon: c => c.coeur + (c.cle === "reveur" ? 1.4 : 0), bulleDeGomme: c => .3 + c.malice, vitre: c => c.flair * c.audace * 2, sonnerie: c => .5 + c.audace * .6, hoquet: c => 1.1 - c.patience * .6, mouche: c => .5 + (1 - c.patience),
  sieste: c => (1.2 - c.force) * 1.6 + c.patience * .5 - c.nerf * .5, avion: c => .3 + c.malice + (c.cle === "reveur" ? .7 : 0), jongle: c => c.adresse * 1.2 + c.nerf * .5 + (c.cle === "star" ? .5 : 0), equilibre: c => c.adresse + c.patience * .4,
  tope: c => c.nerf + c.coeur * .5, secret: c => .3 + c.malice, cachette: c => c.malice + c.nerf * .5, danse: c => .3 + c.nerf, tetes: c => .3 + c.adresse, neige: c => .3 + c.malice, cadeau: c => c.coeur * 1.6, photo: c => c.cle === "star" ? 3 : .7, chifoumi: () => 1,
  calin: c => c.coeur * (1.3 - c.audace * .5), sauteMouton: c => c.nerf + c.audace * .5, charge: c => 1.4 - c.force, bouderie: c => c.cle === "grognon" || c.cle === "star" ? 2.6 : .25, miroir: c => c.malice + c.flair * .4, soleil: () => 1, passes: c => .4 + c.nerf + c.audace * .3,
};
const tirer = liste => { let n = Math.random() * liste.reduce((t, [, p]) => t + max(0, p), 0); return (liste.find(([, p]) => (n -= max(0, p)) <= 0) || liste[0])?.[0]; };

export class Theatre {
  constructor(scene) { this.scene = scene; this.piece = null; this.vues = []; }

  // Les histoires possibles maintenant, avec leur chance de sortir.
  affiche() {
    const s = this.scene, b = s.bille, mois = new Date().getMonth(), hiver = [11, 0, 1].includes(mois), noel = s.saison === "noel", h = new Date().getHours(), balle = b.mode === "pose" && abs(b.x - s.terrain.maison) < 40 && s.acteurs.get(s.balle.chez)?.present ? 1 : 0;
    const seuls = { musique: 1.6, cafe: h < 11 ? 3 : h < 16 ? 1.2 : .3, lecture: s.moment === "nuit" ? 2.5 : 1.1, muscles: 1, trebuche: 1.2, veille: 1, papillon: s.moment === "jour" && !hiver ? 2.4 : .5, bulleDeGomme: 1.4, vitre: 1.5, sonnerie: 1.2, hoquet: 1.4, mouche: s.moment === "nuit" ? .5 : 1.3, sieste: h > 12 && h < 16 || s.moment === "nuit" ? 1.8 : .7, avion: 1.6, jongle: 2.6 * balle, equilibre: 1.5 * balle };
    const deux = { tope: 1.6, secret: 1.6, cachette: 1.6, danse: 1.6, tetes: 1.8 * balle, neige: hiver ? 1.8 : 0, cadeau: noel ? 2.4 : .4, photo: 1.6, chifoumi: 1.6, calin: 1.1, sauteMouton: 1.6, charge: .8, bouderie: 1.3, miroir: 1.6, soleil: s.hote.clientWidth > 520 ? 1.8 : 1, passes: 3 * balle };
    return s.la.length > 1 ? { ...Object.fromEntries(Object.entries(seuls).map(([k, v]) => [k, v * .6])), ...deux } : seuls;
  }
  // acteurs : imposés par la situation. Sinon, on choisit l'histoire, puis ceux à qui elle va le mieux.
  async jouer(nom, acteurs, plus) {
    const s = this.scene;
    if (calme.matches || this.piece || !s.la.length) return;
    nom ||= tirer(Object.entries(this.affiche()).filter(([k, v]) => v && !this.vues.includes(k)));
    if (!nom) return;
    if (!acteurs) this.vues = [nom, ...this.vues].slice(0, 11);
    acteurs ||= this.distribuer(nom);
    if (!acteurs[0]) return;
    const o = this.piece = new Piece(this, s);
    o.nom = nom;
    o.acteurs = acteurs.filter(Boolean);
    for (const a of o.acteurs) { s.vie.deranger(a); a.perso.oublier(); a.c.ennui *= .5; }
    try { await HISTOIRES[nom](o, acteurs[0], acteurs[1], plus); }
    catch (e) { if (e !== COUPE) console.error(e); }
    finally { if (this.piece === o) this.couper(); }
  }
  // Celui à qui le rôle va le mieux, et son voisin préféré : on ne traverse pas toute la foule.
  distribuer(nom) {
    const s = this.scene, l = [...s.la].sort((x, y) => x.x - y.x), gout = GOUTS[nom] || (() => 1), chez = s.acteurs.get(s.balle.chez);
    const a = BALLE.has(nom) ? chez : tirer(l.map(x => [x, max(.05, gout(x.c)) ** 1.6 * (1.2 - (x.dernierRole === nom ? .7 : 0))]));
    if (!a) return [];
    a.dernierRole = nom;
    if (!A_DEUX.has(nom)) return [a];
    const i = l.indexOf(a), voisins = [l[i - 1], l[i + 1]].filter(Boolean);
    return voisins.length ? [a, tirer(voisins.map(v => [v, .2 + a.c.amitie(v.id)]))] : [];
  }
  couper() {
    const o = this.piece, b = this.scene.bille;
    if (!o) return;
    this.piece = null;
    o.finie = true;
    o.menages.forEach(m => m());
    b.guet = null;
    b.fait = 0;
    if (b.mode === "tenue" && o.acteurs.includes(b.porteur.a)) b.lacher(0, 0, 0);
    for (const a of o.acteurs) {
      const p = a.perso;
      p.mime = null;
      p.afficher(null);
      p.derniereBulle?.remove();
      p.objet?.replaceChildren();
      if (p.passager) p.prendre(p.passager, 500);
      p.arreter();
      this.scene.rappeler(a, 150);
    }
  }
}
