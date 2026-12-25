// La page des invités : choisir des photos, des vidéos ou des sons, les voir tomber dans la boîte. Rien d'autre.

import { $, el, lot, pluriel, taille } from "./commun.js";
import { contenu, quand } from "./boitier.js";
import { Coffre, confettis } from "./coffre.js";
import { Braise } from "./arene.js";
import { Jeu } from "./jeu.js";

const BLOC = 1024 * 1024, LIGNES = 3, SILENCE = 15000; // BLOC doit rester égal à celui d'outils.py
const code = location.pathname.split("/")[2];
const memo = (cle, valeur) => { try { return valeur === undefined ? localStorage.getItem(cle) : localStorage.setItem(cle, valeur); } catch { return null; } };
const MOI = memo("boite " + code) || lot();
memo("boite " + code, MOI);
const adr = (chemin, plus = "") => `${chemin}?q=${MOI}${plus}`;
const pause = ms => new Promise(r => setTimeout(r, ms));

const coffre = new Coffre($("coffre"));
let etat = null, fermee = false, coupee = false;
const envois = new Map(); // fichiers choisis ici et pas encore arrivés : clé -> { fichier, octets, total, li, id, refus }

// ------------------------------------------------------------ parler au PC

async function demander(chemin, donnees) {
  const r = await fetch(adr(chemin), donnees === undefined ? { cache: "no-store", signal: AbortSignal.timeout(8000) }
    : { method: "POST", body: JSON.stringify(donnees), headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000) });
  if (r.status === 410 && chemin !== "depot") fermer();
  if (!r.ok) throw Object.assign(new Error(await r.text()), { refus: r.status < 500 || r.status === 507 });
  return r.json();
}

function fermer() {
  if (fermee) return;
  fermee = true;
  document.body.classList.add("fermee");
  coffre.dormir(true);
  jeu?.fermer();
  jeu = null;
  $("deposer").hidden = $("part-jeu").hidden = true;
  const n = $("miennes").querySelectorAll("li:not(.encours, .refus)").length;
  $("explication").textContent = n ? `La boîte est fermée. ${n > 1 ? `Tes ${n}\u00a0fichiers sont bien arrivés` : "Ton fichier est bien arrivé"}, merci.` : "Cette boîte est fermée. Demande un nouveau code à la personne qui t'a invité.";
}

async function suivre() {
  try {
    etat = await demander("etat");
    coupee = false;
    afficher();
  } catch (e) {
    if (!fermee && !e.refus) { coupee = true; afficher(); }
  }
}

// ------------------------------------------------------------ afficher

const sorte = nom => /\.(mp4|mov|m4v|webm)$/i.test(nom) ? "video" : /\.(m4a|mp3|wav|aac|aiff?|flac|ogg|opus|caf|amr|qta)$/i.test(nom) ? "son" : "image"; // comme sorte_de, dans medias.py
const CLASSES = { video: "film", son: "son", image: "" };
const legende = nom => sorte(nom) === "son" && el("span", { class: "nom" }, nom);
function vignette(id, nom) {
  return el("li", { "data-id": id, class: CLASSES[sorte(nom)] }, el("button", { type: "button", "aria-label": { video: "Voir la vidéo", son: "Écouter " + nom, image: "Voir la photo" }[sorte(nom)], onclick: () => voir(id) },
    el("img", { src: adr("v/" + id), alt: "", loading: "lazy", onerror: e => e.target.replaceWith(el("span", { class: "sans" }, nom.split(".").pop().toUpperCase())) }), legende(nom)));
}
function accorder(liste, ids, faire) {
  const la = new Map([...liste.children].filter(l => l.dataset.id).map(l => [l.dataset.id, l]));
  for (const [id, li] of la) if (!ids.includes(id)) li.remove();
  for (const id of ids) if (!la.has(id)) { const li = faire(id); li.classList.add("neuve"); liste.prepend(li); }
}

