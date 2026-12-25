// Lecteur de codes QR. Safari n'en propose pas aux pages web, alors il est fait ici (norme ISO 18004) :
// trouver les trois carrés, redresser l'image, lire les points, puis réparer ce qui a été mal vu.

// Pour chaque version de 1 à 40 : octets de correction par bloc (en base 36), puis nombre de blocs.
const NIVEAUX = [
  ["agqiogimmqummoossqqqqsssssssssssssssssss", "1 1 1 2 2 4 4 4 5 5 5 8 9 9 10 10 11 13 14 16 17 17 18 20 21 23 25 26 28 29 31 33 35 37 38 40 43 45 47 49"],
  ["7afkqikouikoqumosussssuuqsuuuuuuuuuuuuuu", "1 1 1 1 1 2 2 2 2 4 4 4 4 4 6 6 6 6 7 8 8 9 9 10 12 12 12 13 14 15 16 17 18 19 19 20 21 22 24 25"],
  ["hsmgmsqqososmooussqsuouuuuuuuuuuuuuuuuuu", "1 1 2 4 4 4 5 6 8 8 11 11 16 16 18 16 19 21 25 25 25 34 30 32 35 37 40 42 45 48 51 54 57 60 63 66 70 74 77 81"],
  ["dmiqioimkosqokuossqusuuuusuuuuuuuuuuuuuu", "1 1 2 2 4 4 6 6 8 8 8 10 12 16 12 17 16 18 21 20 23 23 25 27 29 34 34 35 38 40 43 45 48 51 53 56 59 62 65 68"],
].map(([c, n]) => ({ correction: [...c].map(x => parseInt(x, 36)), blocs: n.split(" ").map(Number) })); // dans l'ordre M, L, H, Q de la norme

// ------------------------------------------------------------------ réparer (Reed-Solomon)

const EXP = new Uint8Array(510), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
const fois = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
const inverse = a => EXP[255 - LOG[a]];

function syndromes(bloc, n) {
  return Array.from({ length: n }, (_, j) => bloc.reduce((v, c) => fois(v, EXP[j]) ^ c, 0));
}
function reparer(bloc, n) {
  const s = syndromes(bloc, n);
  if (!s.some(Boolean)) return true;
  let c = [1], avant = [1], l = 0, m = 1, d0 = 1; // Berlekamp-Massey : le polynôme qui désigne les erreurs
  for (let k = 0; k < n; k++) {
    let d = s[k];
    for (let i = 1; i <= l; i++) d ^= fois(c[i] || 0, s[k - i]);
    if (!d) { m++; continue; }
    const copie = c.slice(), q = fois(d, inverse(d0));
    for (let i = 0; i < avant.length; i++) c[i + m] = (c[i + m] || 0) ^ fois(q, avant[i] || 0);
    if (2 * l <= k) { l = k + 1 - l; avant = copie; d0 = d; m = 1; } else m++;
  }
  if (2 * l > n) return false;
  c = Array.from(c, x => x || 0);
  const omega = Array.from({ length: n }, (_, k) => c.reduce((v, x, i) => i <= k ? v ^ fois(x, s[k - i]) : v, 0));
  const en = (p, x) => p.reduceRight((v, a) => fois(v, x) ^ a, 0);
  let trouvees = 0;
  for (let p = 0; p < bloc.length; p++) {
    const x = EXP[(255 - p % 255) % 255];
    if (en(c, x)) continue;
    const pente = en(c.map((a, i) => i % 2 ? a : 0).slice(1), x);
    if (!pente) return false;
    bloc[bloc.length - 1 - p] ^= fois(EXP[p % 255], fois(en(omega, x), inverse(pente)));
    trouvees++;
  }
  return trouvees === l && !syndromes(bloc, n).some(Boolean);
}

// ------------------------------------------------------------------ des points au texte

const MASQUES = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2,
  (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2,
];
const FORMATS = Array.from({ length: 32 }, (_, d) => {
  let r = d;
  for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537;
  return (d << 10 | r) ^ 0x5412;
});
const ecart = (a, b) => { let n = 0; for (let x = a ^ b; x; x &= x - 1) n++; return n; };

