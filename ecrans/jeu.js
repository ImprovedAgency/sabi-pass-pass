// La balle brûlante sur un téléphone : entrer, recevoir la balle, la garder, la lancer, exploser, se faire prendre en photo.

import { el, icone, pluriel } from "./commun.js";
import { Arene } from "./arene.js";
import { allumerSons, sonsAllumes } from "./sons.js";

const secondes = ms => Math.ceil(ms / 1000);
export const rangDe = n => n === 1 ? "1re place" : n + "e place";

export class Jeu {
  // adr : adresse d'une page du PC ; demander(chemin, donnees) ; nom() et nommer(nom) : le prénom ; deposer(fichiers, gage) ; quitter() : l'écran se ferme
  constructor({ adr, demander, nom, nommer, deposer, quitter }) {
    Object.assign(this, { adr, demander, nommer, deposer, quitter, sansNom: !nom(), e: null, gouttes: 0 });
    this.titre = el("h2");
    this.sous = el("p", { role: "status" });
    this.manche = el("p", { class: "j-manche" });
    this.bas = el("div", { class: "j-bas" });
    this.terrain = el("div");
    this.bSon = el("button", { type: "button", class: "j-rond", "aria-label": "Sons du jeu", "aria-pressed": String(sonsAllumes()), onclick: () => { allumerSons(!sonsAllumes()); this.bSon.setAttribute("aria-pressed", String(sonsAllumes())); } }, icone("son"));
    this.champ = el("input", { type: "file", accept: "image/*", capture: "user", hidden: true, onchange: () => this.envoyerSelfie() });
    this.hote = el("section", { id: "jeu", role: "dialog", "aria-modal": "true", "aria-label": "La balle brûlante", tabindex: "-1" },
      el("header", {}, el("button", { type: "button", class: "j-rond", id: "j-quitter", "aria-label": "Quitter le jeu", onclick: () => quitter() }, icone("fermer")), this.manche, this.bSon),
      el("div", { class: "j-dire" }, this.titre, this.sous), this.terrain, this.bas, this.champ);
    document.body.append(this.hote);
    document.body.classList.add("joue");
    this.arene = new Arene(this.terrain, { surLancer: id => this.lancer(id), surToucher: () => this.conseiller() });
    this.arene.lancerBoucle();
    this.terrain.addEventListener("pointerdown", ev => this.arroser(ev));
    this.revenue = () => { if (!document.hidden) this.suivre(); };
    document.addEventListener("visibilitychange", this.revenue);
    this.horloge = setInterval(() => this.battre(), 90);
    navigator.wakeLock?.request("screen").then(v => this.veille = v, () => {});
    this.dire("La balle brûlante", "");
    this.hote.focus({ preventScroll: true });
    this.entrer();
  }

  async entrer() {
    try { await this.demander("jeu", { quoi: "entrer", genre: /Android/i.test(navigator.userAgent) ? "android" : "iphone" }); this.suivre(); }
    catch (e) { if (e.refus) this.dire("Pas tout de suite", e.message); else if (!this.ferme) setTimeout(() => this.entrer(), 1500); }
  }
  suivre() {
    this.source?.close();
    clearTimeout(this.reprise);
    if (this.ferme) return;
    const s = this.source = new EventSource(this.adr("jeu"));
    s.onmessage = m => { this.coupe = false; this.maj(JSON.parse(m.data)); };
    s.onerror = () => { s.close(); this.coupe = true; this.reprise = setTimeout(() => this.suivre(), 1200); };
  }
  fermer() {
    if (this.ferme) return;
    this.ferme = true;
    this.source?.close();
    clearInterval(this.horloge);
    clearTimeout(this.reprise);
    document.removeEventListener("visibilitychange", this.revenue);
    this.arene.arreterBoucle();
    this.arene.oeil.disconnect();
    this.veille?.release().catch(() => {});
    this.demander("jeu", { quoi: "sortir" }).catch(() => {});
    document.body.classList.remove("joue");
    this.hote.remove();
  }
  agir(quoi, plus = {}) {
    return this.demander("jeu", { quoi, ...plus }).then(() => true, e => { if (e.refus) this.avis = [e.message, performance.now() + 2600]; return false; });
  }

  // ------------------------------------------------------------ ce qui se dit

