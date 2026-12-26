// Le ciel de la scène. Il suit vraiment l'heure et la saison : le soleil se lève, monte, se couche, et la lune a sa vraie phase.
// Les couleurs du haut restent assez profondes à toute heure pour qu'on y lise du blanc.

import { el, svg } from "./commun.js";
import { calme, hasard, FORMES } from "./personnage.js";

const { sin, cos, tan, acos, asin, PI, max, min, abs, floor } = Math;
const mel = (a, b, k) => a + (b - a) * k;

// Où on est, d'après le fuseau du système : assez pour savoir quand le soleil se lève. Rien n'est demandé à personne.
const LIEUX = {
  "Africa/Douala": [4, 9.7], "Africa/Lagos": [6.5, 3.4], "Africa/Libreville": [.4, 9.5], "Africa/Kinshasa": [-4.3, 15.3], "Africa/Abidjan": [5.3, -4], "Africa/Dakar": [14.7, -17.4], "Africa/Casablanca": [33.6, -7.6],
  "Africa/Algiers": [36.7, 3], "Africa/Tunis": [36.8, 10.2], "Africa/Cairo": [30, 31.2], "Africa/Nairobi": [-1.3, 36.8], "Africa/Johannesburg": [-26.2, 28], "Europe/Paris": [48.8, 2.3], "Europe/Brussels": [50.8, 4.4],
  "Europe/London": [51.5, -.1], "Europe/Zurich": [47.4, 8.5], "Europe/Berlin": [52.5, 13.4], "Europe/Madrid": [40.4, -3.7], "Europe/Rome": [41.9, 12.5], "Europe/Lisbon": [38.7, -9.1], "America/New_York": [40.7, -74],
  "America/Toronto": [45.5, -73.6], "America/Montreal": [45.5, -73.6], "America/Chicago": [41.9, -87.6], "America/Los_Angeles": [34, -118.2], "America/Martinique": [14.6, -61], "America/Guadeloupe": [16.2, -61.5],
  "America/Cayenne": [4.9, -52.3], "America/Sao_Paulo": [-23.5, -46.6], "Indian/Reunion": [-20.9, 55.5], "Indian/Antananarivo": [-18.9, 47.5], "Asia/Dubai": [25.2, 55.3],
};
const LATITUDES = { Africa: 5, Europe: 48, America: 35, Asia: 30, Australia: -33, Pacific: -17, Indian: -18, Atlantic: 28 };

export function soleil(d = new Date()) {
  let zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { /* tant pis */ }
  const decalage = -d.getTimezoneOffset() / 60, hiver = max(-new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), -new Date(d.getFullYear(), 6, 1).getTimezoneOffset()) / 60;
  const [lat, lon] = LIEUX[zone] || [LATITUDES[zone.split("/")[0]] ?? 35, min(hiver, decalage) * 15];
  const n = floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), incline = -23.44 * PI / 180 * cos(2 * PI * (n + 10) / 365), midi = 12 + decalage - lon / 15;
  const c = max(-.97, min(.97, -tan(lat * PI / 180) * tan(incline))), demi = acos(c) * 12 / PI;
  return { lever: midi - demi, coucher: midi + demi, midi, lat };
}
// 0 nouvelle lune, .5 pleine lune.
export const phase = (d = new Date()) => ((d / 864e5 - 10962.76) / 29.530588 % 1 + 1) % 1;