function alignements(v) {
  if (v === 1) return [];
  const n = (v / 7 | 0) + 2, pas = v === 32 ? 26 : Math.ceil((4 * v + 4) / (2 * n - 2)) * 2, p = [6];
  for (let i = 0; i < n - 1; i++) p.splice(1, 0, 4 * v + 10 - i * pas);
  return p;
}
function reserves(v) {
  const n = 4 * v + 17, r = new Uint8Array(n * n), a = alignements(v), fin = a.length - 1;
  const bloc = (x0, y0, l, h) => { for (let y = y0; y < y0 + h; y++) r.fill(1, y * n + x0, y * n + x0 + l); };
  bloc(0, 0, 9, 9); bloc(n - 8, 0, 8, 9); bloc(0, n - 8, 9, 8);
  bloc(6, 0, 1, n); bloc(0, 6, n, 1);
  if (v > 6) { bloc(n - 11, 0, 3, 6); bloc(0, n - 11, 6, 3); }
  a.forEach((y, j) => a.forEach((x, i) => { if (!(i === 0 && j === 0 || i === 0 && j === fin || i === fin && j === 0)) bloc(x - 2, y - 2, 5, 5); }));
  return r;
}

function lireSegments(octets, v) {
  let i = 0;
  const total = octets.length * 8, sortie = [], ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
  const bits = n => { let x = 0; for (; n--; i++) x = x << 1 | octets[i >> 3] >> 7 - (i & 7) & 1; return x; };
  const ecrire = t => sortie.push(...[...t].map(c => c.charCodeAt(0)));
  const rang = v < 10 ? 0 : v < 27 ? 1 : 2;
  while (total - i >= 4) {
    const mode = bits(4);
    if (!mode) break;
    if (mode === 7) { const b = bits(8); bits(b < 128 ? 0 : b < 192 ? 8 : 16); continue; }
    if (mode === 3) { bits(16); continue; }
    if (mode === 5) continue;
    if (mode === 9) { bits(8); continue; }
    const large = { 1: [10, 12, 14], 2: [9, 11, 13], 4: [8, 16, 16] }[mode]?.[rang];
    if (!large) return null; // écriture japonaise, ou réservé
    let n = bits(large);
    if (n * { 1: 10 / 3, 2: 5.5, 4: 8 }[mode] > total - i + 1) return null;
    if (mode === 4) while (n--) sortie.push(bits(8));
    else if (mode === 2) { for (; n > 1; n -= 2) { const x = bits(11); ecrire((ALNUM[x / 45 | 0] || "") + ALNUM[x % 45]); } if (n) ecrire(ALNUM[bits(6)] || ""); }
    else { for (; n > 2; n -= 3) ecrire(String(bits(10)).padStart(3, "0")); if (n) ecrire(String(bits(n === 2 ? 7 : 4)).padStart(n, "0")); }
  }
  return new TextDecoder().decode(new Uint8Array(sortie));
}

// points : n × n, 1 pour un point sombre.
export function lirePoints(points, n) {
  const v = (n - 17) / 4, en = (x, y) => points[y * n + x];
  let f1 = 0, f2 = 0;
  for (let i = 0; i < 15; i++) {
    f1 |= (i < 6 ? en(8, i) : i < 8 ? en(8, i + 1) : i === 8 ? en(7, 8) : en(14 - i, 8)) << i;
    f2 |= (i < 8 ? en(n - 1 - i, 8) : en(8, n - 15 + i)) << i;
  }
  const loin = FORMATS.map(f => Math.min(ecart(f, f1), ecart(f, f2))), pres = Math.min(...loin);
  if (pres > 3) return null;
  const format = loin.indexOf(pres), { correction, blocs } = NIVEAUX[format >> 3], masque = MASQUES[format & 7], pris = reserves(v), brut = [];
  let octet = 0, k = 0;
  for (let droite = n - 1; droite > 0; droite -= 2) {
    if (droite === 6) droite = 5;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const x = droite - j, y = (droite + 1 & 2) ? i : n - 1 - i;
      if (pris[y * n + x]) continue;
      octet = octet << 1 | en(x, y) ^ (masque(x, y) ? 0 : 1);
      if (++k % 8 === 0) { brut.push(octet); octet = 0; }
    }
  }
  const nb = blocs[v - 1], nc = correction[v - 1], courts = nb - brut.length % nb, long = brut.length / nb | 0;
  const paquets = Array.from({ length: nb }, () => []);
  let p = 0;
  for (let i = 0; i <= long; i++) for (let j = 0; j < nb; j++) if (i !== long - nc || j >= courts) paquets[j].push(brut[p++]);
  if (!paquets.every(b => reparer(b, nc))) return null;
  return lireSegments(paquets.flatMap(b => b.slice(0, -nc)), v);
}

