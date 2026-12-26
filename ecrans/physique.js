// Les lois du petit monde : une seule pesanteur, des chocs qui perdent de l'énergie, l'air qui freine, l'effet qui dévie.
// Rien ici ne touche à l'écran : le même calcul sert à faire voler la balle et à viser. On y lit donc l'avenir d'un lancer.
// Repère de l'écran : y descend. w : rotation en radians par seconde, positive dans le sens des aiguilles d'une montre.

export const G = 1400; // px/s², pour la balle comme pour les personnages
export const PAS = 1 / 240;
const { abs, sqrt, hypot, sin, cos, min, max, sign, exp } = Math;
const INERTIE = 2 / 3; // une balle creuse
export const REPOS = 26; // en dessous, elle ne rebondit plus : elle se pose

// Les balles qu'on peut choisir. e : ce que le rebond rend. air : ce que l'air freine. effet : comme elle tourne en l'air. roule : ce que le sol freine.
export const BALLES = {
  basket: { e: .74, mu: .55, air: 1.3e-4, effet: .008, roule: 62 },
  foot: { e: .66, mu: .45, air: 1.9e-4, effet: .012, roule: 78 },
  plage: { e: .6, mu: .3, air: 1.9e-3, effet: .02, roule: 96 },
  super: { e: .9, mu: .7, air: .6e-4, effet: .004, roule: 34 },
};

// Un choc sur une surface de normale n (de la surface vers la balle), qui bouge elle-même à (ux, uy).
// Le frottement échange de la vitesse contre de la rotation : c'est lui qui fait rouler, et qui fait mordre un effet.
export function choc(b, nx, ny, e, mu, ux = 0, uy = 0) {
  const vx = b.vx - ux, vy = b.vy - uy, vn = vx * nx + vy * ny;
  if (vn >= 0) return 0;
  const rebond = -vn < REPOS ? 0 : e, jn = -(1 + rebond) * vn, tx = -ny, ty = nx;
  const glisse = vx * tx + vy * ty + b.w * b.r * (ny * tx - nx * ty);
  const jt = max(-mu * jn, min(mu * jn, -glisse * INERTIE / (1 + INERTIE)));
  b.vx += jn * nx + jt * tx;
  b.vy += jn * ny + jt * ty;
  b.w += (ny * tx - nx * ty) * jt / (INERTIE * b.r);
  return -vn;
}

// Un corps : un rectangle aux coins ronds, posé sur (x, bas), penché de a radians. Rend le contact le plus proche, ou rien.
export function toucheCorps(b, c) {
  const ca = cos(c.a || 0), sa = sin(c.a || 0), X = b.x - c.x, Y = b.y - c.bas;
  const lx = X * ca + Y * sa, ly = -X * sa + Y * ca + c.haut / 2, rc = min(c.rond, c.demi), qx = abs(lx) - (c.demi - rc), qy = abs(ly) - (c.haut / 2 - rc);
  const dehors = hypot(max(qx, 0), max(qy, 0)), d = dehors + min(max(qx, qy), 0) - rc;
  if (d >= b.r) return null;
  let nx, ny;
  if (dehors > 1e-6) { nx = max(qx, 0) / dehors * (sign(lx) || 1); ny = max(qy, 0) / dehors * (sign(ly) || -1); }
  else if (qx > qy) { nx = sign(lx) || 1; ny = 0; }
  else { nx = 0; ny = sign(ly) || -1; }
  return { nx: nx * ca - ny * sa, ny: nx * sa + ny * ca, creux: b.r - d };
}

