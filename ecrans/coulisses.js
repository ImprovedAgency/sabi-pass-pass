// Les coulisses : le caractère de chacun, l'ambiance de la scène et la balle. Le même panneau sert sur le PC et sur le téléphone.

import { el, svg } from "./commun.js";
import { Personnage, calme, hasard } from "./personnage.js";
import { CARACTERES, CLES } from "./caractere.js";
import { VISAGES, saison } from "./scene.js";
import { PEAUX } from "./balle.js";
import { son } from "./sons.js";

const { min, max, sign } = Math;
const CIEL = ["haut", "milieu", "bas", "sol1", "sol2"];

// Le petit numéro de chacun, quand on le choisit.
const NUMEROS = {
  pile: p => { p.prendre("rire", 1300); p.sauter(330); setTimeout(() => p.sauter(420), 420); },
  reveur: p => { p.prendre("reve", 2200); p.mimer("menton", 1800); p.regarderVers(9, -9); },
  curieux: p => { p.prendre("curieux", 1700); p.mimer("menton", 1400); p.tasser(-1); },
  timide: p => { p.prendre("gene", 2000); p.mimer("yeux", 800); setTimeout(() => p.mimer("menotte", 1000), 850); },
  farceur: p => { p.prendre("clin", 1300); p.mimer("pouce", 1200); p.secouer(90); },
  grognon: p => { p.prendre("vexe", 1700); p.mimer("croises", 1600); p.tasser(1.4); },
  star: p => { p.prendre("fier", 1800); p.retourner(false, 1); p.mimer("hanche", 1700); },
  zen: p => { p.prendre("serein", 2200); p.mimer("jointes", 2000); p.tasser(1.2); },
};

// Huit têtes qu'on reconnaît au premier coup d'œil. vers : où va le regard. classe : les lunettes.
const TETES = {
  pile: { ouvert: 1.12, taille: 1.1, sourire: .34, large: .6, bee: .6, sourcil: .8, leve: 1.2 },
  reveur: { ouvert: .72, sourire: .24, large: .3, penche: -9, vers: [3, -7] },
  curieux: { ouvert: 1.14, taille: 1.16, sourire: .12, large: .2, sourcil: 1, doute: 1.1, leve: .5, penche: 9 },
  timide: { ouvert: .84, sourire: .2, large: .24, joues: 1.3, sourcil: .8, pente: -.34, vers: [-6, 5] },
  farceur: { arcD: 1, sourire: .5, large: .56, travers: .6, sourcil: .7, pente: .2, penche: 6 },
  grognon: { ouvert: .52, sourire: -.32, large: .38, sourcil: 1, pente: .5 },
  star: { sourire: .5, large: .56, travers: .4, penche: -7, classe: true },
  zen: { arcG: -1, arcD: -1, sourire: .36, large: .42 },
};

const REGLES = {
  vie: { titre: "Leur énergie", choix: [["calme", "Calme", "Quelques gestes, de temps en temps."], ["vivant", "Vivante", "Ils vivent leur vie pendant que tu fais la tienne."], ["fou", "Folle", "Ils n'arrêtent pas. Alors vraiment pas."]] },
  souris: { titre: "Quand la souris passe", choix: [["jamais", "L'ignorer", "Ils font comme si elle n'était pas là. Un clic les fait toujours réagir."], ["parfois", "À leur envie", "Certains la suivent, d'autres s'en lassent, d'autres s'en méfient."], ["souvent", "La suivre", "Ils la quittent rarement des yeux."]] },
  ciel: { titre: "Le ciel", choix: [["heure", "Il suit l'heure", "Le soleil se lève et se couche aux heures de ta région, et la lune a sa vraie forme."], ["jour", "Jour", "Grand soleil, même à minuit."], ["soir", "Soir", "Le soleil se couche, et prend tout son temps."], ["nuit", "Nuit", "Des étoiles à toute heure."]] },
};
const BALLES = { basket: "Elle rebondit franchement, et finit par se calmer.", foot: "Plus lourde : elle rebondit moins et roule davantage.", plage: "Toute légère : l'air la freine et elle redescend en douceur.", super: "Elle rebondit presque aussi haut qu'elle tombe. Bon courage." };
const TENUES = { noel: "Les bonnets de Noël s'en vont tout seuls le 27 décembre.", fete: "Bonne année ! Les chapeaux de fête s'en vont le 2 janvier.", sorciere: "Les chapeaux de sorcière s'en vont demain." };