// ------------------------------------------------------------------ de l'image aux points

// Sombre ou clair ? Chaque point est comparé à ses voisins : une ombre ou un reflet ne trompe pas le lecteur.
function noircir(g, l, h, fenetre) {
  const s = new Uint32Array((l + 1) * (h + 1)), b = new Uint8Array(l * h), r = Math.max(4, fenetre >> 1);
  for (let y = 0; y < h; y++) for (let x = 0, t = 0; x < l; x++) { t += g[y * l + x]; s[(y + 1) * (l + 1) + x + 1] = s[y * (l + 1) + x + 1] + t; }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r) * (l + 1), y1 = Math.min(h, y + r + 1), Y1 = y1 * (l + 1), dy = y1 - Math.max(0, y - r);
    for (let x = 0; x < l; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(l, x + r + 1);
      b[y * l + x] = (g[y * l + x] + 5) * (x1 - x0) * dy < (s[Y1 + x1] - s[Y1 + x0] - s[y0 + x1] + s[y0 + x0]) * .98 ? 1 : 0;
    }
  }
  return b;
}

// Un carré de repère, coupé par son milieu, donne toujours sombre, clair, sombre, clair, sombre dans les proportions 1 1 3 1 1.
function module5(a, b, c, d, e) {
  const m = (a + b + c + d + e) / 7, t = m * .72;
  return m >= 1 && Math.abs(a - m) < t && Math.abs(b - m) < t && Math.abs(c - 3 * m) < 2.2 * t && Math.abs(d - m) < t && Math.abs(e - m) < t ? m : 0;
}
function couper(b, l, h, x, y, dx, dy) {
  const cote = s => {
    const n = [0, 0, 0];
    let i = s > 0 ? 1 : 0;
    for (let k = 0; k < 3; k++) for (; ; i++) {
      const X = x + s * i * dx, Y = y + s * i * dy;
      if (X < 0 || Y < 0 || X >= l || Y >= h || b[Y * l + X] !== (k === 1 ? 0 : 1)) break;
      n[k]++;
    }
    return n;
  };
  const [a, c] = [cote(-1), cote(1)];
  return { m: module5(a[2], a[1], a[0] + c[0], c[1], c[2]), milieu: (c[0] - a[0] + 1) / 2 };
}
function reperes(b, l, h) {
  const trouves = [], pas = Math.max(1, h / 320 | 0);
  for (let y = pas; y < h; y += pas) {
    const n = [0, 0, 0, 0, 0];
    let sombre = 0;
    for (let x = 0; x <= l; x++) {
      const p = x < l ? b[y * l + x] : 0;
      if (p === sombre) { n[4]++; continue; }
      if (sombre && module5(...n)) {
        let cx = Math.floor(x - n[4] - n[3] - n[2] / 2);
        const v = couper(b, l, h, cx, y, 0, 1);
        if (v.m) {
          const cy = y + v.milieu, u = couper(b, l, h, cx, Math.min(h - 1, Math.floor(cy)), 1, 0);
          if (u.m && u.m < 2.2 * v.m && v.m < 2.2 * u.m) {
            cx += u.milieu;
            const m = (u.m + v.m) / 2, deja = trouves.find(t => Math.hypot(t.x - cx, t.y - cy) < 2 * Math.max(m, t.m));
            if (deja) { const k = ++deja.n; deja.x += (cx - deja.x) / k; deja.y += (cy - deja.y) / k; deja.m += (m - deja.m) / k; }
            else trouves.push({ x: cx, y: cy, m, n: 1 });
          }
        }
      }
      n.shift();
      n.push(1);
      sombre = p;
    }
  }
  return trouves.sort((p, q) => q.n - p.n).slice(0, 12);
}
const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