function afficher() {
  if (!etat || fermee) return;
  document.title = $("titre").textContent = etat.titre;
  $("explication").textContent = coupee ? "Je ne trouve plus le PC. Vérifie que tu es toujours sur le même Wi-Fi."
    : "Mets tes photos, tes vidéos et tes sons dans la boîte. " + (etat.album ? "Tout le monde ici les verra dans l'album." : "Les autres invités ne les voient pas.");
  $("deposer").hidden = $("part-jeu").hidden = false;
  $("part-jeu").classList.toggle("encours", etat.jeu.joueurs > 0);
  $("jeu-texte").textContent = etat.jeu.joueurs ? `${pluriel(etat.jeu.joueurs, "personne joue", "personnes jouent")} en ce moment. Garde la balle, mais lance-la avant qu'elle explose.` : "Un jeu à plusieurs, chacun son téléphone. Garde la balle, mais lance-la avant qu'elle explose.";
  $("jouer").textContent = etat.jeu.joueurs ? "Rejoindre la partie" : "Jouer";
  const route = [...envois.values()].filter(e => !e.refus);
  $("choisir").textContent = etat.miennes.length || route.length ? "En ajouter d'autres" : "Choisir des fichiers";
  $("detail").textContent = route.length ? `Encore ${pluriel(route.length, "fichier", "fichiers")}. Garde cette page ouverte jusqu'au bout.`
    : new Date(etat.fin * 1000) - Date.now() > 3 * 86400e3 ? "" : `La boîte se ferme à ${quand(etat.fin)}.`;
  const enCours = new Set([...envois.values()].map(e => e.id)), arrivees = etat.miennes.filter(id => !enCours.has(id));
  accorder($("miennes"), arrivees, id => vignette(id, etat.noms[id] || ""));
  $("part-miennes").hidden = !$("miennes").children.length;
  const miens = {};
  for (const nom of Object.values(etat.noms)) miens[sorte(nom)] = (miens[sorte(nom)] || 0) + 1;
  $("compte").textContent = etat.miennes.length ? contenu(miens) + " de toi dans la boîte" : "En route vers la boîte";
  const autres = etat.photos || [];
  $("part-album").hidden = !etat.album || !autres.length;
  accorder($("album"), etat.album ? autres.map(p => p.id) : [], id => vignette(id, autres.find(p => p.id === id).nom));
}

// ------------------------------------------------------------ déposer

const taches = [], reveil = [];
async function ouvrier() {
  for (;;) {
    const t = taches.shift();
    if (!t) { await new Promise(r => reveil.push(r)); continue; }
    if (t.e.refus || fermee) continue;
    try { await envoyer(t); }
    catch (e) {
      if (e.refus) refuser(t.e, e.message);
      else { taches.unshift(t); await pause(1200); }
    }
  }
}
for (let i = 0; i < LIGNES; i++) ouvrier();

function envoyer({ e, n }) {
  return new Promise((bon, non) => {
    const x = new XMLHttpRequest(), rater = err => { clearTimeout(garde); e.octets[n] = 0; non(err); };
    let garde;
    const surveiller = () => { clearTimeout(garde); garde = setTimeout(() => x.abort(), SILENCE); };
    x.open("POST", adr(`depot/${e.id}/${n}`));
    x.upload.onprogress = p => { e.octets[n] = p.loaded; avancer(e); surveiller(); };
    x.onload = () => {
      if (x.status !== 200) return rater(Object.assign(new Error(x.responseText), { refus: x.status < 500 && x.status !== 400 }));
      clearTimeout(garde);
      e.octets[n] = Math.min(BLOC, e.fichier.size - n * BLOC);
      avancer(e);
      if (JSON.parse(x.responseText).fini) arriver(e);
      bon();
    };
    x.onerror = x.onabort = () => rater(new Error("coupure"));
    surveiller();
    x.send(e.fichier.slice(n * BLOC, (n + 1) * BLOC));
  });
}
const avancer = e => e.li.style.setProperty("--p", e.octets.reduce((s, o) => s + (o || 0), 0) / (e.fichier.size || 1));

function refuser(e, texte) {
  e.refus = texte;
  e.li.className = "refus";
  e.li.replaceChildren(el("span", {}, texte));
  coffre.refuser();
  afficher();
}
let gorgees = Promise.resolve();
function arriver(e) {
  envois.delete(e.cle);
  e.li.classList.remove("encours");
  e.li.dataset.id = e.id;
  e.li.querySelector(".rond")?.remove();
  e.li.querySelector("button").onclick = () => voir(e.id);
  if (!e.url) e.li.querySelector("img").src = adr("v/" + e.id);
  etat.miennes.push(e.id);
  etat.noms[e.id] = e.fichier.name;
  // La boîte avale un fichier après l'autre, mais ne fait pas attendre au-delà de quelques-unes.
  if (attente < 5) { attente++; gorgees = gorgees.then(() => Promise.race([coffre.avaler(e.url || adr("v/" + e.id)), pause(420)])).then(() => attente--); }
  if (![...envois.values()].some(x => !x.refus)) gorgees = gorgees.then(() => pause(500)).then(() => confettis($("ciel")));
  afficher();
}
let attente = 0;

async function deposer(fichiers, gage = false) {
  const nouveaux = fichiers.map(fichier => {
    const image = fichier.type.startsWith("image/") && !/hei[cf]$/.test(fichier.type), url = image ? URL.createObjectURL(fichier) : null;
    const li = el("li", { class: "encours neuve " + CLASSES[sorte(fichier.name)] }, el("button", { type: "button", "aria-label": fichier.name }, el("img", { src: url || "data:image/gif;base64,R0lGODlhAQABAAAAACw=", alt: "" }), legende(fichier.name)), el("i", { class: "rond" }));
    const e = { cle: lot(), fichier, octets: [], url, li };
    envois.set(e.cle, e);
    $("miennes").prepend(li);
    return e;
  });
  afficher();
  scrollTo({ top: 0, behavior: "smooth" }); // le spectacle est en haut
  for (const e of nouveaux) {
    while (!e.id && !e.refus && !fermee) {
      try { e.id = (await demander("debut", { nom: e.fichier.name, taille: e.fichier.size, gage })).id; }
      catch (x) { if (x.refus) refuser(e, x.message); else await pause(1500); }
    }
    if (!e.id) continue;
    taches.push(...Array.from({ length: Math.ceil(e.fichier.size / BLOC) }, (_, n) => ({ e, n })));
    reveil.splice(0).forEach(r => r());
  }
  return nouveaux;
}

