// Les petites histoires que la troupe se joue quand personne ne lui demande rien.
// Une histoire s'arrête net dès qu'il se passe quelque chose : chacun range ses affaires et rentre chez lui.

import { svg } from "./commun.js";
import { calme, hasard, borner, FORMES } from "./personnage.js";
import { son } from "./sons.js";

const COUPE = Symbol("coupe");
const dessin = (d, o) => svg("path", { d, ...o });
const TASSE = () => svg("g", { transform: "translate(0 -5)" }, dessin("M-7 -6H7L5.600 7Q5.400 9 3.500 9H-3.500Q-5.400 9 -5.600 7Z", { fill: "#fff" }), dessin("M6.500 -3.500Q12 -3.500 11 1Q10 4.500 5.800 4", { fill: "none", stroke: "#fff", "stroke-width": 2 }),
  svg("ellipse", { cy: -5.800, rx: 6.600, ry: 1.800, fill: "#8a4b22" }), ...[-3, 1, 5].map((x, i) => dessin(`M${x} -10Q${x + 3} -14 ${x} -17T${x} -24`, { class: "vapeur", style: `animation-delay:${i * -.6}s` })));
const LIVRE = () => svg("g", {}, dessin("M0 -9Q-10 -14 -20 -10V9Q-10 5 0 10Q10 5 20 9V-10Q10 -14 0 -9Z", { fill: "#ff6f8d" }), dessin("M0 -7Q-9 -11.500 -17.500 -8.500V6.500Q-9 3.500 0 8Z", { fill: "#fff" }), dessin("M0 -7Q9 -11.500 17.500 -8.500V6.500Q9 3.500 0 8Z", { fill: "#eeeaff" }),
  dessin("M-14 -4Q-8 -6 -3 -3M-14 -.500Q-8 -2.500 -3 .500M3 -3Q8 -6 14 -4M3 .500Q8 -2.500 14 -.500", { fill: "none", stroke: "#9b93c9", "stroke-width": 1 }));
const CADEAU = () => svg("g", { transform: "translate(0 -9)" }, svg("rect", { x: -13, y: -8, width: 26, height: 21, rx: 2.500, fill: "#ff4f6d" }), svg("rect", { x: -15, y: -12, width: 30, height: 8, rx: 2, fill: "#ff7189" }), svg("rect", { x: -3, y: -12, width: 6, height: 25, fill: "#ffe48a" }),
  dessin("M0 -12C-13 -26 -16 -13 0 -12C16 -13 13 -26 0 -12Z", { fill: "none", stroke: "#ffe48a", "stroke-width": 3 }));
const PAPILLON = () => svg("g", {}, svg("g", { class: "aile" }, dessin("M0 0C-9 -13 -17 -5 -9 1C-15 5 -8 13 0 2Z", { fill: "#ff93c6" })), svg("g", { class: "aile droite" }, dessin("M0 0C9 -13 17 -5 9 1C15 5 8 13 0 2Z", { fill: "#ffb3d8" })), dessin("M0 -4V5", { stroke: "#5b2a55", "stroke-width": 2, "stroke-linecap": "round" }));

// ------------------------------------------------------------------ les outils d'une histoire

class Piece {
  constructor(theatre, scene) { Object.assign(this, { theatre, scene, finie: false, menages: [] }); }
  verifier() { if (this.finie) throw COUPE; }
  async pause(ms) { await new Promise(r => setTimeout(r, ms)); this.verifier(); }
  menage(faire) { this.menages.push(faire); }
  // x en pixels de la scène, là où se tiendra son centre
  async aller(a, x, vitesse = 110) { await a.perso.marcher((x - a.x) / this.scene.echelle, vitesse); this.verifier(); }
  async rentrer(a, vitesse = 120) { await a.perso.marcher(0, vitesse); this.verifier(); }
  poser(noeud, couche = this.scene.ciels) { couche.append(noeud); this.menage(() => noeud.remove()); return noeud; }
  tenir(a, objet, nom = "tenir", duree = 5000) { a.perso.objet.replaceChildren(svg("g", { class: "surgir" }, objet)); a.perso.mimer(nom, duree); this.menage(() => a.perso.objet.replaceChildren()); }
  lacher(a) { a.perso.objet.replaceChildren(); a.perso.mime = null; }
  face(a, b, ms = 1600) { this.scene.jeterUnOeil(a, b, ms); this.scene.jeterUnOeil(b, a, ms); }
  vise(a, x, y, ms) { this.scene.jeterUnOeil(a, [x, y], ms); }
  // La place de a, collé à b, du côté d'où il vient.
  contre(a, b, ecart = 8) { const s = Math.sign(a.x - b.x) || 1; return b.px + s * ((a.perso.demi + b.perso.demi) * this.scene.echelle + ecart); }
  yTete(a) { return this.scene.y - (a.perso.haut + a.perso.jambes) * this.scene.echelle; }
  // Quelque chose qui vole d'un point à un autre, en cloche.
  async voler(noeud, [x1, y1], [x2, y2], haut, ms, tours = 1) {
    this.poser(noeud);
    const images = Array.from({ length: 15 }, (_, i) => { const k = i / 14; return { transform: `translate(${x1 + (x2 - x1) * k}px, ${y1 + (y2 - y1) * k - haut * 4 * k * (1 - k)}px) rotate(${360 * tours * k}deg)` }; });
    noeud.animate(images, { duration: ms, fill: "both" });
    await this.pause(ms);
    noeud.remove();
  }
}