  dire(titre, sous, gros = false) {
    sous = sous.replace(/-l/g, "\u2060-\u2060l"); // « lance-la » ne se coupe pas en bout de ligne
    if (this.titre.textContent !== titre) this.titre.textContent = titre;
    this.titre.classList.toggle("gros", gros);
    if (this.avis && performance.now() < this.avis[1]) sous = this.avis[0];
    if (this.sous.textContent !== sous) this.sous.textContent = sous;
  }
  boutons(cle, ...elements) {
    if (this.cleBas === cle) return;
    this.cleBas = cle;
    this.bas.replaceChildren(...elements.filter(Boolean));
  }
  bouton(nom, fort, faire) { return el("button", { type: "button", class: "bouton" + (fort ? " fort" : ""), onclick: faire }, nom); }
  joueur(id) { return this.e.joueurs.find(j => j.id === id); }
  nomDe(id) { return this.joueur(id)?.nom || "Quelqu'un"; }

  maj(e) {
    const avant = this.e;
    if (e.moi === null && !this.ferme) { // le PC nous a oubliés, par exemple après un long écran éteint
      if (!this.retour) { this.retour = true; setTimeout(() => { this.retour = false; if (!this.ferme) this.entrer(); }, 700); }
      return;
    }
    this.e = e;
    this.recu = performance.now();
    this.arene.maj(e);
    this.manche.textContent = e.manche && e.phase !== "podium" ? `Manche ${e.manche} sur ${e.manches}` : "";
    const aMoi = e.phase === "vive" && e.porteur === e.moi;
    if (aMoi && (avant?.phase !== "vive" || avant.porteur !== e.moi)) { this.arrivee = performance.now() + Math.max(0, -e.tenu); navigator.vibrate?.(45); this.titre.classList.remove("saute"); void this.titre.offsetWidth; this.titre.classList.add("saute"); }
    if (e.phase === "boum" && avant?.phase === "vive") navigator.vibrate?.(e.perdant === e.moi ? [70, 50, 260] : 60);
    this.hote.classList.toggle("a-moi", aMoi);
    this.hote.classList.toggle("arrosable", e.phase === "boum" && e.perdant !== e.moi);
    this.battre();
  }

  battre() {
    const { e } = this;
    if (!e || this.ferme) return;
    const passe = performance.now() - this.recu, reste = Math.max(0, (e.reste || 0) - passe);
    if (this.coupe && passe > 2500) return this.dire("Un instant", "Je ne trouve plus le PC. Vérifie que tu es toujours sur le même Wi-Fi.");
    this[{ salon: "auSalon", pret: "auDepart", vive: "enJeu", boum: "auBoum", podium: "auPodium" }[e.phase]](e, passe, reste);
  }

  auSalon(e) {
    const la = e.joueurs.filter(j => j.la).length;
    this.dire("La balle brûlante", la < 2 ? "Il faut être au moins deux. Fais scanner le code de la boîte à quelqu'un." : "Garde la balle pour marquer des points. Lance-la avant qu'elle explose.");
    this.boutons("salon" + (la > 1), this.sansNom && (this.bNom ??= this.champNom()), la > 1 && this.bouton("C'est parti", true, () => this.agir("partir")),
      el("small", {}, la > 1 ? "Si elle explose chez toi, tu as un gage : un selfie pour la boîte. Tu peux dire non." : "La partie commence dès que vous êtes prêts."));
  }
  champNom() {
    const n = el("input", { type: "text", id: "j-nom", maxlength: 24, autocomplete: "given-name", autocapitalize: "words", enterkeyhint: "done", placeholder: "Pour te reconnaître" });
    n.onchange = () => this.nommer(n.value.trim());
    n.onkeydown = ev => { if (ev.key === "Enter") n.blur(); };
    return el("label", {}, el("span", {}, "Ton prénom"), n);
  }
  auDepart(e, passe, reste) {
    this.boutons("");
    const moi = e.porteur === e.moi;
    this.dire(String(Math.max(1, secondes(reste))), e.manche === 1 ? `${moi ? "Tu commences" : this.nomDe(e.porteur) + " commence"}. Plus on garde la balle, plus on marque.` : moi ? "Tu repars avec la balle." : `${this.nomDe(e.porteur)} repart avec la balle.`, true);
  }
  enJeu(e, passe) {
    this.boutons("");
    const moi = this.joueur(e.moi), c = this.arene.chaleur();
    const total = n => `Tu as ${pluriel(n, "point", "points")}.`;
    if (this.arene.anticipe) return this.dire("Bien lancé", total(this.envol));
    if (e.porteur !== e.moi) return this.dire("Chez " + this.nomDe(e.porteur), (c > .55 ? "Elle est brûlante. " : "") + total(moi.points));
    const gain = this.compteur(e, passe, moi), frais = performance.now() < this.arrivee + 520;
    this.dire(frais ? "À toi !" : "+" + gain, c > .6 ? "Elle est brûlante !" : "Glisse la balle vers quelqu'un, ou touche son visage.", !frais);
  }
  compteur(e, passe, moi) { return moi.gain - Math.floor(Math.max(0, e.tenu) / 100) + Math.floor(Math.max(0, e.tenu + passe) / 100); }

