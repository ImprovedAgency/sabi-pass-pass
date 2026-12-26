// La scène : les appareils se font des passes.
// Tout ce qui bouge dit quelque chose. Les feuilles volent dans le sens de la copie et à son rythme,
// un appareil absent s'éteint, et la balle est celle du jeu : elle est chez celui qui doit la renvoyer.
// Entre deux passes, chacun vit sa vie : il cligne, s'ennuie, baille, s'endort, et réagit quand on le touche.

import { el, svg } from "./commun.js";
import { Personnage, FORMES, calme, degrade, hasard, borner } from "./personnage.js";
import { Balle } from "./balle.js";
import { Terrain } from "./terrain.js";
import { Theatre } from "./theatre.js";
import { Caractere } from "./caractere.js";
import { Ciel } from "./ciel.js";
import { Souris, Vie } from "./vie.js";
import { son, rythme } from "./sons.js";

const melange = (a, b, k) => a + (b - a) * k;
const attendre = ms => new Promise(r => setTimeout(r, ms));
const LENT = 1.2e6, RAPIDE = 40e6; // octets/s : on s'ennuie en dessous, on jubile au-dessus
const FETE = ["#ffd047", "#ff6fae", "#6bcaff", "#69e2b2", "#c9a0ff", "#ff9f7d"];
let compteur = 0;

export function saison(d = new Date()) {
  const j = (d.getMonth() + 1) * 100 + d.getDate();
  if (j >= 1220 && j <= 1226) return "noel";
  if (j === 1231 || j === 101) return "fete";
  if (j === 1031) return "sorciere";
  return null;
}

