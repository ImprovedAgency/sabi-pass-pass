// La boîte à médias, en personnage : elle ouvre son couvercle, avale les fichiers et en redemande.

import { el, svg } from "./commun.js";

const calme = matchMedia("(prefers-reduced-motion: reduce)");
const hasard = (a, b) => a + Math.random() * (b - a);
const RESSORT = "cubic-bezier(.3, 1.6, .5, 1)";
let numero = 0;

export class Coffre {
  // hote : l'élément où la dessiner. Elle prend toute sa place, les photos tombent du haut.
  constructor(hote) {
    const n = ++numero, id = x => `${x}-coffre-${n}`, u = x => `url(#${id(x)})`;
    const grad = (nom, ...arrets) => svg("linearGradient", { id: id(nom), x2: 0, y2: 1 }, ...arrets.map(([o, c]) => svg("stop", { offset: o, "stop-color": c })));
    const oeil = x => svg("rect", { class: "c-oeil", x: x - 5.5, y: -61, width: 11, height: 27, rx: 5.5, fill: "#241d55" });
    this.photos = svg("g", { class: "c-photos" });
    this.couvercle = svg("g", { class: "c-couvercle" },
      svg("path", { d: "M-80 -92V-104Q-80 -122 -62 -122H62Q80 -122 80 -104V-92Q80 -87 75 -87H-75Q-80 -87 -80 -92Z", fill: u("couvercle") }),
      svg("path", { d: "M-66 -114Q-60 -117.5 -50 -117.5H28", fill: "none", stroke: "#fff", "stroke-opacity": .5, "stroke-width": 4, "stroke-linecap": "round" }));
    this.yeux = svg("g", { class: "c-yeux" }, oeil(-21), oeil(21));
    this.bouche = svg("path", { class: "c-bouche", d: "M-11 -25Q0 -15 11 -25", fill: "none", stroke: "#241d55", "stroke-width": 5, "stroke-linecap": "round" });
    this.visage = svg("g", { class: "c-visage" }, this.yeux, this.bouche, svg("ellipse", { class: "c-joue", cx: -44, cy: -29, rx: 9, ry: 5.5 }), svg("ellipse", { class: "c-joue", cx: 44, cy: -29, rx: 9, ry: 5.5 }));
    this.corps = svg("g", { class: "c-corps" },
      svg("ellipse", { class: "c-lueur", cx: 0, cy: -92, rx: 66, ry: 24, fill: u("lueur") }),
      svg("rect", { x: -68, y: -100, width: 136, height: 22, rx: 9, fill: "#7a4a00" }),
      this.photos,
      svg("path", { d: "M-74 -88H74V-22Q74 0 52 0H-52Q-74 0 -74 -22Z", fill: u("corps") }),
      svg("path", { d: "M-74 -88H74V-79H-74Z", fill: "#a96a00", "fill-opacity": .28 }),
      this.visage, this.couvercle);
    this.dessin = svg("svg", { class: "coffre", viewBox: "-130 -290 260 306", "aria-hidden": "true" },
      svg("defs", {}, grad("corps", [0, "#ffd45c"], [.55, "#ffc02e"], [1, "#e79a10"]), grad("couvercle", [0, "#ffe189"], [1, "#f6b021"]),
        svg("radialGradient", { id: id("lueur") }, svg("stop", { offset: 0, "stop-color": "#fff2bf" }), svg("stop", { offset: 1, "stop-color": "#ffc93c", "stop-opacity": 0 }))),
      svg("ellipse", { cx: 0, cy: 4, rx: 104, ry: 11, fill: "#ffc93c", "fill-opacity": .16 }), this.corps);
    hote.append(this.dessin);
    this.bouchees = 0;
    this.cligner();
  }

  jouer(cible, pas, duree, plus = {}) { return calme.matches ? null : cible.animate(pas, { duration: duree, easing: "ease-out", ...plus }); }

