// La boîte à médias vue de son propriétaire : l'ouvrir, la suivre, la fermer. Commun au PC et à l'iPhone.

import { el, enumerer, heure, pluriel, taille } from "./commun.js";

export const quand = s => heure(s).replace(/^0(?=\d)/, "").replace(":", "\u00a0h\u00a0").replace(/\u00a000$/, "");
export const jusqua = b => b.fin - Date.now() / 1000 > 2 * 86400 ? "ouverte jusqu'à ce que tu la fermes" : `ouverte jusqu'à ${quand(b.fin)}${new Date(b.fin * 1000).toDateString() === new Date().toDateString() ? "" : " demain"}`;
const SORTES = [["image", "photo", "photos"], ["video", "vidéo", "vidéos"], ["son", "son", "sons"]];
export const contenu = s => enumerer(SORTES.filter(([k]) => s[k]).map(([k, un, des]) => pluriel(s[k], un, des)));
export const compte = b => !b.photos ? "Encore rien dedans" : contenu(b.sortes) + (b.invites.length > 1 ? ` de ${b.invites.length} personnes` : "");
// Ceux qui sont venus mais n'ont rien mis. Seul le propriétaire le voit : c'est à lui de le leur dire.
export const attendus = b => !b.attendus.length ? "" : `Rien encore de ${enumerer(b.attendus.length > 4 ? [...b.attendus.slice(0, 3), b.attendus.length - 3 + " autres"] : b.attendus)}.`;

// Le formulaire d'ouverture. ouvrir({ titre, duree, album }) rend vrai si la boîte s'est ouverte.
export function formulaire(ouvrir, fermer) {
  let duree = "soir";
  const d = new Date(), titre = el("input", { id: "boite-nom", maxlength: 40, autocomplete: "off", placeholder: `Boîte du ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`, "aria-label": "Nom de la boîte" });
  const album = el("input", { type: "checkbox", id: "boite-album" });
  const choix = [["soir", "Ce soir"], ["jour", "24 heures"], ["libre", "Quand je veux"]].map(([cle, nom]) => el("button", { type: "button", "aria-pressed": String(cle === duree), "data-duree": cle, onclick: () => { duree = cle; choix.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.duree === cle))); expliquer(); } }, nom));
  const detail = el("small"), expliquer = () => detail.textContent = { soir: "Elle se ferme toute seule à 6 h du matin.", jour: "Elle se ferme toute seule demain à la même heure.", libre: "Elle reste ouverte jusqu'à ce que tu la fermes, une semaine au plus." }[duree];
  expliquer();
  const f = el("form", { class: "boite-form" }, el("img", { class: "boite-image", src: new URL("boite.webp", import.meta.url).href, alt: "" }),
    el("h2", { id: "boite-titre", tabindex: "-1", autofocus: true }, "La boîte à médias"),
    el("p", {}, "Chacun scanne un code et dépose ses photos, ses vidéos et ses sons, sans rien installer. Tu les retrouves sur le PC, dans un dossier par personne."),
    titre,
    el("div", { class: "choix-ligne", role: "group", "aria-label": "Durée" }, el("b", {}, "Ouverte"), detail, el("div", { class: "onglets" }, ...choix)),
    el("label", { class: "choix-ligne" }, el("b", {}, "Album partagé"), el("small", {}, "Les invités voient et téléchargent aussi ce que les autres ont mis."), album),
    el("div", { class: "rang" }, el("button", { class: "bouton fort", id: "boite-ouvrir" }, "Ouvrir la boîte"), el("button", { type: "button", class: "bouton doux", onclick: fermer }, "Plus tard")));
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector("#boite-ouvrir");
    b.disabled = true;
    await ouvrir({ quoi: "ouvrir", titre: titre.value, duree, album: album.checked });
    b.disabled = false;
  };
  return f;
}

// La carte dans la conversation. vignette(id) : adresse d'une image ; actions(b) : ses boutons.
export class Carte {
  constructor(hote, { vignette, actions }) {
    Object.assign(this, { hote, vignette, actions, cle: "" });
    this.eventail = el("div", { class: "eventail", "aria-hidden": "true" });
    this.titre = el("h2");
    this.etat = el("p", { role: "status" });
    this.attendus = el("p");
    this.rang = el("div", { class: "rang" });
    hote.append(this.eventail, el("div", {}, this.titre, this.etat, this.attendus, this.rang));
  }
  maj(b) {
    this.hote.hidden = !b;
    if (!b) return;
    const cle = JSON.stringify([b.titre, b.ouverte, b.photos, b.fin, b.encours > 0, b.album, b.attendus]);
    if (cle === this.cle) return;
    this.cle = cle;
    this.hote.classList.toggle("ouverte", b.ouverte);
    this.titre.textContent = b.titre;
    this.etat.textContent = b.ouverte ? `${compte(b)}, ${jusqua(b)}.` : b.photos ? `La boîte est fermée. ${compte(b)}, ${taille(b.octets)}.` : "La boîte est fermée, et elle est vide.";
    this.attendus.textContent = b.ouverte && b.photos ? attendus(b) : "";
    this.attendus.hidden = !this.attendus.textContent;
    const dernieres = b.dernieres.slice(-4);
    this.eventail.replaceChildren(...dernieres.length ? dernieres.map((p, i) => el("i", { style: `--i:${i - (dernieres.length - 1) / 2}` }, el("img", { src: this.vignette(p.id), alt: "" }))) : [el("img", { class: "logis", src: new URL("boite.webp", import.meta.url).href, alt: "" })]);
    this.rang.replaceChildren(...this.actions(b).filter(Boolean).map(([nom, fort, faire]) => el("button", { type: "button", class: "bouton " + (fort ? "fort" : "doux"), onclick: faire }, nom)));
  }
}