// Les goûts de la personne pour cet écran. vie : calme, vivant ou fou. souris : jamais, parfois ou souvent. ciel : heure, jour, soir ou nuit. chapeaux : saison ou jamais.
const GOUTS = { vie: "vivant", souris: "parfois", ciel: "heure", chapeaux: "saison" };
export const lireGouts = () => { try { return { ...GOUTS, ...JSON.parse(localStorage.getItem("gouts") || "{}") }; } catch { return { ...GOUTS }; } };
const ENTRAIN = { calme: .42, vivant: 1, fou: 2.3 };
// Le visage de chacun quand rien ne se passe : on les reconnaît à ça.
export const VISAGES = {
  pile: { ouvert: 1.08, taille: 1.03, sourire: .46, large: .48 }, reveur: { ouvert: .8, sourire: .24, large: .34, penche: -5 }, curieux: { ouvert: 1.07, sourire: .26, leve: .4, sourcil: .35, penche: 2 }, timide: { ouvert: .94, sourire: .16, large: .28, joues: .3, penche: 3 },
  farceur: { ouvert: .92, sourire: .4, large: .48, travers: .45 }, grognon: { ouvert: .74, sourire: -.02, large: .36, sourcil: .75, pente: .2 }, star: { ouvert: .86, sourire: .38, large: .46, travers: .25, penche: -3 }, zen: { ouvert: .62, sourire: .32, large: .36 },
};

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
    this.reglages = lireGouts();
    this.tempo = 1; // 1 : la vraie vitesse du temps. Moins : un ralenti.
    this.souris = new Souris(hote);
    this.voute = new Ciel(this);
    this.fond = svg("g");
    this.trajets = svg("g");
    this.troupe = svg("g");
    this.ciels = svg("g", { class: "ciels" });
    const b = "balle" + ++compteur;
    this.defs = svg("defs", {},
      ...Balle.defs(b),
      degrade("sol" + b, 0, 1, [0, "var(--c-sol1)"], [1, "var(--c-sol2)"]),
      degrade("feu" + b, 0, 1, [0, "#fff3b0"], [.35, "#ffb02e"], [1, "#ff4d2e", 0]));
    this.idBalle = b;
    this.parterre = svg("rect", { fill: `url(#sol${b})` });
    this.dessin = svg("svg", { "aria-hidden": "true" });
    const bille = this.bille = new Balle(this, b);
    this.sols = svg("g", { class: "ciels" }); // ce qui se passe par terre, sous les pieds
    this.terrain = new Terrain(this);
    this.vie = new Vie(this);
    this.dessin.append(this.defs, this.parterre, this.fond, this.trajets, this.sols, bille.ombre, this.troupe, bille.trace, bille.g, this.ciels);
    this.titre = el("strong");
    this.detail = el("span");
    this.bulletin = el("div", { class: "bulletin", role: "status" }, this.titre, this.detail);
    this.anneau = svg("circle", { cx: 26, cy: 26, r: 21, pathLength: 100 });
    this.bouton = el("button", { type: "button", class: "toucher", hidden: true }, svg("svg", { viewBox: "0 0 52 52" }, this.anneau));
    this.rendreLancable(this.bouton);
    bille.prise.addEventListener("pointerdown", e => { // elle n'est pas à nous, mais on peut lui donner une pichenette
      e.stopPropagation();
      this.activer();
      if (bille.mode !== "pose" && bille.mode !== "libre" || calme.matches) return;
      const x = e.clientX - this.hote.getBoundingClientRect().left, d = borner((bille.x - x) / 11, -1, 1);
      bille.regard(true, -d, .4);
      setTimeout(() => bille.regard(false), 1300);
      bille.lacher(d * 190, -hasard(280, 360), d * 14);
      son("rebond", .8);
      this.terrain.convoiter();
    });
    this.bouton.addEventListener("click", e => { if (!e.detail) this.frapper(); }); // clavier
    this.annonceur = el("p", { class: "trouvaille", role: "status" });
    hote.prepend(this.voute.noeud);
    hote.append(this.dessin, this.bulletin, this.bouton, this.annonceur);
    hote.addEventListener("contextmenu", e => e.preventDefault());
    new ResizeObserver(() => this.placer()).observe(hote);
    this.horloge();
    setInterval(() => this.horloge(), 60000);
    setInterval(() => { if (!document.hidden) this.vivre(); }, 700);
    setInterval(() => { if (!document.hidden) { const t = performance.now(); this.vie.sentir(t); this.terrain.veiller(t); } }, 125);
    // Toute activité réveille la troupe. La souris est suivie partout ; un doigt, le temps qu'il est posé et un peu après.
    addEventListener("pointermove", e => {
      if (e.pointerType === "mouse") this.activer(); else if (!this.doigtPose) return;
      this.souris.bouger(e.clientX, e.clientY);
      this.tourner();
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") this.souris.partir(); });
    addEventListener("keydown", () => this.activer());
    addEventListener("pointerdown", e => {
      this.activer();
      if (e.pointerType === "mouse") return;
      this.doigtPose = true;
      this.regarder([e.clientX, e.clientY]);
      clearTimeout(this.doigt);
    }, { passive: true });
    for (const q of ["pointerup", "pointercancel"]) addEventListener(q, e => {
      if (e.pointerType === "mouse") return;
      this.doigtPose = false;
      clearTimeout(this.doigt);
      this.doigt = setTimeout(() => this.souris.partir(), 1500);
    }, { passive: true });
    // Un clic par terre : quelqu'un vient voir.
    this.dessin.addEventListener("pointerdown", e => {
      if (e.button || calme.matches || !this.acteurs.size) return;
      const c = hote.getBoundingClientRect(), x = e.clientX - c.left, y = e.clientY - c.top;
      if (y > this.y - 14) this.vie.appeler(x); else if (e.target === this.dessin) this.vie.montrer(x, y);
    });
  }

  get xyBalle() { return this.acteurs.size ? [this.bille.x, this.bille.y] : null; }
  perso(id) { return this.acteurs.get(id)?.perso; }
  get la() { return [...this.acteurs.values()].filter(a => a.present); }
  // Disponible : il ne travaille pas, ne joue pas, ne vole pas, et n'est pas dans une histoire.
  libre(a) { const p = a.perso; return a.present && p.base === "calme" && !p.tenu && !p.jet && !a.envol && !this.fete && !this.theatre.piece?.acteurs.includes(a) && !this.occupee; }
  dit(a, texte) { a.perso.bulle(texte, 1000 + texte.length * 55, texte.length > 9 ? 12.5 : 14); }

  regler(gouts) {
    Object.assign(this.reglages, gouts);
    try { localStorage.setItem("gouts", JSON.stringify(this.reglages)); } catch { /* mémoire refusée */ }
    this.horloge();
    this.accorder();
  }
  // Ce que la balle peut cogner. Calculé une fois par pas de temps.
  corps() {
    if (this.volumes) return this.volumes;
    const e = this.echelle;
    return this.volumes = [...this.acteurs.values()].filter(a => !a.envol).map(a => {
      const p = a.perso, r = p.r.rot.x * Math.PI / 180;
      return { acteur: a, x: a.px, bas: this.y - p.hauteur * e, demi: (p.demi > 60 ? 62 : p.demi) * e, haut: (p.haut + p.jambes * (p.assis ? .2 : 1)) * e, rond: 12 * e, a: r, vx: (p.jet ? p.jet.vx : p.route.v) * e, vy: p.hauteur > 0 ? -p.vh * e : 0 };
    });
  }

  // ---------------------------------------------------------- la troupe

  // appareils : [{ id, genre, couleur, nom, present, ecarte, choix }] ; choix : on peut cliquer dessus
  troupeDe(appareils) {
    const ids = new Set(appareils.map(a => a.id));
    for (const [id, a] of this.acteurs) if (!ids.has(id)) { a.g.remove(); a.trajet.remove(); a.halo.remove(); this.acteurs.delete(id); }
    for (const d of appareils) {
      let a = this.acteurs.get(d.id);
      if (!a) {
        const scene = this, perso = new Personnage(d.genre, { membres: true }), n = perso.n, { demi, haut } = perso, plaque = svg("text", { class: "plaque", y: 20 });
        a = { perso, plaque, id: d.id, tapes: [], c: new Caractere(d.id, d.genre, d.caractere),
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
        perso.peiner = n => a.c.peiner(n);
        this.incarner(a);
        a.c.retrouver();
        a.neuf = true;
      }
      if (d.caractere && a.c.changer(d.caractere)) { this.incarner(a); if (!a.neuf && d.present) { this.vie.deranger(a); a.perso.retourner(false, 1); a.perso.sauter(220); a.perso.prendre("etoiles", 900); } }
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

  // Son caractère passe dans son corps : ressorts, démarche, visage au repos, façon de se tenir.
  incarner(a) {
    const p = a.perso;
    p.tenirDe(a.c.allure);
    p.repos = VISAGES[a.c.cle];
    p.posture = a.c.postures[0];
    p.viser();
    p.reveiller();
  }
  // Un nouveau arrive en courant depuis le bord, freine, et salue.
  entrerEnScene(a) {
    const p = a.perso;
    if (calme.matches || !this.hote.clientWidth) return;
    if (!a.present) { p.manege.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }); return; }
    const bord = a.id === this.moi ? this.hote.clientWidth + 90 : -90;
    p.placer((bord - a.x) / this.echelle);
    p.peindre(0);
    p.prendre("content", 2600);
    p.marcher(0, borner(Math.abs(p.route.x) * 1.6, 210, 620)).then(() => { p.secouer(a.id === this.moi ? -200 : 200); p.tasser(1.6); p.mimer(a.c.audace < .3 ? "menotte" : "saluer", 1300); if (a.c.confiance > .8) p.prendre("amoureux", 1500); this.poussiere(a); });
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
    for (const [k, v] of Object.entries({ x: 0, y: y - 4, width: l, height: h - y + 4 })) this.parterre.setAttribute(k, v);
    if (m) autres.forEach(a => {
      const c = this.courbe(a, m);
      a.trajet.setAttribute("d", `M${c.xa} ${c.ya}Q${(c.xa + c.xb) / 2} ${2 * c.sommet - (c.ya + c.yb) / 2} ${c.xb} ${c.yb}`);
    });
    this.voute.placer();
    if (this.bille.mode === "pose" || !this.bille.mode) this.poserBalle(); else this.tourner();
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
    this.saison = this.reglages.chapeaux === "jamais" ? null : saison();
    this.moment = this.voute.horloge(this.reglages.ciel);
    Personnage.lumiere = this.voute.lumiere;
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
      if (a.perso.base !== "calme") a.perso.asseoir(false);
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
    const entrain = ENTRAIN[this.reglages.vie] || 1, dt = Math.min(2, (t - (this.vecu || t)) / 1000);
    this.vecu = t;
    this.voute.vivre(t, this.moment);
    if (this.occupee) { if (this.theatre.piece) this.theatre.couper(); this.prochaineHistoire = Math.max(this.prochaineHistoire, t + 3500); }
    else if (t > this.prochaineHistoire && !this.theatre.piece && this.la.length) this.theatre.jouer().finally(() => this.prochaineHistoire = performance.now() + hasard(6000, 15000) / entrain);
    for (const a of this.acteurs.values()) {
      if (a.perso.base === "dort" && !a.perso.passager) {
        a.perso.souffler(.52, 1.9);
        if (t > (a.prochainZ || 0)) { a.prochainZ = t + hasard(2300, 3400); this.ronfler(a); }
        continue;
      }
      const { c, perso: p } = a;
      c.vivre(dt, !this.libre(a));
      p.souffler((.8 + c.effort * 1.5 + (p.passager === "peur" ? .6 : 0)) * p.allure.souffle * (this.sommeil === 1 ? .7 : 1), .8 + c.effort * 1.1 + (p.assis ? .25 : 0));
      if (t > a.prochainClin) { // clignements : plus rares quand il est captivé, plus lourds quand il est fatigué
        p.cligner(c.force < .4 ? hasard(260, 460) : hasard(120, 190));
        a.prochainClin = t + hasard(1500, 5400) * (.7 + c.patience * .5) * (a.att?.quoi === "souris" ? 1.4 : 1);
        if (Math.random() < .18) setTimeout(() => p.cligner(130), 240);
      }
      if (this.libre(a)) this.vie.remuer(a, t);
      if (t > a.prochaineIdee && !p.passager && !p.tenu && !this.fete && !this.theatre.piece?.acteurs.includes(a) && !this.occupee) {
        a.prochaineIdee = t + hasard(2600, 7600) * (.55 + c.patience * 1.1) * (this.la.length > 3 ? 1.8 : 1) / entrain;
        this.vie.idee(a);
      }
    }
    if (t > this.prochaineEtoile && this.sommeil < 2 && !this.vols.length) { this.prochaineEtoile = t + hasard(38000, 95000); if (this.moment !== "jour") this.filer(); }
  }

  // Pas le moment de jouer la comédie : on travaille, on joue, on dort ou on se fait attraper.
  get occupee() {
    return !!(this.vols.length || this.debits.length || this.solo || this.fete || this.sommeil || this.salive || this.visiteur || this.bille.mode === "main" || this.bille.mode === "vol" && !this.bille.vol?.pourRire
      || this.balle.serie > 0 && this.finJeu > performance.now() || this.la.some(a => a.perso.tenu && !a.pendu || a.perso.jet || a.envol));
  }

  jeterUnOeil(a, vers, duree = 1200) {
    const point = Array.isArray(vers) ? vers : [vers.px, this.y + vers.perso.oeilY * this.echelle];
    a.coup = { point, fin: performance.now() + duree };
    this.tourner();
    setTimeout(() => this.tourner(), duree + 20);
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
        p.asseoir(false);
        p.retourner(false);
        p.placer(p.route.x);
        geste.depart = p.route.x;
        this.vie.deranger(a);
        p.prendre({ pile: "etoiles", farceur: "fou", zen: "serein", grognon: "vexe" }[a.c.cle] || "peur", 60000); // chacun le prend à sa façon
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
        const t = performance.now(), debut = g.suite.find(q => t - q.t < 110), fin = g.suite.at(-1), s = debut ? Math.max(16, t - debut.t) / 1000 : 1; // l'élan du doigt
        return this.relacher(a, debut ? (fin.x - debut.x) / s : 0, debut ? (fin.y - debut.y) / s : 0, g.haut);
      }
      p.appuyer(false);
      if (!g.caresse) this.taper(a);
    };
    a.g.addEventListener("pointerup", lacher);
    a.g.addEventListener("pointercancel", lacher);
    a.g.addEventListener("click", () => { if (a.choix && !a.glisse) this.surAppareil?.(a.id); });
  }
  // On le lâche : doucement, il retombe sur ses pieds ; avec de l'élan, il traverse la scène.
  relacher(a, elan = 0, monte = 0, haut = 0) {
    const p = a.perso;
    p.tenu = null;
    p.placer(p.route.x + p.r.dx.x); // il reste là où on l'a lâché, puis il rentre
    p.r.dx.x = p.r.dx.v = p.r.dx.but = p.r.rot.but = 0;
    a.lache = haut > 34;
    if (Math.hypot(elan, monte) > 420) {
      son("chute");
      p.jeter(borner(elan * 1.15, -1100, 1100), borner(monte, 120, 720));
      a.c.ressentir("lance");
      for (const b of this.la) if (b !== a) this.vie.plusTard(b, b.c.delai(.6), () => { b.perso.prendre(b.c.malice > .6 ? "rire" : "surpris", 1200); b.perso.mimer("joues", 1200); });
      return this.tourner();
    }
    p.vh = Math.max(p.vh, 1);
    setTimeout(() => this.rappeler(a, 130), 700 + a.c.patience * 900);
    if (p.hauteur > 25) son("chute");
    if (p.hauteur < 4) p.oublier();
    this.tourner();
  }

  atterri(a, choc) {
    if (choc > 200) son("choc");
    if (!a.lache || choc < 60) return;
    a.lache = false;
    this.poussiere(a);
    a.perso.prendre(choc > 330 && a.c.cle !== "zen" ? "etourdi" : { grognon: "vexe", timide: "gene", star: "vexe", zen: "serein", pile: "fou" }[a.c.cle] || "rire", 1500);
    this.surSurprise?.("envol");
    for (const b of this.la) if (b !== a) { b.perso.prendre("rire", 1200); b.perso.sauter(110); }
  }

  // Il se relève, un peu sonné, retrouve ses esprits et rentre à pied.
  relever(a) {
    const p = a.perso;
    this.poussiere(a);
    son("choc");
    a.lache = false;
    this.vie.deranger(a);
    p.prendre(a.c.cle === "zen" ? "serein" : "etourdi", 1500);
    p.tasser(3);
    this.surSurprise?.("vol");
    for (const b of this.la) if (b !== a) this.vie.plusTard(b, b.c.delai(), () => { b.perso.prendre(b.c.coeur > .75 ? "peur" : "rire", 1500); b.perso.mimer(b.c.coeur > .75 ? "joues" : Math.random() < .5 ? "applaudir" : "ventre", 1500); });
    this.vie.plusTard(a, 1550, () => { // ce qu'il en pense
      const [humeur, geste, mot] = { pile: ["fou", "lever", "encore !"], farceur: ["fou", "ventre", "encore !"], grognon: ["vexe", "hanches", "plus jamais"], star: ["vexe", "essuyer", "ma coque !"], timide: ["peur", "yeux", null], zen: ["serein", "jointes", "joli vol"], reveur: ["etoiles", "joues", "j'ai volé ?"], curieux: ["etoiles", "menton", "intéressant"] }[a.c.cle];
      p.prendre(humeur, 1500);
      p.mimer(geste, 1200);
      if (mot) this.dit(a, mot);
      if (a.c.cle === "grognon") setTimeout(() => { if (!p.tenu && !p.jet) { p.retourner(true); setTimeout(() => p.retourner(false), 1800); } }, 1200);
      setTimeout(() => this.rappeler(a, 120), a.c.cle === "pile" ? 500 : 1500);
    });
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
    this.vie.taper(a, n);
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
    a.c.ressentir("caresse");
    this.vie.deranger(a);
    this.surGeste?.(a.id, "coeur");
    son("coeur");
    a.perso.appuyer(false);
    const farouche = a.c.cle === "grognon" || a.c.cle === "timide"; // il se laisse faire, mais pas tout de suite
    a.perso.prendre(farouche ? "gene" : "amoureux", farouche ? 1300 : 60000);
    for (let i = 0; !geste.fini && i < 60; i++) {
      if (farouche && i === 4) a.perso.prendre("amoureux", 60000);
      if (i % 8 === 7) a.c.ressentir("caresse");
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
    this.tourner();
  }
  // Le bouton suit la balle. Quand elle vole vers nous, il l'attend déjà à sa place : on peut la reprendre de volée.
  suivreBouton() {
    const { bille, bouton } = this, [x, y] = bille.mode === "vol" ? this.placeBalle(this.balle.chez) : [bille.x, bille.y];
    bouton.style.left = x + "px";
    bouton.style.top = y + "px";
  }

  // Attraper la balle et la lancer. Un simple toucher fait une passe ; pendant l'échange, il part tout de suite.
  rendreLancable(bouton) {
    let prise = null;
    bouton.addEventListener("pointerdown", e => {
      e.preventDefault();
      this.activer();
      if (e.button || bouton.hidden) return;
      if (calme.matches || this.solo || this.bille.mode === "vol" || this.balle.serie > 0 && this.finJeu > performance.now()) return this.frapper(e);
      if (this.theatre.piece) this.theatre.couper();
      bouton.setPointerCapture(e.pointerId);
      const c = this.hote.getBoundingClientRect();
      prise = { x: e.clientX, y: e.clientY, c, suite: [{ x: e.clientX - c.left, y: e.clientY - c.top, t: performance.now() }] };
      this.terrain.oublier();
      this.bille.regard(true, 0, -.6);
      this.bille.vEcrase += 3;
      this.tourner();
    });
    bouton.addEventListener("pointermove", e => {
      if (!prise) return;
      const b = this.bille, t = performance.now(), x = borner(e.clientX - prise.c.left, 11, this.hote.clientWidth - 11), y = borner(e.clientY - prise.c.top, 10, b.sol);
      if (!prise.tient && Math.hypot(e.clientX - prise.x, e.clientY - prise.y) < 9) return;
      if (!prise.tient) { // chacun se prépare à sa façon
        prise.tient = true;
        for (const a of this.la) this.vie.plusTard(a, a.c.delai(), () => { if (b.mode !== "main") return; const chaud = a.c.nerf * .5 + a.c.audace * .5; a.perso.prendre(a.c.cle === "timide" ? "peur" : a.c.cle === "grognon" ? "doute" : chaud > .6 ? "gourmand" : "attentif", 6000); if (chaud > .35) a.perso.mimer("pretes", 6000); });
      }
      prise.suite = [...prise.suite.filter(p => t - p.t < 90), { x, y, t }];
      b.tenir(x, y);
      const touche = b.vitesse > 420 && b.contre(); // agitée contre quelqu'un, elle le bouscule
      if (touche) this.terrain.heurt(touche[0].acteur, b.vitesse * .45, touche[1].nx, touche[1].ny);
      this.suivreBouton();
    });
    const lacher = (annule, e) => {
      const g = prise, b = this.bille;
      if (!g) return;
      prise = null;
      b.regard(false);
      if (!g.tient) return annule ? undefined : this.frapper(e);
      // Un geste vif ne laisse que deux ou trois points : le départ et le relâcher comptent aussi.
      const t = performance.now(), d = g.suite.find(p => t - p.t < 110) || { x: e.clientX - g.c.left, y: e.clientY - g.c.top, t }, s = Math.max(16, t - d.t) / 1000;
      const vx = borner((e.clientX - g.c.left - d.x) / s, -2200, 2200), vy = borner((e.clientY - g.c.top - d.y) / s, -1500, 1800);
      this.la.forEach(a => { a.no = (a.no || 0) + 1; a.perso.oublier(); a.perso.mime = null; });
      b.lacher(vx, vy, borner(vx / 40, -30, 30));
      this.terrain.convoiter();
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
    if (balle.genre && balle.genre !== this.bille.genre) { this.bille.habiller(balle.genre); this.bille.vEcrase += 4; this.tourner(); }
    if (!this.acteurs.has(balle.chez)) return;
    const changee = avant.chez !== balle.chez || avant.serie !== balle.serie;
    if (changee && avant.chez !== balle.chez && this.acteurs.has(avant.chez) && this.xyBalle) {
      this.solo = null;
      this.terrain.lancer(avant.chez, balle.chez);
    } else if (changee && this.bille.mode !== "libre") this.poserBalle();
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
    for (const a of this.la) {
      const a_lui = a.id === chez;
      a.perso.prendre(a_lui ? { grognon: "vexe", star: "vexe", farceur: "rire", zen: "serein", timide: "gene" }[a.c.cle] || "triste" : a.c.malice > .6 && serie > 2 ? "rire" : a.c.coeur > .65 ? "triste" : "surpris", 1700);
      if (a_lui) { a.perso.tasser(1.6); a.perso.mimer({ grognon: "croises", farceur: "epaules", zen: "jointes" }[a.c.cle] || "paume", 1200); }
    }
    setTimeout(() => this.la.forEach(a => a.perso.chausser(false)), 1800);
    if (serie >= 5 && serie >= record) { this.couronne = performance.now() + 30000; setTimeout(() => this.confettis(36), 500); }
    this.accorder();
  }

  frapper(e) {
    this.activer();
    if (this.bouton.hidden) return;
    if (this.la.some(a => a.id !== this.moi)) {
      this.bouton.hidden = true;
      son("passe");
      return this.surPasse?.();
    }
    this.jongler(e?.clientX ? borner((e.clientX - this.hote.getBoundingClientRect().left - this.bille.x) / 14, -1, 1) : 0);
  }

  // Personne en face : on jongle. Plus on attend pour taper, plus la balle repart haut.
  // cote : où on l'a touchée, de -1 à gauche à 1 à droite. Tapée à gauche, elle part à droite.
  jongler(cote = 0) {
    const b = this.bille, [x0] = this.placeBalle(this.moi), s = this.solo ||= { n: 0 };
    this.theatre.couper();
    this.terrain.oublier();
    s.n++;
    b.chauffer(s.n);
    b.pesanteur = 760 + Math.min(s.n, 22) * 32;
    const v = -Math.sqrt(2 * b.pesanteur * Math.max(18, 126 - (b.sol - b.y)));
    b.lacher(-cote * 70 + (x0 - b.x) * .75 + hasard(-14, 14), v, -cote * 9);
    b.vEcrase += 5;
    son("passe");
    const p = this.perso(this.moi);
    p.prendre(s.n > 9 ? "etoiles" : "malin", 1500);
    p.mimer(s.n % 3 ? "applaudir" : "compter", 700);
    p.secouer(b.x < x0 ? 60 : -60);
    if (s.n === 10) { p.chausser(true); this.surSurprise?.("jongle"); }
    this.surJongle?.(s.n, false);
  }
  finirJongle() {
    const { n } = this.solo, p = this.perso(this.moi);
    this.solo = null;
    this.bille.pesanteur = 0;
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
    // Une respiration n'a pas besoin de 144 images par seconde. Tout le monde souffle : trente. Ça bouge : soixante.
    const vite = this.bille.bouge || this.vols.length || this.debits.length || [...this.acteurs.values(), ...this.passants].some(x => x.perso.remue);
    if (this.avant && t - this.avant < (vite ? 12 : 31)) return this.tourner();
    const reel = Math.min(.05, (t - (this.avant || t - 16)) / 1000), dt = reel * this.tempo, pas = Math.max(1, Math.ceil(dt * 120));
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
    const { bille } = this;
    // Au repos, elle ne bouge que si quelqu'un la bouscule : un corps qui vole ou qu'on traîne. Celui qui marche l'enjambe.
    if (bille.mode === "pose" && !calme.matches) for (const a of this.la) {
      const p = a.perso, d = p.demi * this.echelle + 14;
      if (p.jet && Math.abs(a.px - bille.x) < d && p.hauteur * this.echelle < 30) { bille.lacher(p.jet.vx * .7 + Math.sign(bille.x - a.px) * 80, -Math.min(420, 160 + Math.abs(p.jet.vx) * .3)); son("choc"); }
      else if (p.enRoute && !p.jet && !a.cherche && p.hauteur < 1 && Math.sign(p.route.v) === Math.sign(bille.x - a.px) && Math.abs(bille.x - a.px) < d + Math.abs(p.route.v) * .06 && Math.abs(p.route.but - p.route.x) > 20 && t > (a.enjambe || 0)) {
        a.enjambe = t + 900;
        if (a.c.adresse < .4 && Math.random() < .45) { p.trebucher(Math.sign(p.route.v)); p.prendre("surpris", 900); bille.lacher(p.route.v * 1.7, -190); son("chute"); }
        else p.sauter(Math.min(330, 190 + Math.abs(p.route.v) * .25));
      }
    }
    const roule = bille.bouge;
    if (roule) {
      for (let i = 0; i < pas; i++) { this.volumes = null; bille.pas(dt / pas, t - (pas - 1 - i) * dt * 1000 / pas); }
      bille.peindre();
      if (!this.bouton.hidden) this.suivreBouton();
    }
    this.volumes = null;
    this.vie.viser(t);
    for (const a of this.la) if (a.pendu) this.suspendre(a);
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

  // Un point à regarder, en coordonnées de la page : la souris, un doigt, un fichier qu'on promène. null : il n'y en a plus.
  regarder(point) {
    if (point) this.souris.bouger(...point); else this.souris.partir();
    this.tourner();
  }
  // Accroché au curseur par les mains : il pend, se balance, et marche à côté quand le curseur est trop bas.
  suspendre(a) {
    const p = a.perso, m = this.souris, e = this.echelle, [g, d] = p.bornes;
    p.tenu = { x: borner((m.x - a.x) / e, g, d) - p.route.x, y: borner((this.y - m.y) / e - p.haut * 1.1 - 6, 0, 170) };
  }

  // Pendant qu'on écrit, notre appareil lit par-dessus l'épaule et bouge les lèvres.
  ecrire(vers) {
    const a = this.acteurs.get(this.moi);
    if (!a) return;
    a.coup = { point: vers, fin: performance.now() + 900 };
    a.perso.parler();
    if (this.theatre.piece) this.theatre.couper();
    a.perso.asseoir(false);
    a.perso.mimer("taper", 700);
    this.tourner();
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
    this.dessin.querySelectorAll(".cri").forEach(c => c.remove()); // dans un échange rapide, une seule annonce à la fois
    const t = svg("text", { class: "cri", "text-anchor": "middle" }), y = this.ciel + (this.y - this.ciel) * .36, l = this.hote.clientWidth;
    t.textContent = texte;
    x = borner(x, 60, l - 60);
    this.poser(t, [{ transform: `translate(${x}px, ${y + 12}px) scale(.5) rotate(-7deg)`, opacity: 0 }, { transform: `translate(${x}px, ${y}px) scale(1.08) rotate(-3deg)`, opacity: 1, offset: .22 }, { transform: `translate(${x}px, ${y}px) rotate(-3deg)`, opacity: 1, offset: .72 }, { transform: `translate(${x}px, ${y - 8}px) rotate(-3deg)`, opacity: 0 }], { duration: 950, easing: "ease-out" });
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
  // Le temps lui-même ralentit : la balle, les corps, tout.
  ralentir(tempo) {
    this.tempo = tempo;
    this.hote.classList.toggle("lent", tempo < 1);
    clearTimeout(this.finLent);
    if (tempo < 1) this.finLent = setTimeout(() => this.ralentir(1), 1500);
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

  filer() {
    const l = this.hote.clientWidth, sens = Math.random() < .5 ? 1 : -1, x = sens > 0 ? hasard(-20, l * .4) : hasard(l * .6, l + 20), y = hasard(4, 34), d = hasard(170, 300) * sens;
    const etoile = svg("g", { class: "filante" }, svg("path", { d: `M0 0L${-54 * sens} -19`, stroke: "#fff3c4", "stroke-width": 2.2, "stroke-linecap": "round", opacity: .45 }), svg("path", { d: FORMES.etoile, fill: "#ffe48a" }), svg("circle", { r: 30, fill: "transparent" }));
    etoile.addEventListener("pointerdown", e => {
      e.stopPropagation();
      const m = new DOMMatrix(getComputedStyle(etoile).transform);
      etoile.remove();
      this.gerbe(m.e, m.f, ["#ffe48a", "#fff"], 16, 46);
      try { localStorage.setItem("etoiles", this.voute.attrapees + 1); } catch { this.voute.attrapees++; }
      this.voute.semer();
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
    perso.placer(-110);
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
    const vide = !this.titre.textContent;
    if (this.titre.textContent !== titre) { this.titre.textContent = titre; this.titreChange = performance.now(); }
    if (this.detail.textContent !== detail) this.detail.textContent = detail;
    if (vide && titre) this.voute.placer();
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
