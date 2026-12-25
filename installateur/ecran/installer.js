// L'installateur : une balle qui passe du téléphone à l'ordinateur pendant que les fichiers se posent.

const $ = id => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const svg = (nom, a = {}, ...enfants) => { const e = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...enfants); return e; };
const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cle = new URLSearchParams(location.search).get("cle");
const demander = (chemin, corps) => fetch(chemin, { method: corps ? "POST" : "GET", body: corps && JSON.stringify(corps), headers: { "X-Cle": cle }, cache: "no-store" }).then(r => r.json());

// ------------------------------------------------------------ les deux visages

class Tete {
  constructor(g, ecart, l, h) {
    this.g = g;
    const oeil = x => svg("rect", { class: "oeil", x: x - l / 2, y: -h / 2 - 10, width: l, height: h, rx: l / 2 }), arc = x => svg("path", { class: "arc", d: `M${x - l * .75} -4Q${x} ${-h * .72} ${x + l * .75} -4` });
    this.yeux = svg("g", {}, oeil(-ecart), oeil(ecart));
    this.yeux.style.transformOrigin = "0 -10px";
    this.bouche = svg("path", { class: "bouche" });
    this.visage = svg("g", {}, this.yeux, arc(-ecart), arc(ecart), this.bouche);
    g.append(this.visage);
    this.x = this.y = 0;
    this.sourire = this.cible = 8;
    this.cligner();
  }
  async cligner() {
    for (;;) {
      await new Promise(r => setTimeout(r, 1800 + Math.random() * 3800));
      if (!document.hidden && !calme) this.yeux.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(.08)" }, { transform: "scaleY(1)" }], 180);
    }
  }
  humeur(nom) { this.cible = { calme: 8, joie: 15, triste: -8, etonne: 2 }[nom]; this.g.classList.toggle("joie", nom === "joie"); }
  vers(dx, dy, dt) {
    const d = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * 11);
    this.x += (dx / d * 13 - this.x) * k;
    this.y += (dy / d * 9 - this.y) * k;
    this.sourire += (this.cible - this.sourire) * k;
    this.visage.setAttribute("transform", `translate(${this.x.toFixed(1)} ${this.y.toFixed(1)})`);
    this.bouche.setAttribute("d", `M-14 ${27 - this.sourire / 3}Q0 ${(27 + this.sourire).toFixed(1)} 14 ${27 - this.sourire / 3}`);
  }
}
const TEL = [413, 386], PC = [1201, 410], tel = new Tete($("telephone"), 23, 15, 31), pc = new Tete($("ordinateur"), 32, 19, 39);

// ------------------------------------------------------------ la balle

const A = [514, 330], B = [1080, 356], HAUT = 168;
const arc = t => [A[0] + (B[0] - A[0]) * t, (1 - t) * A[1] + t * B[1] - 4 * HAUT * t * (1 - t)];
const NB = 25;
$("points").append(...Array.from({ length: NB }, (_, i) => { const [cx, cy] = arc((i + 1) / (NB + 1)); return svg("circle", { cx, cy, r: 4.4 }); }));
$("traine").append(...Array.from({ length: 9 }, (_, i) => svg("circle", { r: 19 - i * 1.9, opacity: .26 - i * .027 })));
const traces = [];
let mode = "attente", t = 0, sens = 1, repos = 1, sol = 0, avant = performance.now();

function attraper(tete) {
  tete.g.animate([{ translate: "0 0" }, { translate: "0 7px" }, { translate: "0 -3px" }, { translate: "0 0" }], { duration: 420, easing: "ease-out" });
  if (mode !== "triste") { tete.humeur("joie"); setTimeout(() => { if (mode === "travail" || mode === "attente") tete.humeur("calme"); }, 460); }
}
function image(maintenant) {
  const dt = Math.min(.05, (maintenant - avant) / 1000);
  avant = maintenant;
  let x, y;
  if (mode === "triste" || mode === "porte") { // la balle attend au milieu : par terre, ou en l'air pour la question de Windows
    const [mx, my] = mode === "triste" ? [797, 531] : [797, 176 + Math.sin(maintenant / 480) * 10];
    sol += (1 - sol) * Math.min(1, dt * 5);
    const [ax, ay] = arc(t);
    x = ax + (mx - ax) * sol; y = ay + (my - ay) * sol;
  } else {
    sol += (0 - sol) * Math.min(1, dt * 6);
    if (repos > 0) repos -= dt;
    else {
      t += sens * dt / (mode === "travail" ? .92 : 1.25);
      if (t >= 1 || t <= 0) { t = t >= 1 ? 1 : 0; sens = -sens; repos = mode === "travail" ? .1 : 1.7; attraper(t ? pc : tel); }
    }
    [x, y] = arc(t);
    if (sol > .01) { x += (797 - x) * sol; y += (176 - y) * sol; }
  }
  $("balle").setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  $("ombre").setAttribute("cx", x.toFixed(1));
  $("ombre").setAttribute("opacity", Math.max(0, .5 - (531 - y) / 640).toFixed(2));
  traces.unshift([x, y]);
  traces.length = Math.min(traces.length, 20);
  [...$("traine").children].forEach((c, i) => { const p = traces[(i + 1) * 2] || [x, y]; c.setAttribute("cx", p[0]); c.setAttribute("cy", p[1]); });
  tel.vers(x - TEL[0], y - TEL[1], dt);
  pc.vers(x - PC[0], y - PC[1], dt);
  if (!calme) requestAnimationFrame(image);
}
function jouer(nom) {
  if (nom === mode) return;
  mode = nom;
  for (const q of [tel, pc]) q.humeur({ triste: "triste", porte: "etonne", fini: "joie" }[nom] || "calme");
  if (calme) image(performance.now());
}
function fete() {
  if (calme) return;
  const r = $("scene").getBoundingClientRect(), couleurs = ["#ffc93c", "#ff9f7d", "#93a4ff", "#69e2b2", "#ff93c6"], h = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 110; i++) {
    const c = document.createElement("i"), a = h(-2.7, -.44), v = h(140, 440), d = `translate(${r.width / 2}px, ${r.height * .46}px)`, x = Math.cos(a) * v, y = Math.sin(a) * v;
    c.className = "confetti";
    c.style.cssText = `background:${couleurs[i % 5]};width:${h(6, 10)}px;height:${h(8, 15)}px`;
    document.body.append(c);
    c.animate([{ transform: d, opacity: 1 }, { transform: `${d} translate(${x}px, ${y}px) rotate(${h(-300, 300)}deg)`, opacity: 1, offset: .4, easing: "ease-in" }, { transform: `${d} translate(${x * 1.35}px, ${y + 620}px) rotate(${h(-800, 800)}deg)`, opacity: 0 }],
      { duration: h(1700, 2900), easing: "cubic-bezier(.15, .7, .4, 1)" }).finished.then(() => c.remove());
  }
}
image(avant);