$("choisir").onclick = () => $("champ").click();
$("champ").onchange = e => { deposer([...e.target.files]); e.target.value = ""; };
$("nom").value = memo("prenom") || "";
async function garderNom() {
  const nom = $("nom").value.trim();
  if (etat) etat.nom = nom;
  memo("prenom", nom);
  await demander("nom", { nom }).catch(() => {});
}
$("nom").onchange = garderNom;
$("nom").onkeydown = e => { if (e.key === "Enter") $("nom").blur(); };
document.querySelector("#ciel").addEventListener("pointerdown", e => { coffre.regarder([e.clientX, e.clientY]); coffre.sursauter(); setTimeout(() => coffre.regarder(null), 1400); });
addEventListener("beforeunload", e => { if ([...envois.values()].some(x => !x.refus) && !fermee) e.preventDefault(); });

// ------------------------------------------------------------ regarder, écouter

let vue = null;
function voir(id) {
  vue = id;
  const p = etat.photos?.find(x => x.id === id), aMoi = etat.miennes.includes(id);
  const image = el("img", { src: adr("v/" + id, "&grande=1"), alt: "" }), quoi = sorte(p?.nom || etat.noms[id] || "");
  $("cadre").replaceChildren(image);
  if (quoi === "son") $("cadre").append(el("audio", { controls: true, src: adr("f/" + id) }));
  if (quoi === "video") { // ce téléphone ne sait pas lire ce format : l'image suffira
    const film = el("video", { controls: true, playsinline: true, preload: "metadata", poster: image.src, src: adr("f/" + id) });
    film.onerror = () => film.replaceWith(image);
    image.replaceWith(film);
  }
  $("vue-de").textContent = p ? `${quoi === "son" ? p.nom + ", " : ""}${aMoi ? "De toi" : "De " + p.de}, ${taille(p.taille)}` : "";
  $("vue-retirer").hidden = !aMoi;
  $("vue-garder").hidden = !p;
  if (p) { $("vue-garder").href = adr("f/" + id); $("vue-garder").download = p.nom; }
  $("vue").showModal();
}
$("vue-fermer").onclick = () => $("vue").close();
$("vue").addEventListener("close", () => $("cadre").replaceChildren()); // sinon le son continue
$("vue-retirer").onclick = async () => {
  $("vue").close();
  try { await demander("retirer", { id: vue }); } catch { return; }
  etat.miennes = etat.miennes.filter(id => id !== vue);
  delete etat.noms[vue];
  if (etat.photos) etat.photos = etat.photos.filter(p => p.id !== vue);
  document.querySelectorAll(`li[data-id="${vue}"]`).forEach(li => li.remove());
  afficher();
};

// ------------------------------------------------------------ la balle brûlante

let jeu = null;
const mascotte = new Braise();
$("mascotte").append(mascotte.g);
mascotte.peindre(0, .62);
(function chauffer(t) { // sur la carte, la balle chauffe et se calme, sans jamais exploser
  if (!jeu && !document.hidden && !$("part-jeu").hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) { const c = .5 - Math.cos(t / 2600) * .46; mascotte.peindre(t, c, Math.max(0, 1 - t % (900 - 600 * c) / 260)); }
  requestAnimationFrame(chauffer);
})(0);
function ouvrirJeu() {
  if (jeu || fermee) return;
  if (location.hash !== "#jeu") history.pushState({ jeu: true }, "", "#jeu"); // le geste « retour » quitte le jeu, pas la page
  jeu = new Jeu({ adr, demander, nom: () => $("nom").value.trim(), nommer: nom => { $("nom").value = nom; garderNom(); }, deposer, quitter: () => history.state?.jeu ? history.back() : (history.replaceState(null, "", location.pathname), fermerJeu()) });
}
function fermerJeu() {
  jeu?.fermer();
  jeu = null;
  if (!fermee) setTimeout(suivre, 300);
  $("jouer").focus({ preventScroll: true });
}
$("jouer").onclick = ouvrirJeu;
addEventListener("popstate", () => location.hash === "#jeu" ? ouvrirJeu() : fermerJeu());
try { // venu de sa propre conversation : on peut y retourner, même sans bouton du navigateur
  const retour = sessionStorage.getItem("retour");
  if (/^\/t\/[\w-]+\/$/.test(retour)) { $("retour").href = retour; $("retour").hidden = false; }
} catch { /* mémoire refusée */ }

// ------------------------------------------------------------ c'est parti

await suivre();
if (etat && $("nom").value) await garderNom();
if (etat && location.hash === "#jeu") ouvrirJeu();
setInterval(() => { if (!document.hidden && !fermee) suivre(); }, 6000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && !fermee) suivre(); });