function trios(points) {
  const sortie = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) for (let k = j + 1; k < points.length; k++) {
    const t = [points[i], points[j], points[k]], tailles = t.map(p => p.m), m = Math.max(...tailles);
    if (m > 2.2 * Math.min(...tailles)) continue;
    const c = [distance(t[1], t[2]), distance(t[0], t[2]), distance(t[0], t[1])], coin = c.indexOf(Math.max(...c)); // le coin fait face au plus grand côté
    const [a, b2] = c.filter((_, n) => n !== coin), g = c[coin], note = Math.abs(a - b2) / Math.max(a, b2) + Math.abs(g * g - a * a - b2 * b2) / (g * g);
    if (note > 1 || Math.min(a, b2) < 8 * m) continue;
    const o = t[coin];
    let [p, q] = t.filter((_, n) => n !== coin);
    if ((p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x) < 0) [p, q] = [q, p];
    sortie.push({ o, p, q, note });
  }
  return sortie.sort((a, b) => a.note - b.note).slice(0, 5);
}

// Largeur d'un point, mesurée du centre d'un repère vers un autre, des deux côtés : sept points en tout.
function largeur(b, l, h, de, vers) {
  const d = distance(de, vers), ux = (vers.x - de.x) / d, uy = (vers.y - de.y) / d;
  let somme = 0, cotes = 0;
  for (const s of [1, -1]) {
    let etat = 0;
    for (let i = 0; i < d; i += .5) {
      const x = Math.floor(de.x + s * i * ux), y = Math.floor(de.y + s * i * uy);
      if (x < 0 || y < 0 || x >= l || y >= h) break;
      if (b[y * l + x] !== (etat === 1 ? 0 : 1) && ++etat === 3) { somme += i; cotes++; break; }
    }
  }
  return cotes ? somme / cotes / 3.5 : de.m;
}

// La transformation qui envoie quatre points de la grille sur quatre points de l'image.
function redresser(de, vers) {
  const m = de.flatMap(([x, y], i) => { const [u, v] = vers[i]; return [[x, y, 1, 0, 0, 0, -x * u, -y * u, u], [0, 0, 0, x, y, 1, -x * v, -y * v, v]]; });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let i = c + 1; i < 8; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (Math.abs(m[p][c]) < 1e-9) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let i = 0; i < 8; i++) if (i !== c) { const f = m[i][c] / m[c][c]; if (f) for (let j = c; j < 9; j++) m[i][j] -= f * m[c][j]; }
  }
  const [a, b, c, d, e, f, g, h] = m.map((x, i) => x[8] / x[i]);
  return (x, y) => { const w = g * x + h * y + 1; return [(a * x + b * y + c) / w, (d * x + e * y + f) / w]; };
}

// Le petit carré du quatrième coin dit combien l'image est penchée.
function quatrieme(b, l, h, o, ux, uy, n) {
  const x0 = o.x + (ux[0] + uy[0]) * (n - 10), y0 = o.y + (ux[1] + uy[1]) * (n - 10), rayon = Math.min(9, 2.4 + n * .09);
  const note = (x, y) => {
    let s = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const X = Math.floor(x + i * ux[0] + j * uy[0]), Y = Math.floor(y + i * ux[1] + j * uy[1]), p = X < 0 || Y < 0 || X >= l || Y >= h ? 0 : b[Y * l + X];
      if (p === (Math.max(Math.abs(i), Math.abs(j)) === 1 ? 0 : 1)) s++;
    }
    return s;
  };
  const vus = [];
  for (let j = -rayon; j <= rayon; j += .34) for (let i = -rayon; i <= rayon; i += .34) {
    const x = x0 + i * ux[0] + j * uy[0], y = y0 + i * ux[1] + j * uy[1], s = note(x, y);
    if (s > 20) vus.push({ x, y, s, d: Math.hypot(i, j) });
  }
  if (!vus.length) return null;
  const haut = Math.max(...vus.map(v => v.s)), chef = vus.filter(v => v.s === haut).sort((p, q) => p.d - q.d)[0], point = Math.hypot(...ux);
  const autour = vus.filter(v => v.s === haut && distance(v, chef) < 1.3 * point);
  return [autour.reduce((s, v) => s + v.x, 0) / autour.length, autour.reduce((s, v) => s + v.y, 0) / autour.length];
}

