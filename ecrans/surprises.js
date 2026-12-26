// Les surprises cachées dans l'appli : les mots qui font réagir la troupe, et le carnet de celles qu'on a trouvées.

import { el } from "./commun.js";
import { son } from "./sons.js";

// pc : cette surprise n'existe que dans la fenêtre du PC
const SURPRISES = [
  { id: "tournis", nom: "Tournis", indice: "Insiste un peu trop sur quelqu'un." },
  { id: "ronron", nom: "Ronron", indice: "La tendresse prend du temps." },
  { id: "envol", nom: "Haut les pieds", indice: "On peut les soulever." },
  { id: "vol", nom: "Vol plané", indice: "Attrape quelqu'un, et lance-le." },
  { id: "lancer", nom: "Bras en or", indice: "La balle aussi s'attrape. Prends de l'élan." },
  { id: "reveil", nom: "Réveil en sursaut", indice: "Laisse-les s'endormir, puis bouge." },
  { id: "etoile", nom: "Un vœu", indice: "La nuit, lève les yeux, et sois rapide." },
  { id: "accroche", nom: "Accroché", indice: "Arrête ta souris en l'air au-dessus d'eux, et ne bouge plus.", pc: true },
  { id: "chatouilles", nom: "Fou rire", indice: "Frotte vite, juste sur le ventre.", pc: true },
  { id: "lunettes", nom: "La classe", indice: "Dix passes sans tomber." },
  { id: "jongle", nom: "Jongleur solo", indice: "Sans iPhone en face, la balle s'ennuie.", pc: true },
  { id: "disco", nom: "Disco", indice: "Écris un mot qui fait danser." },
  { id: "coeur", nom: "Mot doux", indice: "Écris ce que tu ressens." },
  { id: "dodo", nom: "Extinction des feux", indice: "Souhaite-leur une bonne nuit." },
  { id: "fusee", nom: "Décollage", indice: "Écris le nom d'un engin qui monte très haut." },
  { id: "pizza", nom: "Petit creux", indice: "Eux aussi ont faim." },
  { id: "bravo", nom: "Confettis", indice: "Félicite quelqu'un." },
  { id: "fetes", nom: "Jour de fête", indice: "Souhaite Noël ou la nouvelle année." },
  { id: "konami", nom: "Vieille école", indice: "Haut, haut, bas, bas, et la suite.", pc: true },
];

// Le texte est comparé sans majuscules ni accents.
const MOTS = [
  [/\b(disco|danse|danser|dansez)\b|🕺|💃|🪩/u, "disco", s => s.disco()],
  [/\b(je t'aime|je vous aime|bisous?|love)\b|❤|😍|😘|🥰|💛|💙/u, "coeur", (s, de, vers) => vers.forEach((q, i) => setTimeout(() => s.lancer(de, q, "coeur", 1), i * 200))],
  [/\bbonne nuit\b|\bdodo\b|😴|🌙/u, "dodo", s => s.coucher()],
  [/\b(fusee|decollage)\b|🚀/u, "fusee", (s, de) => s.decoller(de)],
  [/\bburger\b|🍔/u, "pizza", (s, de, vers) => vers.forEach(q => s.lancer(de, q, "🍔", 1.1))],
  [/\bpizza\b|\bj'ai (tres |trop )?faim\b|🍕/u, "pizza", (s, de, vers) => vers.forEach(q => s.lancer(de, q, "🍕", 1.1))],
  [/\b(bravo|felicitations|champion|championne)\b|🎉|👏/u, "bravo", (s, de, vers) => { s.confettis(); vers.forEach(q => s.feter(q)); }],
  [/\bjoyeux noel\b|🎄|🎅/u, "fetes", (s, de, vers) => { s.neiger("mot", true); setTimeout(() => s.neiger("mot", false), 20000); s.saluer(de, vers); }],
  [/\bbonne annee\b|🎆|🥂/u, "fetes", s => s.feux(8)],
  [/^(coucou|salut|hello|bonjour|bonsoir|hey)\b|👋/u, null, (s, de, vers) => s.saluer(de, vers)],
];

const lire = () => { try { return JSON.parse(localStorage.getItem("surprises") || "[]"); } catch { return []; } };

export class Surprises {
  constructor(surPc) {
    this.liste = SURPRISES.filter(s => surPc || !s.pc);
    this.trouvees = new Set(lire());
  }
  get compte() { return this.liste.filter(s => this.trouvees.has(s.id)).length; }

  trouver(id) {
    const s = this.liste.find(x => x.id === id);
    if (!s || this.trouvees.has(id)) return;
    this.trouvees.add(id);
    try { localStorage.setItem("surprises", JSON.stringify([...this.trouvees])); } catch { /* mémoire refusée */ }
    const fini = this.compte === this.liste.length;
    this.scene.annoncer(s.nom, fini ? "toutes trouvées !" : `${this.compte} sur ${this.liste.length}`);
    son("trouve");
    if (fini) { this.scene.confettis(120); this.scene.feux(8); }
  }

  // Un mot vient de passer : il se peut qu'il cache quelque chose. Vrai si la troupe s'en occupe.
  lireMot(texte, de, vers) {
    const t = texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("\u2019", "'");
    const trouve = t.length < 200 && MOTS.find(([motif]) => motif.test(t));
    if (!trouve) return false;
    trouve[2](this.scene, de, vers);
    if (trouve[1]) this.trouver(trouve[1]);
    return true;
  }

  dessiner(ou) {
    ou.replaceChildren(...this.liste.map(s => {
      const la = this.trouvees.has(s.id);
      return el("li", { class: la ? "la" : "" }, el("strong", {}, la ? s.nom : "?"), el("span", {}, la ? "trouvée" : s.indice));
    }));
  }
}