// Un pas de temps. monde : { sol, gauche, droite, corps }, sol est la hauteur du centre quand la balle est par terre.
// dit(quoi, force, nx, ny, corps) : appelé à chaque choc.
export function avancer(b, monde, dt = PAS, dit) {
  const g = b.g || G, m = b.matiere, v = hypot(b.vx, b.vy), auSol = b.y >= monde.sol - .01 && b.vy === 0;
  if (!auSol) {
    b.vx += (-m.air * v * b.vx - m.effet * b.w * b.vy) * dt;
    b.vy += (g - m.air * v * b.vy + m.effet * b.w * b.vx) * dt;
    b.w *= exp(-.25 * dt);
  } else {
    const glisse = b.vx - b.w * b.r, f = m.mu * g * dt; // elle dérape, puis elle roule
    if (abs(glisse) > f * (1 + 1 / INERTIE)) { b.vx -= sign(glisse) * f; b.w += sign(glisse) * f / (INERTIE * b.r); }
    else { b.vx -= glisse * INERTIE / (1 + INERTIE); b.w = b.vx / b.r; }
    const frein = (m.roule + abs(b.vx) * .22) * dt;
    b.vx = abs(b.vx) <= frein ? 0 : b.vx - sign(b.vx) * frein;
    if (!b.vx) b.w = 0;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.y > monde.sol) {
    b.vy = sqrt(max(0, b.vy * b.vy - 2 * g * (b.y - monde.sol))); // la vitesse au moment exact du contact, pas après
    b.y = monde.sol;
    const f = choc(b, 0, -1, m.e, m.mu);
    if (f < REPOS) b.vy = 0;
    if (f > 0) dit?.("sol", f, 0, -1);
  }
  for (const [mur, n] of [[monde.gauche, 1], [monde.droite, -1]]) if (n > 0 ? b.x < mur : b.x > mur) {
    b.x = mur;
    const f = choc(b, n, 0, m.e * .96, m.mu * .7);
    if (f > 0) dit?.("mur", f, n, 0);
  }
  for (const c of monde.corps || []) {
    const t = toucheCorps(b, c);
    if (!t) continue;
    const recule = min(t.creux, 2.4); // on la repousse sans la téléporter
    b.x += t.nx * recule;
    b.y = min(monde.sol, b.y + t.ny * recule);
    const f = choc(b, t.nx, t.ny, m.e * .78, m.mu * .8, c.vx || 0, c.vy || 0);
    if (f > 0) dit?.("corps", f, t.nx, t.ny, c);
  }
  return b;
}

// Joue la suite sans rien montrer. voir(b, t) rend vrai pour arrêter.
export function prevoir(depart, monde, duree, voir, pas = PAS) {
  const b = { ...depart };
  b.sols = b.murs = 0;
  const note = q => { if (q === "sol") b.sols++; else if (q === "mur") b.murs++; };
  for (let t = pas; t <= duree + 1e-9; t += pas) { avancer(b, monde, pas, note); if (voir?.(b, t)) return { b, t, vu: true }; }
  return { b, t: duree, vu: false };
}

