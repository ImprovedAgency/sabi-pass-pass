// Le grand écran : le code à scanner, et ce qui sort de la boîte au fur et à mesure.

import { el, pluriel } from "./commun.js";
import { Coffre, confettis } from "./coffre.js";
import { compte } from "./boitier.js";
import { JeuMur } from "./jeu-mur.js";

const PLACES = [[.13, .2], [.5, .14], [.86, .22], [.3, .5], [.7, .46], [.1, .74], [.92, .68], [.32, .16], [.68, .17], [.12, .47], [.88, .45], [.5, .42]]; // dans la zone de droite
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const pause = ms => new Promise(r => setTimeout(r, ms));
const graine = id => parseInt(id.slice(0, 6), 16) / 0xffffff; // toujours la même place et le même penché pour une photo

export class Mur {
  // poserQr(element, quoi) : dessine un code ; ranger() : revient à la conversation ; jouer(quoi) : commande la partie
  constructor(hote, { poserQr, ranger, jouer }) {
    Object.assign(this, { hote, poserQr, vues: null, file: [], occupe: false, n: 0, places: new Map() });
    this.titre = el("h1");
    this.compte = el("p", { class: "mur-compte", role: "status" });
    this.qr = el("div", { class: "qr", role: "img", "aria-label": "Code à scanner pour déposer des fichiers" });
    this.wifi = el("div", { class: "qr", role: "img", "aria-label": "Code à scanner pour rejoindre le Wi-Fi" });
    this.etapeWifi = el("figure", { hidden: true }, this.wifi, el("figcaption", {}, "D'abord, rejoins le Wi-Fi"));
    this.legende = el("figcaption", {}, "Scanne, et mets tes fichiers dans la boîte");
    this.bWifi = el("button", { type: "button", class: "mur-lien", onclick: () => this.montrerWifi() }, "Montrer aussi le code du Wi-Fi");
    this.toile = el("div", { class: "mur-toile" });
    this.socle = el("div", { class: "mur-coffre" });
    const plein = el("button", { type: "button", onclick: () => document.fullscreenElement ? document.exitFullscreen() : hote.requestFullscreen().catch(() => {}) }, "Plein écran");
    document.addEventListener("fullscreenchange", () => plein.textContent = document.fullscreenElement ? "Quitter le plein écran" : "Plein écran");
    hote.append(this.toile, this.socle, el("div", { class: "mur-gauche" }, this.titre, this.compte, el("div", { class: "mur-codes" }, this.etapeWifi, el("figure", {}, this.qr, this.legende)), this.bWifi),
      this.barre = el("nav", {}, plein, el("button", { type: "button", id: "mur-ranger", onclick: ranger }, "Revenir à la conversation")));
    hote.addEventListener("keydown", e => { if (e.key === "Escape" && !document.fullscreenElement) ranger(); });
    this.jeu = new JeuMur(hote, { agir: jouer, change: oui => { this.nommerCode(); if (!oui) this.derouler(); } });
    this.barre.prepend(...Object.values(this.jeu.b));
    let repos;
    hote.addEventListener("pointermove", e => { hote.classList.remove("repos"); this.coffre?.regarder([e.clientX, e.clientY]); clearTimeout(repos); repos = setTimeout(() => { hote.classList.add("repos"); this.coffre?.regarder(null); }, 3500); });
    this.socle.addEventListener("click", () => this.coffre.sursauter());
  }
  get ouvert() { return !this.hote.hidden; }

  montrer(b) {
    this.coffre ??= new Coffre(this.socle);
    this.hote.hidden = false;
    this.hote.tabIndex = -1;
    this.hote.focus({ preventScroll: true });
    this.poserQr(this.qr, "boite");
    this.maj(b);
    this.jeu.suivre();
  }
  cacher() {
    this.hote.hidden = true;
    this.jeu.cesser();
    this.etapeWifi.hidden = true;
    this.bWifi.hidden = false;
    this.wifi.replaceChildren(); // le code du Wi-Fi ne reste pas dans la page
    this.nommerCode();
    if (document.fullscreenElement) document.exitFullscreen();
  }
  async montrerWifi() {
    if (await this.poserQr(this.wifi, "maison") === false) return;
    this.etapeWifi.hidden = false;
    this.bWifi.hidden = true;
    this.nommerCode();
  }
  nommerCode() { this.legende.textContent = this.jeu.actif ? "Rejoins la partie" : this.etapeWifi.hidden ? "Scanne, et mets tes fichiers dans la boîte" : "Ensuite, mets tes fichiers dans la boîte"; }