function lireTrio(b, l, h, { o, p, q }) {
  const m = [largeur(b, l, h, o, p), largeur(b, l, h, p, o), largeur(b, l, h, o, q), largeur(b, l, h, q, o)];
  const mesure = ((distance(o, p) * 2 / (m[0] + m[1]) + distance(o, q) * 2 / (m[2] + m[3])) / 2 + 7 - 17) / 4, v0 = Math.round(mesure);
  let coins = null;
  for (const v of [v0, mesure > v0 ? v0 + 1 : v0 - 1, mesure > v0 ? v0 - 1 : v0 + 1]) {
    if (v < 1 || v > 40) continue;
    const n = 4 * v + 17, ux = [(p.x - o.x) / (n - 7), (p.y - o.y) / (n - 7)], uy = [(q.x - o.x) / (n - 7), (q.y - o.y) / (n - 7)];
    const droit = [p.x + q.x - o.x, p.y + q.y - o.y], petit = v > 1 && quatrieme(b, l, h, o, ux, uy, n);
    for (const [bout, a] of petit ? [[petit, n - 6.5], [droit, n - 3.5]] : [[droit, n - 3.5]]) {
      const t = redresser([[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], [a, a]], [[o.x, o.y], [p.x, p.y], [q.x, q.y], bout]);
      if (!t) continue;
      const bords = [[0, 0], [n, 0], [n, n], [0, n]].map(c => t(...c)), points = new Uint8Array(n * n);
      coins ||= bords;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let s = 0;
        for (const [i, j] of [[.5, .5], [.32, .5], [.68, .5], [.5, .32], [.5, .68]]) {
          const [X, Y] = t(x + i, y + j), u = Math.floor(X), w = Math.floor(Y);
          if (u >= 0 && w >= 0 && u < l && w < h) s += b[w * l + u];
        }
        points[y * n + x] = s > 2 ? 1 : 0;
      }
      const texte = lirePoints(points, n);
      if (texte) return { texte, coins: bords };
    }
  }
  return { texte: null, coins };
}

export function griser(rvba, n = rvba.length / 4) {
  const g = new Uint8Array(n);
  for (let i = 0; i < n; i++) g[i] = (rvba[4 * i] * 77 + rvba[4 * i + 1] * 150 + rvba[4 * i + 2] * 29) >> 8;
  return g;
}

// Le grain d'une photo prise dans le noir : chaque point devient la moyenne de ses voisins.
function lisser(g, l, h) {
  const s = Uint8Array.from(g);
  for (let y = 1; y < h - 1; y++) for (let i = y * l + 1, fin = i + l - 2; i < fin; i++) {
    s[i] = (g[i - l - 1] + g[i - l + 1] + g[i + l - 1] + g[i + l + 1] + 2 * (g[i - l] + g[i - 1] + g[i + 1] + g[i + l]) + 4 * g[i]) >> 4;
  }
  return s;
}

// Plusieurs façons de regarder la même image : la caméra en change à chaque coup d'œil, une photo les essaie toutes.
export const REGARDS = [[6, false], [6, true], [3, true], [12, false]];

// g : l × h niveaux de gris. Rend { texte, coins }, ou { texte: null, coins } si un code est vu sans être lisible, ou null.
export function lireQR(g, l, h, [part, doux] = REGARDS[0]) {
  const b = noircir(doux ? lisser(g, l, h) : g, l, h, Math.max(l, h) / part | 0);
  let vu = null;
  for (const t of trios(reperes(b, l, h))) {
    const r = lireTrio(b, l, h, t);
    if (r.texte) return r;
    if (t.note < .35) vu ||= r;
  }
  return vu;
}
