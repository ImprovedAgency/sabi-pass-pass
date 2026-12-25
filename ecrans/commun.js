// Sabi Pass Pass : ce que partagent les deux écrans (le fil et les petits outils ; la scène est à part).

export const $ = id => document.getElementById(id);

export function el(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...enfants.filter(x => x != null && x !== false));
  return e;
}

const SVG = "http://www.w3.org/2000/svg";
export function svg(balise, props = {}, ...enfants) {
  const e = document.createElementNS(SVG, balise);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...enfants);
  return e;
}

const TRACES = {
  scanner: "M4 8.500V6A2 2 0 0 1 6 4h2.500M15.500 4H18a2 2 0 0 1 2 2v2.500M20 15.500V18a2 2 0 0 1-2 2h-2.500M8.500 20H6a2 2 0 0 1-2-2v-2.500M4 12h16",
  dossier: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM20 14v2M18 18h2v2M14 20h2",
  plus: "M12 5v14M5 12h14",
  envoyer: "M12 19V5M5.5 11.5 12 5l6.5 6.5",
  eclair: "M13 3 5 13.5h6L10 21l8-10.5h-6z",
  boite: "M4 9.5h16V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM4 9.5l1.6-4.3a1 1 0 0 1 .9-.7h11a1 1 0 0 1 .9.7L20 9.5M9.5 13.5h5",
  gomme: "M4 7h16M9 7V5h6v2M6.5 7l1 13h9l1-13",
  fermer: "M6 6l12 12M18 6 6 18",
  menu: "M4.5 7.5h15M4.5 12h15M4.5 16.5h15",
  telephone: "M8.2 3h7.6a1.7 1.7 0 0 1 1.7 1.7v14.6a1.7 1.7 0 0 1-1.7 1.7H8.2a1.7 1.7 0 0 1-1.7-1.7V4.7A1.7 1.7 0 0 1 8.2 3zM11 17.8h2",
  lune: "M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z",
  crayon: "M4 20l1-4.2L16.2 4.600a1.700 1.700 0 0 1 2.400 0l.8.8a1.700 1.700 0 0 1 0 2.400L8.200 19z",
  etoile: "M12 4l2.400 5.200 5.600.6-4.200 3.800 1.200 5.600-5-2.900-5 2.900 1.200-5.600L4 9.800l5.600-.6z",
  depart: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 13h7.500M12.500 10l3 3-3 3",
  outils: "M12 3.500v11M7.500 10.200 12 14.700l4.500-4.500M4.500 17v1.800A1.700 1.700 0 0 0 6.200 20.500h11.600a1.700 1.700 0 0 0 1.700-1.700V17",
  son: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11",
  reglages: "M4 7.5h9M18.5 7.5H20M4 16.5h1.5M11 16.5h9M15.7 4.8a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 1 0 0-5.4M8.2 13.8a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 1 0 0-5.4",
};
export const icone = nom => svg("svg", { class: "ic", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: TRACES[nom] }));
export const coche = () => svg("svg", { class: "coche", viewBox: "0 0 20 20", "aria-hidden": "true" }, svg("path", { d: "M4 10.5 8.3 15 16 5.5" }));

const nombre = (n, d) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
export function taille(o) {
  const u = ["o", "Ko", "Mo", "Go"];
  let i = 0;
  while (o >= 1000 && i < 3) { o /= 1000; i++; }
  return nombre(o, i > 1 && o < 100 ? 1 : 0) + "\u00a0" + u[i];
}
// La fiche d'une vidéo, telle que le PC l'a lue dans le fichier : elle dit si la qualité a changé en route.
const NOMMEES = { "7680x4320": "8K", "4096x2160": "4K", "3840x2160": "4K", "2560x1440": "1440p", "1920x1080": "1080p", "1280x720": "720p" };
const FORMATS = { hevc: "HEVC", h264: "H.264", prores: "ProRes", av1: "AV1", vp9: "VP9", vp8: "VP8", mpeg4: "MPEG-4" };
export const definition = f => NOMMEES[Math.max(f.l, f.h) + "x" + Math.min(f.l, f.h)] || `${f.l}\u00a0×\u00a0${f.h}`;
const cadence = (f, mot) => f.ips ? ` à\u00a0${Math.round(f.ips)}\u00a0${mot}` : "";
export const fiche = f => [definition(f) + cadence(f, "images par seconde"), (FORMATS[f.format] || f.format.toUpperCase()) + (f.hdr ? " HDR" : "")].join(", ");
export const ficheEntiere = (f, poids) => [`${f.l} × ${f.h}`, f.ips && nombre(f.ips, 2) + " images par seconde", (FORMATS[f.format] || f.format.toUpperCase()) + (f.hdr ? " HDR" : ""),
  `${Math.floor(f.duree / 60)}:${String(Math.floor(f.duree % 60)).padStart(2, "0")}`, taille(poids), nombre(poids * 8 / 1e6 / f.duree, 1) + " Mbit/s"].filter(Boolean).join("\n");