// ------------------------------------------------------------ ce que dit l'installateur

let phase = "", affiche = 0, part = 0;
const lier = s => s.replace(/ ([?!:;%»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
const dire = (id, texte) => { $(id).textContent = lier(texte); };

function accueil(e) {
  if (e.mode === "retirer") {
    dire("titre", "Retirer Sabi Pass Pass ?");
    dire("phrase", "Les photos et les fichiers que tu as reçus restent où ils sont.");
    dire("oui", "Retirer");
    dire("note", "");
    document.title = "Retirer Sabi Pass Pass";
    $("non").hidden = $("garder").hidden = false;
    $("choix").hidden = true;
    return jouer("triste");
  }
  dire("phrase", e.deja ? "Une nouvelle version est prête. Ta conversation et tes téléphones restent en place." : e.reprise ? "Ta conversation, ton code et tes téléphones sont repris tels quels. Rien à rescanner." : "Tes fichiers passent du téléphone au PC, et du PC au téléphone. Sans câble.");
  dire("oui", e.deja ? "Mettre à jour" : "Installer");
  dire("note", `${e.mo} Mo, dans ton compte Windows seulement. Rien n'est téléchargé.`);
  $("c-fond").checked = e.fond;
}
function fini(e) {
  if (e.mode === "retirer") {
    dire("fini-titre", "C'est retiré");
    dire("fini-phrase", "Merci d'avoir joué. La balle t'attend si tu changes d'avis.");
    dire("ouvrir", "Fermer");
    return;
  }
  const ferme = e.porte === "fermee";
  dire("fini-titre", ferme ? "Presque prêt" : "À toi de lancer");
  dire("fini-phrase", ferme ? "Windows n'a pas eu ton accord : tes téléphones ne peuvent pas encore joindre ce PC. Tu peux lui redemander maintenant." : "Sabi Pass Pass est installé. Tu le retrouves " + ($("c-bureau").checked ? "sur le Bureau et " : "") + "dans le menu Démarrer.");
  dire("ouvrir", "Ouvrir Sabi Pass Pass");
  $("porte").hidden = !ferme;
  $("ouvrir").className = ferme ? "doux" : "fort";
  $("porte").className = ferme ? "fort" : "doux";
  if (!ferme) fete();
}
function suivre(e) {
  if (e.phase !== phase) {
    for (const id of ["accueil", "travail", "fini", "rate"]) $(id).hidden = id !== e.phase;
    phase = e.phase;
    if (phase === "accueil") accueil(e);
    if (phase === "fini") { part = 1; fini(e); jouer(e.mode === "retirer" ? "triste" : e.porte === "fermee" ? "porte" : "fini"); }
    if (phase === "rate") { $("erreur").textContent = e.erreur; jouer("triste"); }
    $(phase === "fini" ? "ouvrir" : phase === "rate" ? "encore" : "oui").focus?.({ preventScroll: true });
  }
  if (phase !== "travail") return;
  const question = e.porte === "demande";
  part = e.part;
  dire("texte", e.texte);
  $("aide").hidden = !question || e.mode === "retirer";
  jouer(question ? "porte" : "travail");
}
setInterval(() => { // le pourcentage rattrape son but en douceur
  affiche += (part - affiche) * .22;
  if (phase === "travail") $("part").textContent = `${Math.round(affiche * 100)}\u00a0%`;
  [...$("points").children].forEach((c, i) => c.classList.toggle("la", phase === "fini" && mode !== "triste" || phase === "travail" && i < affiche * NB));
}, 60);

const choix = () => ({ bureau: $("c-bureau").checked, clic: $("c-clic").checked, fond: $("c-fond").checked, garder: $("c-garder").checked });
const lancer = () => { affiche = part = 0; demander("lancer", choix()); };
async function partir(ouvrir) { await demander("fermer", { ouvrir }).catch(() => {}); close(); document.body.style.cssText = "opacity:0;transition:opacity .4s"; }
$("oui").onclick = $("encore").onclick = lancer;
$("porte").onclick = () => demander("porte", {});
$("non").onclick = $("laisser").onclick = () => partir(false);
$("ouvrir").onclick = () => partir(!$("ouvrir").textContent.startsWith("Fermer"));

let muet = 0;
(async () => {
  for (;;) {
    try { suivre(await demander("etat")); muet = 0; } catch { if (++muet > 20) return close(); }
    await new Promise(r => setTimeout(r, 140));
  }
})();