// Viser : la vitesse de départ qui amène la balle en (but.x, but.y) au bout de duree, ou d'une durée proche.
// rebonds : autant de fois par terre en route. mur : elle passe d'abord par la bande. w : l'effet donné par la main.
// force : la vitesse verticale la plus haute permise au départ ; positive, elle est tapée vers le bas.
export function viser(depart, but, monde, { duree = .7, rebonds = 0, mur = 0, w = 0, force = -900 } = {}) {
  const vide = { ...monde, corps: [] }, b0 = { ...depart, w }, dx = but.x - b0.x;
  if (!rebonds && !mur) { // droit au but : la parabole, puis on corrige l'air et l'effet
    let vx = dx / duree, vy = (but.y - b0.y) / duree - G * duree / 2, ex = 0, ey = 0;
    const n = max(1, Math.round(duree / PAS)), T = n * PAS;
    for (let i = 0; i < 16; i++) {
      const { b } = prevoir({ ...b0, vx, vy }, { ...vide, sol: 1e5, gauche: -1e5, droite: 1e5 }, T);
      ex = but.x - b.x; ey = but.y - b.y;
      if (hypot(ex, ey) < .3) break;
      vx += ex / T; vy += ey / T;
    }
    return hypot(ex, ey) < 6 ? { vx, vy, w, duree: T, ecart: hypot(ex, ey) } : null;
  }
  // Avec un rebond, on essaie plusieurs hauteurs de lancer. Pour chacune, on règle la direction, et on garde celle qui arrive à l'heure.
  const paroi = mur > 0 ? monde.droite : monde.gauche, long = mur ? abs(paroi - b0.x) + abs(paroi - but.x) / .7 : abs(dx), sens = mur || sign(dx) || 1;
  const essai = (vx, vy, pas) => {
    let y0 = b0.y;
    const r = prevoir({ ...b0, vx, vy }, vide, min(2.6, duree * 2), b => { const oui = b.sols > rebonds || (b.sols === rebonds && (!mur || b.murs) && b.vy > 0 && y0 < but.y && b.y >= but.y); y0 = b.y; return oui; }, pas);
    return r.vu && r.b.sols === rebonds ? { t: r.t, e: r.b.x - but.x } : null;
  };
  // Pour une hauteur de lancer, la vitesse qui tombe au bon endroit.
  const regler = (vx, vy, pas, tours) => {
    let r = essai(vx, vy, pas);
    if (!r) for (const k of [1, .8, 1.25, .6]) if ((r = essai(sens * long / duree * k, vy, pas))) { vx = sens * long / duree * k; break; }
    if (!r) return null;
    let pente = r.t;
    for (let i = 0; i < tours && abs(r.e) > .5; i++) {
      const v = vx - max(-300, min(300, r.e / pente)), q = essai(v, vy, pas);
      if (!q) break;
      if (abs(v - vx) > .01 && abs(q.e - r.e) > .01) pente = (q.e - r.e) / (v - vx);
      if (abs(pente) < .05) break;
      vx = v; r = q;
    }
    return { ...r, vx, vy };
  };
  // On dégrossit à grands pas, puis on ne calcule finement que les meilleures pistes : un vieux téléphone n'y voit rien.
  const pistes = [];
  for (let vy = force, vx = sens * long / duree; vy <= 900; vy += 80) {
    const r = regler(vx, vy, PAS * 4, 3);
    if (r) { vx = r.vx; pistes.push({ note: abs(r.t - duree) + min(2, abs(r.e) / 60), vx, vy }); }
  }
  let mieux = null;
  chercher: for (const p of pistes.sort((a, b) => a.note - b.note).slice(0, 4)) for (const d of [0, -40, 40]) {
    const r = regler(p.vx, p.vy + d, PAS, 8);
    if (!r) continue;
    const note = abs(r.t - duree) + (abs(r.e) > 4 ? 9 : 0);
    if (!mieux || note < mieux.note) mieux = { note, vx: r.vx, vy: r.vy, w, duree: r.t, ecart: abs(r.e) };
    if (mieux.note < .045) break chercher;
  }
  return mieux && mieux.ecart <= 4 ? mieux : null;
}

// Où et quand quelqu'un placé en x, qui court à « vitesse », peut-il cueillir la balle à portée de main ?
export function intercepter(b, monde, { x, vitesse, bas, haut, portee }, duree = 2.4) {
  const r = prevoir(b, { ...monde, corps: [] }, duree, (q, t) => t > .1 && q.y > haut && q.y < bas && abs(q.x - x) <= portee + vitesse * max(0, t - .12));
  return r.vu ? { x: r.b.x, y: r.b.y, t: r.t } : null;
}

// Rouler : la vitesse de départ, au ras du sol, pour être en x au bout de duree, ou pour s'y arrêter pile si duree est absente.
export function rouler(depart, x, monde, duree) {
  const vide = { ...monde, corps: [], gauche: -1e5, droite: 1e5 }, sens = sign(x - depart.x) || 1, d = abs(x - depart.x);
  const ou = v => abs(prevoir({ ...depart, y: monde.sol, vx: sens * v, vy: 0, w: sens * v / depart.r }, vide, duree || 14, b => b.vx === 0).b.x - depart.x);
  let a = 0, b = 3000;
  for (let i = 0; i < 15; i++) { const v = (a + b) / 2; if (ou(v) < d) a = v; else b = v; }
  return { vx: sens * b, vy: 0, w: sens * b / depart.r, duree };
}
