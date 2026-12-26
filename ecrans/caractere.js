// Qui est qui. Chaque appareil a un caractère, le même sur tous les écrans : son allure, ses goûts, ses réflexes et ses réactions en sortent.
// Par-dessus, il y a ce qu'il vit : sa forme du moment, sa confiance en toi, ses amitiés. Ça, il s'en souvient d'une visite à l'autre.

const { min, max, sin, cos, PI, floor, abs } = Math;
const serrer = (x, a = 0, b = 1) => min(b, max(a, x));

// nerf : vivacité. audace : il ose, ou il se cache. coeur : tendresse. flair : curiosité. adresse. patience. malice.
// matin : sa meilleure heure. postures : comment il se tient quand rien ne se passe.
export const CARACTERES = {
  pile: { nom: "Pile électrique", dit: "Ne tient pas en place. Fonce sur la balle, saute pour un rien et adore qu'on le lance.",
    nerf: 1, audace: .8, coeur: .6, flair: .6, adresse: .62, patience: .08, malice: .5, matin: 9, postures: ["poings", "repos", "elan"], base: .55 },
  reveur: { nom: "Tête en l'air", dit: "Regarde passer les nuages, réagit avec un temps de retard et rate une balle sur deux.",
    nerf: .3, audace: .4, coeur: .7, flair: .3, adresse: .24, patience: .9, malice: .2, matin: 22, postures: ["ballants", "jointes", "repos"], base: .5 },
  curieux: { nom: "Curieux", dit: "Suit la souris plus longtemps que les autres et s'approche pour voir de près.",
    nerf: .66, audace: .66, coeur: .5, flair: 1, adresse: .6, patience: .5, malice: .35, matin: 11, postures: ["repos", "menton", "jointes"], base: .5 },
  timide: { nom: "Timide", dit: "Recule quand tu arrives trop vite et rougit facilement. Devient câlin quand il te connaît.",
    nerf: .5, audace: .06, coeur: .85, flair: .5, adresse: .5, patience: .7, malice: .12, matin: 19, postures: ["jointes", "ballants", "coude"], base: .16 },
  farceur: { nom: "Farceur", dit: "Fait semblant de tomber, essaie d'attraper ta souris et prépare toujours un coup.",
    nerf: .8, audace: .92, coeur: .5, flair: .7, adresse: .8, patience: .3, malice: 1, matin: 16, postures: ["frottees", "hanche", "repos"], base: .55 },
  grognon: { nom: "Grognon", dit: "Croise les bras, soupire et tourne le dos quand on insiste. Cœur tendre, mais il ne l'avouera pas.",
    nerf: .42, audace: .62, coeur: .45, flair: .3, adresse: .56, patience: .22, malice: .4, matin: 15, postures: ["croises", "hanches", "coude"], base: .3 },
  star: { nom: "Star", dit: "Prend la pose, aime les photos et boude quand tu regardes ailleurs.",
    nerf: .7, audace: 1, coeur: .4, flair: .34, adresse: .76, patience: .5, malice: .42, matin: 20, postures: ["hanche", "elan", "croises"], base: .5 },
  zen: { nom: "Zen", dit: "Respire lentement, ne sursaute presque jamais et rattrape la balle sans se presser.",
    nerf: .16, audace: .6, coeur: .7, flair: .42, adresse: .92, patience: 1, malice: .16, matin: 7, postures: ["jointes", "ballants", "repos"], base: .55 },
};
export const CLES = Object.keys(CARACTERES);