// ------------------------------------------------------------------ seul

const SEUL = {
  async musique(o, a) {
    const p = a.perso;
    p.afficher("egaliseur", 5200);
    for (let i = 0; i < 10; i++) {
      p.mimer("danse", 700);
      p.secouer(i % 2 ? -110 : 110);
      if (i % 2 === 0) { p.sauter(120); o.scene.symbole(a, i % 4 ? "\u266b" : "\u266a", 19); }
      if (i === 5) for (const b of o.scene.la) if (b !== a) { b.perso.prendre("content", 2400); b.perso.mimer("applaudir", 2400); }
      await o.pause(480);
    }
    p.afficher(null);
    p.prendre("etoiles", 1100);
  },
  async cafe(o, a) {
    const p = a.perso;
    o.tenir(a, TASSE());
    p.prendre("content", 1400);
    await o.pause(1300);
    for (let i = 0; i < 2; i++) {
      p.mimer("tenir", 1100, [10, p.haut * .5, 1]);
      p.prendre("repu", 1100);
      p.r.penche.but = -8;
      await o.pause(1000);
      p.mimer("tenir", 900);
      p.prendre("content", 1000);
      await o.pause(800);
    }
    p.bulle("ahh", 900);
    await o.pause(700);
    o.lacher(a);
  },
  async lecture(o, a) {
    const p = a.perso;
    o.tenir(a, LIVRE(), "livre", 6500);
    p.prendre("concentre", 3000);
    for (let i = 0; i < 6; i++) { o.vise(a, a.px + (i % 2 ? 26 : -26), o.scene.y + 30, 480); await o.pause(480); }
    p.prendre("surpris", 900);
    p.sauter(120);
    await o.pause(900);
    p.prendre("rire", 1500);
    await o.pause(1500);
    o.lacher(a);
  },
  async muscles(o, a) {
    const p = a.perso;
    p.prendre("malin", 3000);
    p.mimer("muscles", 2700);
    p.tasser(-1.4);
    for (let i = 0; i < 3; i++) { await o.pause(620); p.tasser(-1.5); o.scene.etincelles(a.px + (i % 2 ? 1 : -1) * p.demi * o.scene.echelle * 1.2, o.scene.y - p.haut * .8 * o.scene.echelle, 5); }
    p.prendre("clin", 900);
    p.mimer("pouce", 900);
    await o.pause(800);
  },
  // Il part fièrement, se prend les pieds, et regarde si quelqu'un a vu.
  async trebuche(o, a) {
    const p = a.perso, s = a.id === o.scene.moi ? -1 : 1;
    p.prendre("malin", 1500);
    await o.aller(a, a.x + s * 52, 90);
    p.prendre("surpris", 700);
    p.trebucher(s);
    await o.pause(230);
    son("chute");
    o.scene.poussiere(a);
    p.tasser(2);
    for (const b of o.scene.la) if (b !== a) { b.perso.prendre("rire", 1800); b.perso.mimer("ventre", 1800); }
    p.prendre("etourdi", 900);
    await o.pause(1250);
    p.prendre("boude", 700);
    p.mimer("hanches", 900);
    await o.pause(900);
    o.vise(a, a.px, 0, 1200);
    p.bulle("\u266a", 1100);
    p.mimer("gratter", 1000);
    await o.pause(1000);
    await o.rentrer(a, 80);
  },
  // L'écran de veille, avec le suspense du coin.
  async veille(o, a) {
    const p = a.perso;
    p.afficher("veille", 4600);
    p.mimer("basses", 4400);
    for (const b of o.scene.la) if (b !== a) { b.perso.prendre("curieux", 3600); o.scene.jeterUnOeil(b, a, 4200); }
    await o.pause(4500);
    p.afficher(null);
    p.prendre("surpris", 700);
    p.sauter(160);
    await o.pause(600);
  },
  async papillon(o, a) {
    const p = a.perso, s = o.scene, tete = o.yTete(a) - 9, x = a.px, sens = Math.random() < .5 ? 1 : -1, l = s.hote.clientWidth;
    const g = o.poser(svg("g", {}, PAPILLON())), trajet = [[x + sens * Math.min(170, l * .4), 40], [x + sens * 60, tete - 34], [x - sens * 40, tete - 4], [x + sens * 24, tete - 30], [x, tete]];
    const vol = g.animate(trajet.map(([a, b]) => ({ transform: `translate(${a}px, ${b}px)`, easing: "ease-in-out" })), { duration: 3600, fill: "both" });
    p.prendre("curieux", 3600);
    for (let i = 0; i < 6; i++) {
      const [vx, vy] = trajet[Math.min(4, Math.round(i * .8))];
      o.vise(a, vx, vy, 650);
      if (i === 2 || i === 3) { p.sauter(190); p.mimer("lever", 500); }
      await o.pause(600);
    }
    p.prendre("surpris", 500);
    o.vise(a, x, 0, 1700);
    await o.pause(520);
    p.prendre("amoureux", 1700);
    p.mimer("joues", 1700);
    await o.pause(1700);
    vol.cancel();
    g.animate([{ transform: `translate(${x}px, ${tete}px)` }, { transform: `translate(${x - sens * 70}px, ${tete - 50}px)` }, { transform: `translate(${x - sens * 150}px, -30px)` }], { duration: 1500, easing: "ease-in", fill: "both" });
    p.mimer("saluer", 1300);
    await o.pause(1500);
  },
  async bulleDeGomme(o, a) {
    const p = a.perso, g = svg("circle", { r: 1, cy: p.oeilY + p.tete.h, fill: "#ff8fc4", "fill-opacity": .85, stroke: "#ffc4e0", "stroke-width": .6 });
    p.prendre("concentre", 2600);
    for (let i = 0; i < 4; i++) { p.parler(); await o.pause(230); }
    p.flotte.append(g);
    o.menage(() => g.remove());
    const gonfle = g.animate([{ transform: "scale(1)" }, { transform: "scale(9)", offset: .35 }, { transform: "scale(8)", offset: .45 }, { transform: "scale(19)", offset: .8 }, { transform: "scale(22)" }], { duration: 2000, fill: "both", easing: "ease-in-out" });
    g.style.transformOrigin = `0 ${p.oeilY + p.tete.h}px`;
    await o.pause(1500);
    p.prendre("surpris", 700);
    await o.pause(500);
    gonfle.cancel();
    g.remove();
    son("boing");
    o.scene.gerbe(a.px, o.scene.yBouche(a), ["#ff8fc4", "#ffc4e0"], 12, 32);
    p.secouer(200);
    p.prendre("peur", 700);
    await o.pause(700);
    p.prendre("rire", 1300);
    await o.pause(900);
  },
  // Il vient coller son nez à la vitre, toque, et repart.
  async vitre(o, a) {
    const p = a.perso, s = o.scene, milieu = s.hote.clientWidth / 2;
    await o.aller(a, milieu + (a.x - milieu) * .3, 130);
    s.ciels.append(a.g); // devant tout le monde, balle comprise
    o.menage(() => { if (a.g.isConnected) s.troupe.append(a.g); });
    p.prendre("curieux", 5000);
    const h = p.haut, gros = p.demi > 60 ? 1.4 : 1.7, zoom = `translate(${p.route.x * (1 - gros)}px, ${h * (gros - 1) * .8}px) scale(${gros})`;
    const avance = p.manege.animate([{ transform: "none" }, { transform: zoom }], { duration: 620, easing: "cubic-bezier(.3,1.4,.5,1)", fill: "forwards" });
    o.menage(() => avance.cancel());
    o.vise(a, a.px, s.y + 60, 3600);
    await o.pause(900);
    for (let i = 0; i < 2; i++) {
      p.frapper();
      for (const d of [0, 190, 380]) setTimeout(() => { if (!o.finie) { s.onde(a.px + p.demi * .3, s.y - h * .45); son("tic"); } }, d);
      await o.pause(1000);
      p.cligner();
    }
    p.prendre("rire", 1200);
    p.mimer("saluer", 1200);
    await o.pause(1200);
    await p.manege.animate([{ transform: zoom }, { transform: "none" }], { duration: 420, easing: "ease-in-out" }).finished;
    avance.cancel();
    o.verifier();
    await o.rentrer(a, 130);
  },
  async sonnerie(o, a) {
    const p = a.perso;
    p.afficher("appel", 2600);
    p.mimer("lever", 2500);
    for (let i = 0; i < 6; i++) { p.secouer(i % 2 ? 150 : -150); if (i % 2 === 0) son("tic"); await o.pause(400); }
    p.afficher(null);
    p.prendre("surpris", 500);
    await o.pause(420);
    const mots = ["allô ?", "oui", "non", "ha ha", "bisous"];
    p.mimer("menton", 3400);
    for (const m of mots) { p.prendre(m === "ha ha" ? "rire" : "curieux", 700); p.bulle(m, 640, 15); for (let i = 0; i < 3; i++) setTimeout(() => p.parler(), i * 130); await o.pause(700); }
    p.prendre("content", 900);
  },
};

