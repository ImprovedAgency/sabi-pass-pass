// Petits sons fabriqués sur place, sans fichier. Éteints tant que la personne ne les allume pas.

let sortie = null, bus = null, allumes = false, volume = .7;
try { allumes = localStorage.getItem("sons") === "1"; volume = +(localStorage.getItem("volume") ?? .7); } catch { /* mémoire refusée */ }

function ouvrir() {
  if (!sortie) {
    sortie = new (window.AudioContext || window.webkitAudioContext)();
    bus = sortie.createGain();
    bus.gain.value = volume * 1.4;
    bus.connect(sortie.destination);
  }
  if (sortie.state === "suspended") sortie.resume().catch(() => {});
}
// Safari ne laisse sortir un son qu'après un premier geste.
addEventListener("pointerdown", () => { if (allumes) ouvrir(); }, { passive: true });

export const sonsAllumes = () => allumes;
export const volumeSons = () => volume;
export function reglerVolume(v) {
  volume = Math.min(1, Math.max(0, v));
  try { localStorage.setItem("volume", volume); } catch { /* idem */ }
  if (allumes) { ouvrir(); bus.gain.value = volume * 1.4; son("rebond"); }
}
export function allumerSons(oui) {
  allumes = oui;
  try { localStorage.setItem("sons", oui ? "1" : "0"); } catch { /* idem */ }
  if (oui) { ouvrir(); son("arrivee"); }
}

function note(de, vers, debut, duree, { force = .14, type = "sine" } = {}) {
  const t = sortie.currentTime + debut, o = sortie.createOscillator(), g = sortie.createGain();
  o.type = type;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, vers), t + duree);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(force, t + .012);
  g.gain.exponentialRampToValueAtTime(.0001, t + duree);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + duree + .02);
}

// Un souffle de bruit dont le timbre s'assombrit : l'explosion.
function souffle(duree, de, vers, force) {
  const t = sortie.currentTime, n = Math.floor(sortie.sampleRate * duree), b = sortie.createBuffer(1, n, sortie.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = sortie.createBufferSource(), filtre = sortie.createBiquadFilter(), g = sortie.createGain();
  s.buffer = b;
  filtre.type = "lowpass";
  filtre.frequency.setValueAtTime(de * 4, t);
  filtre.frequency.exponentialRampToValueAtTime(vers, t + duree);
  g.gain.value = force;
  s.connect(filtre).connect(g).connect(bus);
  s.start(t);
}

const SONS = {
  passe: () => { note(320, 760, 0, .13, { type: "triangle" }); },
  rebond: k => { note(170 + 60 * k, 110, 0, .11, { force: .05 + .17 * k }); },
  attrape: () => { note(240, 150, 0, .06, { force: .16 }); souffle(.05, 700, 300, .05); },
  ouah: () => { note(420, 780, 0, .1, { type: "triangle", force: .07 }); note(780, 560, .1, .14, { type: "triangle", force: .06 }); },
  hop: () => { note(260, 460, 0, .08, { force: .06 }); },
  hic: () => { note(380, 980, 0, .05, { type: "triangle", force: .1 }); },
  soupir: () => { souffle(.5, 420, 140, .07); },
  non: () => { note(210, 170, 0, .1, { type: "triangle", force: .09 }); note(180, 130, .13, .14, { type: "triangle", force: .09 }); },
  gobe: () => { note(420, 160, 0, .09, { force: .07 }); },
  arrivee: () => { note(660, 660, 0, .16); note(990, 990, .11, .3); },
  boing: k => { note(170, 520, 0, .12, { type: "triangle", force: .03 + .11 * k }); note(520, 240, .1, .18, { type: "triangle", force: .02 + .07 * k }); },
  rire: () => { [0, .09, .18].forEach((d, i) => note(620 + i * 90, 900 + i * 90, d, .08, { force: .08 })); },
  chute: () => { note(700, 110, 0, .42, { type: "triangle", force: .1 }); },
  choc: () => { note(130, 50, 0, .16, { force: .3 }); },
  coeur: () => { note(520, 540, 0, .2, { force: .09 }); note(780, 800, .14, .3, { force: .09 }); },
  trouve: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, f, i * .085, .26, { force: .1, type: "triangle" })); },
  tombe: () => { note(330, 150, 0, .3, { type: "triangle", force: .12 }); },
  tic: () => { note(92, 60, 0, .11, { force: .26 }); note(74, 48, .13, .1, { force: .15 }); },
  goutte: () => { note(900, 1500, 0, .07, { force: .05 }); },
  boum: () => { souffle(.9, 900, 60, .5); note(120, 32, 0, .7, { force: .5 }); note(300, 40, 0, .3, { type: "sawtooth", force: .12 }); },
  file: () => { souffle(.24, 1400, 260, .1); },
  bulle: () => { note(260, 880, 0, .06, { force: .05 }); note(980, 420, .07, .05, { force: .04 }); },
  flash: () => { souffle(.07, 2400, 900, .16); note(1900, 2300, .06, .05, { force: .03 }); },
  pas: () => { note(150, 95, 0, .05, { force: .05 }); },
  fusee: () => { note(60, 420, 0, 1.3, { type: "sawtooth", force: .06 }); },
};

// k : la force, de 0 à 1, pour ceux qui en tiennent compte.
export function son(nom, k = 1) {
  if (!allumes || !sortie || sortie.state !== "running") return;
  SONS[nom]?.(k);
}

// Le rythme de la disco : grosse caisse sur chaque temps, basse entre deux.
export function rythme(temps, combien) {
  if (!allumes || !sortie || sortie.state !== "running") return;
  for (let i = 0; i < combien; i++) {
    note(140, 42, i * temps, .15, { force: .32 });
    note([110, 131, 98, 147][(i >> 1) % 4], 110, i * temps + temps / 2, .12, { type: "square", force: .045 });
    if (i % 4 === 3) note(880, 660, i * temps + temps * .75, .09, { type: "triangle", force: .05 });
  }
}
