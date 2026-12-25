// La scène : les appareils se font des passes.
// Tout ce qui bouge dit quelque chose. Les feuilles volent dans le sens de la copie et à son rythme,
// un appareil absent s'éteint, et la balle est celle du jeu : elle est chez celui qui doit la renvoyer.
// Entre deux passes, chacun vit sa vie : il cligne, s'ennuie, baille, s'endort, et réagit quand on le touche.

import { el, svg } from "./commun.js";
import { Personnage, FORMES, calme, degrade, hasard, borner } from "./personnage.js";
import { Balle, figure } from "./balle.js";
import { Theatre } from "./theatre.js";
import { son, rythme } from "./sons.js";

const melange = (a, b, k) => a + (b - a) * k;
const attendre = ms => new Promise(r => setTimeout(r, ms));
const LENT = 1.2e6, RAPIDE = 40e6; // octets/s : on s'ennuie en dessous, on jubile au-dessus
const FETE = ["#ffd047", "#ff6fae", "#6bcaff", "#69e2b2", "#c9a0ff", "#ff9f7d"];
let compteur = 0;

function saison(d = new Date()) {
  const j = (d.getMonth() + 1) * 100 + d.getDate();
  if (j >= 1220 && j <= 1226) return "noel";
  if (j === 1231 || j === 101) return "fete";
  if (j === 1031) return "sorciere";
  return null;
}
function moment(h = new Date().getHours()) { return h < 5 || h >= 21 ? "nuit" : h < 8 ? "aube" : h < 17 ? "jour" : "soir"; }

export class Scene {
  // moi : l'appareil qui regarde, toujours à droite comme ses bulles. ciel : espace réservé en haut.
  // surPasse, surAppareil(id), surGeste(id, quoi), surJongle(n, fini), surSurprise(id) : ce que la page en fait.
  constructor(hote, { moi, ciel, sol, echelle = 1, ...rappels }) {
    Object.assign(this, { hote, moi, ciel, sol, echelle }, rappels);
    hote.scene = this; // les essais automatiques passent par là
    this.acteurs = new Map();
    this.vols = [];
    this.debits = [];
    this.cadence = new Map();
    this.balle = { chez: "pc", serie: 0 };
    this.activite = performance.now();
    this.prochaineEtoile = this.activite + hasard(18000, 40000);
    this.prochaineHistoire = this.activite + hasard(3500, 6000);
    this.theatre = new Theatre(this);
    this.passants = new Set(); // ceux qui ne font que passer : le visiteur à la porte
    this.voute = svg("g", { class: "voute" });
    this.lune = svg("g", { class: "lune" }, svg("circle", { r: 46, fill: `url(#clair${++compteur})` }), svg("path", { d: "M1 -13A13 13 0 1 0 13 3A10.6 10.6 0 0 1 1 -13Z", fill: "#ffe9b0" }));
    this.fond = svg("g");
    this.trajets = svg("g");
    this.troupe = svg("g");
    this.ciels = svg("g", { class: "ciels" });
    const lueur = svg("radialGradient", { id: "clair" + compteur }, svg("stop", { offset: 0, "stop-color": "#ffe9b0", "stop-opacity": .26 }), svg("stop", { offset: 1, "stop-color": "#ffe9b0", "stop-opacity": 0 }));
    const b = "balle" + ++compteur;
    this.defs = svg("defs", {}, lueur,
      ...Balle.defs(b),
      degrade("sol" + b, 0, 1, [0, "#8f86ff", 0], [.45, "#8f86ff", .13], [1, "#8f86ff", .03]),
      degrade("feu" + b, 0, 1, [0, "#fff3b0"], [.35, "#ffb02e"], [1, "#ff4d2e", 0]));
    this.idBalle = b;
    this.parterre = svg("rect", { fill: `url(#sol${b})` });
    this.dessin = svg("svg", { "aria-hidden": "true" });
    const bille = this.bille = new Balle(this, b);
    this.sols = svg("g", { class: "ciels" }); // ce qui se passe par terre, sous les pieds
    this.dessin.append(this.defs, this.voute, this.lune, this.parterre, this.fond, this.trajets, this.sols, bille.ombre, this.troupe, bille.trace, bille.g, this.ciels);
    this.titre = el("strong");
    this.detail = el("span");
    this.bulletin = el("div", { class: "bulletin", role: "status" }, this.titre, this.detail);
    this.anneau = svg("circle", { cx: 26, cy: 26, r: 21, pathLength: 100 });
    this.bouton = el("button", { type: "button", class: "toucher", hidden: true }, svg("svg", { viewBox: "0 0 52 52" }, this.anneau));
    this.rendreLancable(this.bouton);
    bille.prise.addEventListener("pointerdown", e => { // elle n'est pas à nous, mais elle est chatouilleuse
      e.stopPropagation();
      this.activer();
      if (bille.mode !== "pose") return;
      bille.regard(true, 0, .8);
      setTimeout(() => bille.regard(false), 1300);
      bille.sauter(240);
      son("boing");
    });
    this.bouton.addEventListener("click", e => { if (!e.detail) this.frapper(); }); // clavier
    this.annonceur = el("p", { class: "trouvaille", role: "status" });
    hote.append(this.dessin, this.bulletin, this.bouton, this.annonceur);
    hote.addEventListener("contextmenu", e => e.preventDefault());
    new ResizeObserver(() => this.placer()).observe(hote);
    this.horloge();
    setInterval(() => this.horloge(), 60000);
    setInterval(() => { if (!document.hidden) this.vivre(); }, 700);
    // Toute activité réveille la troupe ; un doigt posé attire les regards un instant.
    addEventListener("pointermove", e => { if (e.pointerType === "mouse") this.activer(); }, { passive: true });
    addEventListener("keydown", () => this.activer());
    addEventListener("pointerdown", e => {
      this.activer();
      if (e.pointerType === "mouse") return;
      this.regarder([e.clientX, e.clientY]);
      clearTimeout(this.doigt);
      this.doigt = setTimeout(() => this.regarder(null), 1600);
    }, { passive: true });
  }

  get xyBalle() { return this.acteurs.size ? [this.bille.x, this.bille.y] : null; }
  perso(id) { return this.acteurs.get(id)?.perso; }
  get la() { return [...this.acteurs.values()].filter(a => a.present); }

  // ---------------------------------------------------------- la troupe

  // appareils : [{ id, genre, couleur, nom, present, ecarte, choix }] ; choix : on peut cliquer dessus
  troupeDe(appareils) {
    const ids = new Set(appareils.map(a => a.id));
    for (const [id, a] of this.acteurs) if (!ids.has(id)) { a.g.remove(); a.trajet.remove(); a.halo.remove(); this.acteurs.delete(id); }
    for (const d of appareils) {
      let a = this.acteurs.get(d.id);
      if (!a) {
        const scene = this, perso = new Personnage(d.genre, { membres: true }), n = perso.n, { demi, haut } = perso, plaque = svg("text", { class: "plaque", y: 20 });
        a = { perso, plaque, id: d.id, tapes: [],
          get px() { return this.x + (perso.route.x + perso.r.dx.x) * scene.echelle; }, // là où il est vraiment
          g: svg("g", {}, perso.ombre, perso.manege, plaque, svg("rect", { class: "prise", x: -demi - 6, y: -haut - 8, width: demi * 2 + 12, height: haut + 14, fill: "transparent" })),
          trajet: svg("path"),
          halo: svg("g", {}, svg("defs", {}, svg("radialGradient", { id: "h" + n }, svg("stop", { offset: 0, "stop-color": "var(--vif)", "stop-opacity": .42 }), svg("stop", { offset: 1, "stop-color": "var(--vif)", "stop-opacity": 0 }))), svg("ellipse", { class: "halo", rx: 150, ry: 92, fill: `url(#h${n})` })) };
        perso.reveiller = () => this.tourner();
        perso.atterrir = choc => this.atterri(a, choc);
        perso.cogner = () => { son("choc"); this.etincelles(a.px, this.y - perso.hauteur * this.echelle - 40, 6); };
        perso.relever = () => this.relever(a);
        a.prochainClin = performance.now() + hasard(900, 3500);
        a.prochaineIdee = performance.now() + hasard(4000, 9000);
        this.rendreTactile(a);
        this.troupe.append(a.g);
        this.trajets.append(a.trajet);
        this.fond.append(a.halo);
        this.acteurs.set(d.id, a);
        a.neuf = true;
      }
      const reveil = a.present === false && d.present, depart = a.present && !d.present;
      Object.assign(a, { present: d.present, choix: d.choix });
      const c = `c-${d.couleur}${d.present ? " eveille" : ""}`;
      a.g.setAttribute("class", `app ${c}${d.ecarte ? " ecarte" : ""}${d.choix ? " choix" : ""}`);
      a.halo.setAttribute("class", c);
      if (a.plaque.textContent !== d.nom) a.plaque.textContent = d.nom;
      if (reveil) this.arrivee(a);
      if (depart) a.perso.prendre("baille", 900);
    }
    const cle = appareils.map(a => a.id).join();
    if (cle !== this.cle) { this.cle = cle; this.placer(); }
    for (const a of this.acteurs.values()) if (a.neuf) { a.neuf = false; this.entrerEnScene(a); }
    this.accorder();
    this.majTrajets();
  }