// haut, milieu, bas du ciel ; montagnes au loin et devant ; le sol ; les nuages et leur force ; les étoiles ; le petit texte.
const TEINTES = {
  nuit: ["#0d0b24", "#17143f", "#2a2463", "#1f1b50", "#191644", "#211d52", "#131130", "#4a4590", .22, 1, "#bcb7e6"],
  bleue: ["#171a4c", "#3a3a80", "#8d6a9e", "#3c376f", "#2c2a60", "#302c62", "#1f1c4a", "#8d7bb5", .5, .5, "#cfcaf2"],
  aurore: ["#2d3377", "#87609f", "#ffb795", "#7a5f9b", "#57488a", "#4b4080", "#352e66", "#ffc7ad", .75, .1, "#e6defb"],
  matin: ["#1f51a8", "#4a82d0", "#ffe0bd", "#8fb2dc", "#5c93b9", "#2f7583", "#28647a", "#fff4ea", .9, 0, "#ffffff"],
  jour: ["#1a4fae", "#3d7dd6", "#c4e5ff", "#8fbde8", "#5a9fc0", "#2b7a80", "#246a78", "#ffffff", .95, 0, "#ffffff"],
  doree: ["#2c4a9c", "#8579b8", "#ffd08e", "#a58bb4", "#7a6d9f", "#4c5f80", "#3f4f75", "#ffe3bd", .9, 0, "#f4f3ff"],
  couchant: ["#2a2766", "#9c4584", "#ff9466", "#7d4382", "#593571", "#4b2f69", "#352351", "#ff9f8c", .85, .12, "#f0d9f2"],
  crepuscule: ["#18163f", "#452f72", "#a4557f", "#42305f", "#30264f", "#2c2453", "#1c1940", "#7a5590", .5, .55, "#d3c9f0"],
};
const NOMS = ["haut", "milieu", "bas", "mont1", "mont2", "sol1", "sol2", "nuage"];
const rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const fondre = (a, b, k) => "#" + rvb(a).map((v, i) => Math.round(mel(v, rvb(b)[i], k)).toString(16).padStart(2, "0")).join("");

// Un nuage : quelques boules sur un socle plat. Jamais deux fois le même.
function nuage() {
  const n = 3 + floor(Math.random() * 3), l = hasard(46, 92), boules = Array.from({ length: n }, (_, i) => { const k = (i + .5) / n, r = l * hasard(.15, .22) * (1 - abs(k - .5) * .7); return svg("circle", { cx: (k * l * .82 + l * .09).toFixed(1), cy: (24 - r * .7).toFixed(1), r: r.toFixed(1) }); });
  return svg("svg", { viewBox: `0 0 ${l.toFixed(0)} 32`, width: l.toFixed(0), height: 32 }, ...boules, svg("rect", { x: 2, y: 17, width: (l - 4).toFixed(0), height: 10, rx: 5 }));
}