export const vitesse = o => o >= 1e5 ? nombre(o / 1e6, o < 1e7 ? 1 : 0) + "\u00a0Mo/s" : nombre(o / 1e3, 0) + "\u00a0Ko/s";
export function duree(s) {
  if (s == null || !isFinite(s)) return "";
  if (s < 60) return "encore " + Math.max(1, Math.round(s)) + "\u00a0s";
  if (s < 3600) return "encore " + Math.round(s / 60) + "\u00a0min";
  return "encore plus d'une heure";
}
export const pluriel = (n, un, des) => n + "\u00a0" + (n > 1 ? des : un);
export const heure = s => new Date(s * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
export function jour(s) {
  const d = new Date(s * 1000), a = new Date();
  if (d.toDateString() === a.toDateString()) return "Aujourd'hui";
  a.setDate(a.getDate() - 1);
  if (d.toDateString() === a.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}
export const total = fichiers => fichiers.reduce((s, f) => s + f.taille, 0);
export function resume(fichiers) {
  const n = fichiers.length, tous = m => fichiers.every(f => f.media === m);
  const mot = tous("image") ? "photo" : tous("video") ? "vidéo" : "fichier";
  return n + " " + mot + (n > 1 ? "s" : "") + ", " + taille(total(fichiers));
}
export const enumerer = noms => noms.length > 1 ? noms.slice(0, -1).join(", ") + " et " + noms.at(-1) : noms[0] || "";
export const lot = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), o => "abcdefghijklmnopqrstuvwxyz234567"[o & 31]).join("");


// ------------------------------------------------------------------ le fil

