import { $, el, icone, coche, Fil, ecouter, heure, jour, taille, vitesse, duree, resume, total, pluriel, lot } from "./commun.js";
import { Scene } from "./scene.js";
import { Surprises } from "./surprises.js";
import { Guide, contexte } from "./guide.js";
import { attendus, Carte, compte, formulaire, jusqua } from "./boitier.js";
import { sonsAllumes, allumerSons } from "./sons.js";
import { Coulisses } from "./coulisses.js";
import { entrer } from "./porte.js";
import { Scanneur } from "./scanneur.js";
import { comprendre, nomLocal, repond, retenir, retrouver } from "./trouver.js";

const BLOC = 1024 * 1024; // doit rester égal à BLOC dans serveur.py
const LIGNES_RECEPTION = 4, LIGNES_ENVOI = 3;
// Ce que la page reçoit reste en mémoire jusqu'à l'enregistrement. Au-delà, Safari télécharge lui-même.
const MAX_FICHIER = 300e6, MAX_MEMOIRE = 450e6;
const SILENCE = 12000; // une connexion muette aussi longtemps est refaite (changement de Wi-Fi, par exemple)

$("joindre").append(icone("plus"));
$("envoyer").append(icone("envoyer"));
$("b-nom").append(icone("menu"));
document.querySelectorAll("[data-ic]").forEach(e => e.prepend(icone(e.dataset.ic)));
document.querySelectorAll(".croix").forEach(e => e.append(icone("fermer")));

// ------------------------------------------------------------ qui suis-je

const nav = navigator.userAgent;
const GENRE = /iPad/.test(nav) || (/Macintosh/.test(nav) && navigator.maxTouchPoints > 1) ? "ipad" : /iPhone|iPod/.test(nav) ? "iphone" : /Android/.test(nav) ? "android" : "autre";

// Safari n'ouvre le menu Partager que sur une page https, donc avec le certificat du PC installé.
const PARTAGE = !!(navigator.share && navigator.canShare);
let porte = null;  // l'adresse https de cette page, si elle en a une et qu'on n'y est pas
let annonce = 0;   // jusqu'à quand fêter l'activation