export class Ciel {
  constructor(scene) {
    this.scene = scene;
    this.astres = el("div", { class: "astres" });
    this.soleil = el("i", { class: "soleil" });
    this.lune = svg("svg", { class: "lune", viewBox: "-16 -16 32 32" });
    this.monts = svg("svg", { class: "monts", preserveAspectRatio: "none" });
    this.nuages = el("div", { class: "nuages" });
    this.noeud = el("div", { class: "voute", "aria-hidden": "true" }, this.astres, this.soleil, this.lune, this.nuages, this.monts);
    this.prochainOiseau = performance.now() + hasard(12000, 30000);
    for (let i = 0; i < 5; i++) {
      const n = nuage(), d = hasard(110, 230), grand = hasard(.7, 1.35);
      n.setAttribute("style", `--k:${(i / 4.6 + hasard(0, .12)).toFixed(2)};--d:${d.toFixed(0)}s;--r:${(-d * ((i + Math.random()) / 5)).toFixed(0)}s;--g:${grand.toFixed(2)};--o:${hasard(.55, 1).toFixed(2)}`);
      this.nuages.append(n);
    }
  }
  // choix : « heure » suit l'horloge. Sinon, un moment choisi, toujours le même.
  horloge(choix = "heure", d = new Date()) {
    const s = soleil(d), h = { jour: s.midi + 1, soir: s.coucher - .05, nuit: s.midi + 11.2 }[choix] ?? d.getHours() + d.getMinutes() / 60, { lever: a, coucher: b } = s;
    const heure = h < a - 6 ? h + 24 : h; // après minuit, on est encore dans la nuit d'hier
    const etapes = [[a - 1.5, "nuit"], [a - .7, "bleue"], [a + .1, "aurore"], [a + 1.3, "matin"], [a + 3, "jour"], [b - 2.4, "jour"], [b - 1.1, "doree"], [b - .05, "couchant"], [b + .65, "crepuscule"], [b + 1.6, "nuit"]];
    const i = etapes.findIndex(([q]) => heure < q), [av, ap] = i < 0 ? [etapes.at(-1), etapes.at(-1)] : i === 0 ? [etapes[0], etapes[0]] : [etapes[i - 1], etapes[i]];
    const k = ap[0] === av[0] ? 0 : (heure - av[0]) / (ap[0] - av[0]), x = TEINTES[av[1]], y = TEINTES[ap[1]], st = this.scene.hote.style;
    NOMS.forEach((n, j) => st.setProperty("--c-" + n, fondre(x[j], y[j], k)));
    st.setProperty("--c-texte", fondre(x[10], y[10], k));
    st.setProperty("--c-voile", mel(x[8], y[8], k).toFixed(2));
    st.setProperty("--c-etoiles", mel(x[9], y[9], k).toFixed(2));
    this.astres.style.display = mel(x[9], y[9], k) < .02 ? "none" : ""; // en plein jour, elles ne scintillent pas pour rien
    this.jour = (h - a) / (b - a); // 0 au lever, 1 au coucher
    const nuit = b - a > 23 ? .5 : (((h - b) + 24) % 24) / (24 - (b - a));
    this.nuit = this.jour >= 0 && this.jour <= 1 ? -1 : nuit;
    // Une ombre longue le matin et le soir, courte à midi. La nuit, celle de la lune, tout juste.
    const cote = this.nuit < 0 ? this.jour : this.nuit;
    this.lumiere = { dx: (cote - .5) * (this.nuit < 0 ? 1.5 : .5), long: 1 + abs(cote - .5) * (this.nuit < 0 ? .55 : .15) };
    this.lat = s.lat;
    this.dessinerLune(phase(d));
    this.placer();
    return heure < a - .9 || heure > b + .9 ? "nuit" : heure < a + 1.2 ? "aube" : heure > b - 1.4 ? "soir" : "jour";
  }
  dessinerLune(p) {
    const r = 12, gauche = p > .5, k = cos(p * 2 * PI), cle = p.toFixed(2);
    if (this.luneVue === cle) return;
    this.luneVue = cle;
    const d = `M0 ${-r}A${r} ${r} 0 0 ${gauche ? 0 : 1} 0 ${r}A${(abs(k) * r).toFixed(2)} ${r} 0 0 ${(k > 0) === gauche ? 1 : 0} 0 ${-r}Z`;
    this.lune.replaceChildren(svg("circle", { r, fill: "#fff", "fill-opacity": .07 }), svg("path", { d, fill: "#ffe9b0", transform: `rotate(${(-(90 - min(90, abs(this.lat))) * .55 * (this.lat < 0 ? -1 : 1)).toFixed(0)})` }));
  }
  placer() {
    const s = this.scene, l = s.hote.clientWidth, y = s.y, texte = s.bulletin.offsetTop + s.bulletin.offsetHeight || s.ciel - 20, haut = max(s.ciel + 12, texte + 42); // à midi, son halo reste sous le texte
    if (!l || !y) return;
    this.noeud.style.setProperty("--sous", texte - 2 + "px"); // les nuages passent sous le texte, jamais derrière
    this.noeud.style.setProperty("--champ", max(14, (y - texte) * .3) + "px");
    const arc = k => [l * (.04 + .92 * k), y - 6 - (y - 6 - haut) * sin(max(0, min(1, k)) * PI) ** .8];
    const poser = (n, k, la) => { const [x, h] = arc(k); n.style.transform = `translate(${x.toFixed(1)}px, ${h.toFixed(1)}px)`; n.style.opacity = la ? 1 : 0; };
    poser(this.soleil, max(0, min(1, this.jour)), this.jour > -.03 && this.jour < 1.03);
    poser(this.lune, this.nuit < 0 ? .1 : max(.06, min(.94, this.nuit)), this.nuit >= 0);
    // Deux lignes de collines, toujours les mêmes à la même largeur.
    if (this.largeur === l + ":" + y) return;
    this.largeur = l + ":" + y;
    const h = 58, ligne = (base, amp, long, dec) => "M0 " + h + "L" + Array.from({ length: floor(l / 12) + 2 }, (_, i) => { const x = i * 12; return `${x} ${(h - base - amp * (.55 * sin(x / long + dec) + .3 * sin(x / long * 2.3 + dec * 2) + .15 * sin(x / long * 5.1))).toFixed(1)}`; }).join("L") + `V${h}Z`;
    this.monts.setAttribute("viewBox", `0 0 ${l} ${h}`);
    this.monts.style.top = y - h + 5 + "px";
    this.monts.replaceChildren(svg("path", { class: "m1", d: ligne(25, 15, 92, 1.2) }), svg("path", { class: "m2", d: ligne(11, 9, 58, 4) }));
    this.semer();
  }