// ------------------------------------------------------------------ à deux

const DEUX = {
  async tope(o, a, b) {
    const s = o.scene, m = (a.x + b.x) / 2, e = (a.perso.demi + 12) * s.echelle, f = (b.perso.demi + 12) * s.echelle, sens = Math.sign(b.x - a.x);
    o.face(a, b, 2600);
    a.perso.prendre("content", 2600); b.perso.prendre("content", 2600);
    await Promise.all([o.aller(a, m - sens * e, 170), o.aller(b, m + sens * f, 170)]);
    a.perso.tasser(1.4); b.perso.tasser(1.4);
    await o.pause(230);
    a.perso.sauter(330); b.perso.sauter(330);
    a.perso.mimer("lever", 520, [a.perso.demi + 14, a.perso.haut * .95, sens]);
    b.perso.mimer("lever", 520, [-sens * (b.perso.demi + 14), b.perso.haut * .95, -sens]);
    await o.pause(210);
    son("choc");
    s.gerbe(m, s.y - 96 * s.echelle, ["#fff", "#ffe48a", "#ffc93c"], 16, 46);
    a.perso.prendre("rire", 1500); b.perso.prendre("rire", 1500);
    a.perso.secouer(-sens * 130); b.perso.secouer(sens * 130);
    await o.pause(1150);
    await Promise.all([o.rentrer(a), o.rentrer(b)]);
  },
  async secret(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x);
    a.perso.prendre("malin", 4000);
    a.perso.mimer("bouche", 500);
    await o.aller(a, o.contre(a, b, 10), 62);
    a.perso.r.rot.but = sens * 9;
    o.menage(() => a.perso.r.rot.but = 0);
    o.face(a, b, 2300);
    a.perso.mimer("bouche", 2200);
    for (let i = 0; i < 5; i++) { a.perso.parler(); if (i % 2 === 0) a.perso.bulle(["psst", "", "et là", "", "hi hi"][i], 620, 14); await o.pause(360); }
    b.perso.prendre("surpris", 900);
    b.perso.mimer("joues", 900);
    b.perso.sauter(190);
    await o.pause(800);
    a.perso.r.rot.but = 0;
    a.perso.prendre("rire", 1600); b.perso.prendre("rire", 1900);
    b.perso.mimer("ventre", 1700);
    son("rire");
    await o.pause(1300);
    await o.rentrer(a, 120);
  },
  // Celui qui compte ferme les yeux ; l'autre se cache derrière lui. Le PC, lui, dépasse de partout.
  async cachette(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x);
    b.perso.prendre("content", 700);
    b.perso.mimer("yeux", 6000);
    await o.pause(500);
    s.troupe.prepend(a.g);
    o.menage(() => { if (a.g.isConnected) s.troupe.append(a.g); });
    a.perso.prendre("malin", 5000);
    const course = o.aller(a, b.px + sens * (a.perso.demi > b.perso.demi ? 0 : b.perso.demi * .2) * s.echelle, 190);
    course.catch(() => {});
    for (const n of ["1", "2", "3"]) { b.perso.bulle(n, 700, 18); b.perso.parler(); await o.pause(780); }
    await course;
    b.perso.mime = null;
    b.perso.prendre("curieux", 1700);
    for (const d of [-1, 1, -1]) { o.vise(b, b.px + d * 200, s.y - 60, 520); b.perso.secouer(d * 90); await o.pause(520); }
    b.perso.mimer("gratter", 1000);
    b.perso.bulle("?", 900, 20);
    await o.pause(950);
    a.perso.sauter(400);
    a.perso.mimer("lever", 700);
    a.perso.bulle("bouh !", 900, 15);
    b.perso.prendre("peur", 700);
    b.perso.sauter(260);
    son("boing");
    await o.pause(800);
    a.perso.prendre("rire", 1500); b.perso.prendre("rire", 1500);
    a.perso.mimer("ventre", 1300); b.perso.mimer("ventre", 1300);
    await o.pause(1200);
    await o.rentrer(a, 170);
  },
  async danse(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x), m = (a.x + b.x) / 2, e = (a.perso.demi + b.perso.demi) * s.echelle * .5 + 18;
    await Promise.all([o.aller(a, m - sens * e, 160), o.aller(b, m + sens * e, 160)]);
    const pas = [["danse", 110, 0], ["danse", -110, 0], ["lever", 0, 230], ["applaudir", 0, 0], ["danse", 110, 0], ["danse", -110, 0], ["lever", 0, 260], ["dab", 0, 0]];
    for (const [i, [geste, tourne, saut]] of pas.entries()) {
      for (const [c, d] of [[a, 1], [b, geste === "dab" ? 1 : 1]]) {
        c.perso.prendre(geste === "dab" ? "malin" : "rire", 900);
        c.perso.mimer(geste, geste === "dab" ? 900 : 560);
        if (tourne) c.perso.secouer(tourne * d * 1.5);
        if (saut) c.perso.sauter(saut);
      }
      if (i % 2 === 0) s.symbole(i % 4 ? a : b, i % 4 ? "\u266b" : "\u266a", 20);
      await o.pause(geste === "dab" ? 900 : 520);
    }
    s.gerbe(m, s.y - 60, ["#ff6fae", "#6bcaff", "#ffd047"], 14, 70);
    await Promise.all([o.rentrer(a), o.rentrer(b)]);
  },
  // Une partie de têtes avec la balle, pour de faux : elle rentre toujours chez elle à la fin.
  async tetes(o, a, b) {
    const s = o.scene, balle = s.bille;
    if (balle.mode !== "pose") return;
    const tete = c => ({ x: c.px, y: o.yTete(c) - 11 }), chez = s.acteurs.get(s.balle.chez) === b ? [b, a] : [a, b];
    o.menage(() => { if (balle.mode === "vol") balle.lacher(0, 0); balle.vol = null; });
    chez[0].perso.prendre("malin", 900);
    chez[0].perso.secouer(chez[1].x > chez[0].x ? 200 : -200);
    for (let i = 0; i < 6; i++) {
      const de = chez[i % 2], vers = chez[(i + 1) % 2];
      vers.perso.prendre("curieux", 700);
      vers.perso.mimer("equilibre", 700);
      balle.lancer("cloche", { x: balle.x, y: balle.y }, tete(vers), .78);
      balle.pourRire = true;
      await o.pause(740 * .78 - 90);
      vers.perso.sauter(170);
      await o.pause(95);
      s.touchee(vers, 240);
      if (i === 4) { vers.perso.prendre("etoiles", 900); }
      de.perso.prendre("content", 500);
    }
    balle.lacher(0, -200);
    await o.pause(900);
    a.perso.mimer("applaudir", 1000); b.perso.mimer("applaudir", 1000);
    await o.pause(900);
  },
  async neige(o, a, b) {
    const s = o.scene, boule = r => svg("g", {}, svg("circle", { r, fill: "#fff" }), svg("circle", { r: r * .8, cx: r * .15, cy: r * .15, fill: "#dfe6ff" }));
    const tirer = async (de, vers, rate) => {
      const sens = Math.sign(vers.x - de.x), main = [de.px + sens * de.perso.demi * s.echelle, s.y - 24];
      de.perso.prendre("malin", 1500);
      de.perso.mimer("frotter", 700);
      await o.pause(650);
      de.perso.mimer("tenir", 200, [sens * de.perso.epaule, de.perso.haut * 1.05, sens]);
      de.perso.secouer(sens * 230);
      son("file");
      if (rate) { vers.perso.mimer("basses", 500); setTimeout(() => !o.finie && vers.perso.tasser(3.4), 240); }
      await o.voler(boule(6.5), main, [vers.px + (rate ? sens * 90 : 0), rate ? s.y - 60 : s.yBouche(vers)], 46, 460, 2);
      if (rate) { vers.perso.prendre("rire", 900); vers.perso.mimer("hanches", 900); return; }
      s.gerbe(vers.px, s.yBouche(vers), ["#fff", "#dfe6ff"], 14, 34);
      son("choc");
      vers.perso.secouer(sens * 260);
      vers.perso.prendre("atchoum", 600);
      const tache = svg("g", { class: "surgir" }, dessin("M-15 0C-19 -11 -7 -16 1 -13C10 -17 19 -8 15 1C19 9 8 14 0 11C-9 15 -19 9 -15 0Z", { fill: "#fff" }));
      vers.perso.visage.append(tache);
      o.menage(() => tache.remove());
      de.perso.prendre("rire", 1200);
      de.perso.mimer("ventre", 1200);
      await o.pause(700);
      for (let i = 0; i < 4; i++) { vers.perso.secouer(i % 2 ? 330 : -330); await o.pause(95); }
      tache.remove();
      s.gerbe(vers.px, s.yBouche(vers), ["#fff"], 9, 44);
      vers.perso.prendre("boude", 700);
      await o.pause(420);
    };
    await tirer(a, b);
    await tirer(b, a);
    await tirer(a, b, true);
    o.face(a, b, 1200);
    a.perso.prendre("rire", 1200);
    await o.pause(900);
  },
  async cadeau(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x);
    a.perso.prendre("content", 5000);
    o.tenir(a, CADEAU(), "tenir", 7000);
    await o.aller(a, o.contre(a, b, 26), 85);
    o.face(a, b, 1500);
    a.perso.bulle("pour toi", 1000, 14);
    b.perso.prendre("surpris", 900);
    b.perso.mimer("joues", 900);
    await o.pause(1000);
    o.lacher(a);
    const g = o.poser(svg("g", { transform: `translate(${(a.px + b.px) / 2 + sens * 4} ${s.y})` }, CADEAU()), s.sols);
    b.perso.prendre("curieux", 1200);
    g.firstChild.animate([0, -6, 6, -8, 8, 0].map(r => ({ transform: `translate(0, -9px) rotate(${r}deg)` })), { duration: 700 });
    await o.pause(750);
    g.remove();
    son("trouve");
    s.gerbe((a.px + b.px) / 2, s.y - 26, ["#ff6fae", "#ffd047", "#6bcaff", "#69e2b2"], 22, 78);
    s.confettis(22);
    b.perso.prendre("amoureux", 2200); b.perso.sauter(260); b.perso.mimer("lever", 700);
    await o.pause(800);
    a.perso.mimer("coeur", 1300); a.perso.prendre("amoureux", 1300);
    for (let i = 0; i < 4; i++) s.coeur(b.px + hasard(-22, 22), o.yTete(b));
    await o.pause(1300);
    await o.rentrer(a, 120);
  },
  async photo(o, a, b) {
    const s = o.scene, [t, c] = a.perso.demi < 60 ? [a, b] : [b, a], sens = Math.sign(c.x - t.x);
    t.perso.prendre("malin", 3000);
    t.perso.mimer("saluer", 900);
    t.perso.bulle("selfie ?", 900, 14);
    c.perso.prendre("content", 5000);
    await o.pause(700);
    await o.aller(c, o.contre(c, t, 4), 150);
    c.perso.r.rot.but = -sens * 6; t.perso.r.rot.but = sens * 6;
    o.menage(() => c.perso.r.rot.but = t.perso.r.rot.but = 0);
    t.perso.mimer("lever", 2200, [-sens * (t.perso.epaule + 18), t.perso.haut * 1.1, -sens]);
    c.perso.mimer("pouce", 2200);
    for (const x of [t, c]) o.vise(x, t.px - sens * 60, 0, 2300);
    for (const n of ["3", "2", "1"]) { t.perso.bulle(n, 420, 18); await o.pause(450); }
    t.perso.prendre("rire", 1500); c.perso.prendre("rire", 1500);
    t.perso.afficher("eclair", 520);
    s.flash();
    son("flash");
    await o.pause(520);
    const x = (t.px + c.px) / 2, cl = [t, c].map(z => z.halo.getAttribute("class"));
    const cliche = svg("g", {}, svg("rect", { x: -17, y: -20, width: 34, height: 40, rx: 2, fill: "#fff" }), svg("rect", { x: -14, y: -17, width: 28, height: 26, fill: "#2c2768" }),
      ...[-6, 7].map((dx, i) => svg("g", { class: cl[i], transform: `translate(${dx} -3)` }, svg("rect", { x: -5, y: -7, width: 10, height: 15, rx: 2.500, fill: "var(--vif)" }), dessin("M-2.500 -2V0M2.500 -2V0M-2 3Q0 5 2 3", { stroke: "#14112f", "stroke-width": 1.300, fill: "none", "stroke-linecap": "round" }))));
    o.poser(cliche);
    cliche.animate([{ transform: `translate(${x}px, ${s.ciel}px) rotate(-30deg) scale(.4)`, opacity: 0 }, { transform: `translate(${x - 16}px, ${s.ciel + 24}px) rotate(12deg)`, opacity: 1, offset: .2 }, { transform: `translate(${x + 14}px, ${s.y - 70}px) rotate(-14deg)`, offset: .6 }, { transform: `translate(${x}px, ${s.y - 17}px) rotate(7deg)`, opacity: 1 }], { duration: 1700, easing: "ease-in-out", fill: "both" });
    await o.pause(1900);
    for (const z of [t, c]) { o.vise(z, x, s.y, 1200); z.perso.prendre("content", 1300); }
    await o.pause(1300);
    cliche.remove();
    c.perso.r.rot.but = t.perso.r.rot.but = 0;
    await o.rentrer(c, 130);
  },
  async chifoumi(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x), signes = ["✊", "✋", "✌️"];
    o.face(a, b, 4200);
    await Promise.all([o.aller(a, a.x + sens * 26, 90), o.aller(b, b.x - sens * 26, 90)]);
    a.perso.prendre("malin", 2600); b.perso.prendre("malin", 2600);
    for (let i = 0; i < 3; i++) { for (const c of [a, b]) { c.perso.mimer("taper", 330); c.perso.tasser(1); } son("pas"); await o.pause(360); }
    const x = Math.floor(Math.random() * 3), y = Math.floor(Math.random() * 3), g = (x - y + 3) % 3;
    a.perso.bulle(signes[x], 1700, 24); b.perso.bulle(signes[y], 1700, 24);
    son("bulle");
    await o.pause(900);
    if (!g) { for (const c of [a, b]) { c.perso.prendre("rire", 1300); c.perso.mimer("gratter", 1200); } }
    else {
      const [gagne, perd] = g === 1 ? [a, b] : [b, a];
      gagne.perso.prendre("etoiles", 1700); gagne.perso.mimer("lever", 1500); gagne.perso.sauter(280);
      setTimeout(() => !o.finie && gagne.perso.sauter(240), 520);
      perd.perso.prendre("boude", 1700); perd.perso.mimer("hanches", 1600);
      s.gerbe(gagne.px, o.yTete(gagne), ["#ffd047", "#fff"], 12, 44);
    }
    await o.pause(1700);
    await Promise.all([o.rentrer(a), o.rentrer(b)]);
  },
  async calin(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x);
    a.perso.prendre("triste", 1500);
    a.perso.mimer("basses", 1500);
    await o.pause(1300);
    b.perso.prendre("curieux", 900);
    s.jeterUnOeil(b, a, 1500);
    await o.pause(600);
    await o.aller(b, o.contre(b, a, -6), 150);
    b.perso.prendre("amoureux", 2600);
    b.perso.mimer("ouvertes", 2500, [-sens * (b.perso.demi + 8), b.perso.haut * .45, 0]);
    a.perso.prendre("surpris", 400);
    await o.pause(400);
    a.perso.prendre("amoureux", 2300);
    a.perso.mimer("ouvertes", 2100, [sens * (a.perso.demi + 8), a.perso.haut * .45, 0]);
    for (let i = 0; i < 6; i++) { s.coeur((a.px + b.px) / 2 + hasard(-20, 20), o.yTete(a) + 14); a.perso.secouer(i % 2 ? 40 : -40); b.perso.secouer(i % 2 ? 40 : -40); await o.pause(340); }
    son("coeur");
    await o.rentrer(b, 120);
    a.perso.prendre("content", 1500);
  },
  // Prendre de l'élan, et passer par-dessus l'autre.
  async sauteMouton(o, a, b) {
    const s = o.scene, sens = Math.sign(b.x - a.x), l = s.hote.clientWidth, la = b.px + sens * (a.perso.demi + b.perso.demi) * s.echelle + sens * 16;
    const place = la > a.perso.demi * s.echelle && la < l - a.perso.demi * s.echelle;
    a.perso.prendre("concentre", 1200);
    a.perso.mimer("frotter", 700);
    await o.aller(a, a.x - sens * 14, 60);
    await o.pause(350);
    b.perso.prendre("surpris", 1500);
    b.perso.mimer("yeux", 1400);
    const court = o.aller(a, place ? la : b.px, 330);
    court.catch(() => {});
    s.troupe.append(a.g);
    const d = Math.abs(b.px - a.px) / 330 / s.echelle * 1000;
    await o.pause(Math.max(0, d - 420));
    a.perso.sauter(620);
    a.perso.mimer("lever", 800);
    a.perso.prendre("etoiles", 1200);
    b.perso.tasser(3);
    son("file");
    await court;
    await o.pause(260);
    if (!place) { a.perso.sauter(330); await a.perso.marcher((b.px - sens * (a.perso.demi + b.perso.demi) * s.echelle - a.x) / s.echelle, 300); o.verifier(); }
    s.poussiere(a);
    son("choc");
    a.perso.prendre("rire", 1200);
    b.perso.prendre("content", 1400);
    b.perso.mimer("applaudir", 1400);
    await o.pause(900);
    if (place) { a.perso.sauter(620); b.perso.tasser(3); }
    await o.rentrer(a, 300);
  },
  async charge(o, a, b) {
    const s = o.scene;
    a.perso.afficher("charge", 2600);
    a.perso.mimer("ouvertes", 2600);
    b.perso.prendre("curieux", 2500);
    s.jeterUnOeil(b, a, 2500);
    await o.pause(1650);
    a.perso.afficher("texte", 900, "100");
    await o.pause(800);
    a.perso.afficher(null);
    a.perso.prendre("etoiles", 1300);
    a.perso.sauter(330);
    a.perso.mimer("muscles", 1200);
    s.etincelles(a.px, o.yTete(a), 12);
    await o.pause(1100);
  },
};