const enumerer = l => l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l.at(-1) : l[0];
const fois = n => n > 1 ? n + " fois" : "une fois";

export class Coulisses {
  // surCaractere(id, cle) : le demander au PC. surBalle(genre) : absent sur le téléphone. choisissable(id) : à qui on peut donner un caractère.
  constructor(hote, { scene, surCaractere, surBalle, choisissable = () => true, souris = true }) {
    Object.assign(this, { hote, scene, surCaractere, surBalle, choisissable, gens: new Map(), qui: null });
    this.dessin = svg("svg", { "aria-hidden": "true" });
    this.boutons = el("div", { class: "co-boutons", role: "group", "aria-label": "Choisir un personnage" });
    this.plateau = el("div", { class: "co-plateau" }, this.dessin, this.boutons);
    this.nom = el("h3");
    this.dit = el("p");
    this.lien = el("p", { class: "co-lien" });
    this.oubli = el("button", { type: "button", class: "lien", onclick: () => { this.acteur?.c.oublier(); this.raconter(); } }, "Tout lui faire oublier");
    this.masques = el("div", { class: "co-masques", role: "group" });
    this.reglette = el("div", { class: "co-regles" });
    hote.append(this.plateau, el("div", { class: "co-fiche" }, this.nom, this.dit, this.lien, this.oubli), this.masques, this.reglette);
    for (const cle of ["vie", ...souris ? ["souris"] : [], "ciel"]) this.regle(cle);
    if (surBalle) this.regleBalle();
    this.regleTenues();
    this.plateau.addEventListener("pointermove", e => { const r = this.plateau.getBoundingClientRect(); this.pointe = [e.clientX - r.left, e.clientY - r.top]; });
    this.plateau.addEventListener("pointerleave", () => this.pointe = null);
  }
  get acteur() { return this.scene.acteurs.get(this.qui); }

  // ---------------------------------------------------------- l'ambiance

  regle(cle) {
    const { titre, choix } = REGLES[cle], note = el("small"), id = "co-" + cle, boutons = choix.map(([v, nom, dit]) => el("button", { type: "button", "data-v": v, onclick: () => { this.scene.regler({ [cle]: v }); poser(); this.teindre(); } }, nom));
    const poser = () => { const v = this.scene.reglages[cle]; for (const b of boutons) b.setAttribute("aria-pressed", String(b.dataset.v === v)); note.textContent = choix.find(c => c[0] === v)?.[2] || ""; };
    this.reglette.append(el("div", { class: "choix-ligne", role: "group", "aria-labelledby": id }, el("b", { id }, titre), note, el("div", { class: "onglets" }, ...boutons)));
    poser();
  }
  regleBalle() {
    this.noteBalle = el("small");
    this.boutonsBalle = Object.entries(PEAUX).map(([genre, { nom, tons, dessin }], i) => {
      const id = "co-b" + i, arret = (o, c) => svg("stop", { offset: o, "stop-color": c });
      const rond = svg("svg", { viewBox: "-13 -13 26 26", "aria-hidden": "true" }, svg("defs", {}, svg("radialGradient", { id, cx: .36, cy: .3, r: .78 }, arret(0, tons[0]), arret(.38, tons[1]), arret(1, tons[2]))),
        svg("circle", { r: 11, fill: `url(#${id})` }), svg("g", { class: "b-coutures" }, ...dessin()));
      return el("button", { type: "button", "data-v": genre, onclick: () => { this.surBalle(genre); son("rebond"); } }, rond, nom);
    });
    this.reglette.append(el("div", { class: "choix-ligne", role: "group", "aria-labelledby": "co-balle" }, el("b", { id: "co-balle" }, "La balle"), this.noteBalle, el("div", { class: "co-balles" }, ...this.boutonsBalle)));
  }
  regleTenues() {
    const inter = el("input", { type: "checkbox", onchange: e => this.scene.regler({ chapeaux: e.target.checked ? "saison" : "jamais" }) });
    inter.checked = this.scene.reglages.chapeaux !== "jamais";
    this.reglette.append(el("label", { class: "choix-ligne" }, el("b", {}, "Tenues de fête"), el("small", {}, TENUES[saison()] || "Un bonnet à Noël, un chapeau pointu au nouvel an et à Halloween."), inter));
  }