function avecLiens(texte) {
  const noeuds = [];
  let fin = 0;
  for (const m of texte.matchAll(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'»]/g)) {
    noeuds.push(texte.slice(fin, m.index), el("a", { href: m[0], target: "_blank", rel: "noopener noreferrer" }, m[0]));
    fin = m.index + m[0].length;
  }
  noeuds.push(texte.slice(fin));
  return noeuds;
}

const FAMILLES = { pdf: "pdf", doc: "doc", docx: "doc", pages: "doc", rtf: "doc", odt: "doc", txt: "doc", md: "doc", xls: "tab", xlsx: "tab", csv: "tab", numbers: "tab", ods: "tab", ppt: "pres", pptx: "pres", key: "pres", mp3: "son", m4a: "son", wav: "son", aac: "son", flac: "son", zip: "zip", rar: "zip", "7z": "zip" };
const MAX_TUILES = 9;

export class Fil {
  // outils :
  //   auteur(m) : { classe, nom } ; nom vide quand il n'y a pas d'ambiguïté
  //   part(f, m) : avancement de 0 à 1 ; arrive(f, m) : la copie est terminée
  //   attend(f, m) : vidéo montrée telle quelle, qui ne sera copiée que si la personne la garde
  //   image(f), video(f) : adresses d'aperçu ; cle(m) : ce qui doit faire redessiner le message
  //   sortir(f) : adresse à donner à Windows quand on fait glisser le fichier hors de la fenêtre
  //   etat(m), actions(m) : la ligne sous la bulle ; titre(f, m), toucher(f, m) : le clic sur un fichier
  constructor(liste, moi, outils) {
    Object.assign(this, { liste, moi, outils });
    this.lignes = new Map();
    this.premier = true;
    // Un fichier qui arrive fait apparaître ses boutons : si on était en bas, on y reste.
    // Seul un retour vers le haut nous en éloigne, pas le défilement automatique encore en route.
    const zone = liste.parentElement;
    let avant = 0;
    this.enBas = true;
    zone.addEventListener("scroll", () => {
      if (zone.scrollHeight - zone.scrollTop - zone.clientHeight < 160) this.enBas = true;
      else if (zone.scrollTop < avant) this.enBas = false;
      avant = zone.scrollTop;
    }, { passive: true });
    new ResizeObserver(() => { if (this.enBas) this.descendre(); }).observe(liste);
  }
  descendre() {
    const zone = this.liste.parentElement;
    zone.scrollTo({ top: zone.scrollHeight, behavior: this.premier ? "auto" : "smooth" });
  }

  zone(classe, f, m, enfants) {
    const titre = f.la && this.outils.titre(f, m), arrive = this.outils.arrive(f, m) || this.outils.attend(f, m);
    const z = el(titre ? "button" : "div", { class: classe + (arrive ? " pose" : ""), "data-f": f.id, title: titre ? titre + (f.fiche ? "\n\n" + ficheEntiere(f.fiche, f.taille) : "") : null, "aria-label": titre ? titre + " : " + f.nom : null, type: titre ? "button" : null }, ...enfants);
    if (titre) z.addEventListener("click", () => this.outils.toucher(f, m));
    const sortie = titre && this.outils.sortir?.(f);
    if (sortie) {
      z.draggable = true;
      for (const media of z.querySelectorAll("img, video")) media.draggable = false; // sinon c'est l'image de l'aperçu qui part
      z.addEventListener("dragstart", e => { e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData("DownloadURL", sortie); });
    }
    this.remplirJusqua(z, arrive ? 1 : this.outils.part(f, m));
    return z;
  }
  remplirJusqua(z, p) {
    z.style.setProperty("--p", p);
    const b = z.querySelector(".anneau b");
    if (b) b.textContent = Math.floor(p * 100);
  }

  fichier(f, m) {
    return this.zone("fichier", f, m, [
      el("span", { class: "niveau" }),
      el("span", { class: "papier t-" + (FAMILLES[f.ext] || "autre") }, (f.ext || "?").slice(0, 4).toUpperCase()),
      el("span", { class: "quoi" }, el("span", { class: "nom" }, f.nom), el("span", { class: "poids" }, f.la ? taille(f.taille) : "Déplacé ou supprimé")),
    ]);
  }

  tuile(f, m, reste) {
    const image = this.outils.image(f, m), film = f.media === "video" && this.outils.video(f, m);
    const attente = el("span", {}, (f.ext || "?").toUpperCase()), enfants = [attente];
    const filmer = () => {
      const v = el("video", { playsinline: true, preload: "metadata", src: film });
      v.muted = true;
      v.onloadeddata = () => attente.replaceWith(v);
    };
    if (image) {
      const vue = new Image();
      vue.alt = "";
      vue.onload = () => { this.former(vue, f); attente.replaceWith(vue); };
      if (film) vue.onerror = filmer; // pas de vignette pour ce format : la vidéo se montre elle-même
      vue.src = image;
    } else if (film) filmer();
    if (reste) enfants.push(el("span", { class: "encore" }, "+" + reste));
    else {
      if (f.media === "video") enfants.push(el("span", { class: "duree" }, ...f.fiche ? [el("b", {}, definition(f.fiche), f.fiche.ips ? el("span", {}, " à") : "", f.fiche.ips ? ` ${Math.round(f.fiche.ips)}\u00a0i/s` : ""), taille(f.taille)] : ["Vidéo, " + taille(f.taille)]));
      if (this.outils.attend(f, m)) enfants.push(el("span", { class: "lecture", "aria-hidden": "true" }));
      else if (!this.outils.arrive(f, m)) enfants.push(el("span", { class: "anneau", "aria-hidden": "true" }, el("b")));
    }
    return this.zone("photo", f, m, enfants);
  }

  // Une photo seule garde ses proportions.
  former(img, f) {
    const forme = Math.min(1.9, Math.max(.74, img.naturalWidth / img.naturalHeight));
    this.liste.querySelector(`.n1 [data-f="${f.id}"]`)?.style.setProperty("--forme", forme);
  }

  remplir(li, m) {
    const { nom } = this.outils.auteur(m), blocs = [];
    if (nom) blocs.push(el("div", { class: "auteur" }, el("span", { class: "tete" }), nom));
    if (m.texte) blocs.push(el("div", { class: "texte" }, ...avecLiens(m.texte)));
    const medias = m.fichiers.filter(f => f.media), autres = m.fichiers.filter(f => !f.media);
    if (medias.length) {
      const n = medias.length;
      blocs.push(el("div", { class: "album n" + (n === 1 || n === 2 || n === 4 ? n : "x") },
        ...medias.slice(0, MAX_TUILES).map((f, i) => this.tuile(f, m, i === MAX_TUILES - 1 ? n - MAX_TUILES : 0))));
    }
    blocs.push(...autres.map(f => this.fichier(f, m)));
    li.replaceChildren(...blocs, el("div", { class: "suite" }, el("span", { class: "etat" }), ...this.outils.actions(m)));
    this.ecrireEtat(li, m);
  }

  // Seul le texte change pendant une copie : refaire les boutons ferait perdre un clic en cours.
  ecrireEtat(li, m) {
    li.querySelector(".etat").replaceChildren(...[this.outils.etat(m)].flat().filter(x => x != null));
  }

  complet(m) { return m.fichiers.length > 0 && m.fichiers.every(f => this.outils.arrive(f, m)); }

  maj(messages) {
    const attendus = [], vus = new Set();
    let dernierJour = "", nouveau = null;
    for (const m of messages) {
      const j = jour(m.date);
      if (j !== dernierJour) {
        dernierJour = j;
        const cle = "jour-" + j;
        if (!this.lignes.has(cle)) this.lignes.set(cle, { li: el("li", { class: "jour" }, j) });
        attendus.push(this.lignes.get(cle).li);
        vus.add(cle);
      }
      const { classe, nom } = this.outils.auteur(m), complet = this.complet(m);
      const signature = JSON.stringify([m, classe, nom, complet, this.outils.cle(m)]);
      let ligne = this.lignes.get(m.id);
      if (!ligne) {
        ligne = { li: el("li"), complet, neuf: !this.premier };
        this.lignes.set(m.id, ligne);
        nouveau = m;
      }
      if (ligne.signature !== signature) {
        if (complet && !ligne.complet) Object.assign(ligne, { fini: true, neuf: false });
        ligne.li.className = `msg ${classe}${m.de === this.moi ? " moi" : ""}${m.texte ? " mot" : ""}${ligne.neuf ? " neuf" : ""}${ligne.fini ? " fini" : ""}`;
        this.remplir(ligne.li, m);
        Object.assign(ligne, { signature, complet, m });
      }
      attendus.push(ligne.li);
      vus.add(m.id);
    }
    for (const [cle, { li }] of this.lignes) if (!vus.has(cle)) { li.remove(); this.lignes.delete(cle); }
    attendus.forEach((li, i) => { if (this.liste.children[i] !== li) this.liste.insertBefore(li, this.liste.children[i] || null); });
    if (this.premier || nouveau?.de === this.moi) this.descendre();
    this.premier = false;
    return nouveau;
  }

  progres() {
    for (const { li, m, complet } of this.lignes.values()) {
      if (!m?.fichiers.length || complet) continue;
      for (const f of m.fichiers) {
        const z = !this.outils.arrive(f, m) && !this.outils.attend(f, m) && li.querySelector(`[data-f="${f.id}"]`);
        if (z) this.remplirJusqua(z, this.outils.part(f, m));
      }
      this.ecrireEtat(li, m);
    }
  }
}


// ------------------------------------------------------------------ dialogue avec le PC

// occupe() : vrai tant que recharger la page ferait perdre quelque chose.
export function ecouter(adresse, { accueil, fil, vif, geste, coupe, occupe }) {
  let source, minuteur, version = document.documentElement.dataset.copie, attente; // une copie gardée peut dater d'avant une mise à jour
  const verifier = v => {
    version ??= v;
    clearInterval(attente);
    if (v !== version) attente = setInterval(() => { if (!occupe()) location.reload(); }, 700);
  };
  const ouvrir = () => {
    source?.close();
    clearTimeout(minuteur);
    source = new EventSource(adresse);
    source.addEventListener("accueil", e => { const d = JSON.parse(e.data); verifier(d.version); accueil(d); });
    source.addEventListener("fil", e => fil(JSON.parse(e.data)));
    source.addEventListener("vif", e => vif(JSON.parse(e.data)));
    source.addEventListener("geste", e => geste(JSON.parse(e.data)));
    source.onerror = () => {
      coupe();
      source.close();
      clearTimeout(minuteur);
      minuteur = setTimeout(ouvrir, 1500);
    };
  };
  ouvrir();
  return ouvrir;
}