// ------------------------------------------------------------------ le directeur

export class Theatre {
  constructor(scene) { this.scene = scene; this.piece = null; this.vues = []; }

  // Les histoires possibles maintenant, avec leur chance de sortir.
  affiche() {
    const s = this.scene, hiver = [11, 0, 1].includes(new Date().getMonth()), noel = s.saison === "noel", matin = new Date().getHours() < 11;
    const seuls = { musique: 2, cafe: matin ? 3 : 1, lecture: s.moment === "nuit" ? 2.5 : 1.3, muscles: 1.2, trebuche: 1.6, veille: 1.4, papillon: s.moment === "jour" && !hiver ? 2.4 : .8, bulleDeGomme: 1.6, vitre: 1.8, sonnerie: 1.5 };
    const deux = { tope: 2, secret: 1.8, cachette: 2, danse: 2, tetes: s.bille.mode === "pose" ? 2.4 : 0, neige: hiver ? 3 : 0, cadeau: noel ? 3 : .5, photo: 2, chifoumi: 2, calin: 1.3, sauteMouton: 1.6, charge: 1 };
    return s.la.length > 1 ? { ...Object.fromEntries(Object.entries(seuls).map(([k, v]) => [k, v * .5])), ...deux } : seuls;
  }
  async jouer(nom) {
    const s = this.scene;
    if (calme.matches || this.piece || !s.la.length) return;
    if (!nom) {
      const choix = Object.entries(this.affiche()).filter(([k, v]) => v && !this.vues.includes(k));
      let n = Math.random() * choix.reduce((t, [, v]) => t + v, 0);
      nom = (choix.find(([, v]) => (n -= v) <= 0) || choix[0])[0];
    }
    this.vues = [nom, ...this.vues].slice(0, 6);
    const [a, b] = this.distribuer(nom in DEUX), o = this.piece = new Piece(this, s);
    o.nom = nom;
    o.acteurs = [a, b].filter(Boolean);
    try { await (DEUX[nom] || SEUL[nom])(o, a, b); }
    catch (e) { if (e !== COUPE) console.error(e); }
    finally { if (this.piece === o) this.couper(); }
  }
  // Toujours avec celui qui regarde, ou avec deux voisins : on ne traverse pas toute la foule.
  distribuer(deux) {
    const l = [...this.scene.la].sort((x, y) => x.x - y.x), i = Math.floor(Math.random() * l.length);
    if (!deux || l.length < 2) return [l[i]];
    const j = borner(Math.floor(Math.random() * (l.length - 1)), 0, l.length - 2);
    return Math.random() < .5 ? [l[j], l[j + 1]] : [l[j + 1], l[j]];
  }
  couper() {
    const o = this.piece;
    if (!o) return;
    this.piece = null;
    o.finie = true;
    o.menages.forEach(m => m());
    for (const a of o.acteurs) {
      const p = a.perso;
      p.mime = null;
      p.afficher(null);
      p.derniereBulle?.remove();
      p.objet?.replaceChildren();
      if (p.passager) p.prendre(p.passager, 500);
      p.route.fini?.();
      p.route.fini = null;
      p.route.but = p.route.x;
      this.scene.rappeler(a);
    }
  }
}
export const HISTOIRES = { ...SEUL, ...DEUX };