  // ---------------------------------------------------------- la troupe

  ouvrir() {
    this.ouvert = true;
    this.maj();
    this.teindre();
    this.t = performance.now();
    cancelAnimationFrame(this.image);
    if (!calme.matches) this.image = requestAnimationFrame(t => this.tourner(t));
  }
  fermer() { this.ouvert = false; cancelAnimationFrame(this.image); }

  // À chaque nouvelle du PC : qui est là, et avec quel caractère.
  maj() {
    if (!this.ouvert) return;
    const acteurs = [...this.scene.acteurs.values()], cle = acteurs.map(a => a.id + a.g.getAttribute("class").match(/c-\w+/) + a.plaque.textContent).join() + this.plateau.clientWidth;
    if (!acteurs.length) return;
    if (!this.acteur) this.qui = acteurs.find(a => a.id !== "pc" && this.choisissable(a.id))?.id || acteurs[0].id;
    if (cle !== this.cle) { this.cle = cle; this.monter(acteurs); }
    for (const a of acteurs) {
      const q = this.gens.get(a.id);
      if (q.cle === a.c.cle) continue;
      const neuf = q.cle;
      q.cle = a.c.cle;
      q.perso.tenirDe(a.c.allure);
      Object.assign(q.perso, { repos: VISAGES[q.cle], posture: a.c.postures[0] });
      q.perso.viser();
      if (neuf && a.id === this.qui) NUMEROS[q.cle](q.perso);
      if (calme.matches) figer(q.perso);
    }
    this.raconter();
    for (const b of this.boutonsBalle || []) b.setAttribute("aria-pressed", String(b.dataset.v === this.scene.bille.genre));
    if (this.noteBalle) this.noteBalle.textContent = BALLES[this.scene.bille.genre];
  }
  monter(acteurs) {
    const l = this.plateau.clientWidth || 400, h = this.plateau.clientHeight || 172, n = acteurs.length, pas = l / n;
    this.gens.clear();
    this.boutons.replaceChildren();
    this.dessin.replaceChildren(svg("rect", { class: "co-sol", x: 0, y: h - 34, width: l, height: 34 }));
    this.rond = svg("ellipse", { class: "co-rond", rx: 58, ry: 8 });
    this.dessin.append(this.rond);
    acteurs.forEach((a, i) => {
      const perso = new Personnage(a.c.genre, { membres: true }), x = pas * (i + .5), taille = min(1, pas / 150);
      const g = svg("g", { class: "app eveille " + a.g.getAttribute("class").match(/c-\w+/)[0] }, perso.ombre, perso.manege);
      this.dessin.append(g);
      const b = el("button", { type: "button", "aria-label": a.plaque.textContent, onclick: () => this.choisir(a.id) }, el("span", {}, a.plaque.textContent));
      this.boutons.append(b);
      perso.souffler(a.c.allure.souffle);
      this.gens.set(a.id, { id: a.id, perso, g, b, x, y: h - 22, taille, vu: .8, cle: null, clin: performance.now() + hasard(400, 3000), regard: 0 });
    });
    this.designer();
  }
  choisir(id) {
    this.qui = id;
    this.designer();
    const q = this.gens.get(id);
    NUMEROS[q.cle](q.perso);
    if (calme.matches) figer(q.perso);
    this.raconter();
  }
  designer() {
    for (const q of this.gens.values()) { q.b.setAttribute("aria-pressed", String(q.id === this.qui)); q.g.classList.toggle("co-loin", q.id !== this.qui && this.gens.size > 1); if (calme.matches) q.vu = 1; this.situer(q); }
    const q = this.gens.get(this.qui);
    this.rond.setAttribute("transform", `translate(${q.x} ${q.y + 1}) scale(${q.taille})`);
  }
  situer(q) { q.g.setAttribute("transform", `translate(${q.x} ${q.y}) scale(${(q.taille * q.vu).toFixed(3)})`); }