// Le QR code contient l'adresse IP du PC, qui change d'un réseau à l'autre, et Safari range la mémoire
// de la page par adresse. Si l'adresse par nom marche, on y passe avant tout : l'iPhone garde alors
// la même identité partout, et la page reste valable. De là, on passe en https si le certificat est installé.
async function trouverMoi() {
  const [, passe, active] = location.hash.match(/^#q=([a-z0-9]{16})(&active)?$/) || [];
  if (passe) history.replaceState(null, "", location.pathname);
  if (active) annonce = Date.now() + 9000;
  let moi = null;
  try { moi = localStorage.getItem("moi"); } catch { /* mémoire refusée : identité neuve à chaque visite */ }
  moi ||= passe;
  if (location.protocol === "http:") {
    const partir = base => { location.replace(base + location.pathname + (moi ? "#q=" + moi : "")); return new Promise(() => {}); };
    try {
      const { pc, port, sur } = await (await fetch("adresse", { signal: AbortSignal.timeout(4000) })).json();
      const ici = location.hostname, nom = nomLocal(pc);
      if (nom && /^[\d.]+$/.test(ici) && await repond(`http://${nom}:${port}`, 1500)) await partir(`http://${nom}:${port}`);
      // Le certificat vaut pour le nom du PC et pour ses adresses sur un partage de connexion, pas pour celles d'une box.
      if (sur && (ici === nom || /^(172\.20\.10|192\.168\.137)\./.test(ici))) porte = `https://${ici}:${sur}`;
      if (porte && await repond(porte, 2500)) { moi ||= lot(); await partir(porte); }
    } catch { /* on reste ici */ }
  }
  moi ||= lot();
  try { localStorage.setItem("moi", moi); } catch { /* idem */ }
  return moi;
}
const PROVISOIRE = await trouverMoi();

// ------------------------------------------------------------ scanner un code

let connecte = () => false;
const scanneur = new Scanneur($("scan"), { genre: GENRE, surCode: texte => {
  const c = comprendre(texte);
  if (c.quoi === "wifi") return { reste: true, titre: "Ça, c'est un code de Wi-Fi", detail: "Scanne-le avec l'appareil photo de ton téléphone : lui seul peut s'y connecter. Reviens ensuite ici." };
  if (c.quoi === "etranger") return { reste: true, titre: "Ce code n'est pas à Sabi Pass Pass", detail: "Cherche celui qui s'affiche sur le PC." };
  if (c.quoi === "boite") return { titre: "Une boîte à médias !", detail: "J'ouvre.", url: c.url };
  if (c.quoi === "autre-pc") return { titre: "Un autre PC !", detail: "J'y vais. Il devra te laisser entrer.", url: c.url };
  if (connecte()) return { titre: "Tu y es déjà", detail: "C'est ton PC, et vous êtes reliés." };
  if (!c.ici) retenir({ derniere: c.url });
  return { titre: "C'est ton PC !", detail: "J'y vais.", url: c.url + "#q=" + PROVISOIRE };
} });
const scanner = () => scanneur.ouvrir();
$("b-scan").onclick = () => { $("renommer").close(); scanner(); };
$("perdu-scanner").onclick = scanner;

// Le PC a pu changer de réseau : son nom, ou les adresses d'un partage de connexion, le retrouvent parfois.
const ailleurs = async () => { const base = await retrouver(); return base && base + location.pathname + "#q=" + PROVISOIRE; };
// Un même iPhone peut arriver par plusieurs adresses, avec une mémoire à chaque fois : le PC dit qui il a reconnu.
const adopter = moi => { try { localStorage.setItem("moi", moi); } catch { /* mémoire refusée */ } return moi; };
const MOI = adopter(await entrer(PROVISOIRE, GENRE, { copie: !!document.documentElement.dataset.copie, scanner, ailleurs }));
if ($("scan").open && !scanneur.fini) $("scan").close();

// Le gardien : une copie de la page reste sur le téléphone, et l'icône s'ouvre même sans le PC. Il lui faut une page sécurisée.
contexte.garde = false;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("gardien.js", { updateViaCache: "none" })
  .then(() => navigator.serviceWorker.ready).then(() => { contexte.garde = true; navigator.storage?.persist?.().catch(() => {}); }).catch(() => {});
fetch("adresse").then(r => r.json()).then(({ pc, sur }) => retenir({ pc, sur, vu: Date.now() })).catch(() => {});
$("hors-safari").hidden = !navigator.standalone || PARTAGE;
// Sans https, le bouton Partager reste là et mène au guide d'activation, écrit pour l'iPhone et l'iPad.
const ACTIVABLE = !PARTAGE && !!porte && !navigator.standalone && /^ip/.test(GENRE);
const adr = chemin => chemin + "?q=" + MOI;

let vif = null, messages = [], coupe = false, coupeDepuis = 0;
connecte = () => !!vif && !coupe;
const colis = new Map();   // fichiers venus du PC : id -> { f, octets, blocs, faits, blob, url }
const miens = new Map();   // fichiers partis d'ici : id -> { octets, url }
const pause = ms => new Promise(r => setTimeout(r, ms));

let minuteurAlerte;
function alerter(texte) {
  $("alerte").textContent = texte;
  $("alerte").hidden = false;
  clearTimeout(minuteurAlerte);
  minuteurAlerte = setTimeout(() => $("alerte").hidden = true, 6000);
  scene.desoler();
}
$("alerte").onclick = () => $("alerte").hidden = true;
async function poster(chemin, donnees = {}) {
  const r = await fetch(adr(chemin), { method: "POST", body: JSON.stringify(donnees), headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Object.assign(new Error(await r.text()), { refus: r.status < 500 || r.status === 507 });
  return r.status === 204 ? null : r.json();
}

// ------------------------------------------------------------ plusieurs lignes à la fois

class Equipe {
  constructor(nombre, faire) {
    this.taches = [];
    this.reveil = [];
    for (let i = 0; i < nombre; i++) this.ouvrier(faire);
  }
  ajouter(...taches) {
    this.taches.push(...taches);
    this.reveil.splice(0).forEach(r => r());
  }
  async ouvrier(faire) {
    for (;;) {
      const t = this.taches.shift();
      if (!t) { await new Promise(r => this.reveil.push(r)); continue; }
      if (t.annule()) continue;
      try { await faire(t); }
      catch (e) {
        if (e.refus) t.abandon(e.message);
        else { this.taches.unshift(t); await pause(document.hidden ? 3000 : 900); }
      }
    }
  }
}

// ------------------------------------------------------------ recevoir

const reception = new Equipe(LIGNES_RECEPTION, async ({ c, n }) => {
  const attendu = Math.min(BLOC, c.f.taille - n * BLOC), arret = new AbortController();
  let garde = setTimeout(() => arret.abort(), SILENCE);
  try {
    const r = await fetch(adr(`bloc/${c.f.id}/${n}`), { signal: arret.signal });
    if (!r.ok) throw Object.assign(new Error(await r.text()), { refus: true });
    const lecteur = r.body.getReader(), morceaux = [];
    c.octets[n] = 0;
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      clearTimeout(garde);
      garde = setTimeout(() => arret.abort(), SILENCE);
      morceaux.push(value);
      c.octets[n] += value.length;
    }
    if (c.octets[n] !== attendu) throw new Error("morceau incomplet");
    c.blocs[n] = new Blob(morceaux);
  } catch (e) { c.octets[n] = 0; throw e; }
  finally { clearTimeout(garde); }
  if (++c.faits === c.total) arriver(c);
});

const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic", heif: "image/heif", avif: "image/avif", mp4: "video/mp4", mov: "video/quicktime", m4v: "video/x-m4v", pdf: "application/pdf", mp3: "audio/mpeg", m4a: "audio/mp4", zip: "application/zip", txt: "text/plain" };

function arriver(c) {
  c.blob = new Blob(c.blocs, { type: TYPES[c.f.ext] || "application/octet-stream" });
  c.blocs = null;
  c.url = URL.createObjectURL(c.blob);
  confirmer([c.f.id], "recu");
  fil.maj(messages);
}
async function confirmer(ids, statut) {
  for (let i = 0; i < 20; i++) {
    try { return await poster("statut", { ids, statut }); }
    catch (e) { if (e.refus) return; await pause(1500); }
  }
}

const enMemoire = () => [...colis.values()].reduce((s, c) => s + c.f.taille, 0);
const gros = f => f.taille > MAX_FICHIER;

function recevoir(f) {
  if (colis.has(f.id) || gros(f)) return;
  // Fait de la place en lâchant les plus anciens fichiers déjà enregistrés.
  for (const [id, c] of colis) {
    if (enMemoire() + f.taille <= MAX_MEMOIRE) break;
    if (c.garde && c.garde < Date.now() - 60000) { URL.revokeObjectURL(c.url); colis.delete(id); }
  }
  if (enMemoire() + f.taille > MAX_MEMOIRE) return;
  const c = { f, octets: [], blocs: [], faits: 0, total: Math.ceil(f.taille / BLOC) };
  colis.set(f.id, c);
  if (!c.total) return arriver(c);
  reception.ajouter(...Array.from({ length: c.total }, (_, n) => ({
    c, n,
    annule: () => colis.get(f.id) !== c,
    abandon: texte => { if (colis.delete(f.id)) alerter(f.nom + " : " + texte); fil.maj(messages); },
  })));
}

const pret = f => colis.get(f.id)?.url;

function telecharger(url, nom) {
  const a = el("a", { href: url, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
}
function enregistrer(f) {
  if (gros(f)) return telecharger(adr("f/" + f.id + "/" + encodeURIComponent(f.nom)), f.nom);
  const c = colis.get(f.id);
  if (!c?.url) return;
  telecharger(c.url, f.nom);
  c.garde = Date.now();
  confirmer([f.id], "enregistre");
}

// ------------------------------------------------------------ partager

const enFichier = f => { const { blob } = colis.get(f.id); return new File([blob], f.nom, { type: blob.type }); };
const partageable = fichiers => PARTAGE && navigator.canShare({ files: fichiers.map(enFichier) });

async function partager(fichiers) {
  if (!PARTAGE) return ouvrirGuide();
  try { await navigator.share({ files: fichiers.map(enFichier) }); }
  catch (e) {
    if (e.name === "AbortError") return; // menu refermé sans rien choisir
    $("vue").close();
    return alerter(e.name === "InvalidStateError" ? "Le menu Partager est déjà ouvert." : "L'iPhone a refusé de partager. Enregistre plutôt, puis partage depuis Fichiers.");
  }
  for (const f of fichiers) { const c = colis.get(f.id); if (c) c.garde = Date.now(); }
  confirmer(fichiers.map(f => f.id), "partage");
}

// ------------------------------------------------------------ l'accompagnement

const APPLE = /^ip/.test(GENRE), ANDROID = GENRE === "android";
const adresseRaccourci = new URL(adr("raccourci"), location.href).href, adresseRecevoir = new URL(adr("recevoir"), location.href).href;
const LANCER_RECEVOIR = "shortcuts://run-shortcut?name=" + encodeURIComponent("Recevoir du PC");
const PAR_IP = /^[\d.]+$/.test(location.hostname); // l'iPhone n'a pas trouvé le nom du PC
const memo = (cle, valeur) => { try { return valeur === undefined ? localStorage.getItem(cle) : localStorage.setItem(cle, valeur); } catch { return null; } };
let guideDepuis = 0, essaiVu = false;

// Apple a un lien officiel vers Raccourcis, mais pas vers Réglages : celui-là marche ou non selon la version d'iOS.
// S'il échoue une fois sur cet iPhone, on ne le propose plus, et le texte de l'étape suffit.
function versReglages(chemin, libelle) {
  if (memo("reglages-ferme")) return [];
  return [el("a", { class: "bouton fort", href: "App-prefs:" + chemin, onclick: e => {
    const lien = e.currentTarget;
    guide.avancer();
    setTimeout(() => {
      if (document.hidden) return;
      memo("reglages-ferme", "1");
      lien.remove();
      guide.dire("L'iPhone n'a pas voulu ouvrir Réglages d'ici. Retourne à l'écran d'accueil et touche l'icône grise.");
    }, 1800);
  } }, libelle)];
}
const guide = new Guide($("guide"), {
  etats: () => ({
    icone: !APPLE || navigator.standalone ? null : "declare",
    recevoir: !APPLE ? null : vif?.moi.recevoir ? "fait" : "a-faire",
    partager: PARTAGE ? "fait" : ACTIVABLE ? "a-faire" : null,
    raccourci: !APPLE ? null : vif?.moi.raccourci ? "fait" : "a-faire",
    soir: !APPLE ? null : vif?.moi.soir?.derniere ? "fait" : vif?.moi.raccourci ? "a-faire" : "attend",
    android: ANDROID ? "declare" : null,
  }),
  gestes: {
    adresseFragile: g => contexte.garde ? [el("p", { id: "icone-garde" }, "Si le PC est éteint ou a changé d'adresse, elle s'ouvre quand même et le cherche pour toi.")]
      : [el("p", {}, PAR_IP ? "Ton téléphone n'a pas trouvé le nom de ton PC : cette icône ne marchera que sur ce Wi-Fi." : "Le PC doit être allumé, avec Sabi Pass Pass ouvert dessus."),
        ACTIVABLE && el("p", {}, "Pour qu'elle s'ouvre même sans lui, active d'abord le menu Partager, puis refais l'icône."),
        ACTIVABLE && el("button", { type: "button", class: "bouton doux", id: "icone-activer", onclick: () => g.ouvrir("partager") }, "Activer le menu Partager")].filter(Boolean),
    certificat: g => [
      el("a", { class: "bouton fort", id: "guide-certificat", href: adr("certificat"), onclick: () => setTimeout(() => g.avancer(), 600) }, "Télécharger le profil"),
      /CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(navigator.userAgent) && el("p", {}, "Tu n'es pas dans Safari. Ouvre d'abord cette page dans Safari, sinon le profil ne s'installera pas."),
    ].filter(Boolean),
    reglages: () => [...versReglages("", "Ouvrir Réglages"), vif?.fenetre && el("p", {}, "La suite s'affiche aussi en grand sur ton PC.")].filter(Boolean),
    profil: () => versReglages("root=General&path=ManagedConfigurationList", "Essayer d'y aller directement"),
    confiance: () => versReglages("root=General&path=About", "Essayer d'y aller directement"),
    verifier: () => [el("button", { type: "button", class: "bouton fort", id: "guide-verifier", onclick: () => verifierActivation(false) }, "Vérifier maintenant")],
    adresse: g => [
      el("p", { class: "adresse", id: "guide-adresse" }, adresseRaccourci),
      el("button", { type: "button", class: "bouton fort", id: "guide-copier", onclick: async e => { await copier(adresseRaccourci, e.currentTarget); g.avancer(); } }, "Copier l'adresse"),
      PAR_IP && el("p", { id: "guide-ip" }, "Elle ne marchera que sur ce Wi-Fi, parce que l'iPhone n'a pas trouvé le nom de ton PC."),
    ].filter(Boolean),
    adresseRecevoir: g => [
      el("p", { class: "adresse", id: "guide-adresse" }, adresseRecevoir),
      el("button", { type: "button", class: "bouton fort", id: "guide-copier", onclick: async e => { await copier(adresseRecevoir, e.currentTarget); g.avancer(); } }, "Copier l'adresse"),
      PAR_IP && el("p", { id: "guide-ip" }, "Elle ne marchera que sur ce Wi-Fi, parce que l'iPhone n'a pas trouvé le nom de ton PC."),
    ].filter(Boolean),
    essaiRecevoir: () => { setTimeout(verdictRaccourci); return []; },
    heure: g => {
      const reglee = vif?.moi.soir, champ = el("input", { type: "time", id: "soir-heure", value: reglee?.heure || contexte.heure, "aria-label": "Heure de la copie du soir" });
      const garder = async () => { if (champ.value && await reglerSoir(champ.value)) g.avancer(); };
      return [el("div", { class: "choix-heure" }, champ, el("button", { type: "button", class: "bouton fort", id: "soir-garder", onclick: garder }, reglee ? "Changer l'heure" : "Garder cette heure")),
        reglee && el("button", { type: "button", class: "bouton doux", id: "soir-arreter", onclick: async () => { if (await reglerSoir(null)) { g.sommaire(); g.dire("C'est arrêté. Efface aussi l'automatisation dans Raccourcis.", true); } } }, "Arrêter la copie du soir")].filter(Boolean);
    },
    automatisation: g => [el("a", { class: "bouton fort", id: "guide-automatisation", href: "shortcuts://", onclick: () => g.avancer() }, "Ouvrir Raccourcis"), vif?.fenetre && el("p", {}, "La suite s'affiche aussi en grand sur ton PC.")].filter(Boolean),
    essaiSoir: () => { setTimeout(verdictRaccourci); return []; },
    raccourcis: g => [
      el("a", { class: "bouton fort", id: "guide-raccourcis", href: "shortcuts://create-shortcut", onclick: () => g.avancer() }, "Ouvrir Raccourcis"),
      vif?.fenetre && el("p", {}, "La suite s'affiche aussi en grand sur ton PC."),
    ].filter(Boolean),
    essai: () => { if (!essaiVu) guideDepuis = messages.filter(m => m.de === MOI).length; essaiVu = true; setTimeout(verdictRaccourci); return []; },
  },
  surEtape: (nom, etape) => {
    if (nom === "soir" && etape > 0 && vif && !vif.moi.soir) reglerSoir(contexte.heure);
    poster("guide", { nom, etape }).catch(() => {});
  },
  surFermer: () => { essaiVu = false; proposerGuide(); },
});
const ouvrirGuide = () => guide.ouvrir("partager");
async function reglerSoir(heure) {
  if (heure) contexte.heure = heure;
  try { await poster("soir", { heure }); return true; }
  catch (e) { guide.dire(e.refus ? e.message : "Le PC ne répond pas. Réessaie quand il est allumé."); return false; }
}

const envoiEnCours = () => messages.some(m => m.de === MOI && m.fichiers.some(f => f.statut === "encours"));
let verification = false;
async function verifierActivation(discret) {
  if (verification || !porte) return;
  verification = true;
  const ouverte = await repond(porte, 4000);
  verification = false;
  if (ouverte && !envoiEnCours()) return location.replace(porte + location.pathname + "#q=" + MOI + "&active");
  if (!guide.ouvert || guide.nom !== "partager") return;
  if (ouverte) guide.dire("C'est bon ! Attends la fin de ton envoi, puis touche «\u00a0Vérifier maintenant\u00a0».", true);
  else if (!discret) guide.dire("Pas encore. Vérifie que «\u00a0Sabi Pass Pass\u00a0» est bien allumé, à l'étape 6.");
}

// Le dernier pas du raccourci : la page guette l'arrivée du premier envoi et le dit en direct.
function verdictRaccourci() {
  const cours = vif?.moi.soir?.encours;
  if (guide.ouvert && guide.nom === "soir" && guide.k === guide.dernier && cours != null) return guide.dire(cours ? `${pluriel(cours, "nouvelle photo est arrivée", "nouvelles photos sont arrivées")} sur le PC. Ta copie du soir marche.` : "Le PC a bien reçu tes photos, et il les avait déjà toutes. Ta copie du soir marche.", true);
  if (guide.ouvert && guide.nom === "recevoir" && guide.k === guide.dernier && vif?.moi.recevoir) return guide.dire("Ton raccourci a bien parlé au PC. Ce qui attend va droit dans Photos.", true);
  if (!guide.ouvert || guide.nom !== "raccourci" || !essaiVu) return;
  if (vif?.moi.raccourci && messages.filter(m => m.de === MOI).length > guideDepuis) guide.dire("Bien reçu sur le PC. Ton raccourci marche.", true);
}
let guideVu = 0;
function suivreLePc() { // on peut faire avancer le guide depuis le PC pendant que l'iPhone est dans Réglages
  const g = vif.moi.guide;
  if (!g || g.par !== "pc" || g.n <= guideVu) return;
  guideVu = g.n;
  if (guide.ouvert && guide.nom === g.nom && guide.k !== g.etape) guide.aller(g.etape, false, true);
}
function proposerGuide() {
  const { soir, recevoir: r, raccourci } = guide.etats(), s = vif?.moi.soir, passe = !!(vif?.moi.versTel || vif?.moi.versPc);
  // Une seule idée à la fois, et jamais pendant une copie.
  $("carte-installer").hidden = passe || !!s?.retard || !!memo("sans-installer") || !messages.length || !(r === "a-faire" || raccourci === "a-faire" || ANDROID && !guide.lu().finis?.android);
  // La copie du soir se propose quand « Envoyer au PC » marche, et prévient quand elle n'est plus passée depuis deux soirs.
  const retard = !!s?.retard;
  $("carte-soir").hidden = passe || !(retard || soir === "a-faire" && !s && !memo("sans-soir") && $("carte-installer").hidden);
  $("soir-titre").textContent = retard ? "La copie du soir n'est pas passée" : "Et si tes photos rentraient toutes seules ?";
  $("soir-texte").textContent = retard ? `Rien n'est arrivé depuis deux soirs. À ${s.heure}, le PC doit être allumé et l'iPhone sur le même Wi-Fi. Elle rattrape les 2 derniers jours.`
    : "Chaque soir, les photos du jour partent vers le PC pendant que l'iPhone se repose. Celles que tu as déjà passées ne sont pas copiées deux fois.";
  $("soir-oui").textContent = retard ? "Revoir les réglages" : "Montre-moi";
  $("soir-non").setAttribute("aria-label", retard ? "J'ai compris" : "Plus tard");
  $("r-soir").hidden = !s;
  if (s) $("r-soir").querySelector("small").textContent = `Tous les jours à ${s.heure}. ${s.derniere ? `La dernière : ${jour(s.derniere).toLowerCase()} à ${heure(s.derniere)}, ${s.neuves ? pluriel(s.neuves, "nouvelle photo", "nouvelles photos") : "rien de nouveau"}.` : "Pas encore passée."}`;
  verdictRaccourci();
}
$("ouvrir-guide").hidden = !APPLE && !ANDROID;
if (ANDROID) {
  $("installer-titre").textContent = $("guide-nom").textContent = guide.titre = "Prépare ton téléphone";
  $("installer-texte").textContent = "Une icône sur l'écran d'accueil, pour revenir ici sans rescanner le code.";
  $("guide-quoi").textContent = "Une icône sur l'écran d'accueil.";
}
$("soir-oui").onclick = () => guide.ouvrir("soir");
$("soir-non").onclick = () => { if (vif.moi.soir) poster("soir", { vu: true }).catch(() => {}); else memo("sans-soir", "1"); $("carte-soir").hidden = true; };
$("r-soir").onclick = () => { $("renommer").close(); guide.ouvrir("soir"); };
$("carte-oui").onclick = $("ouvrir-guide").onclick = () => { $("renommer").close(); guide.sommaire(); };
$("carte-non").onclick = () => { memo("sans-installer", "1"); $("carte-installer").hidden = true; };

// Archive zip sans compression, faite sur place : les fichiers sont déjà là, inutile de les refaire voyager.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
async function crc32(blob) {
  let c = -1;
  for (let i = 0; i < blob.size; i += 4 * BLOC) {
    const o = new Uint8Array(await blob.slice(i, i + 4 * BLOC).arrayBuffer());
    for (let j = 0; j < o.length; j++) c = CRC[(c ^ o[j]) & 255] ^ c >>> 8;
  }
  return (c ^ -1) >>> 0;
}
async function zipper(fichiers) {
  const parties = [], table = [], pris = new Set(), d = new Date();
  const h = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, j = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  let position = 0;
  for (const f of fichiers) {
    const blob = colis.get(f.id).blob, point = f.nom.lastIndexOf(".");
    let nom = f.nom;
    for (let n = 2; pris.has(nom.toLowerCase()); n++) nom = point > 0 ? `${f.nom.slice(0, point)} (${n})${f.nom.slice(point)}` : `${f.nom} (${n})`;
    pris.add(nom.toLowerCase());
    const octets = new TextEncoder().encode(nom), crc = await crc32(blob);
    const commun = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(6, h, true); v.setUint16(8, j, true); v.setUint32(10, crc, true); v.setUint32(14, blob.size, true); v.setUint32(18, blob.size, true); v.setUint16(22, octets.length, true); };
    const local = new ArrayBuffer(30), central = new ArrayBuffer(46), vl = new DataView(local), vc = new DataView(central);
    vl.setUint32(0, 0x04034b50, true); commun(new DataView(local, 4));
    vc.setUint32(0, 0x02014b50, true); vc.setUint16(4, 20, true); commun(new DataView(central, 6)); vc.setUint32(42, position, true);
    parties.push(local, octets, blob);
    table.push(central, octets);
    position += 30 + octets.length + blob.size;
  }
  const poids = table.reduce((s, x) => s + x.byteLength, 0), fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, poids, true); fin.setUint32(16, position, true);
  return new Blob([...parties, ...table, fin.buffer], { type: "application/zip" });
}
async function toutEnregistrer(fichiers, bouton) {
  bouton.disabled = true;
  if (!APPLE) { // un Android range chaque fichier à sa place, les photos vont dans la galerie
    for (const f of fichiers) { enregistrer(f); await pause(400); }
    return fil.maj(messages);
  }
  bouton.textContent = "Je rassemble tout";
  const url = URL.createObjectURL(await zipper(fichiers));
  telecharger(url, `Sabi Pass Pass, ${fichiers.length} fichiers.zip`);
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  for (const f of fichiers) colis.get(f.id).garde = Date.now();
  confirmer(fichiers.map(f => f.id), "enregistre");
  bouton.disabled = false;
  bouton.textContent = "Tout enregistrer";
}

// ------------------------------------------------------------ envoyer

const envoi = new Equipe(LIGNES_ENVOI, ({ d, n }) => new Promise((ok, non) => {
  const x = new XMLHttpRequest();
  let garde;
  const surveiller = () => { clearTimeout(garde); garde = setTimeout(() => x.abort(), SILENCE); };
  const rater = e => { clearTimeout(garde); d.octets[n] = 0; non(e); };
  x.open("POST", adr(`depot/${d.id}/${n}`));
  x.upload.onprogress = e => { d.octets[n] = e.loaded; surveiller(); };
  x.onload = () => {
    if (x.status !== 200) return rater(Object.assign(new Error(x.responseText), { refus: x.status === 410 || x.status === 404 }));
    clearTimeout(garde);
    d.octets[n] = Math.min(BLOC, d.fichier.size - n * BLOC);
    ok();
  };
  x.onerror = x.onabort = () => rater(new Error("coupure"));
  surveiller();
  x.send(d.fichier.slice(n * BLOC, (n + 1) * BLOC));
}));

async function envoyerFichiers(fichiers) {
  const ident = lot();
  for (const fichier of fichiers) {
    let id;
    while (!id) {
      try { ({ id } = await poster("debut", { lot: ident, nom: fichier.name, taille: fichier.size })); }
      catch (e) { if (e.refus) { alerter(fichier.name + " : " + e.message); break; } await pause(1200); }
    }
    if (!id) continue;
    const d = { id, fichier, octets: [], url: /^(image|video)\//.test(fichier.type) ? URL.createObjectURL(fichier) : null };
    miens.set(id, d);
    envoi.ajouter(...Array.from({ length: Math.ceil(fichier.size / BLOC) }, (_, n) => ({ d, n, annule: () => !miens.has(id), abandon: () => miens.delete(id) })));
    fil.maj(messages);
  }
}
$("joindre").onclick = $("vide-choisir").onclick = () => $("champ").click();
$("champ").onchange = e => { envoyerFichiers([...e.target.files]); e.target.value = ""; };

$("texte").oninput = () => { const r = $("texte").getBoundingClientRect(); scene.ecrire([r.left + 30, r.top]); };
$("saisie").onsubmit = async e => {
  e.preventDefault();
  const texte = $("texte").value.trim();
  if (!texte) return $("champ").click();
  $("texte").value = "";
  $("envoyer").classList.remove("tir");
  void $("envoyer").offsetWidth;
  $("envoyer").classList.add("tir");
  try { await poster("texte", { texte }); }
  catch { $("texte").value = texte; alerter("Message non envoyé : le PC ne répond pas."); }
};

// ------------------------------------------------------------ la conversation

const surprises = new Surprises(false);
const scene = surprises.scene = new Scene($("scene"), {
  moi: MOI, ciel: 70, sol: 31, echelle: .76,
  surGeste: (id, quoi) => { if (id === "pc") poster("geste", { quoi }).catch(() => {}); },
  surSurprise: id => surprises.trouver(id),
  surPasse: () => poster("passe").catch(() => { if (vif) scene.jouer(vif.balle); }),
});
let coulisses = null; // la petite scène du menu, montée la première fois qu'on l'ouvre
const somme = o => o.reduce((s, x) => s + (x || 0), 0);
const fini = f => f.statut === "recu" || garde(f);
const garde = f => f.statut === "partage" || f.statut === "enregistre"; // la personne en a fait quelque chose
// Un fichier déjà reçu mais perdu au rechargement de la page revient tout seul : il se remplit à nouveau.
const arrive = f => pret(f) || (fini(f) && !colis.has(f.id));
// Une vidéo du PC se regarde sans être copiée. Dans un lot à trier, elle attend même qu'on la garde.
const enAttente = (f, m) => m.de === "pc" && f.media === "video" && f.la && !fini(f) && !colis.has(f.id) && (m.trier || (gros(f) && f.affichable));
const regardable = (f, m) => f.media && f.affichable && f.la && !!(pret(f) || (m.de === "pc" && f.media === "video"));
const surPlace = f => adr(`f/${f.id}/${encodeURIComponent(f.nom)}`);
const octetsDe = f => arrive(f) ? f.taille : somme(colis.get(f.id)?.octets || miens.get(f.id)?.octets || []) || vif?.progres[f.id] || 0;

function etat(m) {
  const h = heure(m.date), aMoi = m.de === MOI;
  if (!m.fichiers.length) return h;
  const quoi = (m.soir ? "Copie du soir, " : m.auto ? "Envoi automatique, " : "") + (m.fichiers.length > 1 ? resume(m.fichiers) + ", " : "");
  if (m.fichiers.some(f => f.statut === "echec")) return [el("span", { class: "ko" }, "Envoi interrompu. Choisis ce fichier à nouveau."), h];
  if (m.fichiers.every(arrive)) {
    if (aMoi) return [quoi + "arrivé sur le PC à " + h + " ", coche()];
    if (m.fichiers.every(garde)) return [quoi + (m.fichiers.every(f => f.statut === "partage") ? "partagé, " : "enregistré, ") + h + " ", coche()];
    return quoi + "reçu à " + h;
  }
  if (m.trier) {
    const gardes = m.fichiers.filter(f => arrive(f) || colis.has(f.id)), route = gardes.filter(f => !arrive(f));
    if (route.length) return pluriel(route.length, "fichier arrive", "fichiers arrivent") + ", " + taille(route.reduce((s, f) => s + octetsDe(f), 0)) + " sur " + taille(total(route));
    return quoi + (gardes.length ? gardes.length + " sur " + m.fichiers.length + " ici" : "à toi de choisir");
  }
  const recus = m.fichiers.reduce((s, f) => s + octetsDe(f), 0);
  if (!recus) return quoi + (!aMoi && m.fichiers.every(gros) ? "trop gros pour arriver tout seul" : "la passe part");
  return quoi + taille(recus) + " sur " + taille(total(m.fichiers)) + (vif?.moi[aMoi ? "versPc" : "versTel"] ? "" : ", ça reprend tout seul");
}

function actions(m) {
  if (m.de === MOI) {
    if (m.fichiers.some(f => !fini(f))) return [el("button", { class: "lien", onclick: () => { m.fichiers.forEach(f => miens.delete(f.id)); poster("retirer", { id: m.id }).catch(() => {}); } }, "Annuler")];
    return [];
  }
  if (m.texte) return [el("button", { class: "lien", onclick: e => copier(m.texte, e.currentTarget) }, "Copier")];
  const vivants = m.fichiers.filter(f => f.la);
  if (!vivants.length) return [];
  const prets = vivants.filter(pret), lourds = vivants.filter(gros), photos = prets.filter(f => f.media === "image");
  const bouton = (libelle, doux, faire) => el("button", { class: "bouton " + (doux || raccourci ? "doux" : "fort"), onclick: faire }, libelle);
  const sortie = [], direct = prets.length > 0 && partageable(prets), fait = prets.every(garde);
  // Avec le raccourci « Recevoir du PC », un seul geste met tout dans Photos, sans attendre que la page ait tout copié.
  const medias = vivants.filter(f => f.media && !garde(f) && !(m.trier && !fini(f))), raccourci = APPLE && !!vif?.moi.recevoir && medias.length > 0;
  if (raccourci) sortie.push(el("a", { class: "bouton fort", href: LANCER_RECEVOIR }, "Mettre dans Photos"));
  // Le geste principal est le partage dès qu'il est ouvert, l'enregistrement sinon.
  const paire = (libelle, enregistrement) => {
    if (direct) sortie.push(el("div", { class: "paire" }, bouton(libelle, fait, () => partager(prets)), enregistrement(true)));
    else sortie.push(el("div", { class: "paire" }, enregistrement(fait), ACTIVABLE && bouton(libelle, true, ouvrirGuide)));
  };
  if (m.trier) {
    const restent = vivants.filter(f => enAttente(f, m));
    if (prets.length === 1) paire("Partager", doux => bouton("Enregistrer", doux, () => enregistrer(prets[0])));
    else if (prets.length) paire("Tout partager", doux => bouton("Tout enregistrer", doux, e => toutEnregistrer(prets, e.currentTarget)));
    if (restent.length) sortie.push(el("div", { class: "paire" },
      bouton(prets.length ? "Regarder les autres" : "Regarder et choisir", prets.length > 0, () => voir(restent[0], m)),
      bouton("Tout garder", true, () => demander(restent))));
  } else if (vivants.length === 1) {
    const [f] = vivants;
    if (gros(f)) sortie.push(el("div", { class: "paire" }, regardable(f, m) && bouton("Regarder", garde(f), () => voir(f, m)), bouton("Télécharger avec Safari", regardable(f, m) || garde(f), () => enregistrer(f))));
    else if (pret(f) && f.media === "image" && f.affichable && !direct && APPLE) paire("Partager", doux => bouton("Mettre dans Photos", doux, () => voir(f, m)));
    else if (pret(f)) paire("Partager", doux => bouton("Enregistrer", doux, () => enregistrer(f)));
  } else if (prets.length > 1 && prets.length + lourds.length === vivants.length) {
    paire("Tout partager", doux => bouton("Tout enregistrer", doux, e => toutEnregistrer(prets, e.currentTarget)));
    if (photos.length && !direct && APPLE && !raccourci) sortie.push(el("span", {}, "Touche une photo pour la mettre dans Photos."));
  }
  if (APPLE && !raccourci && !direct && !vif?.moi.recevoir && medias.length > (photos.length ? 1 : 0) && medias.every(fini))
    sortie.push(el("button", { class: "lien", onclick: () => guide.ouvrir("recevoir") }, medias.length > 1 ? "Tout mettre dans Photos d'un coup" : "La mettre droit dans Photos"));
  const absents = vivants.filter(f => !gros(f) && !colis.has(f.id) && !enAttente(f, m));
  if (absents.length) sortie.push(el("button", { class: "bouton doux", onclick: () => demander(absents) }, "Recevoir"));
  return sortie;
}
function demander(fichiers) {
  fichiers.forEach(recevoir);
  const reste = fichiers.filter(f => !colis.has(f.id)).length;
  if (reste) alerter(`${pluriel(reste, "fichier ne tient pas", "fichiers ne tiennent pas")} dans la page. Enregistre d'abord ceux qui sont arrivés, ou ouvre-les un par un pour les télécharger.`);
  fil.maj(messages);
}

// navigator.clipboard demande une page https ; sans elle, on passe par un champ de texte invisible.
async function copier(texte, bouton) {
  const libelle = bouton.textContent;
  const dire = fait => {
    bouton.textContent = fait ? "Copié" : "Appuie longuement sur le texte";
    setTimeout(() => bouton.textContent = libelle, 1800);
  };
  try { await navigator.clipboard.writeText(texte); return dire(true); } catch { /* http, ou refus */ }
  const zone = el("textarea", { readonly: true, style: "position:fixed;top:0;opacity:0;font-size:16px" });
  zone.value = texte;
  (bouton.closest("dialog") || document.body).append(zone); // hors du dialogue ouvert, rien ne peut être sélectionné
  zone.focus();
  zone.setSelectionRange(0, texte.length);
  const fait = document.execCommand("copy");
  zone.remove();
  dire(fait);
}

const fil = new Fil($("fil"), MOI, {
  auteur: m => ({ classe: "c-" + (m.de === MOI ? vif?.moi.couleur || "corail" : "indigo"), nom: "" }),
  part: f => Math.min(1, octetsDe(f) / (f.taille || 1)),
  arrive, etat, actions, attend: enAttente,
  image: f => f.media === "video" ? (miens.has(f.id) || f.statut === "encours" || f.statut === "echec" ? null : adr("v/" + f.id)) : pret(f) && f.affichable ? pret(f) : miens.get(f.id)?.url || (f.statut !== "encours" && f.statut !== "echec" ? adr("v/" + f.id) : null),
  video: f => { const u = pret(f) || miens.get(f.id)?.url; return u ? u + "#t=0.1" : null; },
  cle: m => m.fichiers.map(f => pret(f) ? "p" : colis.has(f.id) ? "c" : miens.has(f.id) ? "m" : "-").join("") + !!vif?.moi.recevoir,
  titre: (f, m) => m.de === MOI ? null : regardable(f, m) ? (f.media === "video" ? "Regarder" : "Voir") : pret(f) || gros(f) ? "Enregistrer" : null,
  toucher: (f, m) => regardable(f, m) ? voir(f, m) : enregistrer(f),
});

let finJeu;
function direJeu(b) {
  clearTimeout(finJeu);
  const reste = vif.recuA + b.reste * 1000 - performance.now();
  if (!b.serie || reste < -2500) return false;
  finJeu = setTimeout(afficher, (reste > 0 ? reste : reste + 2500) + 20);
  if (reste > 0) scene.dire(pluriel(b.serie, "passe", "passes"), b.serie >= b.record && b.serie > 1 ? "nouveau record" : b.chez === MOI ? "vite, renvoie-la" : "record " + b.record);
  else scene.dire("La balle est tombée", pluriel(b.serie, "passe", "passes") + ", record " + b.record);
  return true;
}

function afficher() {
  if (!vif) return;
  const { moi, balle } = vif;
  $("vide").hidden = messages.length > 0;
  proposerGuide();
  if ($("vue").open) legender();
  scene.troupeDe([
    { id: "pc", genre: "pc", couleur: "indigo", nom: "Le PC", present: !coupe, caractere: vif.caracterePc },
    { ...moi, id: MOI, present: true },
  ]);
  scene.couler(coupe ? [] : [{ de: "pc", vers: MOI, debit: moi.versTel }, { de: MOI, vers: "pc", debit: moi.versPc }]);
  scene.jouer(balle);
  coulisses?.maj();
  fil.progres();
  $("carte-perdu").hidden = !coupe || Date.now() - coupeDepuis < 9000;
  if (coupe) scene.dire("PC introuvable", "je le cherche");
  else if (moi.versTel || moi.versPc) scene.dire(vitesse(moi.versTel + moi.versPc), [duree(Math.max(moi.resteTel || 0, moi.restePc || 0) || null), moi.versPc && "garde la page ouverte"].filter(Boolean).join(", "));
  else if (annonce > Date.now()) scene.dire("Partage activé", "touche Partager sous un fichier");
  else if (!direJeu(balle)) scene.dire("Connecté", { directe: "en liaison directe", partage: "par ton partage de connexion", box: "par le Wi-Fi" }[moi.liaison] || "");
}
setInterval(() => { if (vif?.moi.versTel || vif?.moi.versPc) fil.progres(); }, 250);

// Pendant une copie, l'écran reste allumé : l'iPhone met la page en pause dès qu'il s'éteint. Possible en https seulement.
let veille = null;
async function tenirEveille() {
  const oui = !coupe && !document.hidden && !!(vif?.moi.versTel || vif?.moi.versPc);
  if (oui && !veille && navigator.wakeLock) {
    veille = "demandée";
    veille = await navigator.wakeLock.request("screen").catch(() => null);
    veille?.addEventListener("release", () => veille = null);
  } else if (!oui && veille?.release) veille.release();
}
setInterval(tenirEveille, 1000);

// Chaque arrivée est fêtée par celui qui reçoit.
let connues = null;
function feter() {
  const maintenant = new Set(messages.flatMap(m => m.fichiers.filter(fini).map(f => f.id + (m.de === MOI ? ">pc" : ">" + MOI))));
  if (connues) new Set([...maintenant].filter(x => !connues.has(x)).map(x => x.split(">")[1])).forEach(q => scene.feter(q));
  connues = maintenant;
}

// ------------------------------------------------------------ aperçu

let vus = [], ici = 0; // identifiants montrés, et rang de celui qui est à l'écran
const parId = id => { for (const m of messages) for (const f of m.fichiers) if (f.id === id) return { f, m }; return {}; };

function voir(f, m) {
  vus = m.fichiers.filter(g => regardable(g, m)).map(g => g.id);
  ici = Math.max(0, vus.indexOf(f.id));
  $("bande").replaceChildren(...vus.map(id => {
    const { f: g } = parId(id);
    return g.media === "image" ? el("img", { src: pret(g), alt: g.nom })
      : el("video", { poster: adr("v/" + id), controls: true, playsinline: true, preload: "none", "aria-label": g.nom });
  }));
  $("vue").showModal();
  $("bande").scrollLeft = ici * $("bande").clientWidth;
  jouer();
  legender();
}

// Une seule vidéo à la fois est lue depuis le PC : les autres rendent leur connexion.
const lacher = v => { v.pause(); if (v.src && !v.src.startsWith("blob:")) { v.removeAttribute("src"); v.load(); } };
function jouer() {
  [...$("bande").children].forEach((v, i) => {
    if (v.tagName !== "VIDEO") return;
    if (i !== ici) return lacher(v);
    const { f } = parId(vus[i]);
    if (!v.src && f) v.src = pret(f) || surPlace(f) + "&voir=1";
    v.play().catch(() => {}); // Safari peut exiger un geste : le bouton de lecture est là
  });
}

if (!APPLE) $("vue-garder").textContent = "Enregistrer";
else if (PARTAGE || ACTIVABLE) $("vue-garder").textContent = "Dans Fichiers";
$(PARTAGE ? "vue-partager" : "vue-garder").classList.add("fort");
function legender() {
  const { f, m } = parId(vus[ici]);
  if (!f) return $("vue").close(); // retiré depuis le PC
  const la = !!pret(f), rang = vus.length > 1 ? `${ici + 1} sur ${vus.length}, ` : "";
  $("vue-garder").hidden = !la;
  $("vue-partager").hidden = !la || !(PARTAGE || ACTIVABLE);
  const choisir = $("vue-choisir"), route = colis.has(f.id);
  choisir.hidden = la || (route && !m.trier);
  choisir.classList.toggle("fort", !route);
  choisir.textContent = route ? "Ne plus garder" : m.trier && !gros(f) ? "Garder" : "Télécharger";
  $("vue-aide").textContent = !la ? rang + (route ? `elle arrive, ${Math.floor(100 * octetsDe(f) / (f.taille || 1))} %` : fini(f) ? "déjà enregistrée" : taille(f.taille))
    : !APPLE ? rang + "elle ira dans tes téléchargements et ta galerie."
    : PARTAGE ? "«\u00a0Partager\u00a0» sert aussi à mettre dans Photos."
    : f.media === "image" ? "Appuie longuement sur l'image, puis «\u00a0Enregistrer dans Photos\u00a0»."
    : "Mets la vidéo dans Fichiers, puis partage-la vers Photos.";
}
const affiche = () => parId(vus[ici]).f;
$("bande").addEventListener("scroll", () => {
  const n = Math.round($("bande").scrollLeft / $("bande").clientWidth);
  if (n === ici || !vus[n]) return;
  ici = n;
  jouer();
  legender();
}, { passive: true });
$("vue-choisir").onclick = () => {
  const f = affiche();
  if (colis.has(f.id)) colis.delete(f.id);
  else {
    recevoir(f);
    if (!colis.has(f.id)) return telecharger(surPlace(f), f.nom); // trop gros pour rester dans la page
    const { m } = parId(f.id), suite = vus.findIndex((id, i) => i > ici && enAttente(parId(id).f, m));
    if (suite > 0) setTimeout(() => $("vue").open && $("bande").scrollTo({ left: suite * $("bande").clientWidth, behavior: "smooth" }), 260);
  }
  fil.maj(messages);
  legender();
};
$("vue-fermer").onclick = () => $("vue").close();
$("vue-garder").onclick = () => enregistrer(affiche());
$("vue-partager").onclick = () => { const f = affiche(); if (!PARTAGE) $("vue").close(); partager([f]); };
$("vue").addEventListener("close", () => { $("bande").querySelectorAll("video").forEach(lacher); $("bande").replaceChildren(); });

// ------------------------------------------------------------ la boîte à médias

const agirBoite = donnees => poster("boite", donnees).then(() => true, e => { $("boite").close(); alerter(e.refus ? e.message : "Le PC ne répond pas."); return false; });
const carteBoite = new Carte($("carte-boite"), {
  vignette: id => adr("boite/v/" + id),
  actions: b => b.ouverte ? [["Montrer le code", true, ouvrirBoite], ["Jouer", false, jouerBalle], ["Fermer", false, () => agirBoite({ quoi: "fermer" })]]
    : [b.photos && ["Recevoir ici", true, () => agirBoite({ quoi: "passer" })], ["Rouvrir", false, () => agirBoite({ quoi: "rouvrir" })], ["Ranger", false, () => agirBoite({ quoi: "oublier" })]],
});
function jouerBalle() { // la partie se joue sur la page de la boîte ; elle saura revenir ici
  try { sessionStorage.setItem("retour", location.pathname); } catch { /* mémoire refusée */ }
  location.href = `/b/${vif.boite.code}/#jeu`;
}
let boiteVue = "";
function montrerBoite() {
  const b = vif.boite, cle = b?.ouverte ? b.debut + "" : "", bilan = b?.ouverte && `${compte(b)}, ${jusqua(b)}. ${b.photos ? attendus(b) : ""}`;
  if (cle && cle === boiteVue) return void ($("boite-compte").textContent = bilan);
  if (!cle && boiteVue) return $("boite").close();
  boiteVue = cle;
  if (!cle) return;
  const qr = el("div", { class: "qr", role: "img", "aria-label": "Code à scanner pour déposer des fichiers" });
  fetch(adr("boite/qr")).then(async r => { const t = await r.text(); if (!r.ok) throw new Error(t); qr.replaceChildren(new DOMParser().parseFromString(t, "image/svg+xml").documentElement); }).catch(e => { $("boite").close(); alerter(e.message); });
  $("boite").replaceChildren(el("h2", { id: "boite-titre" }, b.titre), el("p", { id: "boite-compte", role: "status" }, bilan), qr,
    el("p", { class: "sous-qr" }, "Chacun scanne ce code avec son appareil photo, en étant sur le même Wi-Fi que ton PC."),
    el("button", { type: "button", class: "bouton doux", id: "boite-jouer", onclick: jouerBalle }, "Jouer à la balle brûlante"),
    el("div", { class: "rang" }, el("button", { type: "button", class: "bouton doux", onclick: () => agirBoite({ quoi: "fermer" }) }, "Fermer la boîte"), el("button", { type: "button", class: "bouton fort", onclick: () => $("boite").close() }, "Terminé")));
}
function ouvrirBoite() {
  if (!vif) return;
  boiteVue = "";
  if (vif.boite?.ouverte) montrerBoite();
  else $("boite").replaceChildren(formulaire(agirBoite, () => $("boite").close()));
  $("boite").showModal();
  $("boite").scrollTop = 0;
}
$("b-boite").onclick = () => { $("renommer").close(); ouvrirBoite(); };
$("boite").onclick = e => { if (e.target === $("boite")) $("boite").close(); };

// ------------------------------------------------------------ lien avec le PC

function dessinerFil() {
  const deja = !fil.premier, nouveau = fil.maj(messages);
  if (nouveau?.texte && deja) {
    const vers = nouveau.de === MOI ? "pc" : MOI;
    if (!surprises.lireMot(nouveau.texte, nouveau.de, [vers])) scene.lancer(nouveau.de, vers, "feuille", .8);
  }
  feter();
  afficher();
}
const rouvrir = ecouter(adr("flux") + "&g=" + GENRE, {
  accueil: ({ toi }) => {
    coupe = false;
    coupeDepuis = 0;
    retenir({ vu: Date.now() });
    if (toi && toi !== MOI) { adopter(toi); if (!envoiEnCours()) location.reload(); } // le PC a réuni deux fiches de cet iPhone
  },
  fil: m => {
    messages = m;
    const la = new Set(m.flatMap(x => x.fichiers.map(f => f.id)));
    for (const [id, c] of colis) if (!la.has(id)) { if (c.url) URL.revokeObjectURL(c.url); colis.delete(id); }
    for (const x of m) if (x.de === "pc") for (const f of x.fichiers) if (f.la && (x.trier && f.media === "video" ? f.statut === "recu" : !garde(f))) recevoir(f); // y compris ce qu'un rechargement de la page a fait perdre
    if (vif) dessinerFil();
  },
  vif: v => {
    const premier = !vif, pretAvant = vif?.moi.recevoir;
    vif = { ...v, recuA: performance.now() };
    if (v.moi.soir) contexte.heure = v.moi.soir.heure;
    carteBoite.maj(v.boite);
    if ($("boite").open) montrerBoite();
    if (premier) { dessinerFil(); if ((APPLE || ANDROID) && !guide.ouvert) guide.reprendre(); } else { if (!pretAvant !== !v.moi.recevoir) fil.maj(messages); afficher(); }
    suivreLePc();
  },
  geste: g => scene.geste("pc", MOI, g.quoi),
  // Un envoi en cours ne survivrait pas au rechargement ; ce qui est reçu, si.
  occupe: () => envoiEnCours() || $("texte").value || document.querySelector("dialog[open]") || [...colis.values()].some(c => !c.url),
  coupe: () => { perdre(); encoreAccepte(); },
});
// Si le silence dure, on le cherche ailleurs, et on propose de scanner son code.
let recherche = false;
function perdre() {
  coupe = true;
  if (!coupeDepuis) { coupeDepuis = Date.now(); setTimeout(() => { if (coupe) { afficher(); $("carte-perdu").scrollIntoView({ block: "nearest", behavior: "smooth" }); } }, 9100); }
  afficher();
  if (recherche || document.hidden || Date.now() - coupeDepuis < 5000) return;
  recherche = true;
  ailleurs().then(page => { if (page && coupe && !envoiEnCours()) location.replace(page); }).finally(() => setTimeout(() => recherche = false, 5000));
}
// Le PC a raccroché : panne, ou accès coupé ? Dans ce cas, retour devant la porte.
let regardePorte = 0;
async function encoreAccepte() {
  if (Date.now() - regardePorte < 2500) return;
  regardePorte = Date.now();
  try {
    const r = await fetch(adr("entree") + "&g=" + GENRE, { signal: AbortSignal.timeout(4000) });
    if (r.status === 404 || r.ok && (await r.json()).etat !== "la") location.reload();
  } catch { /* le PC est injoignable, l'écran le dit déjà */ }
}

// Signe de vie : tient le PC au courant, et remarque un changement de Wi-Fi que Safari ne signale pas.
let rates = 0, vuLe = Date.now();
setInterval(async () => {
  if (document.hidden) return;
  try { await fetch(adr("ici"), { method: "POST", signal: AbortSignal.timeout(4000) }); rates = 0; if (Date.now() - vuLe > 60e3) retenir({ vu: vuLe = Date.now() }); }
  catch { if (++rates >= 2 && !vif?.moi.versTel && !vif?.moi.versPc) { rates = 0; perdre(); rouvrir(); } }
}, 5000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  rouvrir();
  if (guide.ouvert && guide.nom === "partager" && guide.k > 3) verifierActivation(true); // retour des Réglages
});
if (annonce) setTimeout(afficher, annonce - Date.now() + 50);

$("r-troupe").ontoggle = () => {
  if (!$("r-troupe").open) return coulisses?.fermer();
  coulisses ??= new Coulisses($("coulisses"), { scene, souris: false, choisissable: id => id === MOI, surCaractere: (id, cle) => poster("caractere", { cle }).catch(() => alerter("Caractère non changé : le PC ne répond pas.")) });
  coulisses.ouvrir();
  setTimeout(() => $("r-troupe").scrollIntoView({ block: "start", behavior: "smooth" }), 60);
};
$("renommer").addEventListener("close", () => $("r-troupe").open = false);
$("b-nom").onclick = () => {
  $("r-troupe").querySelector("small").textContent = "Ton personnage, leur énergie et le ciel.";
  $("nom").value = vif?.moi.nom || "";
  $("r-nom").open = false;
  $("r-nom").querySelector("small").textContent = vif?.moi.nom || "";
  $("b-boite").querySelector("small").textContent = vif?.boite?.ouverte ? "Ouverte, " + compte(vif.boite).toLowerCase() : "Un code à montrer, et chacun y dépose ses fichiers.";
  $("r-sons").checked = sonsAllumes();
  $("surprises-compte").textContent = `${surprises.compte} sur ${surprises.liste.length}`;
  surprises.dessiner($("surprises"));
  $("renommer").showModal();
  $("renommer").scrollTop = 0;
};
$("r-sons").onchange = e => allumerSons(e.target.checked);
$("renommer-non").onclick = () => $("renommer").close();
$("renommer").onclick = e => { if (e.target === $("renommer")) $("renommer").close(); };
$("renommer-form").onsubmit = async e => {
  e.preventDefault();
  $("renommer").close();
  try { await poster("nom", { nom: $("nom").value }); } catch (x) { alerter(x.refus ? x.message : "Nom non changé : le PC ne répond pas."); }
};

// Le clavier de l'iPhone recouvre la page au lieu de la réduire : on suit la hauteur vraiment visible,
// et la scène s'efface pour laisser la place à la conversation.
const hauteurs = {};
function ajuster() {
  const v = visualViewport;
  if (Math.abs(v.scale - 1) > .01) return; // zoom à deux doigts
  hauteurs[v.width] = Math.max(hauteurs[v.width] || 0, v.height);
  document.body.style.setProperty("--haut", v.height + "px");
  document.body.classList.toggle("clavier", v.height < hauteurs[v.width] - 140);
  scrollTo(0, 0);
}
visualViewport?.addEventListener("resize", ajuster);
if (visualViewport) ajuster();
