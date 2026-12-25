// La balle brûlante sur le grand écran : tout le monde en rond, la balle qui vole, l'explosion, le podium.

import { el, pluriel } from "./commun.js";
import { Arene } from "./arene.js";

export class JeuMur {
  // mur : l'écran ; agir(quoi) : une commande de la partie ; change() : la partie commence ou s'arrête
  constructor(mur, { agir, change }) {
    Object.assign(this, { mur, agir, change, e: null, invite: false, range: false });
    this.titre = el("h2");
    this.sous = el("p", { role: "status" });
    this.manche = el("p", { class: "mj-manche" });
    this.terrain = el("div");
    this.photos = el("div");
    this.hote = el("div", { class: "mj", hidden: true }, this.terrain, this.manche, el("div", { class: "mj-dire" }, this.titre, this.sous), this.photos);
    mur.append(this.hote);
    const b = (id, nom, faire) => el("button", { type: "button", id, hidden: true, onclick: faire }, nom);
    this.b = {
      inviter: b("mj-inviter", "Jouer à la balle brûlante", () => { this.invite = true; this.range = false; this.montrer(); }),
      partir: b("mj-partir", "C'est parti", () => agir("partir")),
      suite: b("mj-suite", "Manche suivante", () => agir("suite")),
      arreter: b("mj-arreter", "Arrêter le jeu", () => { this.invite = false; this.range = true; if (this.e?.phase !== "salon") agir("arreter"); this.montrer(); }),
    };
  }
  get actif() { return this.mur.classList.contains("partie"); }

  suivre() {
    this.source?.close();
    this.source = new EventSource("/api/boite/jeu");
    this.source.onmessage = m => this.maj(JSON.parse(m.data));
    this.horloge ??= setInterval(() => this.battre(), 90);
  }
  cesser() {
    this.source?.close();
    clearInterval(this.horloge);
    this.horloge = this.source = this.e = null;
    this.invite = this.range = false;
    this.montrer();
  }

  maj(e) {
    const avant = this.e;
    this.e = e;
    this.recu = performance.now();
    if (e.phase !== "salon" || !e.joueurs.length) this.range = false;
    if (e.phase !== "salon") this.invite = false;
    this.montrer();
    if (this.arene && !this.hote.hidden) this.arene.maj(e);
    this.montrerPhotos(avant, e);
    this.battre();
  }
  montrer() {
    const e = this.e, partie = !!e && e.phase !== "salon", salle = !!e && !partie && !this.range && (this.invite || e.joueurs.length > 0), avant = this.actif;
    this.mur.classList.toggle("partie", partie);
    this.mur.classList.toggle("salle", salle);
    this.mur.classList.toggle("haut", partie && (e.phase === "boum" || e.phase === "podium"));
    this.hote.hidden = !partie && !salle;
    if (!this.hote.hidden) {
      this.arene ??= new Arene(this.terrain, { grand: true });
      if (!this.arene.marche) { this.arene.lancerBoucle(); this.arene.maj(e); }
    } else this.arene?.arreterBoucle();
    const la = e?.joueurs.filter(j => j.la).length || 0;
    this.b.inviter.hidden = partie || salle;
    this.b.partir.hidden = !(salle && la > 1 || e?.phase === "podium" && la > 1);
    this.b.partir.textContent = e?.phase === "podium" ? "Rejouer" : "C'est parti";
    this.b.suite.hidden = e?.phase !== "boum";
    this.b.arreter.hidden = !partie && !salle;
    if (avant !== partie) this.change(partie);
  }

  montrerPhotos(avant, e) {
    const cle = e.phase === "boum" ? e.photo || "" : e.phase === "podium" ? e.selfies.map(s => s.photo).join() : "";
    if (cle === this.clePhotos) return;
    this.clePhotos = cle;
    const nom = id => e.joueurs.find(j => j.id === id)?.nom || "", photo = (id, qui, plus = {}) => el("figure", { class: "polaroid roussi" + (e.phase === "podium" ? " souvenir" : ""), ...plus }, el("img", { src: `/api/boite/v/${id}?grande=1`, alt: "" }), el("figcaption", {}, nom(qui)));
    if (e.phase === "boum" && e.photo) this.photos.replaceChildren(photo(e.photo, e.perdant));
    else if (e.phase === "podium") this.photos.replaceChildren(...e.selfies.slice(-6).map((s, i) => photo(s.photo, s.id, { style: `--sx:${i % 2 ? 88 : 12}%;--sy:${24 + (i >> 1) * 25}%;--r:${[-7, 6, 5, -6, -4, 7][i]}deg` })));
    else this.photos.replaceChildren();
  }

  dire(titre, sous, gros = false) {
    sous = sous.replace(/-l/g, "\u2060-\u2060l"); // « lance-la » ne se coupe pas en bout de ligne
    if (this.titre.textContent !== titre) this.titre.textContent = titre;
    if (this.sous.textContent !== sous) this.sous.textContent = sous;
    this.titre.classList.toggle("gros", gros);
  }
  battre() {
    const { e } = this;
    if (!e || this.hote.hidden) return;
    const passe = performance.now() - this.recu, reste = Math.max(0, (e.reste || 0) - passe), qui = id => e.joueurs.find(j => j.id === id), nom = id => qui(id)?.nom || "Quelqu'un", la = e.joueurs.filter(j => j.la).length;
    this.sous.classList.toggle("compte", e.phase === "vive");
    this.manche.textContent = ["pret", "vive", "boum"].includes(e.phase) ? `Manche ${e.manche} sur ${e.manches}` : "";
    if (e.phase === "salon") this.dire("La balle brûlante", la > 1 ? "Garde la balle pour marquer des points. Lance-la avant qu'elle explose." : la ? "Encore une personne, et ça peut commencer. Scanne le code, puis touche « Jouer »." : "Scanne le code avec ton téléphone, puis touche « Jouer ». Il faut être au moins deux.");
    else if (e.phase === "pret") this.dire(String(Math.max(1, Math.ceil(reste / 1000))), `${nom(e.porteur)} ${e.manche === 1 ? "commence" : "repart avec la balle"}`, true);
    else if (e.phase === "vive") {
      const j = qui(e.porteur), gain = j ? j.gain - Math.floor(Math.max(0, e.tenu) / 100) + Math.floor(Math.max(0, e.tenu + passe) / 100) : 0;
      this.dire(nom(e.porteur), "+" + gain);
    } else if (e.phase === "boum") this.dire(e.gage === "fait" ? `Merci ${nom(e.perdant)} !` : "Boum !", { attend: `${nom(e.perdant)} ${e.perdu ? "perd " + pluriel(e.perdu, "point", "points") : "n'avait rien à perdre"}. De l'eau, vite !`, envoie: "Le selfie arrive…", fait: "Et ça repart.", passe: "Pas de photo cette fois. On repart." }[e.gage]);
    else this.dire(`${nom(e.podium[0])} gagne`, `avec ${pluriel(qui(e.podium[0])?.points || 0, "point", "points")}`);
  }
}