  // Un nouveau arrive en courant depuis le bord, freine, et salue.
  entrerEnScene(a) {
    const p = a.perso;
    if (calme.matches || !this.hote.clientWidth) return;
    if (!a.present) { p.manege.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }); return; }
    const bord = a.id === this.moi ? this.hote.clientWidth + 90 : -90;
    p.route.x = p.route.but = (bord - a.x) / this.echelle;
    p.peindre(0);
    p.prendre("content", 2600);
    p.marcher(0, borner(Math.abs(p.route.x) * 1.6, 210, 620)).then(() => { p.secouer(a.id === this.moi ? -200 : 200); p.tasser(1.6); p.mimer("saluer", 1300); this.poussiere(a); });
  }

  arrivee(a) {
    this.activer();
    a.perso.afficher(null);
    if (a.neuf) return;
    a.perso.prendre("surpris", 650);
    a.perso.sauter(230);
    setTimeout(() => { a.perso.prendre("content", 1500); a.perso.mimer("saluer", 1300); }, 660);
    for (const b of this.la) if (b !== a) { this.jeterUnOeil(b, a, 1700); setTimeout(() => { b.perso.prendre("content", 1500); b.perso.sauter(150); }, 420); }
  }

  placer() {
    const l = this.hote.clientWidth, h = this.hote.clientHeight, s = this.echelle;
    if (!l || !this.acteurs.size) return;
    this.dessin.setAttribute("viewBox", `0 0 ${l} ${h}`);
    const y = this.y = h - this.sol, autres = [...this.acteurs.values()].filter(a => a.id !== this.moi);
    const large = l > 700, xMoi = large ? l / 2 + Math.min(330, l / 2 - 110) : l - 26 - (this.moi === "pc" ? 78 : 40) * s;
    const xPremier = large ? l / 2 - Math.min(autres.length > 2 ? 420 : 330, l / 2 - 70) : 14 + (autres[0]?.perso.demi || 40) * s;
    const pas = Math.min(112, (xMoi - 210 - xPremier) / Math.max(1, autres.length - 1));
    autres.forEach((a, i) => a.x = xPremier + i * pas);
    const m = this.acteurs.get(this.moi);
    if (m) m.x = xMoi;
    for (const a of this.acteurs.values()) {
      a.g.setAttribute("transform", `translate(${a.x} ${y}) scale(${s})`);
      a.halo.setAttribute("transform", `translate(${a.x} ${y - 42 * s})`);
      a.perso.bornes = [(30 - a.x) / s, (l - 30 - a.x) / s]; // les murs, quand on le lance
    }
    for (const [k, v] of Object.entries({ x: 0, y: y - 34, width: l, height: h - y + 34 })) this.parterre.setAttribute(k, v);
    if (m) autres.forEach(a => {
      const c = this.courbe(a, m);
      a.trajet.setAttribute("d", `M${c.xa} ${c.ya}Q${(c.xa + c.xb) / 2} ${2 * c.sommet - (c.ya + c.yb) / 2} ${c.xb} ${c.yb}`);
    });
    this.lune.setAttribute("transform", `translate(${large ? l * .29 : 78} ${large ? 46 : y - 146})`);
    this.semer();
    this.poserBalle();
  }

  courbe(de, vers) {
    // On part du haut des appareils : la passe survole ainsi les voisins.
    const y = a => this.y - a.perso.haut * this.echelle - 9;
    return { xa: de.px, ya: y(de), xb: vers.px, yb: y(vers), sommet: this.ciel };
  }
  point(c, k) {
    const base = melange(c.ya, c.yb, k), fleche = (c.ya + c.yb) / 2 - c.sommet;
    return [melange(c.xa, c.xb, k), base - fleche * 4 * k * (1 - k)];
  }
  yBouche(a) { return this.y + (a.perso.oeilY + a.perso.tete.h * 1.05) * this.echelle; }

  majTrajets() {
    const actifs = new Set(this.debits.flatMap(d => [d.de, d.vers]));
    for (const a of this.acteurs.values()) {
      if (a.id === this.moi) continue;
      a.trajet.setAttribute("class", `trajet ${a.halo.getAttribute("class")}${a.present ? " la" : ""}${actifs.has(a.id) ? " actif" : ""}`);
    }
  }

  // ---------------------------------------------------------- la vie

  horloge() {
    this.saison = saison();
    this.moment = moment();
    this.hote.classList.remove("nuit", "aube", "jour", "soir");
    this.hote.classList.add(this.moment);
    this.neiger("saison", this.saison === "noel");
    if (this.saison === "fete" && !this.voeux && this.acteurs.size) { this.voeux = true; this.feux(5); }
  }

  activer() {
    const t = performance.now(), dormait = this.sommeil;
    if (this.dodoJusqua > t) return;
    this.activite = t;
    if (!dormait) return;
    this.sommeil = 0;
    this.prochaineHistoire = t + hasard(3000, 6000);
    this.hote.classList.remove("dodo");
    if (dormait === 2) {
      this.surSurprise?.("reveil");
      for (const a of this.la) { a.perso.prendre("surpris", 480); a.perso.sauter(130); setTimeout(() => a.perso.prendre("content", 1000), 500); }
    }
    this.accorder();
  }

  // L'humeur de fond de chacun, d'après ce qui se passe.
  accorder() {
    const jeu = this.balle.serie > 0 && this.finJeu > performance.now();
    for (const a of this.acteurs.values()) {
      const part = this.debits.find(d => d.de === a.id), vient = this.debits.find(d => d.vers === a.id);
      a.perso.poserBase(!a.present ? "dort"
        : this.salive && a.id === this.moi ? "gourmand"
        : vient ? (vient.debit > RAPIDE ? "etoiles" : vient.debit < LENT ? "ennui" : "curieux")
        : a.role ? a.role : part ? (part.debit > RAPIDE ? "malin" : part.debit < LENT ? "triste" : "concentre")
        : jeu ? (this.balle.chez === a.id ? "malin" : "curieux")
        : this.sommeil === 2 ? "dort" : this.sommeil === 1 ? "somnole" : "calme");
      a.perso.coiffer(this.couronne > performance.now() && a.present ? "couronne" : this.saison || (a.perso.base === "dort" && (this.moment === "nuit" || this.sommeil === 2) ? "nuit" : null));
    }
    this.tourner();
  }

  vivre() {
    const t = performance.now();
    if (this.vols.length || this.debits.length || this.solo || this.bille.mode === "vol" || this.bille.mode === "main") this.activite = t;
    const inactif = (t - this.activite) * (this.moment === "nuit" ? 1.6 : 1), avant = this.sommeil || 0;
    this.sommeil = this.dodoJusqua > t || inactif > 130000 ? 2 : inactif > 85000 ? 1 : 0;
    if (this.sommeil !== avant || this.couronne) { if (this.couronne < t) this.couronne = 0; this.accorder(); }
    if (calme.matches) return;
    this.bille.vivre(t);
    if (this.occupee) { if (this.theatre.piece) this.theatre.couper(); this.prochaineHistoire = Math.max(this.prochaineHistoire, t + 3500); }
    else if (t > this.prochaineHistoire && !this.theatre.piece && this.la.length) this.theatre.jouer().finally(() => this.prochaineHistoire = performance.now() + hasard(4500, 11000));
    for (const a of this.acteurs.values()) {
      if (a.perso.base === "dort" && !a.perso.passager) {
        if (t > (a.prochainZ || 0)) { a.prochainZ = t + hasard(2300, 3400); this.ronfler(a); }
        continue;
      }
      if (t > a.prochainClin) {
        a.perso.cligner();
        a.prochainClin = t + hasard(1700, 5600);
        if (Math.random() < .2) setTimeout(() => a.perso.cligner(), 250);
      }
      if (Math.random() < .18 && !a.coup) { a.perso.r.gx.v += hasard(-26, 26); a.perso.r.gy.v += hasard(-14, 14); a.perso.reveiller(); } // l'œil n'est jamais tout à fait immobile
      if (t > a.prochaineIdee && !a.perso.passager && !a.perso.tenu && !this.fete && !this.theatre.piece) {
        a.prochaineIdee = t + hasard(4200, 11000) * (this.la.length > 3 ? 1.8 : 1);
        this.idee(a);
      }
    }
    if (t > this.prochaineEtoile && this.sommeil < 2 && !this.vols.length) { this.prochaineEtoile = t + hasard(38000, 95000); this.filer(); }
  }

  // Pas le moment de jouer la comédie : on travaille, on joue, on dort ou on se fait attraper.
  get occupee() {
    return !!(this.vols.length || this.debits.length || this.solo || this.fete || this.sommeil || this.salive || this.visiteur || this.bille.mode === "main" || this.bille.mode === "vol" && !this.bille.pourRire
      || this.balle.serie > 0 && this.finJeu > performance.now() || this.la.some(a => a.perso.tenu || a.perso.jet || a.envol));
  }

  jeterUnOeil(a, vers, duree = 1200) {
    const point = Array.isArray(vers) ? vers : [vers.px, this.y + vers.perso.oeilY * this.echelle];
    a.coup = { point, fin: performance.now() + duree };
    this.regarder();
    setTimeout(() => this.regarder(), duree + 20);
  }

  // Une petite idée qui lui passe par la tête quand il ne se passe rien.
  idee(a) {
    const p = a.perso, amis = this.la.filter(b => b !== a), ami = amis[Math.floor(Math.random() * amis.length)];
    if (p.base === "somnole") {
      p.prendre("baille", 1300);
      if (ami) setTimeout(() => ami.perso.base === "somnole" && ami.perso.prendre("baille", 1400), 1500); // c'est contagieux
      return;
    }
    if (p.base !== "calme") return;
    const idees = [
      [3, () => this.jeterUnOeil(a, [a.x + hasard(-160, 160), this.y - hasard(-30, 190)], hasard(700, 1500))],
      [2, () => { p.prendre("curieux", 1300); this.jeterUnOeil(a, this.xyBalle, 1300); }],
      [2, () => { p.sauter(130); setTimeout(() => p.sauter(120), 330); }],
      [2, () => { p.prendre("content", 2200); for (let i = 0; i < 4; i++) setTimeout(() => { p.secouer(i % 2 ? -80 : 80); if (i % 2 === 0) this.symbole(a, "\u266a"); }, i * 480); }],
      [1, () => { p.tasser(-1.8); p.prendre("baille", 1000); }],
      [.7, () => this.eternuer(a)],
      ...ami && ami.perso.base === "calme" ? [
        [4, () => { this.jeterUnOeil(a, ami, 2000); setTimeout(() => this.jeterUnOeil(ami, a, 1500), 450); setTimeout(() => { p.prendre("content", 1100); ami.perso.prendre("content", 1200); }, 800); }],
        [1.6, () => { this.jeterUnOeil(a, ami, 1300); p.prendre("clin", 900); setTimeout(() => { ami.perso.prendre("rire", 900); ami.perso.secouer(70); }, 620); }],
      ] : [],
    ];
    let n = Math.random() * idees.reduce((s, [q]) => s + q, 0);
    idees.find(([q]) => (n -= q) <= 0)?.[1]();
  }

  async eternuer(a) {
    const p = a.perso;
    p.prendre("peur", 700);
    p.tasser(-1.5);
    await attendre(680);
    p.prendre("atchoum", 420);
    p.secouer(a.id === this.moi ? -260 : 260);
    p.sauter(150);
    this.gerbe(a.px, this.yBouche(a), ["#cfe9ff", "#ffffff"], 9, 34);
    for (const b of this.la) if (b !== a) { b.perso.prendre("surpris", 700); b.perso.sauter(190); }
    await attendre(460);
    p.prendre("triste", 800);
  }

  // ---------------------------------------------------------- les toucher

  rendreTactile(a) {
    const p = a.perso;
    let geste = null;
    a.g.addEventListener("pointerdown", e => {
      if (e.button) return;
      e.stopPropagation();
      this.activer();
      if (this.theatre.piece) this.theatre.couper();
      a.g.setPointerCapture(e.pointerId);
      geste = { x: e.clientX, y: e.clientY, suite: [{ x: 0, y: 0, t: performance.now() }] };
      a.glisse = false;
      p.appuyer(true);
      geste.long = setTimeout(() => a.present && this.caresser(a, geste), 520);
    });
    a.g.addEventListener("pointermove", e => {
      if (!geste) return;
      const dx = (e.clientX - geste.x) / this.echelle, dy = (geste.y - e.clientY) / this.echelle;
      if (!p.tenu && !geste.caresse && Math.hypot(dx, dy) > 9 && a.present && !calme.matches) {
        clearTimeout(geste.long);
        a.glisse = true;
        p.appuyer(false);
        p.r.dy.x = p.r.dy.v = 0;
        p.jet = null;
        p.route.but = p.route.x;
        geste.depart = p.route.x;
        p.prendre("peur", 60000);
        for (const b of this.la) if (b !== a) b.perso.prendre("surpris", 900);
      }
      if (a.glisse) { const [g, d] = p.bornes; p.tenu = { x: borner(dx, g - geste.depart, d - geste.depart), y: borner(dy, 0, 150) }; geste.haut = Math.max(geste.haut || 0, dy);
        const t = performance.now();
        geste.suite = [...geste.suite.filter(q => t - q.t < 110), { x: p.tenu.x, y: p.tenu.y, t }];
        this.tourner();
      }
    });
    const lacher = () => {
      if (!geste) return;
      const g = geste;
      geste = null;
      clearTimeout(g.long);
      g.fini = true;
      if (p.tenu) {
        p.tenu = null;
        p.route.x = p.route.but = p.route.x + p.r.dx.x; // il reste là où on l'a lâché, puis il rentre
        const t = performance.now(), debut = g.suite.find(q => t - q.t < 110), fin = g.suite.at(-1), s = debut ? Math.max(16, t - debut.t) / 1000 : 1; // l'élan du doigt
        const elan = debut ? (fin.x - debut.x) / s : 0, monte = debut ? (fin.y - debut.y) / s : 0;
        p.r.dx.x = p.r.dx.v = p.r.dx.but = p.r.rot.but = 0;
        a.lache = g.haut > 34;
        if (Math.hypot(elan, monte) > 420) { // jeté pour de bon : il vole à travers la scène
          son("chute");
          p.jeter(borner(elan * 1.15, -1100, 1100), borner(monte, 120, 720));
          for (const b of this.la) if (b !== a) { b.perso.prendre("surpris", 1200); b.perso.mimer("joues", 1200); }
          return this.tourner();
        }
        p.vh = Math.max(p.vh, 1);
        setTimeout(() => this.rappeler(a, 130), 900);
        if (p.hauteur > 25) son("chute");
        if (p.hauteur < 4) p.oublier();
        this.tourner();
        return;
      }
      p.appuyer(false);
      if (!g.caresse) this.taper(a);
    };
    a.g.addEventListener("pointerup", lacher);
    a.g.addEventListener("pointercancel", lacher);
    a.g.addEventListener("click", () => { if (a.choix && !a.glisse) this.surAppareil?.(a.id); });
    a.g.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && a.present && !geste && !p.passager && p.base === "calme") { p.prendre("curieux", 700); p.tasser(-.7); } });
  }

  atterri(a, choc) {
    if (choc > 200) son("choc");
    if (!a.lache || choc < 60) return;
    a.lache = false;
    this.poussiere(a);
    a.perso.prendre(choc > 330 ? "etourdi" : "rire", 1500);
    this.surSurprise?.("envol");
    for (const b of this.la) if (b !== a) { b.perso.prendre("rire", 1200); b.perso.sauter(110); }
  }

  // Il se relève, un peu sonné, retrouve ses esprits et rentre à pied.
  relever(a) {
    const p = a.perso;
    this.poussiere(a);
    son("choc");
    a.lache = false;
    p.prendre("etourdi", 1500);
    p.tasser(3);
    this.surSurprise?.("vol");
    for (const b of this.la) if (b !== a) { b.perso.prendre("rire", 1500); b.perso.mimer(Math.random() < .5 ? "applaudir" : "ventre", 1500); }
    setTimeout(() => { if (p.jet || p.tenu) return; p.prendre("boude", 1400); p.mimer("hanches", 700); this.rappeler(a, 120); }, 1550);
  }
  // Chacun chez soi : on range les accessoires et on rentre à sa place.
  rappeler(a, vitesse = 300) { if (!a.perso.tenu && !a.perso.jet && a.perso.route.but !== 0) a.perso.marcher(0, vitesse); }

  taper(a) {
    const p = a.perso, t = performance.now();
    a.tapes = [...a.tapes.filter(x => t - x < 2600), t];
    const n = a.tapes.length;
    if (!a.present) { // il dort pour de vrai : il ouvre un œil, grogne et se rendort
      p.prendre("boude", 1100);
      p.secouer(90);
      return;
    }
    if (n === 1 && t - (a.dernierToc || 0) > 900) { a.dernierToc = t; this.surGeste?.(a.id, "toc"); }
    if (n >= 6) { a.tapes = []; return this.etourdir(a); }
    son(n < 3 ? "boing" : "rire");
    p.prendre(["content", "rire", "surpris", "malin", "boude"][n - 1], 1100);
    p.mimer(["saluer", "ventre", "joues", "frotter", "hanches"][n - 1], 1000);
    p.sauter(170 + n * 18);
    p.secouer(hasard(-1, 1) > 0 ? 120 : -120);
  }

  etourdir(a) {
    const p = a.perso;
    this.surSurprise?.("tournis");
    son("chute");
    p.prendre("etourdi", 3400);
    if (calme.matches) return;
    const h = p.haut / 2;
    p.manege.animate([{ transform: `translate(0,${-h}px) rotate(0) translate(0,${h}px)` }, { transform: `translate(0,${-h - 26}px) rotate(540deg) translate(0,${h}px)`, offset: .6 }, { transform: `translate(0,${-h}px) rotate(720deg) translate(0,${h}px)` }], { duration: 1000, easing: "cubic-bezier(.3,.1,.3,1)" }).onfinish = () => { p.tasser(3); p.secouer(260); };
    const ronde = svg("g", { transform: `translate(0 ${-p.haut - (p.chapeau ? 34 : 7)})` }, ...[0, 1, 2].map(i => {
      const e = svg("path", { d: FORMES.etoile, fill: "#ffd84d" });
      e.animate(Array.from({ length: 13 }, (_, k) => { const t = (k / 12 + i / 3) * 2 * Math.PI; return { transform: `translate(${Math.cos(t) * (p.demi * .72)}px, ${Math.sin(t) * 6}px) scale(${.75 + .3 * Math.sin(t)})` }; }), { duration: 900, iterations: Infinity });
      return e;
    }));
    p.flotte.append(ronde);
    setTimeout(() => ronde.remove(), 3300);
  }

  async caresser(a, geste) {
    geste.caresse = true;
    this.surSurprise?.("ronron");
    this.surGeste?.(a.id, "coeur");
    son("coeur");
    a.perso.appuyer(false);
    a.perso.prendre("amoureux", 60000);
    for (let i = 0; !geste.fini && i < 60; i++) {
      a.perso.secouer(i % 2 ? 46 : -46);
      this.coeur(a.px + hasard(-24, 24) * this.echelle, this.y - a.perso.haut * this.echelle * .8);
      await attendre(300);
    }
    a.perso.prendre("amoureux", 900);
  }

  // Un geste fait sur l'autre écran : on le voit ici aussi.
  geste(de, vers, quoi) {
    const a = this.acteurs.get(de), b = this.acteurs.get(vers);
    if (!a || !b) return;
    this.activer();
    if (quoi === "coeur") return this.lancer(de, vers, "coeur", .95);
    a.perso.prendre("content", 1400);
    a.perso.mimer("saluer", 1300);
    a.perso.sauter(210);
    a.perso.secouer(b.x > a.x ? 160 : -160);
    this.symbole(a, "!");
    setTimeout(() => { this.jeterUnOeil(b, a, 1500); b.perso.prendre("surpris", 500); b.perso.sauter(170); son("boing"); setTimeout(() => b.perso.prendre("content", 1100), 520); }, 240);
  }

  // ---------------------------------------------------------- balle et jeu

  placeBalle(id) {
    const a = this.acteurs.get(id) || this.acteurs.get("pc"); // chez un autre iPhone : on la voit du côté du PC
    const sens = a.id === this.moi ? -1 : 1;
    return [a.x + sens * (a.perso.demi * this.echelle + 22), this.bille.sol];
  }
  // La remet chez elle, sans histoire.
  poserBalle() {
    if (!this.acteurs.size) return;
    this.bille.poser(...this.placeBalle(this.balle.chez));
    this.suivreBouton();
    this.regarder();
  }
  // Le bouton suit la balle. Quand elle vole vers nous, il l'attend déjà à sa place : on peut la reprendre de volée.
  suivreBouton() {
    const { bille, bouton } = this, [x, y] = bille.mode === "vol" ? this.placeBalle(this.balle.chez) : [bille.x, bille.y];
    bouton.style.left = x + "px";
    bouton.style.top = y + "px";
  }
  get teteLibre() { // un troisième, entre les deux, pour une passe de la tête
    const v = this.passe, c = v && this.la.find(a => a.id !== v.de && a.id !== v.vers);
    return c ? { id: c.id, x: c.px, y: this.y - (c.perso.haut + c.perso.jambes) * this.echelle - 11 } : null;
  }

  lancerBalle(de, vers) {
    const a = this.acteurs.get(de), b = this.acteurs.get(vers), sens = b.x > a.x ? 1 : -1;
    this.activer();
    if (this.theatre.piece) this.theatre.couper();
    this.la.forEach(c => this.rappeler(c));
    this.bille.chauffer(this.balle.serie);
    if (calme.matches) return this.poserBalle();
    this.passe = { de, vers };
    const [bx] = this.placeBalle(vers), nom = this.derniereFigure = figure(this.balle, this.teteLibre), arrivee = { x: bx, y: this.y - 52 * this.echelle };
    if (nom === "smash") arrivee.y = this.bille.sol;
    const main = p => { p.mimer("tenir", 120, [(this.bille.x - a.px) / this.echelle, 14, sens]); setTimeout(() => p.mimer("lever", 380), 110); };
    main(a.perso);
    this.elan(a.perso, sens);
    this.bille.lancer(nom, { x: this.bille.x, y: this.bille.y }, arrivee, borner(this.balle.delai / 2.7, .42, 1), v => this.attraper(b, v, sens));
    const d = this.bille.vol?.duree || 500, point = [(bx - b.x) / this.echelle, 50, -sens];
    b.perso.prendre(nom === "smash" ? "peur" : nom === "ralenti" ? "surpris" : "gourmand", d);
    setTimeout(() => b.perso.mimer("pretes", d * .5 + 160, point), d * .5);
    for (const c of this.la) if (c !== a && c !== b) c.perso.prendre("curieux", d + 300);
    this.suivreBouton();
  }
  attraper(b, v, sens) {
    const p = b.perso;
    this.passe = null;
    this.ralentir(false);
    if (v.nom === "smash") {
      this.trembler();
      for (const c of this.la) { c.perso.sauter(c === b ? 330 : 240); c.perso.prendre(c === b ? "etourdi" : "surpris", 900); }
    } else {
      p.prendre(v.nom === "cloche" ? "content" : "etoiles", 900);
      p.sauter(120);
      p.secouer(sens * 90);
    }
    son("rebond");
    this.suivreBouton();
  }
  coupDeTete() {
    const c = this.acteurs.get(this.bille.vol?.o.tete?.id);
    if (c) this.touchee(c, 420);
  }
  touchee(a, force = 260) {
    const p = a.perso;
    p.tasser(1.2 + force * .003);
    p.secouer(hasard(-90, 90));
    p.prendre(force > 520 ? "etourdi" : "rire", 900);
    this.etincelles(a.px, this.y - p.haut * this.echelle, 5);
    son("boing");
  }

  // Attraper la balle et la lancer. Un simple toucher fait une passe ; pendant l'échange, il part tout de suite.
  rendreLancable(bouton) {
    let prise = null;
    bouton.addEventListener("pointerdown", e => {
      e.preventDefault();
      this.activer();
      if (e.button || bouton.hidden) return;
      if (calme.matches || this.solo || this.bille.mode === "vol" || this.balle.serie > 0 && this.finJeu > performance.now()) return this.frapper();
      if (this.theatre.piece) this.theatre.couper();
      bouton.setPointerCapture(e.pointerId);
      const c = this.hote.getBoundingClientRect();
      prise = { x: e.clientX, y: e.clientY, c, suite: [{ x: e.clientX - c.left, y: e.clientY - c.top, t: performance.now() }] };
      this.bille.regard(true, 0, -.6);
      this.bille.vEcrase += 3;
      this.tourner();
    });
    bouton.addEventListener("pointermove", e => {
      if (!prise) return;
      const b = this.bille, t = performance.now(), x = borner(e.clientX - prise.c.left, 10, this.hote.clientWidth - 10), y = borner(e.clientY - prise.c.top, 10, b.sol);
      if (!prise.tient && Math.hypot(e.clientX - prise.x, e.clientY - prise.y) < 9) return;
      if (!prise.tient) { prise.tient = true; b.mode = "main"; this.la.forEach(a => { a.perso.prendre("curieux", 6000); a.perso.mimer("pretes", 6000); }); }
      prise.suite = [...prise.suite.filter(p => t - p.t < 90), { x, y, t }];
      const v = prise.suite[0];
      b.vite = t > v.t && Math.hypot(x - v.x, y - v.y) / (t - v.t) > .45;
      Object.assign(b, { x, y });
      this.suivreBouton();
      this.regarder();
    });
    const lacher = (annule, e) => {
      const g = prise, b = this.bille;
      if (!g) return;
      prise = null;
      b.regard(false);
      if (!g.tient) return annule ? undefined : this.frapper();
      // Un geste vif ne laisse que deux ou trois points : le départ et le relâcher comptent aussi.
      const t = performance.now(), d = g.suite.find(p => t - p.t < 110) || { x: e.clientX - g.c.left, y: e.clientY - g.c.top, t }, s = Math.max(16, t - d.t) / 1000;
      const vx = borner((e.clientX - g.c.left - d.x) / s, -2200, 2200), vy = borner((e.clientY - g.c.top - d.y) / s, -1500, 1800);
      this.la.forEach(a => { a.perso.oublier(); a.perso.mime = null; });
      b.lacher(vx, vy);
      if (Math.hypot(vx, vy) > 420) { son("file"); this.surSurprise?.("lancer"); }
      const face = this.la.find(a => a.id !== this.moi);
      if (!annule && face && Math.sign(vx) === Math.sign(face.x - this.acteurs.get(this.moi).x) && Math.abs(vx) > 380) { this.bouton.hidden = true; this.surPasse?.(); } // lancée vers l'autre : c'est une passe
    };
    bouton.addEventListener("pointerup", e => lacher(false, e));
    bouton.addEventListener("pointercancel", e => lacher(true, e));
  }

  jouer(balle) {
    const avant = this.balle, moi = this.acteurs.get(this.moi);
    this.balle = balle;
    if (!this.acteurs.has(balle.chez)) return;
    const changee = avant.chez !== balle.chez || avant.serie !== balle.serie;
    if (changee && avant.chez !== balle.chez && this.acteurs.has(avant.chez) && this.xyBalle) {
      this.solo = null;
      this.lancerBalle(avant.chez, balle.chez);
    } else if (changee) this.poserBalle();
    const autres = this.la.some(a => a.id !== this.moi), aMoi = balle.chez === this.moi && autres;
    const seul = balle.chez === this.moi && !autres && !!moi?.present;
    if (!seul) this.solo = null;
    this.bouton.hidden = !aMoi && !seul;
    this.bouton.classList.toggle("prenable", !balle.serie || !(balle.reste > 0));
    this.bouton.title = seul ? "Jongler" : "Faire une passe";
    this.bouton.setAttribute("aria-label", this.bouton.title);
    if (changee || this.bouton.dataset.a !== String(aMoi)) {
      this.bouton.dataset.a = aMoi;
      this.anneau.getAnimations().forEach(a => a.cancel());
      if (aMoi && balle.serie && balle.reste > 0)
        this.anneau.animate([{ strokeDashoffset: 100 - 100 * balle.reste / balle.delai }, { strokeDashoffset: 100 }], { duration: balle.reste * 1000 });
    }
    if (changee && balle.serie) {
      this.finJeu = performance.now() + balle.reste * 1000;
      clearTimeout(this.chuteBalle);
      this.chuteBalle = setTimeout(() => this.balleTombee(), balle.reste * 1000 + 60);
      if (balle.serie === 10) { this.la.forEach(a => a.perso.chausser(true)); this.surSurprise?.("lunettes"); son("trouve"); }
      this.accorder();
    }
  }
  balleTombee() {
    const { chez, serie, record } = this.balle;
    son("tombe");
    this.bouton.classList.add("prenable");
    this.bille.chauffer(0);
    for (const a of this.la) { a.perso.prendre(a.id === chez ? "triste" : serie > 4 ? "rire" : "surpris", 1700); if (a.id === chez) a.perso.tasser(1.6); }
    setTimeout(() => this.la.forEach(a => a.perso.chausser(false)), 1800);
    if (serie >= 5 && serie >= record) { this.couronne = performance.now() + 30000; setTimeout(() => this.confettis(36), 500); }
    this.accorder();
  }

  frapper() {
    this.activer();
    if (this.bouton.hidden) return;
    if (this.la.some(a => a.id !== this.moi)) {
      this.bouton.hidden = true;
      son("passe");
      return this.surPasse?.();
    }
    this.jongler();
  }

  // Personne en face : on jongle. Plus on attend pour taper, plus la balle repart haut.
  jongler() {
    const b = this.bille, [x0] = this.placeBalle(this.moi), s = this.solo ||= { n: 0 };
    if (this.theatre.piece) this.theatre.couper();
    s.n++;
    b.chauffer(s.n);
    b.pesanteur = 820 + Math.min(s.n, 22) * 34;
    b.lacher(hasard(-34, 34) + (x0 - b.x) * .7, -Math.sqrt(2 * b.pesanteur * Math.max(14, 126 - (b.sol - b.y))));
    b.vEcrase += 5;
    son("passe");
    const p = this.perso(this.moi);
    p.prendre(s.n > 9 ? "etoiles" : "malin", 1500);
    p.mimer("applaudir", 700);
    p.secouer(b.x < x0 ? 60 : -60);
    if (s.n === 10) { p.chausser(true); this.surSurprise?.("jongle"); }
    this.surJongle?.(s.n, false);
  }
  finirJongle() {
    const { n } = this.solo, p = this.perso(this.moi);
    this.solo = null;
    this.bille.pesanteur = 1250;
    this.bille.chauffer(0);
    son("tombe");
    p.prendre(n > 4 ? "rire" : "triste", 1500);
    setTimeout(() => { if (!this.solo) p.chausser(false); }, 1500);
    this.surJongle?.(n, true);
  }

  // ---------------------------------------------------------- vols

  faireFeuille(de) {
    const c = this.acteurs.get(de).halo.getAttribute("class");
    return svg("g", { class: c }, svg("path", { d: "M-7 -9H3.5L7.5 -5V9.5Q7.5 10 7 10H-7Q-7.5 10 -7.5 9.5V-8.5Q-7.5 -9 -7 -9Z", fill: "#fff" }),
      svg("path", { d: "M3.5 -9V-5H7.5Z", fill: "var(--vif)" }), svg("path", { d: "M-4 -1H4M-4 2.6H4M-4 6.2H1", stroke: "var(--vif)", "stroke-width": 1.5, "stroke-linecap": "round" }));
  }
  faireObjet(genre, de) {
    if (genre === "feuille") return this.faireFeuille(de);
    if (genre === "coeur") return svg("g", {}, svg("path", { d: FORMES.coeur, fill: "#ff6f9f", transform: "scale(2.5)" }));
    const t = svg("text", { "font-size": 27, "text-anchor": "middle", y: 9 });
    t.textContent = genre; // un émoji : à table
    return svg("g", {}, t);
  }

  // genre : feuille (un fichier ou un mot), coeur, ou un émoji à manger. La balle a son propre moteur.
  lancer(de, vers, genre, secondes) {
    const a = this.acteurs.get(de), b = this.acteurs.get(vers);
    if (!a || !b) return;
    if (genre !== "feuille" || !this.debits.length) this.activer();
    if (calme.matches) return;
    if (this.theatre.piece) this.theatre.couper();
    this.rappeler(a);
    this.rappeler(b);
    const objet = this.faireObjet(genre, de), teinte = genre === "coeur" ? "#ff6f9f" : "var(--vif)";
    const trace = svg("g", { class: a.halo.getAttribute("class") }, ...Array.from({ length: 7 }, () => svg("circle", { fill: teinte })));
    objet.setAttribute("transform", "scale(0)"); // invisible jusqu'à la première image
    this.ciels.append(trace, objet);
    const c = this.courbe(a, b);
    c.yb = this.yBouche(b);
    this.vols.push({ de, vers, genre, objet, trace, c, debut: performance.now(), duree: secondes * 1000 });
    const sens = b.x > a.x ? 1 : -1;
    a.perso.mimer("tenir", 170, [sens * a.perso.epaule * .9, a.perso.haut * .5, sens]);
    setTimeout(() => a.perso.mimer("tenir", 230, [sens * a.perso.epaule * 1.15, a.perso.haut * 1.12, sens]), 130);
    setTimeout(() => this.vols.length && b.perso.mimer("pretes", secondes * 420), secondes * 620);
    this.elan(a.perso, sens, genre === "feuille" && this.debits.length);
    this.tourner();
  }

  // Il se penche en arrière, puis tout le corps accompagne le lancer.
  elan(p, sens, leger) {
    if (leger) { p.secouer(sens * 85); p.tasser(-.45); return; }
    p.secouer(-sens * 150);
    setTimeout(() => { p.secouer(sens * 300); p.sauter(105); }, 90);
  }
  sourire(id) { this.perso(id)?.prendre("content", 1400); }

  // Un fichier entier est arrivé : l'appareil saute de joie et sa lumière éclate.
  feter(id) {
    const a = this.acteurs.get(id);
    if (!a) return;
    this.activer();
    son("arrivee");
    const festin = a.festin && performance.now() - a.festin > 6000;
    a.festin = null;
    a.perso.prendre("rire", 1300);
    if (festin) setTimeout(() => a.perso.prendre("repu", 2600), 1310); // un gros morceau, ça cale
    if (calme.matches) return;
    a.perso.sauter(265);
    this.gerbe(a.x, this.y - a.perso.haut * this.echelle * .55, ["var(--vif)", "var(--vif)", "var(--balle)"], 14, 92, a.halo.getAttribute("class"), true);
  }
  desoler(id = this.moi) { const p = this.perso(id); p?.prendre("triste", 2400); p?.tasser(1.3); }

  tourner() { if (!this.boucle) this.boucle = requestAnimationFrame(t => this.image(t)); }

  image(t) {
    this.boucle = null;
    const dt = Math.min(.05, (t - (this.avant || t - 16)) / 1000), pas = Math.max(1, Math.ceil(dt * 120));
    this.avant = t;
    for (const v of [...this.vols]) {
      const brut = borner((t - v.debut) / v.duree, 0, 1), k = brut + .06 * Math.sin(brut * 2 * Math.PI);
      const [x, y] = v.pos = this.point(v.c, k), [x2, y2] = this.point(v.c, Math.min(1, k + .02));
      const tourne = v.genre === "feuille" ? Math.atan2(y2 - y, Math.abs(x2 - x) || 1) * 180 / Math.PI * .5 * Math.sign(x2 - x || 1) : v.genre === "coeur" ? Math.sin(brut * 14) * 12 : brut * 300;
      const apparait = Math.min(1, brut * 7, (1 - brut) * 8);
      v.objet.setAttribute("transform", `translate(${x} ${y}) rotate(${tourne}) scale(${apparait})`);
      [...v.trace.children].forEach((p, i) => {
        const q = Math.max(0, k - (i + 1) * .026), [px, py] = this.point(v.c, q);
        p.setAttribute("cx", px);
        p.setAttribute("cy", py);
        p.setAttribute("r", 4 * (1 - i / 8));
        p.setAttribute("opacity", .34 * (1 - i / 7) * Math.min(1, k * 8));
      });
      const b = this.acteurs.get(v.vers);
      if (brut > .68 && b?.present) b.perso.ouvrirBouche(true);
      if (brut >= 1) {
        v.objet.remove();
        v.trace.remove();
        this.vols.splice(this.vols.indexOf(v), 1);
        if (b) this.recevoir(v, b);
      }
    }
    for (const d of this.debits) {
      const cle = d.de + ">" + d.vers;
      if (t >= (this.cadence.get(cle) || 0)) {
        // De 2 s par passe quand ça rame à 0,75 s quand ça file.
        const s = borner(1.4 - Math.log10(d.debit / 1e6) * .42, .75, 2);
        this.lancer(d.de, d.vers, "feuille", s);
        this.cadence.set(cle, t + s * 430);
      }
    }
    const { bille } = this, roule = bille.bouge;
    if (roule) {
      for (let i = 0; i < pas; i++) bille.pas(dt / pas, t - (pas - 1 - i) * dt * 1000 / pas);
      bille.peindre();
      if (!this.bouton.hidden) this.suivreBouton();
    }
    this.viser();
    if (bille.mode === "pose" && !calme.matches) for (const a of this.la) { // il marche dessus : elle détale
      const p = a.perso;
      if (!p.enRoute || Math.abs(p.route.but - p.route.x) < 14 || Math.abs(a.px - bille.x) > p.demi * this.echelle * .8) continue;
      const s = Math.sign(p.route.but - p.route.x);
      bille.attend = 1.1;
      bille.lacher(s * hasard(70, 150), -hasard(300, 390));
      son("boing");
      break;
    }
    let vivants = false;
    for (const { perso } of [...this.acteurs.values(), ...this.passants]) {
      if (!perso.vivant && !perso.reste) continue;
      for (let i = 0; i < pas; i++) perso.pas(dt / pas);
      perso.peindre(t);
      perso.reste = perso.vivant; // une dernière image pour finir pile à sa place
      vivants = true;
    }
    if (vivants || roule || this.vols.length || this.debits.length) this.tourner();
    else this.avant = 0;
  }

  recevoir(v, b) {
    const p = b.perso;
    if (!b.present) return;
    p.avaler();
    son("gobe");
    if (v.genre === "coeur") { p.prendre("amoureux", 2400); p.sauter(170); son("coeur"); for (let i = 0; i < 5; i++) setTimeout(() => this.coeur(b.x + hasard(-26, 26), this.y - p.haut * this.echelle * .8), i * 160); }
    else if (v.genre !== "feuille") { p.prendre("rire", 900); setTimeout(() => p.prendre("repu", 2600), 910); }
    else if (!this.debits.length) p.prendre("content", 1100);
  }

  // debits : [{ de, vers, debit }]
  couler(debits) {
    this.debits = debits.filter(d => d.debit && this.acteurs.has(d.de) && this.acteurs.has(d.vers));
    for (const a of this.acteurs.values()) if (this.debits.some(d => d.vers === a.id)) a.festin ||= performance.now();
    this.accorder();
    this.majTrajets();
    if (calme.matches) this.debits = [];
    if (this.debits.length) this.tourner();
  }

  // Les regards suivent ce qui vole ; au repos, la souris ou la balle.
  regarder(point) {
    if (point !== undefined) this.cible = point;
    this.viser();
    this.tourner();
  }
  viser() {
    const vole = this.vols.at(-1)?.pos || (this.bille.mode !== "pose" ? this.xyBalle : null), t = performance.now(), vue = vole || this.cible || this.xyBalle;
    if (!vue) return;
    for (const a of this.acteurs.values()) {
      const p = a.perso, [vx, vy] = !vole && a.coup?.fin > t ? a.coup.point : vue;
      if (p.enRoute) continue; // il regarde où il marche
      const dx = vx - a.px, dy = vy - (this.y + (p.oeilY - p.hauteur) * this.echelle), n = Math.hypot(dx, dy) || 1, f = Math.min(1, n / 90);
      p.regarderVers(p.base === "dort" ? 0 : dx / n * f * p.amplitude, p.base === "dort" ? 2 : dy / n * f * p.amplitude * .8);
    }
  }

  // Pendant qu'on écrit, notre appareil lit par-dessus l'épaule et bouge les lèvres.
  ecrire(vers) {
    const a = this.acteurs.get(this.moi);
    if (!a) return;
    a.coup = { point: vers, fin: performance.now() + 900 };
    a.perso.parler();
    if (this.theatre.piece) this.theatre.couper();
    a.perso.mimer("taper", 700);
    this.regarder();
  }
  saliver(oui) {
    this.salive = oui;
    if (oui) { this.activer(); if (this.theatre.piece) this.theatre.couper(); this.perso(this.moi)?.oublier(); }
    this.accorder();
  }

  // ---------------------------------------------------------- effets

  poser(noeud, images, options) {
    if (calme.matches) return;
    this.ciels.append(noeud);
    noeud.animate(images, { fill: "both", ...options }).onfinish = () => noeud.remove();
  }
  gerbe(x, y, couleurs, n, rayon, classe = "", eventail) {
    for (let i = 0; i < n; i++) {
      const angle = eventail ? -Math.PI * (i + .5) / n : 2 * Math.PI * (i + Math.random() * .6) / n, r = rayon * hasard(.72, 1.1);
      const cx = x + Math.cos(angle) * r, cy = y + Math.sin(angle) * r * .85;
      this.poser(svg("circle", { r: hasard(1.7, 3.1), class: classe, fill: couleurs[i % couleurs.length] }),
        [{ transform: `translate(${x}px, ${y}px)`, opacity: 1 }, { transform: `translate(${cx}px, ${cy}px)`, opacity: 1, offset: .55 }, { transform: `translate(${melange(x, cx, 1.12)}px, ${cy + 24}px)`, opacity: 0 }], { duration: hasard(760, 980), easing: "cubic-bezier(.16,1,.4,1)" });
    }
  }
  symbole(a, texte, taille = 17) {
    const t = svg("text", { "font-size": taille, "font-weight": 700, "text-anchor": "middle", class: "signe " + a.halo.getAttribute("class") }), x = a.px + hasard(-8, 8) + a.perso.demi * this.echelle * .5, y = this.y - (a.perso.haut + 4) * this.echelle;
    t.textContent = texte;
    this.poser(t, [{ transform: `translate(${x}px, ${y + 8}px) scale(.4)`, opacity: 0 }, { transform: `translate(${x + 5}px, ${y - 7}px) scale(1.1)`, opacity: 1, offset: .25 }, { transform: `translate(${x + 13}px, ${y - 30}px) rotate(14deg)`, opacity: 0 }], { duration: 1250, easing: "ease-out" });
  }
  ronfler(a) {
    const x = a.px + a.perso.demi * this.echelle * .45, y = this.y - (a.perso.haut - 2) * this.echelle;
    [0, 1].forEach(i => {
      const t = svg("text", { "font-size": 12 + i * 5, "font-weight": 700, "text-anchor": "middle", class: "signe " + a.halo.getAttribute("class") });
      t.textContent = "z";
      this.poser(t, [{ transform: `translate(${x}px, ${y}px) scale(.5)`, opacity: 0 }, { transform: `translate(${x + 8}px, ${y - 11}px)`, opacity: .85, offset: .35 }, { transform: `translate(${x + 5 + i * 8}px, ${y - 33}px)`, opacity: 0 }], { duration: 2100, delay: i * 520, easing: "ease-out" });
    });
    a.perso.tasser(-.32);
  }
  coeur(x, y, grand = 1) {
    const d = hasard(-22, 22), s = hasard(1.1, 1.9) * grand;
    this.poser(svg("path", { d: FORMES.coeur, fill: ["#ff6f9f", "#ff93c6", "#ff5d7d"][Math.floor(Math.random() * 3)] }),
      [{ transform: `translate(${x}px, ${y}px) scale(.2)`, opacity: 0 }, { transform: `translate(${x + d * .3}px, ${y - 20}px) scale(${s})`, opacity: 1, offset: .25 }, { transform: `translate(${x + d}px, ${y - 72}px) scale(${s * .8}) rotate(${d}deg)`, opacity: 0 }], { duration: 1500, easing: "ease-out" });
  }
  poussiere(a) {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++)
      this.poser(svg("circle", { r: 3 + i, fill: "#cfc9ff", opacity: .4 }), [{ transform: `translate(${a.px + s * a.perso.demi * .7}px, ${this.y}px) scale(.4)`, opacity: .5 }, { transform: `translate(${a.px + s * (a.perso.demi + 16 + i * 11)}px, ${this.y - 4 - i * 3}px) scale(1.2)`, opacity: 0 }], { duration: 520 + i * 60, easing: "ease-out" });
  }
  etincelles(x, y, n = 6) { this.gerbe(x, y, ["#fff", "var(--b4)", "#ffe48a"], n, 26); }
  // Une onde qui s'ouvre par terre, là où la balle a tapé.
  anneauAuSol(x, force) {
    if (calme.matches) return;
    const a = svg("ellipse", { cx: x, cy: this.y + 2, rx: 12, ry: 3.4, fill: "none", stroke: "#fff", "stroke-width": 1.6, class: "anneau" });
    this.sols.append(a);
    a.animate([{ transform: "scale(.5)", opacity: .75 }, { transform: `scale(${1.6 + force * 3})`, opacity: 0 }], { duration: 340 + force * 260, easing: "cubic-bezier(.16,1,.4,1)" }).onfinish = () => a.remove();
    for (let i = 0; i < 2 + force * 5; i++) {
      const s = i % 2 ? 1 : -1;
      this.poser(svg("circle", { r: hasard(1.6, 3.4), fill: "#cfc9ff" }), [{ transform: `translate(${x}px, ${this.y}px) scale(.6)`, opacity: .6 }, { transform: `translate(${x + s * hasard(10, 20 + force * 34)}px, ${this.y - hasard(2, 6 + force * 14)}px)`, opacity: 0 }], { duration: hasard(320, 560), easing: "ease-out" });
    }
  }
  flamme(x, y, teinte) {
    this.poser(svg("circle", { r: hasard(2.4, 5.4), fill: teinte }), [{ transform: `translate(${x + hasard(-4, 4)}px, ${y + hasard(-4, 4)}px)`, opacity: .85 }, { transform: `translate(${x + hasard(-9, 9)}px, ${y - hasard(12, 32)}px) scale(.1)`, opacity: 0 }], { duration: hasard(280, 520), easing: "ease-out" });
  }
  // Le nom de la figure, là où elle se passe.
  crier(texte, x) {
    const t = svg("text", { class: "cri", "text-anchor": "middle" }), y = this.ciel + (this.y - this.ciel) * .36, l = this.hote.clientWidth;
    t.textContent = texte;
    x = borner(x, 60, l - 60);
    this.poser(t, [{ transform: `translate(${x}px, ${y + 12}px) scale(.5) rotate(-7deg)`, opacity: 0 }, { transform: `translate(${x}px, ${y}px) scale(1.08) rotate(-3deg)`, opacity: 1, offset: .22 }, { transform: `translate(${x}px, ${y}px) rotate(-3deg)`, opacity: 1, offset: .72 }, { transform: `translate(${x}px, ${y - 8}px) rotate(-3deg)`, opacity: 0 }], { duration: 950, easing: "ease-out" });
  }
  ouvrirPortails(ou, duree, [ferme, ouvre]) {
    ou.forEach((p, i) => {
      const debut = i ? duree * (ouvre - .2) : 0, vie = i ? duree * .62 : duree * (ferme + .16);
      const g = svg("g", { class: "portail p" + i }, svg("g", { class: "tourbillon" }, svg("ellipse", { rx: 27, ry: 27 }), svg("ellipse", { rx: 18, ry: 18 }), svg("path", { d: FORMES.spirale, transform: "scale(3.900)" })));
      this.poser(g, [{ transform: `translate(${p.x}px, ${p.y}px) scale(0, .2)`, opacity: 0 }, { transform: `translate(${p.x}px, ${p.y}px) scale(.62, 1.1)`, opacity: 1, offset: .22 }, { transform: `translate(${p.x}px, ${p.y}px) scale(.62, 1)`, opacity: 1, offset: .82 }, { transform: `translate(${p.x}px, ${p.y}px) scale(0, 1.3)`, opacity: 0 }], { delay: debut, duration: vie, easing: "ease-out" });
    });
  }
  viserCible(x, duree) {
    if (calme.matches) return;
    const c = svg("g", { class: "mire" }, svg("ellipse", { rx: 26, ry: 7 }), svg("ellipse", { rx: 13, ry: 3.500 }));
    this.sols.append(c);
    c.animate([{ transform: `translate(${x}px, ${this.y}px) scale(2.2)`, opacity: 0 }, { transform: `translate(${x}px, ${this.y}px) scale(1.2)`, opacity: .9, offset: .55 }, { transform: `translate(${x}px, ${this.y}px) scale(.7)`, opacity: 1 }], { duration: duree * .98 }).onfinish = () => c.remove();
  }
  flash() {
    const f = el("div", { class: "flash" });
    this.hote.append(f);
    f.animate([{ opacity: 0 }, { opacity: .85, offset: .12 }, { opacity: 0 }], { duration: 420, easing: "ease-out" }).onfinish = () => f.remove();
  }
  onde(x, y) { // il tape à la vitre
    const c = svg("circle", { r: 9, fill: "none", stroke: "#fff", "stroke-width": 1.8 });
    this.poser(c, [{ transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: .9 }, { transform: `translate(${x}px, ${y}px) scale(2.6)`, opacity: 0 }], { duration: 480, easing: "ease-out" });
  }
  ralentir(oui, duree = 0) {
    this.hote.classList.toggle("lent", oui);
    clearTimeout(this.finLent);
    if (oui) this.finLent = setTimeout(() => this.ralentir(false), duree);
  }
  trembler() {
    this.hote.classList.remove("secousse");
    void this.hote.offsetWidth;
    this.hote.classList.add("secousse");
    setTimeout(() => this.hote.classList.remove("secousse"), 400);
  }
  confettis(n = 60) {
    if (calme.matches) return;
    const l = this.hote.clientWidth, h = this.hote.clientHeight;
    for (let i = 0; i < n; i++) {
      const c = el("i", { class: "confetti", style: `background:${FETE[i % 6]};width:${hasard(5, 9)}px;height:${hasard(8, 14)}px` }), x = hasard(0, l), d = hasard(-60, 60);
      this.hote.append(c);
      c.animate([{ transform: `translate(${x}px,-20px) rotate(0) rotateX(0)` }, { transform: `translate(${x + d}px,${h + 20}px) rotate(${hasard(-400, 400)}deg) rotateX(${hasard(400, 1400)}deg)` }], { duration: hasard(1700, 3200), delay: hasard(0, 700), easing: "cubic-bezier(.3,.2,.7,1)", fill: "both" }).onfinish = () => c.remove();
    }
  }
  async feux(n = 6) {
    const l = this.hote.clientWidth;
    for (let i = 0; i < n; i++) {
      const x = hasard(l * .16, l * .84), y = hasard(this.ciel * .7, this.y - 95);
      this.poser(svg("circle", { r: 2.2, fill: "#ffe9b0" }), [{ transform: `translate(${x}px, ${this.y}px)`, opacity: 1 }, { transform: `translate(${x}px, ${y}px)`, opacity: .6 }], { duration: 480, easing: "cubic-bezier(.2,.7,.4,1)" });
      await attendre(470);
      son("rebond");
      const c = FETE[i % 6];
      this.gerbe(x, y, [c, "#fff", c], 20, 58);
      this.gerbe(x, y, [FETE[(i + 2) % 6]], 10, 28);
      await attendre(180);
    }
  }
  // cle : qui demande la neige ; elle tombe tant que quelqu'un la demande
  neiger(cle, oui) {
    this.neiges ??= new Set();
    this.neiges[oui ? "add" : "delete"](cle);
    if (!this.neiges.size) { this.flocons?.remove(); this.flocons = null; }
    else if (!this.flocons && !calme.matches) {
      this.flocons = el("div", { class: "neige", "aria-hidden": "true" }, ...Array.from({ length: 22 }, () => el("i", { style: `left:${hasard(0, 100)}%;--t:${hasard(2, 5)}px;--d:${hasard(7, 15)}s;--r:${-hasard(0, 15)}s;--v:${hasard(-34, 34)}px;opacity:${hasard(.35, .9)}` })));
      this.dessin.after(this.flocons);
    }
  }

  // ---------------------------------------------------------- le ciel

  // Chaque étoile attrapée reste accrochée ici, toujours à la même place.
  semer() {
    const l = this.hote.clientWidth, alea = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    try { this.attrapees = Math.min(80, +localStorage.getItem("etoiles") || 0); } catch { this.attrapees ||= 0; }
    const lieu = (i, k) => `translate(${(l * (.03 + .94 * alea(i, k))).toFixed(1)} ${(8 + (this.y - 78) * alea(i, k + 1)).toFixed(1)})`;
    this.voute.replaceChildren(
      ...Array.from({ length: l > 700 ? 34 : 18 }, (_, i) => svg("circle", { transform: lieu(i, 1), r: .6 + alea(i, 5) * .7, fill: "#fff", class: "astre", style: `animation-delay:${-alea(i, 6) * 5}s` })),
      ...Array.from({ length: this.attrapees }, (_, i) => svg("g", { transform: lieu(i + 100, 3) }, svg("path", { d: FORMES.etoile, fill: "#ffe48a", class: "astre mien", style: `animation-delay:${-alea(i, 9) * 5}s` }))));
  }
  filer() {
    const l = this.hote.clientWidth, sens = Math.random() < .5 ? 1 : -1, x = sens > 0 ? hasard(-20, l * .4) : hasard(l * .6, l + 20), y = hasard(4, 34), d = hasard(170, 300) * sens;
    const etoile = svg("g", { class: "filante" }, svg("path", { d: `M0 0L${-54 * sens} -19`, stroke: "#fff3c4", "stroke-width": 2.2, "stroke-linecap": "round", opacity: .45 }), svg("path", { d: FORMES.etoile, fill: "#ffe48a" }), svg("circle", { r: 30, fill: "transparent" }));
    etoile.addEventListener("pointerdown", e => {
      e.stopPropagation();
      const m = new DOMMatrix(getComputedStyle(etoile).transform);
      etoile.remove();
      this.gerbe(m.e, m.f, ["#ffe48a", "#fff"], 16, 46);
      try { localStorage.setItem("etoiles", this.attrapees + 1); } catch { this.attrapees++; }
      this.semer();
      son("trouve");
      this.la.forEach(a => { a.perso.prendre("etoiles", 1700); a.perso.sauter(200); });
      this.surSurprise?.("etoile");
    });
    this.poser(etoile, [{ transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 0 }, { transform: `translate(${x + d * .15}px, ${y + 12}px)`, opacity: 1, offset: .15 }, { transform: `translate(${x + d * .85}px, ${y + 68}px)`, opacity: 1, offset: .85 }, { transform: `translate(${x + d}px, ${y + 80}px) scale(.3)`, opacity: 0 }], { duration: 2300, easing: "linear" });
    this.la.forEach(a => this.jeterUnOeil(a, [x + d * .6, y + 40], 1900));
  }

  // ---------------------------------------------------------- les grands numéros

  async disco(duree = 7680) {
    if (this.fete) return;
    this.fete = true;
    const temps = 480, danseurs = this.la;
    const boule = el("div", { class: "boule" }), piste = el("div", { class: "piste", "aria-hidden": "true" }, ...[0, 1, 2, 3].map(i => el("i", { style: `--i:${i}` })), boule);
    this.dessin.before(piste);
    this.hote.classList.add("disco");
    rythme(temps / 1000, duree / temps);
    danseurs.forEach(({ perso: p }, i) => {
      p.chausser(true);
      p.prendre("rire", duree);
      const s = i % 2 ? -1 : 1;
      if (!calme.matches) p.manege.animate([{ transform: `rotate(${-8 * s}deg)` }, { transform: `translate(${5 * s}px,-15px) rotate(0)`, offset: .25 }, { transform: `rotate(${8 * s}deg)`, offset: .5 }, { transform: `translate(${-5 * s}px,-15px) rotate(0)`, offset: .75 }, { transform: `rotate(${-8 * s}deg)` }], { duration: temps * 2, iterations: duree / temps / 2 });
    });
    for (let t = 0; t < duree; t += temps) {
      this.activite = performance.now();
      const a = danseurs[Math.floor(t / temps) % (danseurs.length || 1)];
      if (a) { a.perso.tasser(1.1); this.symbole(a, Math.random() < .5 ? "\u266a" : "\u266b", 20); }
      await attendre(temps);
    }
    danseurs.forEach(({ perso: p }) => { p.chausser(false); p.sauter(220); });
    this.hote.classList.remove("disco");
    piste.remove();
    this.fete = false;
  }

  async decoller(id) {
    const a = this.acteurs.get(id);
    if (!a?.present || a.envol) return;
    if (calme.matches) return a.perso.prendre("etoiles", 2000);
    a.envol = true;
    const p = a.perso, haut = this.y / this.echelle + 150;
    const feu = svg("g", { class: "feu" }, svg("path", { d: `M${-p.demi * .34} -4Q0 78 ${p.demi * .34} -4Z`, fill: `url(#feu${this.idBalle})` }));
    p.prendre("peur", 1200);
    p.manege.prepend(feu);
    son("fusee");
    const joue = (images, options) => p.manege.animate(images, { fill: "forwards", ...options }).finished;
    for (let i = 0; i < 7; i++) this.poser(svg("circle", { r: hasard(5, 10), fill: "#d9d4ff", opacity: .5 }), [{ transform: `translate(${a.x}px, ${this.y}px) scale(.4)`, opacity: .6 }, { transform: `translate(${a.x + hasard(-70, 70)}px, ${this.y - hasard(0, 14)}px) scale(1.7)`, opacity: 0 }], { duration: 1100, delay: i * 90, easing: "ease-out" });
    await joue(Array.from({ length: 12 }, (_, i) => ({ transform: `translate(${i % 2 ? 2.4 : -2.4}px, ${-i * .7}px)` })), { duration: 760 });
    p.prendre("etoiles", 6000);
    this.la.forEach(b => { if (b !== a) { b.perso.prendre("surpris", 1500); this.jeterUnOeil(b, [a.x, 0], 2600); } });
    await joue([{ transform: "translate(0,-8px)" }, { transform: `translate(0,${-haut}px)` }], { duration: 820, easing: "cubic-bezier(.6,0,.9,.5)" });
    feu.remove();
    await attendre(900);
    const toile = svg("g", { class: "tombe" }, svg("path", { d: `M0 ${-p.haut - 8}L-34 ${-p.haut - 40}M0 ${-p.haut - 8}L34 ${-p.haut - 40}M0 ${-p.haut - 8}V${-p.haut - 44}`, stroke: "#fff", "stroke-opacity": .7, "stroke-width": 1.2 }),
      svg("path", { d: `M-38 ${-p.haut - 38}Q-34 ${-p.haut - 74} 0 ${-p.haut - 74}T38 ${-p.haut - 38}Q28 ${-p.haut - 46} 19 ${-p.haut - 38}Q10 ${-p.haut - 46} 0 ${-p.haut - 38}Q-10 ${-p.haut - 46} -19 ${-p.haut - 38}Q-28 ${-p.haut - 46} -38 ${-p.haut - 38}Z`, fill: "var(--balle)" }));
    p.manege.append(toile);
    await joue([0, .25, .5, .75, 1].map((k, i) => ({ transform: `translate(${[0, 14, -12, 8, 0][i]}px, ${-haut * (1 - k)}px) rotate(${[0, 6, -6, 4, 0][i]}deg)`, offset: k })), { duration: 2700, easing: "ease-out" });
    p.manege.getAnimations().forEach(x => x.cancel());
    toile.remove();
    p.tasser(2.6);
    son("choc");
    this.poussiere(a);
    p.prendre("rire", 1500);
    this.confettis(24);
    a.envol = false;
  }

  coucher() {
    this.dodoJusqua = performance.now() + 9000;
    this.sommeil = 2;
    this.hote.classList.add("dodo");
    this.la.forEach(a => a.perso.prendre("baille", 1100));
    this.accorder();
  }
  saluer(de, vers) {
    const a = this.acteurs.get(de);
    a?.perso.prendre("content", 1700);
    [0, 380].forEach(t => setTimeout(() => { a?.perso.sauter(200); a?.perso.secouer(130); }, t));
    vers.forEach(q => setTimeout(() => { this.perso(q)?.prendre("content", 1500); this.perso(q)?.sauter(190); }, 900));
  }

  // Quelqu'un frappe : il passe la tête au bord de la scène, avec son signe. null : la porte est refermée.
  toquer(d) {
    const v = this.visiteur, cle = d ? d.genre + d.signe : "";
    if ((v?.cle || "") === cle) return;
    this.visiteur = null;
    if (v) {
      clearInterval(v.toc);
      const sortir = () => { v.g.remove(); this.passants.delete(v); };
      v.perso.marcher(-150, 260).then(sortir);
      setTimeout(sortir, 1500);
    }
    if (!d) return;
    this.activer();
    if (this.theatre.piece) this.theatre.couper();
    const perso = new Personnage(d.genre, { membres: true }), g = svg("g", { class: "app eveille c-ambre", transform: `translate(0 ${this.y}) scale(${this.echelle})` }, perso.ombre, perso.manege);
    const n = this.visiteur = { cle, perso, g };
    perso.reveiller = () => this.tourner();
    this.passants.add(n);
    this.troupe.append(g);
    perso.route.x = perso.route.but = -110;
    perso.prendre("curieux", 1e6);
    perso.marcher(calme.matches ? 0 : 25, 90).then(() => {
      if (this.visiteur !== n) return;
      perso.bulle(d.signe, 1e6, 22);
      const toc = () => { perso.frapper(); perso.secouer(70); this.la.forEach(a => this.jeterUnOeil(a, [0, this.y - 60], 1500)); };
      toc();
      n.toc = setInterval(toc, 2600);
    });
    if (calme.matches) perso.peindre(0);
    setTimeout(() => this.la.forEach(a => { a.perso.prendre("surpris", 900); a.perso.sauter(150); }), 700);
  }

  // ---------------------------------------------------------- textes

  dire(titre, detail = "") {
    if (this.titre.textContent !== titre) this.titre.textContent = titre;
    if (this.detail.textContent !== detail) this.detail.textContent = detail;
  }
  annoncer(titre, detail) {
    this.annonceur.replaceChildren(svg("svg", { viewBox: "-6 -6 12 12", "aria-hidden": "true" }, svg("path", { d: FORMES.etoile })), el("strong", {}, titre), " ", detail);
    this.annonceur.classList.remove("la");
    void this.annonceur.offsetWidth;
    this.annonceur.classList.add("la");
    clearTimeout(this.finAnnonce);
    this.finAnnonce = setTimeout(() => this.annonceur.classList.remove("la"), 3600);
  }
}