// Un tirage toujours pareil pour un même texte.
export function graine(texte) {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

const lireVie = id => { try { return JSON.parse(localStorage.getItem("vie:" + id)) || {}; } catch { return {}; } };

export class Caractere {
  constructor(id, genre, cle) {
    this.id = id;
    this.genre = genre;
    const n = graine(id), vie = lireVie(id);
    this.ecart = Array.from({ length: 8 }, () => n() * 2 - 1); // deux « piles électriques » ne sont pas jumelles
    this.cle = null;
    this.confiance = vie.confiance;
    Object.assign(this, { amis: vie.amis || {}, vecu: vie.vecu || {}, vu: vie.vu || 0, force: 1, ennui: 0, effort: 0, recents: [] });
    this.changer(cle);
    this.absence = this.vu ? Date.now() - this.vu : 0;
  }
  // cle : celui choisi par le PC. Sans lui, on le tire de l'identifiant : c'est le même partout.
  changer(cle) {
    if (!CARACTERES[cle]) cle = this.id === "pc" ? "grognon" : CLES[floor(graine(this.id + "!")() * CLES.length)];
    if (cle === this.cle) return false;
    this.cle = cle;
    const c = CARACTERES[cle], e = this.ecart, un = (v, i) => serrer(v + e[i] * .07);
    Object.assign(this, { nom: c.nom, dit: c.dit, postures: c.postures, matin: c.matin, base: c.base,
      nerf: un(c.nerf, 0), audace: un(c.audace, 1), coeur: un(c.coeur, 2), flair: un(c.flair, 3), adresse: un(c.adresse, 4), patience: un(c.patience, 5), malice: un(c.malice, 6) });
    this.confiance ??= c.base;
    return true;
  }

  // Son corps : le PC est lourd, un téléphone est vif, une tablette entre les deux.
  get allure() {
    const poids = { pc: 1.32, ipad: 1.14 }[this.genre] || 1, n = this.nerf, e = this.ecart;
    return {
      nerf: (.62 + n * .78) / Math.sqrt(poids), // raideur des ressorts
      vitesse: (.74 + n * .52) / Math.sqrt(poids),
      demarre: (3.2 + n * 6) / poids, // à quelle vitesse il prend son élan
      foulee: 11 * (1 + e[7] * .12) * (this.cle === "star" ? 1.18 : this.cle === "timide" ? .8 : 1) * Math.sqrt(poids),
      balance: { star: 5.2, pile: 3.4, zen: 1.2, grognon: 3.6, reveur: 3, timide: 1.4 }[this.cle] || 2.4,
      leve: { pile: 5, star: 3, zen: 1.2, grognon: 1.7, reveur: 2.2 }[this.cle] || 2.6,
      saut: (.86 + n * .26) / Math.sqrt(poids),
      souffle: (.72 + n * .5) / Math.sqrt(poids), // respirations
    };
  }

  // Son temps de réaction, en millisecondes. Un rêveur met du temps à remarquer les choses.
  delai(quoi = 1) { return quoi * (90 + (1 - this.nerf) * 260 + (this.cle === "reveur" ? 420 : 0)) * (.7 + Math.random() * .7) * (1.5 - this.force * .5); }

  // Sa forme dépend de l'heure : chacun a la sienne.
  forme(h = new Date().getHours() + new Date().getMinutes() / 60) { return .62 + .38 * cos((h - this.matin) / 24 * 2 * PI); }

  // dt en secondes. effort : ce que son corps vient de donner.
  vivre(dt, occupe) {
    const f = this.forme();
    this.force = serrer(this.force + dt * (occupe ? -.004 : .012 + this.nerf * .014) - this.effort * dt * (.06 - this.nerf * .03), .12, .35 + f * .65);
    this.effort = max(0, this.effort - dt * (.16 + this.nerf * .2));
    this.ennui = serrer(this.ennui + (occupe ? -dt * .12 : dt * (.012 + (1 - this.patience) * .03)));
  }
  peiner(n = .2) { this.effort = min(1, this.effort + n * (1.3 - this.nerf * .6)); this.ennui = max(0, this.ennui - n); }

  // Ce que tu lui fais compte. Il l'oublie doucement, et revient vers sa nature.
  ressentir(quoi) {
    const POIDS = { caresse: .07, chatouille: this.cle === "grognon" ? -.012 : .02, lance: this.cle === "pile" || this.cle === "farceur" ? .03 : -.06, tapote: .004, insiste: -.05, passe: .012, salut: .02, peur: this.cle === "timide" ? -.03 : -.008, visite: .015 };
    this.confiance = serrer(this.confiance + (POIDS[quoi] || 0));
    this.vecu[quoi] = (this.vecu[quoi] || 0) + 1;
    this.garder();
  }
  sympathiser(id, n = .04) { this.amis[id] = serrer((this.amis[id] ?? .3) + n); this.garder(); }
  amitie(id) { return this.amis[id] ?? .3; }
  garder() {
    this.vu = Date.now();
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => { try { localStorage.setItem("vie:" + this.id, JSON.stringify({ confiance: +this.confiance.toFixed(3), amis: this.amis, vecu: this.vecu, vu: this.vu })); } catch { /* mémoire refusée */ } }, 900);
  }
  // Repartir de zéro : il ne sait plus rien de toi.
  oublier() { this.vecu = {}; this.confiance = this.base; this.garder(); }
  // Depuis la dernière fois, il est un peu revenu à sa nature.
  retrouver() { const j = serrer(this.absence / 864e5 / 14); this.confiance += (this.base - this.confiance) * j * .5; this.ressentir("visite"); }

  // Comment il va, en mots, pour les réglages.
  get lien() {
    const c = this.confiance;
    return c > .82 ? "t'adore" : c > .62 ? "t'aime bien" : c > .42 ? "s'habitue à toi" : c > .22 ? "se méfie un peu" : "garde ses distances";
  }

  // Choisir parmi des possibles, en évitant ce qu'il vient de faire : [[poids, nom, faire], …]
  choisir(liste) {
    const libres = liste.filter(([p, nom]) => p > 0 && !this.recents.includes(nom)), parmi = libres.length ? libres : liste.filter(([p]) => p > 0);
    if (!parmi.length) return null;
    let n = Math.random() * parmi.reduce((s, [p]) => s + p, 0);
    const pris = parmi.find(([p]) => (n -= p) <= 0) || parmi[0];
    this.recents = [pris[1], ...this.recents].slice(0, 5);
    return pris;
  }
}
