// Les histoires de la troupe, seul, à deux, et avec ta souris. Celles avec la balle sont dans ballons.js.
// o : les outils de l'histoire (theatre.js). a, b : les acteurs.

import { svg } from "./commun.js";
import { hasard } from "./personnage.js";
import { son } from "./sons.js";

const dessin = (d, o) => svg("path", { d, ...o });
const TASSE = () => svg("g", { transform: "translate(0 -5)" }, dessin("M-7 -6H7L5.600 7Q5.400 9 3.500 9H-3.500Q-5.400 9 -5.600 7Z", { fill: "#fff" }), dessin("M6.500 -3.500Q12 -3.500 11 1Q10 4.500 5.800 4", { fill: "none", stroke: "#fff", "stroke-width": 2 }),
  svg("ellipse", { cy: -5.800, rx: 6.600, ry: 1.800, fill: "#8a4b22" }), ...[-3, 1, 5].map((x, i) => dessin(`M${x} -10Q${x + 3} -14 ${x} -17T${x} -24`, { class: "vapeur", style: `animation-delay:${i * -.6}s` })));
const LIVRE = () => svg("g", {}, dessin("M0 -9Q-10 -14 -20 -10V9Q-10 5 0 10Q10 5 20 9V-10Q10 -14 0 -9Z", { fill: "#ff6f8d" }), dessin("M0 -7Q-9 -11.500 -17.500 -8.500V6.500Q-9 3.500 0 8Z", { fill: "#fff" }), dessin("M0 -7Q9 -11.500 17.500 -8.500V6.500Q9 3.500 0 8Z", { fill: "#eeeaff" }),
  dessin("M-14 -4Q-8 -6 -3 -3M-14 -.500Q-8 -2.500 -3 .500M3 -3Q8 -6 14 -4M3 .500Q8 -2.500 14 -.500", { fill: "none", stroke: "#9b93c9", "stroke-width": 1 }));
const CADEAU = () => svg("g", { transform: "translate(0 -9)" }, svg("rect", { x: -13, y: -8, width: 26, height: 21, rx: 2.500, fill: "#ff4f6d" }), svg("rect", { x: -15, y: -12, width: 30, height: 8, rx: 2, fill: "#ff7189" }), svg("rect", { x: -3, y: -12, width: 6, height: 25, fill: "#ffe48a" }),
  dessin("M0 -12C-13 -26 -16 -13 0 -12C16 -13 13 -26 0 -12Z", { fill: "none", stroke: "#ffe48a", "stroke-width": 3 }));
const PAPILLON = () => svg("g", {}, svg("g", { class: "aile" }, dessin("M0 0C-9 -13 -17 -5 -9 1C-15 5 -8 13 0 2Z", { fill: "#ff93c6" })), svg("g", { class: "aile droite" }, dessin("M0 0C9 -13 17 -5 9 1C15 5 8 13 0 2Z", { fill: "#ffb3d8" })), dessin("M0 -4V5", { stroke: "#5b2a55", "stroke-width": 2, "stroke-linecap": "round" }));

// ------------------------------------------------------------------ seul