  // Chaque étoile attrapée reste accrochée ici, toujours à la même place.
  semer() {
    const s = this.scene, l = s.hote.clientWidth, alea = (i, k) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - floor(v); };
    try { this.attrapees = min(80, +localStorage.getItem("etoiles") || 0); } catch { this.attrapees ||= 0; }
    const lieu = (i, k) => `translate(${(l * (.03 + .94 * alea(i, k))).toFixed(1)} ${(8 + (s.y - 78) * alea(i, k + 1)).toFixed(1)})`;
    // Elles scintillent par petits groupes : quelques calques qui s'estompent, sans jamais rien redessiner.
    const calque = (classe, i, ...dedans) => svg("svg", { class: classe, viewBox: `0 0 ${l} ${s.hote.clientHeight}`, style: `animation-delay:${(-alea(i, 6) * 5).toFixed(1)}s;animation-duration:${(3.4 + alea(i, 7) * 3).toFixed(1)}s` }, ...dedans);
    const loin = Array.from({ length: l > 700 ? 56 : 30 }, (_, i) => svg("circle", { transform: lieu(i, 1), r: (.6 + alea(i, 5) * .75).toFixed(2), fill: "#fff" }));
    const miennes = Array.from({ length: this.attrapees }, (_, i) => svg("path", { d: FORMES.etoile, fill: "#ffe48a", transform: lieu(i + 100, 3) + ` scale(${(.8 + alea(i, 9) * .5).toFixed(2)})` }));
    this.astres.replaceChildren(calque("fixes", 0, ...loin.filter((_, i) => i % 7 > 4)), ...[0, 1, 2, 3, 4].map(k => calque("astre", k, ...loin.filter((_, i) => i % 7 === k), ...miennes.filter((_, i) => i % 5 === k))));
  }

  // De temps en temps, des oiseaux traversent. Le soir, des lucioles se lèvent.
  vivre(t, moment) {
    const s = this.scene, l = s.hote.clientWidth;
    if (calme.matches || t < this.prochainOiseau) return;
    this.prochainOiseau = t + hasard(38000, 95000);
    if (moment === "nuit" || moment === "soir" && this.jour > 1) {
      if (s.saison === "noel") return;
      for (let i = 0; i < 6; i++) {
        const g = el("i", { class: "luciole", style: `left:${hasard(4, 96)}%;top:${s.y - hasard(4, 34)}px;--x:${hasard(-60, 60)}px;--y:${-hasard(16, 60)}px;animation-delay:${hasard(0, 2600)}ms` });
        this.noeud.append(g);
        g.addEventListener("animationend", () => g.remove());
      }
      return;
    }
    const sens = Math.random() < .5 ? 1 : -1, n = 2 + floor(Math.random() * 4), y = hasard(20, max(30, s.y - 120)), duree = hasard(11000, 17000);
    const vol = el("div", { class: "oiseaux" }, ...Array.from({ length: n }, (_, i) => svg("svg", { viewBox: "-9 -7 18 12", style: `left:${-sens * i * 17}px;top:${(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 8}px;--b:${hasard(.36, .56).toFixed(2)}s` }, svg("path", { d: "M-8 -3Q-4 -6 0 0Q4 -6 8 -3" }))));
    this.noeud.append(vol);
    vol.animate([{ transform: `translate(${sens > 0 ? -60 : l + 60}px, ${y}px)` }, { transform: `translate(${l / 2}px, ${y - hasard(10, 26)}px)`, offset: .5 }, { transform: `translate(${sens > 0 ? l + 90 : -90}px, ${y + hasard(-8, 14)}px)` }], { duration: duree, easing: "linear" }).onfinish = () => vol.remove();
    for (const a of s.la) if (Math.random() < .35 + a.c.flair * .4 + (a.c.cle === "reveur" ? .4 : 0)) for (let i = 1; i < 5; i++) setTimeout(() => s.libre(a) && s.vie.fixer(a, [sens > 0 ? l * i / 5 : l - l * i / 5, y], duree / 5 + 80), duree * i / 5);
  }
}