  raconter() {
    const a = this.acteur;
    if (!a) return;
    const c = a.c, nom = a.plaque.textContent, v = c.vecu, faits = [v.caresse && "caressé " + fois(v.caresse), v.chatouille && "chatouillé " + fois(v.chatouille), v.lance && "lancé " + fois(v.lance)].filter(Boolean);
    this.nom.textContent = CARACTERES[c.cle].nom;
    this.dit.textContent = CARACTERES[c.cle].dit;
    this.lien.textContent = `${nom} ${c.lien}.` + (faits.length ? ` Ici, tu l'as ${enumerer(faits)}.` : "");
    this.oubli.hidden = !faits.length;
    const libre = this.choisissable(a.id), cle = [a.id, c.genre, this.cle, libre].join();
    if (cle !== this.cleMasques) {
      this.cleMasques = cle;
      this.masques.setAttribute("aria-label", "Caractère de " + nom);
      this.masques.replaceChildren(...libre ? [...CLES.map(k => this.masque(a, k)), el("button", { type: "button", class: "co-hasard", onclick: () => this.demander("") }, el("span", { "aria-hidden": "true" }, "?"), "Au hasard")] : [el("p", {}, "Le caractère du PC se choisit sur le PC.")]);
    }
    for (const b of this.masques.querySelectorAll("[data-v]")) b.setAttribute("aria-pressed", String(b.dataset.v === c.cle));
  }
  // Le même appareil, avec le visage de ce caractère : on choisit une tête, pas un mot.
  masque(a, cle) {
    const perso = new Personnage(a.c.genre), pc = a.c.genre === "pc", cote = pc ? 74 : a.c.genre === "ipad" ? 66 : 50, d = CARACTERES[cle];
    const { vers, classe, ...visage } = TETES[cle];
    perso.repos = visage;
    if (vers) perso.regarderVers(...vers);
    perso.chausser(!!classe);
    figer(perso);
    return el("button", { type: "button", "data-v": cle, title: d.dit, onclick: () => this.demander(cle) },
      svg("svg", { viewBox: `${-cote / 2} ${perso.oeilY - cote * .46} ${cote} ${cote}`, "aria-hidden": "true" }, svg("g", { class: "app eveille " + a.g.getAttribute("class").match(/c-\w+/)[0] }, perso.manege)), d.nom);
  }
  demander(cle) { if (cle !== this.acteur.c.cle) this.surCaractere(this.qui, cle); else NUMEROS[cle](this.gens.get(this.qui).perso); }

  teindre() { const de = getComputedStyle(this.scene.hote); for (const n of CIEL) this.plateau.style.setProperty("--c-" + n, this.scene.hote.style.getPropertyValue("--c-" + n) || de.getPropertyValue("--c-" + n)); }

  // ---------------------------------------------------------- le temps qui passe

  tourner(t) {
    if (!this.ouvert) return;
    const dt = min(.05, (t - this.t) / 1000);
    this.t = t;
    for (const q of this.gens.values()) {
      const p = q.perso, vu = q.id === this.qui || this.gens.size === 1 ? 1 : .8, c = this.scene.acteurs.get(q.id)?.c;
      if (Math.abs(vu - q.vu) > .002) { q.vu += (vu - q.vu) * min(1, dt * 9); this.situer(q); }
      if (t > q.clin) { q.clin = t + hasard(1600, 5200); p.cligner(q.cle === "zen" || q.cle === "reveur" ? 380 : 170); }
      if (this.pointe && c && c.flair > .25) { const dx = this.pointe[0] - q.x, dy = this.pointe[1] - (q.y - 70); p.regarderVers(sign(dx) * min(9, Math.abs(dx) / 14), max(-8, min(6, dy / 12))); q.regard = t + 900; }
      else if (t > q.regard) { q.regard = t + hasard(1200, 4600); Math.random() < .4 ? p.regarderVers(0, 0) : p.regarderVers(hasard(-7, 7), hasard(-6, 3)); }
      for (let i = 0; i < 3; i++) p.pas(dt / 3);
      p.peindre(t);
    }
    this.image = requestAnimationFrame(x => this.tourner(x));
  }
}

// Le poser directement dans son humeur, sans attendre que les ressorts y arrivent.
function figer(p) { p.viser(); Object.values(p.r).forEach(r => r.poser()); p.m?.forEach(m => m.poser()); p.peindre(performance.now()); }