export const SEUL = {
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
  // Le hoquet. Il essaie tout, et c'est un ami qui le guérit en lui faisant peur.
  async hoquet(o, a) {
    const p = a.perso, s = o.scene, hic = () => { p.prendre("surpris", 420); p.sauter(150); p.tasser(-1.6); p.bulle("hic", 520, 15); son("hic"); };
    for (let i = 0; i < 3; i++) { hic(); await o.pause(hasard(620, 1250)); if (i === 1) { p.prendre("doute", 700); p.mimer("bouche", 700); await o.pause(500); } }
    p.prendre("concentre", 2300); // il retient sa respiration
    p.mimer("hanches", 2200);
    p.r.joues.but = 1;
    for (let i = 0; i < 5; i++) { p.tasser(-.55); await o.pause(380); }
    hic();
    await o.pause(700);
    const ami = s.la.filter(b => b !== a && s.libre(b)).sort((x, y) => a.c.amitie(y.id) - a.c.amitie(x.id))[0];
    if (!ami) { p.prendre("blase", 1200); s.dit(a, "bon…"); await o.pause(900); hic(); await o.pause(700); return; }
    o.inviter(ami);
    const q = ami.perso, sens = Math.sign(a.x - ami.x);
    o.vise(a, a.px + sens * 200, s.y - 60, 4200);
    q.prendre("malin", 4000);
    await o.aller(ami, o.contre(ami, a, 12), 70); // sur la pointe des pieds
    q.mimer("bouche", 500);
    await o.pause(450);
    q.sauter(330);
    q.mimer("lever", 700);
    q.bulle("bouh !", 900, 16);
    son("boing");
    p.prendre("peur", 900);
    p.sauter(330);
    p.secouer(sens * 200);
    await o.pause(1300);
    p.prendre("doute", 900);
    await o.pause(900);
    s.dit(a, "c'est parti !");
    p.prendre("rire", 1500);
    a.c.sympathiser(ami.id, .05);
    ami.c.sympathiser(a.id, .03);
    await o.pause(1300);
    if (Math.random() < .4) { q.prendre("surpris", 420); q.sauter(150); q.bulle("hic", 520, 15); son("hic"); await o.pause(900); q.prendre("blase", 900); }
    await o.rentrer(ami, 120);
  },
  // Une mouche le nargue. Il finit par se taper dessus.
  async mouche(o, a) {
    const p = a.perso, s = o.scene, e = s.echelle, l = s.hote.clientWidth, nez = [a.px + p.demi * .2 * e, s.y + (p.oeilY - 5) * e], temps = 150;
    const g = o.poser(svg("g", {}, svg("g", { class: "mouche" }, svg("ellipse", { cx: -2.4, cy: -2.6, rx: 3.2, ry: 1.7, fill: "#fff", "fill-opacity": .65, transform: "rotate(28)" }), svg("ellipse", { cx: 2.4, cy: -2.6, rx: 3.2, ry: 1.7, fill: "#fff", "fill-opacity": .65, transform: "rotate(-28)" }), svg("ellipse", { rx: 2.6, ry: 2, fill: "#1b1730" }))));
    const c = Math.random() < .5 ? -1 : 1, points = Array.from({ length: 30 }, (_, i) => { const k = i / 29, t = i * .62; return [a.px + c * Math.cos(t) * (150 - 110 * k) * Math.min(1, l / 500) + hasard(-15, 15), nez[1] - 26 + Math.sin(t * 1.7) * (44 - 22 * k) + hasard(-10, 10)]; });
    points[0] = [c > 0 ? l + 20 : -20, 30];
    points.push(nez, nez);
    const vol = (liste, ms) => g.animate(liste.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })), { duration: ms, fill: "forwards" });
    vol(points, points.length * temps);
    p.prendre("curieux", 2300);
    for (let i = 0; i < 30; i++) {
      const [x, y] = points[i];
      o.vise(a, x, y, 260);
      if (i === 14) p.prendre("vexe", 2600);
      if (i === 16 || i === 22) { p.mimer("tenir", 260, [(x - a.px) / e, (s.y - y) / e, 0, .03]); p.sauter(140); son("tic"); } // clap, à côté
      await o.pause(temps);
    }
    p.r.gx.but = 0;
    p.prendre("concentre", 1600); // elle est posée sur son écran
    o.vise(a, nez[0], nez[1], 1500);
    p.mimer("chef", 1000);
    await o.pause(1050);
    p.mimer("paume", 420);
    await o.pause(110);
    son("choc");
    p.r.rot.v -= 260;
    p.tasser(2);
    s.etincelles(nez[0], nez[1], 7);
    vol([nez, [nez[0] - c * 40, nez[1] - 40], [nez[0] + c * 60, nez[1] - 70], [c > 0 ? l + 30 : -30, 10]], 1300);
    p.prendre("etourdi", 1200);
    for (const b of s.la) if (b !== a) { b.perso.prendre("rire", 1500); b.perso.mimer("pouffer", 1400); }
    await o.pause(1300);
    p.prendre(a.c.cle === "zen" ? "serein" : "boude", 1000);
    await o.pause(700);
  },
  // Un petit somme, assis. Les autres font moins de bruit.
  async sieste(o, a) {
    const p = a.perso, s = o.scene;
    p.prendre("baille", 1300);
    p.mimer("etirer", 1200);
    await o.pause(1300);
    p.asseoir(true);
    p.prendre("somnole", 1500);
    await o.pause(1500);
    p.prendre("dort", 7000);
    p.souffler(.5, 2.2);
    p.r.rot.but = 7;
    o.menage(() => p.r.rot.but = 0);
    for (let i = 0; i < 3; i++) {
      s.ronfler(a);
      if (i === 1) for (const b of s.la) if (b !== a && s.libre(b)) { o.vise(b, a.px, s.y - 40, 1200); b.perso.mimer("bouche", 800); s.dit(b, "chut"); break; }
      await o.pause(2100);
    }
    p.r.rot.but = 0;
    p.r.penche.v += 140; // la tête tombe, et il se réveille tout seul
    p.prendre("surpris", 700);
    p.asseoir(false);
    s.dit(a, "je dormais pas");
    a.c.force = Math.min(1, a.c.force + .3);
    await o.pause(900);
  },
  // L'avion en papier. Il fait un looping, et il retombe toujours sur quelqu'un.
  async avion(o, a) {
    const p = a.perso, s = o.scene, e = s.echelle, l = s.hote.clientWidth, sens = a.x > l / 2 ? -1 : 1, autres = s.la.filter(b => b !== a), cible = autres[Math.floor(Math.random() * autres.length)];
    const papier = () => svg("g", {}, dessin("M12 0L-10 -7L-5 0Z", { fill: "#fff" }), dessin("M12 0L-5 0L-9 6Z", { fill: "#cfd3f5" }));
    p.prendre("concentre", 1600);
    p.mimer("frotter", 1500);
    await o.pause(1400);
    o.tenir(a, papier(), "tenir", 1600);
    p.prendre("malin", 1500);
    await o.pause(600);
    p.secouer(-sens * 130);
    await o.pause(260);
    p.secouer(sens * 280);
    p.mimer("tenir", 300, [sens * p.epaule * 1.2, p.haut, sens]);
    o.lacher(a);
    son("file");
    const de = [a.px + sens * (p.demi + 12) * e, s.y - p.haut * e], la = cible && Math.sign(cible.x - a.x) === sens ? [cible.px, o.yTete(cible) - 6] : [Math.max(20, Math.min(l - 20, de[0] + sens * Math.max(140, l * .5))), s.y - 4];
    const mi = [de[0] + (la[0] - de[0]) * .5, Math.max(38, de[1] - 34)], r = Math.min(24, mi[1] - 10), points = [];
    for (let i = 0; i <= 12; i++) { const k = i / 12; points.push([de[0] + (mi[0] - de[0]) * k, de[1] + (mi[1] + r - de[1]) * (1 - (1 - k) ** 2)]); }
    for (let i = 1; i <= 14; i++) { const t = i / 14 * 2 * Math.PI; points.push([mi[0] + sens * Math.sin(t) * r, mi[1] + Math.cos(t) * r]); }
    for (let i = 1; i <= 16; i++) { const k = i / 16; points.push([mi[0] + (la[0] - mi[0]) * k, mi[1] + r + (la[1] - mi[1] - r) * k ** 1.6]); }
    const g = o.poser(papier()), images = points.map(([x, y], i) => { const [u, v] = points[Math.max(0, i - 1)], [w, z] = points[Math.min(points.length - 1, i + 1)]; return { transform: `translate(${x}px, ${y}px) scale(1, ${sens}) rotate(${Math.atan2((z - v) * sens, w - u) * 180 / Math.PI}deg)` }; });
    // rotate(180deg) d'un coup au milieu du looping ferait un demi-tour : on déroule les angles.
    let avant = null;
    for (const im of images) { let x = +im.transform.match(/rotate\((.*)deg/)[1]; if (avant !== null) while (Math.abs(x - avant) > 180) x += x < avant ? 360 : -360; avant = x; im.transform = im.transform.replace(/rotate\(.*/, `rotate(${x}deg)`); }
    const duree = 2700;
    g.animate(images, { duration: duree, fill: "forwards", easing: "linear" });
    for (let i = 0; i < 9; i++) { const q = points[Math.floor(i / 9 * points.length)]; for (const b of s.la) o.vise(b, ...q, 420); if (i === 3) { p.prendre("etoiles", 1500); p.mimer("lever", 1200); } await o.pause(duree / 9); }
    if (la[1] < s.y - 10) {
      son("tic");
      cible.perso.prendre("surpris", 700);
      cible.perso.tasser(1.2);
      g.animate([{ transform: images.at(-1).transform }, { transform: `translate(${la[0] + sens * 16}px, ${s.y - 4}px) scale(1, ${sens}) rotate(${avant + 140}deg)` }], { duration: 460, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
      await o.pause(700);
      cible.perso.prendre(cible.c.cle === "grognon" ? "vexe" : "rire", 1300);
      p.prendre("gene", 1200);
      p.mimer("menotte", 1100);
      if (cible.c.cle === "grognon") s.dit(cible, "très drôle");
    } else p.prendre("content", 1200);
    await o.pause(1300);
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

export const DEUX = {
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
  // Prendre de l'élan, et passer par-dessus l'autre. L'élan et la hauteur se calculent : il passe toujours tout juste.
  async sauteMouton(o, a, b) {
    const s = o.scene, e = s.echelle, sens = Math.sign(b.x - a.x), p = a.perso, q = b.perso, l = s.hote.clientWidth, bord = p.demi * e;
    p.prendre("concentre", 1500);
    p.mimer("frotter", 700);
    await o.aller(a, a.x - sens * 14, 60);
    await o.pause(350);
    q.prendre("surpris", 1700);
    q.mimer("yeux", 1500);
    q.tasser(1.5);
    s.troupe.append(a.g);
    const passer = async sens => {
      const v = Math.sqrt(2800 * (q.haut + q.jambes + 18)), air = v / 700, ecart = (p.demi + q.demi) * e + 12, course = Math.max(300, 2 * ecart / air / e + 40), la = Math.max(bord, Math.min(l - bord, b.px + sens * ecart));
      const court = o.aller(a, la, course / p.allure.vitesse);
      court.catch(() => {});
      await o.quand(() => (b.px - a.px) * sens < Math.max(ecart * .9, Math.abs(p.route.v) * e * air / 2) || !p.enRoute, 2500);
      p.sauter(v / p.allure.saut);
      p.mimer("lever", 800);
      p.prendre("etoiles", 1200);
      q.tasser(3);
      son("file");
      await court;
      await o.quand(() => p.hauteur < 1, 900);
      s.poussiere(a);
      son("choc");
    };
    await passer(sens);
    p.prendre("rire", 1200);
    q.prendre("content", 1400);
    q.mimer("applaudir", 1400);
    await o.pause(900);
    if ((a.px - b.px) * sens > 0) await passer(-sens);
    await o.rentrer(a, 200);
  },
  // Il boude, dos tourné. L'autre a tout essayé, sauf d'être gentil.
  async bouderie(o, a, b) {
    const s = o.scene, p = a.perso, q = b.perso, sens = Math.sign(a.x - b.x);
    p.prendre("vexe", 1500);
    p.mimer("croises", 1500);
    s.dit(a, "hmpf");
    son("soupir");
    await o.pause(1000);
    p.retourner(true);
    o.menage(() => p.retourner(false));
    q.prendre("surpris", 900);
    s.jeterUnOeil(b, a, 5000);
    await o.pause(1000);
    await o.aller(b, o.contre(b, a, 14), 110);
    s.dit(b, b.c.cle === "timide" ? "pardon" : "hé…");
    q.mimer("frapper", 900);
    await o.pause(1100);
    p.secouer(-sens * 90); // non
    await o.pause(160);
    p.secouer(sens * 90);
    son("non");
    await o.pause(900);
    q.prendre("malin", 1500);
    q.mimer("montrer", 1400, [sens * (q.demi + 10), q.haut * .5, sens]); // des chatouilles dans le dos
    for (let i = 0; i < 5; i++) { p.secouer(i % 2 ? 110 : -110); if (i === 2) s.symbole(a, "hi", 13); await o.pause(230); }
    p.retourner(false);
    p.prendre("rire", 1300);
    son("rire");
    await o.pause(700);
    q.prendre("amoureux", 1500);
    q.mimer("ouvertes", 1500, [sens * (q.demi + 8), q.haut * .45, 0]);
    s.coeur((a.px + b.px) / 2, o.yTete(a) + 10);
    await o.pause(1100);
    p.prendre(a.c.cle === "grognon" ? "gene" : "content", 1500);
    a.c.sympathiser(b.id, .06);
    b.c.sympathiser(a.id, .04);
    await o.rentrer(b, 120);
  },
  // L'un copie l'autre. L'autre finit par s'en rendre compte, et lui tend un piège.
  async miroir(o, a, b) {
    const s = o.scene, p = a.perso, q = b.perso, gestes = ["hanches", "muscles", "etirer", "danse", "lever", "rouler", "croises", "coude"].sort(() => Math.random() - .5);
    s.jeterUnOeil(a, b, 7000);
    p.prendre("malin", 900);
    for (let i = 0; i < 3; i++) {
      q.mimer(gestes[i], 1150);
      q.prendre("content", 1000);
      setTimeout(() => { if (!o.finie) { p.mimer(gestes[i], 1000); p.prendre("malin", 1000); } }, 300 + (1 - a.c.nerf) * 200);
      await o.pause(1200);
    }
    s.jeterUnOeil(b, a, 1500); // il l'a vu
    q.prendre("doute", 1100);
    p.mime = null;
    o.vise(a, a.px, 0, 1000); // moi ? rien
    p.bulle("\u266a", 900);
    await o.pause(1100);
    q.prendre("malin", 1500);
    q.retourner(false, 1);
    q.sauter(220);
    son("file");
    await o.pause(650);
    p.retourner(false, 2);
    p.sauter(220);
    await o.pause(700);
    p.prendre("etourdi", 1500); // lui, ça lui tourne la tête
    p.mimer("equilibre", 1500);
    for (let i = 0; i < 4; i++) { p.secouer(i % 2 ? 130 : -130); await o.pause(230); }
    q.prendre("rire", 1500);
    q.mimer("ventre", 1400);
    await o.pause(1200);
  },
  // Un, deux, trois, soleil. Celui qui compte se retourne ; ceux qui n'ont pas de patience bougent encore.
  async soleil(o, a) {
    const s = o.scene, rang = [...s.la].sort((x, y) => x.x - y.x), compteur = Math.random() < .5 || rang.length > 2 ? rang.at(-1) : rang[0], joueurs = rang.filter(x => x !== compteur), e = s.echelle, q = compteur.perso;
    rang.forEach(x => o.inviter(x));
    const sens = Math.sign(compteur.x - joueurs[0].x), arrivee = j => compteur.px - sens * ((q.demi + j.perso.demi) * e + 10);
    s.dit(compteur, "un, deux, trois…");
    q.prendre("malin", 900);
    for (const j of joueurs) { j.perso.prendre("gourmand", 1200); j.perso.mimer("pretes", 900); }
    await o.pause(1000);
    let gagnant = null;
    for (let tour = 0; tour < 4 && !gagnant; tour++) {
      q.retourner(true);
      await o.pause(420);
      const mots = ["un", "deux", "trois"];
      for (const j of joueurs) if (!j.puni) o.aller(j, j.px + sens * Math.min(Math.abs(arrivee(j) - j.px), Math.max(48, Math.abs(j.x - arrivee(j)) * (.27 + j.c.nerf * .16))), 130 + j.c.nerf * 130).catch(() => {});
      const rythme = hasard(260, 470);
      for (const m of mots) { q.bulle(m, rythme, 14); q.parler(); await o.pause(rythme); }
      gagnant = joueurs.find(j => Math.abs(j.px - arrivee(j)) < 9);
      if (gagnant) break;
      q.retourner(false);
      q.prendre("doute", 1500);
      q.bulle("soleil !", 900, 14);
      son("tic");
      for (const j of joueurs) { j.puni = false; j.perso.arreter(); j.perso.prendre("surpris", 1300); j.perso.mimer(["dab", "muscles", "lever", "hanches"][Math.floor(Math.random() * 4)], 1300); }
      await o.pause(520);
      const bouge = joueurs.filter(j => Math.random() < .42 - j.c.patience * .3 - j.c.adresse * .12).slice(0, 1)[0];
      for (const d of [-1, 1]) { for (const j of joueurs) o.vise(compteur, j.px, s.y - 50, 380); q.secouer(d * 40); await o.pause(250); }
      if (bouge) {
        const p = bouge.perso;
        for (let i = 0; i < 4; i++) { p.secouer(i % 2 ? 150 : -150); p.mimer("equilibre", 700); await o.pause(150); }
        q.mimer("montrer", 900, [-sens * (q.demi + 26), q.haut * .6, -sens]);
        q.prendre("rire", 1100);
        s.dit(compteur, "vu !");
        p.prendre(bouge.c.cle === "grognon" ? "vexe" : "triste", 1300);
        bouge.puni = true;
        await o.rentrer(bouge, 170);
      }
    }
    for (const j of joueurs) j.puni = false;
    if (gagnant) {
      const p = gagnant.perso;
      p.mimer("montrer", 600, [sens * (p.demi + 12), p.haut * .5, sens]);
      await o.pause(200);
      son("trouve");
      q.retourner(false);
      q.sauter(230);
      q.prendre("surpris", 700);
      p.prendre("etoiles", 1500);
      p.sauter(300);
      p.mimer("lever", 1300);
      s.gerbe(gagnant.px, o.yTete(gagnant), ["#ffd047", "#fff"], 14, 46);
      await o.pause(1300);
      q.prendre("content", 1200);
      q.mimer("applaudir", 1100);
    }
    await o.pause(700);
    await Promise.all(joueurs.map(j => o.rentrer(j, 130)));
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

// ------------------------------------------------------------------ avec la souris

export const SOURIS = {
  // Ta souris ne bouge plus, là, au milieu d'eux. Il vient voir ce que c'est.
  async enquete(o, a) {
    const s = o.scene, p = a.perso, m = s.souris, e = s.echelle, c = a.c;
    if (!m.dedans) return;
    const x0 = m.x, y0 = m.y, sens = Math.sign(m.x - a.px) || 1, fuite = () => !m.dedans || Math.hypot(m.x - x0, m.y - y0) > 26, place = m.x - sens * (p.demi * e + 15);
    s.vie.fixer(a, "souris", 20000);
    p.prendre(c.cle === "timide" ? "peur" : c.cle === "grognon" ? "doute" : "curieux", 6000);
    const partir = async () => { // elle a bougé : ça mord ?
      const vite = m.dedans && m.v > 600;
      p.prendre(c.cle === "zen" ? "serein" : "surpris", 900);
      if (c.cle !== "zen") { p.sauter(vite ? 330 : 190); p.mimer("stop", 700); son("hop"); }
      await o.pause(700);
      if (c.audace < .35) { p.prendre("peur", 1200); await o.rentrer(a, 330); p.prendre("gene", 1200); return; }
      s.dit(a, ["ça vit !", "eh !", "ah ben"][Math.floor(Math.random() * 3)]);
      p.prendre("rire", 1200);
      await o.pause(900);
      await o.rentrer(a, 120);
    };
    const chemin = place - a.px, etapes = c.audace > .6 ? 1 : 3;
    for (let i = 1; i <= etapes; i++) {
      await o.aller(a, a.px + chemin * (i / etapes - (i - 1) / etapes), 60 + c.audace * 70);
      if (fuite()) return partir();
      if (i < etapes) { p.tasser(-.8); await o.pause(380); if (fuite()) return partir(); }
    }
    const haut = (s.y - m.y) / e, atteint = haut < p.haut * 1.5;
    p.r.rot.but = sens * 8;
    o.menage(() => p.r.rot.but = 0);
    for (let i = 0; i < 3; i++) { p.tasser(.6); await o.pause(230); if (fuite()) return partir(); } // il renifle
    p.r.rot.but = 0;
    if (!atteint) { p.sauter(Math.min(560, Math.sqrt(2800 * Math.max(10, haut - p.haut)) / p.allure.saut)); await o.pause(230); }
    p.mimer("tenir", 460, [(m.x - a.px) / e, Math.min(haut, p.haut * 1.5 + p.hauteur), sens]);
    await o.pause(200);
    if (fuite()) return partir();
    s.onde(m.x, m.y);
    son("tic");
    await o.pause(500);
    const fin = {
      pile: ["fou", "lever", "encore !"], reveur: ["reve", "menton", "c'est doux"], curieux: ["etoiles", "menton", "fascinant"], timide: ["gene", "jointes", "bonjour"],
      farceur: ["malin", "frotter", "à moi !"], grognon: ["blase", "croises", "bof"], star: ["fier", "hanche", "on se connaît ?"], zen: ["serein", "jointes", "paix"],
    }[c.cle];
    p.prendre(fin[0], 1700);
    p.mimer(fin[1], 1600);
    s.dit(a, fin[2]);
    c.ressentir("salut");
    if (!fuite()) for (const b of s.la) if (b !== a) s.vie.fixer(b, "souris", 1500, b.c.delai());
    await o.pause(1500);
    await o.rentrer(a, 110);
  },
  // Il saute, s'accroche à ta souris, et se laisse promener. Secoue-la pour le faire tomber.
  async accroche(o, a) {
    const s = o.scene, p = a.perso, m = s.souris, e = s.echelle, l = s.hote.clientWidth, bord = p.demi * e;
    if (!m.dedans) return;
    s.vie.fixer(a, "souris", 20000);
    p.prendre("malin", 4000);
    await o.aller(a, Math.max(bord, Math.min(l - bord, m.x)), 190);
    if (!m.dedans || Math.abs(m.x - a.px) > 60) { p.prendre("doute", 900); s.dit(a, "pff"); await o.pause(700); return o.rentrer(a, 130); }
    p.mimer("pretes", 500);
    p.tasser(2.6);
    await o.pause(300);
    p.sauter(Math.min(620, Math.sqrt(2800 * Math.max(16, (s.y - m.y) / e - p.haut)) / p.allure.saut + 40));
    son("hop");
    await o.pause(190);
    if (!m.dedans || Math.abs(m.x - a.px) > 80) { p.mimer("lever", 300); p.prendre("surpris", 700); s.dit(a, "raté"); await o.pause(800); return o.rentrer(a, 130); }
    let tient = true;
    a.pendu = true;
    const lacher = (vx = 0, vy = 0) => { if (!tient) return; tient = false; a.pendu = false; p.mime = null; if (p.tenu) s.relacher(a, vx, vy); };
    o.menage(() => lacher());
    p.r.dy.x = p.hauteur;
    p.r.dy.v = p.vh;
    s.suspendre(a);
    p.mimer("tenir", 60000, [0, p.haut * 1.1, 0, .13]);
    p.prendre("fou", 1500);
    s.dit(a, "youhou !");
    s.surSurprise?.("accroche");
    const debut = performance.now(), force = 3600 + a.c.nerf * 3000 + a.c.adresse * 2500;
    while (m.dedans) {
      const t = performance.now() - debut;
      if (m.zigzag >= 4 || m.v > 2600) { // secoué
        const vx = m.vx * .5, vy = Math.max(150, -m.vy * .4);
        p.prendre("peur", 900);
        lacher(vx, vy);
        return;
      }
      if (t > force) break;
      p.prendre(t > force * .72 ? "peur" : m.v > 500 ? "fou" : m.v > 40 ? "content" : "concentre", 400);
      if (t > force * .72) p.r.rot.v += hasard(-60, 60); // il fatigue
      a.c.peiner(.02);
      await o.pause(110);
    }
    lacher();
    son("chute");
    await o.quand(() => p.hauteur < 1, 900);
    s.poussiere(a);
    p.prendre("rire", 1300);
    p.mimer("ventre", 1000);
    a.c.ressentir("salut");
    for (const b of s.la) if (b !== a && b.c.audace > .4) { b.perso.prendre("content", 1300); b.perso.mimer("applaudir", 1200); }
    await o.pause(1100);
    await o.rentrer(a, 120);
  },
  // Tu as cliqué par terre : il y va. Clique ailleurs, il te suit.
  async viens(o, a, _, x) {
    const s = o.scene, p = a.perso, c = a.c, l = s.hote.clientWidth, bord = p.demi * s.echelle;
    o.cible = x;
    p.prendre(c.cle === "grognon" ? "blase" : "curieux", 2500);
    if (c.cle === "grognon") { son("soupir"); await o.pause(450); }
    for (let n = 0; n < 6; n++) {
      const but = o.cible;
      o.cible = null;
      const court = o.aller(a, Math.max(bord, Math.min(l - bord, but)), (110 + c.nerf * 150) * (1 + n * .16));
      court.catch(() => {});
      await o.quand(() => o.cible !== null || !p.enRoute, 6000);
      if (o.cible !== null) { if (n === 2) s.dit(a, c.cle === "grognon" ? "décide-toi" : "j'arrive !"); continue; }
      p.tasser(1.2);
      o.vise(a, a.px, s.y + 30, 700);
      p.prendre(n > 2 ? "etourdi" : "curieux", 800);
      if (await o.quand(() => o.cible !== null, 750)) continue;
      s.vie.fixer(a, "toi", 1500);
      p.prendre(c.cle === "grognon" ? "doute" : c.cle === "timide" ? "gene" : "content", 1500);
      p.mimer(c.cle === "star" ? "hanche" : c.audace < .3 ? "menotte" : "saluer", 1200);
      s.dit(a, { pile: "présent !", reveur: "euh… oui ?", curieux: "il y a quoi ?", timide: "c'est moi ?", farceur: "tadaa", grognon: "et alors ?", star: "me voilà", zen: "je suis là" }[c.cle]);
      c.ressentir("salut");
      if (await o.quand(() => o.cible !== null, 1700)) continue;
      break;
    }
    await o.rentrer(a, 110);
  },
};