  maj(b) {
    if (!b || !b.ouverte && this.ouvert) return this.cacher();
    this.titre.textContent = b.titre;
    this.compte.textContent = b.photos ? compte(b) : b.la ? `${pluriel(b.la, "personne est là", "personnes sont là")}, à qui le premier dépôt ?` : "La boîte a faim. À qui le premier dépôt ?";
    const ids = b.dernieres.map(p => p.id);
    if (!this.vues) { // à l'ouverture, les dernières sont déjà accrochées
      this.vues = new Set(ids);
      b.dernieres.slice(-PLACES.length).forEach(p => this.accrocher(this.polaroid(p)));
      return;
    }
    for (const p of b.dernieres) if (!this.vues.has(p.id)) { // un selfie du jeu a déjà eu son moment : il va droit sur le mur
      this.vues.add(p.id);
      if (p.gage) this.accrocher(this.polaroid(p)); else this.file.push(p);
    }
    for (const [id, f] of this.places) if (!ids.includes(id) && b.photos <= ids.length) { f.remove(); this.places.delete(id); } // reprise par son auteur
    if (this.ouvert) this.derouler();
  }
  polaroid(p) {
    const f = el("figure", { class: "polaroid" + (p.sorte === "video" ? " film" : "") + (p.gage ? " roussi" : ""), "data-id": p.id }, el("img", { src: `/api/boite/v/${p.id}`, alt: "", onerror: e => e.target.remove() }), el("figcaption", {}, p.de));
    this.places.set(p.id, f);
    return f;
  }
  accrocher(f) {
    const g = graine(f.dataset.id), [x, y] = PLACES[this.n++ % PLACES.length];
    f.style.cssText = `--x:${x + (g - .5) * .05};--y:${y + (g * 7 % 1 - .5) * .05};--r:${(g * 13 % 1 - .5) * 17}deg;--e:1`;
    this.toile.append(f);
    const posees = [...this.toile.children].filter(c => !c.classList.contains("vedette"));
    for (const vieille of posees.slice(0, -PLACES.length)) { this.places.delete(vieille.dataset.id); vieille.remove(); }
  }
  // Une photo sort de la boîte, se montre en grand, puis va se ranger sur le mur.
  async derouler() {
    if (this.occupe || this.jeu.actif) return;
    this.occupe = true;
    while (this.file.length && this.ouvert && !this.jeu.actif) {
      if (this.file.length > 12) this.file.splice(0, this.file.length - 12); // une avalanche : on ne montre que les dernières
      const p = this.file.shift(), presse = this.file.length > 3, f = this.polaroid(p);
      await f.querySelector("img").decode?.().catch(() => {});
      f.classList.add("vedette");
      this.toile.append(f);
      if (!calme.matches) {
        this.coffre.dessin.classList.add("ouvert");
        this.coffre.sursauter();
        const depart = this.socle.getBoundingClientRect(), zone = this.toile.getBoundingClientRect(), dy = depart.top + depart.height * .66 - (zone.top + zone.height * .42);
        await f.animate([{ transform: `translate(-50%, -50%) translateY(${dy}px) scale(.12) rotate(-30deg)`, opacity: 0 }, { opacity: 1, offset: .2 }, { transform: "translate(-50%, -50%) scale(1) rotate(-3deg)", opacity: 1 }], { duration: presse ? 480 : 860, easing: "cubic-bezier(.2, 1.2, .4, 1)", fill: "backwards" }).finished.catch(() => {});
        if (this.vues.size % 10 === 0) confettis(this.toile, 60);
        await pause(presse ? 700 : 2400);
      }
      f.classList.remove("vedette");
      this.accrocher(f);
      await pause(presse ? 200 : 700);
    }
    this.coffre.dessin.classList.remove("ouvert");
    this.occupe = false;
  }
}