  async cligner() {
    for (;;) {
      await new Promise(r => setTimeout(r, hasard(2200, 5600)));
      if (!this.dessin.isConnected) return;
      if (!document.hidden && !this.dessin.classList.contains("dort")) this.jouer(this.yeux, [{ transform: "scaleY(1)" }, { transform: "scaleY(.08)" }, { transform: "scaleY(1)" }], 190);
    }
  }
  // Les yeux suivent un point de l'écran, ou reviennent au milieu.
  regarder(point) {
    if (!point) return void (this.visage.style.transform = "");
    const r = this.dessin.getBoundingClientRect(), dx = point[0] - (r.left + r.width / 2), dy = point[1] - (r.top + r.height * .8), d = Math.hypot(dx, dy) || 1;
    this.visage.style.transform = `translate(${(dx / d * 7).toFixed(1)}px, ${(dy / d * 5).toFixed(1)}px)`;
  }
  dormir(oui) { this.dessin.classList.toggle("dort", oui); }

  // Une photo tombe dedans. image : une adresse, ou rien pour une photo sans aperçu.
  avaler(image) {
    this.bouchees++;
    const penche = hasard(-22, 22), x = hasard(-26, 26);
    const photo = svg("g", {}, svg("rect", { x: -27, y: -32, width: 54, height: 64, rx: 3, fill: "#fdfcff" }),
      svg("rect", { x: -22, y: -27, width: 44, height: 42, rx: 1.5, fill: "#5d57ad" }),
      image && svg("image", { href: image, x: -22, y: -27, width: 44, height: 42, preserveAspectRatio: "xMidYMid slice" }));
    this.photos.append(photo);
    this.dessin.classList.add("ouvert");
    const chute = photo.animate([
      { transform: `translate(${x * 2.6}px, -330px) rotate(${penche * 2}deg)`, easing: "cubic-bezier(.3, 0, .8, .7)" },
      { transform: `translate(${x}px, -138px) rotate(${penche}deg)`, offset: .55, easing: "cubic-bezier(.6, 0, 1, 1)" },
      { transform: "translate(0, -40px) rotate(0)" }], { duration: calme.matches ? 1 : 980 });
    chute.finished.catch(() => {}).then(() => {
      photo.remove();
      this.jouer(this.corps, [{ transform: "scale(1)" }, { transform: "scale(1.09, .88)" }, { transform: "scale(.95, 1.07)" }, { transform: "scale(1)" }], 520, { easing: RESSORT });
      this.jouer(this.bouche, [{ transform: "scale(1)" }, { transform: "scale(1.5, 1.9)" }, { transform: "scale(1)" }], 420);
      if (!--this.bouchees) setTimeout(() => { if (!this.bouchees) this.dessin.classList.remove("ouvert"); }, 340);
    });
    return chute.finished;
  }
  sursauter() { this.jouer(this.corps, [{ transform: "none" }, { transform: "translateY(-20px) rotate(-5deg)" }, { transform: "translateY(0) scale(1.07, .9)" }, { transform: "none" }], 560, { easing: RESSORT }); }
  refuser() { this.jouer(this.corps, [0, -7, 7, -5, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 420); }
}

export const confettis = (hote, n = 46) => {
  if (calme.matches) return;
  const couleurs = ["#ffc93c", "#ff9f7d", "#93a4ff", "#69e2b2", "#ff93c6"], r = hote.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const c = el("i", { class: "c-confetti", style: `background:${couleurs[i % 5]};width:${hasard(5, 9)}px;height:${hasard(7, 13)}px` }), a = hasard(-2.6, -.5), v = hasard(120, 330);
    hote.append(c);
    const x = Math.cos(a) * v, y = Math.sin(a) * v, depart = `translate(${r.width / 2}px, ${r.height * .55}px)`;
    c.animate([{ transform: depart, opacity: 1 }, { transform: `${depart} translate(${x}px, ${y}px) rotate(${hasard(-300, 300)}deg)`, opacity: 1, offset: .45, easing: "ease-in" },
      { transform: `${depart} translate(${x * 1.3}px, ${y + 420}px) rotate(${hasard(-700, 700)}deg)`, opacity: 0 }], { duration: hasard(1300, 2100), easing: "cubic-bezier(.15, .7, .4, 1)" }).finished.then(() => c.remove());
  }
};