  auBoum(e, passe, reste) {
    const abreger = e.gage === "attend" && reste < e.suite;
    if (e.perdant === e.moi) {
      const perdu = e.perdu ? `Chez toi ! ${e.perdu > 1 ? `Tes ${e.perdu} points de la manche partent` : "Ton point de la manche part"} en fumée.` : "Elle a explosé chez toi.";
      if (e.gage === "attend") {
        this.dire("Boum !", this.souci || perdu);
        this.boutons("gage", this.bouton("Faire mon selfie", true, () => this.champ.click()), this.bouton("Sans moi, merci", false, () => this.agir("passer")), el("small", {}, "Il ira dans la boîte et sur le grand écran. Tu pourras le retirer après."));
      } else {
        this.souci = "";
        this.boutons("");
        this.dire(...{ envoie: ["Joli", "Ton selfie part dans la boîte."], fait: ["Merci !", "Ton selfie est dans la boîte. On repart dans un instant."], passe: ["Pas de photo", "On repart dans un instant."] }[e.gage]);
      }
      return;
    }
    const nom = this.nomDe(e.perdant), eteint = this.arene.coups >= this.arene.seuil;
    this.dire("Boum !", e.gage === "fait" ? "Le selfie est dans la boîte. On repart dans un instant." : e.gage === "passe" ? "On repart dans un instant." : eteint ? `Le feu est éteint. ${e.gage === "envoie" ? "Le selfie arrive." : "On attend le selfie."}` : `Elle a explosé chez ${nom}. Vite, touche l'écran pour jeter de l'eau !`);
    this.boutons(abreger ? "abreger" : "", abreger && this.bouton("Continuer sans attendre", false, () => this.agir("suite")));
  }
  arroser(ev) {
    if (this.e?.phase !== "boum" || this.e.perdant === this.e.moi) return;
    const r = this.terrain.getBoundingClientRect();
    this.arene.arroser(ev.clientX - r.left, ev.clientY - r.top);
    this.gouttes++;
    this.seau ??= setTimeout(() => { this.seau = null; this.agir("arroser", { coups: this.gouttes }); this.gouttes = 0; }, 260);
  }
  async envoyerSelfie() {
    const f = this.champ.files[0];
    this.champ.value = "";
    if (!f) return;
    this.souci = "";
    const [envoi] = await this.deposer([f], true);
    if (envoi?.refus) this.souci = envoi.refus;
  }

  auPodium(e) {
    const premier = e.podium[0], moi = this.joueur(e.moi), rang = e.podium.indexOf(e.moi) + 1, points = this.joueur(premier)?.points ?? 0;
    this.dire(premier === e.moi ? "Tu gagnes !" : `${this.nomDe(premier)} gagne`, premier === e.moi ? `Avec ${pluriel(points, "point", "points")}. Bravo.` : `Avec ${pluriel(points, "point", "points")}.${rang ? ` Tu as la ${rangDe(rang)}, avec ${moi.points}.` : ""}`);
    this.boutons("podium", this.bouton("Rejouer", true, () => this.agir("partir")), this.bouton("Revenir à la boîte", false, () => this.quitter()));
  }

  // ------------------------------------------------------------ lancer

  async lancer(id) {
    const { e } = this;
    if (e?.phase !== "vive" || e.porteur !== e.moi || this.arene.anticipe) return;
    const moi = this.joueur(e.moi);
    this.envol = moi.points - moi.gain + this.compteur(e, performance.now() - this.recu, moi);
    this.arene.partir(id);
    navigator.vibrate?.(20);
    if (!await this.agir("lancer", { vers: id, n: e.n }) && this.e.phase === "vive" && this.e.porteur === this.e.moi) this.arene.revenir();
  }
  conseiller() { this.avis = ["Glisse-la vers quelqu'un, ou touche un visage.", performance.now() + 1800]; }
}
