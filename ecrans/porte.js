// La porte : avant d'ouvrir la conversation, le PC doit avoir dit oui à ce téléphone, une fois pour toutes.

import { $, el, svg } from "./commun.js";
import { Personnage, calme, hasard } from "./personnage.js";
import { Perdu } from "./perdu.js";

const pause = ms => new Promise(r => setTimeout(r, ms));

class Palier {
  constructor(genre) {
    this.perso = new Personnage(genre, { membres: true });
    this.bulle = svg("g", { transform: "translate(0 -152)" }, svg("path", { class: "bulle", d: "M-34 -40H34Q46 -40 46 -28V20Q46 32 34 32H9L0 43L-9 32H-34Q-46 32 -46 20V-28Q-46 -40 -34 -40Z" }));
    this.signe = svg("text", { "font-size": 44, "text-anchor": "middle", y: 12 });
    this.bulle.append(this.signe);
    this.titre = el("h1");
    this.texte = el("p");
    this.bouton = el("button", { type: "button", class: "bouton fort" }, "Demander à entrer");
    const dessin = svg("svg", { class: "qui", viewBox: "-110 -210 220 230", "aria-hidden": "true" }, svg("g", { class: "app eveille c-corail" }, this.perso.ombre, this.perso.manege), this.bulle);
    $("porte").replaceChildren(dessin, el("div", {}, this.titre, this.texte, this.bouton));
    this.t = performance.now();
    this.toc = this.t + 600;
    this.clin = this.t + 1500;
    if (calme.matches) this.perso.peindre(0); else this.image(this.t);
  }
  image(t) {
    if (this.fini) return;
    const p = this.perso, dt = Math.min(.05, (t - this.t) / 1000);
    this.t = t;
    if (t > this.toc && this.attend) { // toc, toc : il frappe et il écoute
      this.toc = t + 2600;
      p.prendre("curieux", 1300);
      p.frapper?.();
      [0, 190].forEach(d => setTimeout(() => { p.secouer(80); p.tasser(.6); }, d));
    }
    if (t > this.clin) { this.clin = t + hasard(1700, 4200); p.cligner(); p.regarderVers(hasard(-5, 5), hasard(-3, 3)); }
    for (let i = 0; i < 4; i++) p.pas(dt / 4);
    p.peindre(t);
    requestAnimationFrame(x => this.image(x));
  }
  montrer({ titre, texte, signe, bouton, humeur }) {
    this.attend = !!signe;
    if (this.titre.textContent !== titre) { this.titre.textContent = titre; this.perso.poserBase(humeur); }
    this.texte.replaceChildren(...texte);
    this.bulle.style.display = signe ? "" : "none";
    this.signe.textContent = signe || "";
    this.bouton.hidden = !bouton;
    this.bouton.textContent = bouton || "";
  }
  async ouvrir() {
    this.attend = false;
    this.titre.textContent = "Entre !";
    this.texte.textContent = "";
    this.perso.prendre("rire", 1500);
    this.perso.sauter(330);
    this.perso.lever?.();
    await pause(850);
    $("porte").classList.add("ouverte");
    await pause(500);
    this.fini = true;
    $("porte").hidden = true;
    $("porte").replaceChildren();
  }
}

const DIRE = {
  attente: r => ({ titre: "Tu es devant la porte", signe: r.signe[0], humeur: "curieux", texte: ["Sur le PC, touche «\u00a0Laisser entrer\u00a0». Le même signe s'y affiche : ", el("b", {}, r.signe[1]), "."] }),
  dehors: r => ({ titre: r.refuse ? "Le PC a dit non" : "Ce téléphone a été retiré", humeur: "triste", bouton: !r.patience && "Demander à entrer",
    texte: [r.patience ? `Attends encore ${r.patience} s avant de redemander.` : r.refuse ? "Demande à la personne qui est devant, puis réessaie." : "Pour revenir, il faut l'accord de la personne devant le PC."] }),
  complet: () => ({ titre: "Du monde à la porte", humeur: "ennui", texte: ["Plusieurs téléphones attendent déjà. Je réessaie tout seul."] }),
  code: r => ({ titre: "Ce code ne marche plus", humeur: "triste", texte: ["Sur le PC, ouvre le menu, puis Téléphones, et scanne le nouveau code."], bouton: "Scanner le nouveau code" }),
};

const visible = () => document.hidden ? new Promise(ok => document.addEventListener("visibilitychange", ok, { once: true })) : null;

// Rend l'identité sous laquelle le PC connaît ce téléphone, quand il a dit oui.
// copie : la page vient du gardien, donc le PC manque déjà. scanner() ouvre le lecteur de code. ailleurs() cherche
// le PC à une autre adresse, et rend la page où aller.
export async function entrer(moi, genre, { copie, scanner, ailleurs }) {
  let palier = null, perdu = null, insiste = false, rates = 0, reveil = null, quand = 0, parti = false;
  const chercher = async p => {
    while (p === perdu && !p.fini) {
      await visible();
      const page = await ailleurs();
      if (page && p === perdu && !p.fini) { parti = true; await p.trouve(); location.replace(page); return; }
      await pause(6000);
    }
  };
  const perdre = () => {
    if (perdu) return;
    if (palier) { palier.fini = true; palier = null; }
    perdu = new Perdu(genre, scanner, moi);
    perdu.essai();
    chercher(perdu);
  };
  const patience = setTimeout(perdre, copie ? 900 : 5000); // rien à l'écran pendant qu'on attend : mieux vaut le dire
  for (;;) {
    if (perdu) await visible(); // inutile de chercher dans une poche
    const demande = insiste;
    let r = null;
    insiste = false; // un toucher pendant la question ci-dessous comptera pour la suivante
    if (performance.now() - quand > 2000) { quand = performance.now(); perdu?.essai(); }
    try {
      const x = await fetch(`entree?q=${moi}&g=${genre}`, { method: demande ? "POST" : "GET", signal: AbortSignal.timeout(6000) });
      r = x.status === 404 ? { etat: "code" } : x.ok ? await x.json() : null;
    } catch { /* il ne répond pas */ }
    if (parti) await new Promise(() => {}); // on s'en va déjà vers l'autre adresse
    if (r?.patience || demande && !r) insiste = true; // il a redemandé trop tôt : la demande part dès que le délai est passé
    if (r) {
      rates = 0;
      clearTimeout(patience);
      if (perdu) await perdu.trouve();
    } else if (++rates > 2) perdre();
    if (r?.etat === "la") {
      if (palier) await palier.ouvrir();
      if (perdu) { $("porte").classList.add("ouverte"); await pause(500); $("porte").hidden = true; perdu.retirer(); }
      return r.toi;
    }
    if (r) {
      if (perdu) { perdu.retirer(); perdu = null; }
      if (!palier) { $("porte").hidden = false; palier = new Palier(genre); }
      palier.bouton.onclick = r.etat === "code" ? scanner : () => { insiste = true; reveil?.(); };
      palier.montrer(DIRE[r.etat](r));
    }
    await Promise.race([pause(1200), new Promise(ok => reveil = ok)]);
  }
}
