import { $, el, icone, coche, Fil, ecouter, heure, taille, vitesse, duree, jour, resume, total, fiche, pluriel, enumerer, lot } from "./commun.js";
import { Scene } from "./scene.js";
import { Surprises } from "./surprises.js";
import { GUIDES, contexte, montrerEtape, points } from "./guide.js";
import { sonsAllumes, allumerSons, volumeSons, reglerVolume } from "./sons.js";
import { Coulisses } from "./coulisses.js";
import { Carte, compte, formulaire } from "./boitier.js";
import { Mur } from "./mur.js";

$("b-menu").append(icone("menu"));
$("menu").querySelectorAll("[data-ic]").forEach(b => { b.prepend(icone(b.dataset.ic)); b.addEventListener("click", () => $("menu").hidePopover()); });
$("joindre").append(icone("plus"));
$("envoyer").append(icone("envoyer"));
document.querySelectorAll(".fermer").forEach(b => b.append(icone("fermer")));

let vif = null, messages = [], coupe = false, preparation = null, aVoir = 0;
const choix = new Set(); // destinataires choisis ; vide : tout le monde

// ------------------------------------------------------------ outils

let minuteurAlerte;
function alerter(texte, fixe) {
  $("alerte").textContent = texte;
  $("alerte").hidden = false;
  clearTimeout(minuteurAlerte);
  if (!fixe) { minuteurAlerte = setTimeout(() => $("alerte").hidden = true, 6000); scene.desoler(); }
}

async function agir(chemin, donnees = {}) {
  try {
    const r = await fetch("/api/" + chemin, {
      method: "POST", body: JSON.stringify(donnees), headers: { "X-Sabi": "1", "Content-Type": "application/json" },
    });
    if (!r.ok) { alerter(await r.text()); return null; }
    return await r.json();
  } catch { return null; /* la coupure est déjà signalée */ }
}

async function poserQr(ou, quoi) {
  const r = await fetch("/api/qr/" + quoi).catch(() => null);
  ou.innerHTML = r?.ok ? await r.text() : "";
  if (r && !r.ok) alerter(await r.text());
  return !!r?.ok;
}

const appareil = id => vif?.appareils.find(a => a.id === id);
const nomDe = id => appareil(id)?.nom || "un iPhone retiré";
const couleurDe = id => "c-" + (id === "pc" ? "indigo" : appareil(id)?.couleur || "corail");
const vises = m => m.pour.filter(appareil);
const plusieurs = () => vif?.appareils.length > 1;

// ------------------------------------------------------------ la conversation

const surprises = new Surprises(true);
let jongle = null; // la partie en solo, quand personne n'est là : { n, record, fini }
const scene = surprises.scene = new Scene($("scene"), {
  moi: "pc", ciel: 82, sol: 40, echelle: .94,
  surGeste: (id, quoi) => { if (id !== "pc") agir("geste", { id, quoi }); },
  surSurprise: id => surprises.trouver(id),
  surJongle: (n, fini) => {
    const avant = +localStorage.getItem("jongles") || 0;
    if (n > avant) localStorage.setItem("jongles", n);
    clearTimeout(jongle?.minuteur);
    jongle = { n, fini, record: Math.max(n, avant), nouveau: n > avant && avant > 0 };
    if (fini) jongle.minuteur = setTimeout(() => { jongle = null; raconter(); }, 2600);
    raconter();
  },
  surPasse: async () => { if (!await agir("passe") && vif) scene.jouer(vif.balle); },
  surAppareil: id => viser(id),
});

let coulisses = null; // la petite scène des réglages, montée la première fois qu'on l'ouvre
const partChez = (f, q) => f.chez[q] ? 1 : Math.min(1, (vif?.servis[f.id]?.[q] || 0) / (f.taille || 1));
const moyenne = (liste, de) => liste.reduce((s, x) => s + de(x), 0) / (liste.length || 1);

const arrive = (f, m) => m.de === "pc" ? vises(m).length > 0 && vises(m).every(q => f.chez[q]) : f.statut === "recu";
const part = (f, m) => m.de === "pc" ? moyenne(vises(m), q => partChez(f, q)) : Math.min(1, (vif?.progres[f.id] || 0) / (f.taille || 1));

function etat(m) {
  const h = heure(m.date);
  if (!m.fichiers.length) return m.de === "pc" && plusieurs() ? `pour ${enumerer(vises(m).map(nomDe))}, ${h}` : h;
  const seule = m.fichiers.length === 1 && m.fichiers[0].fiche;
  const quoi = (m.soir ? "Copie du soir, " : m.auto ? "Envoi automatique, " : "") + (m.fichiers.length > 1 ? resume(m.fichiers) + ", " : seule && m.de !== "pc" ? fiche(seule) + ", " : ""), poids = total(m.fichiers);
  if (m.de !== "pc") {
    if (m.fichiers.some(f => f.statut === "echec")) return [el("span", { class: "ko" }, "Envoi interrompu, à refaire depuis l'iPhone"), ", " + h];
    if (m.fichiers.every(f => arrive(f, m))) return [quoi + "reçu à " + h + " ", coche()];
    const octets = m.fichiers.reduce((s, f) => s + part(f, m) * f.taille, 0);
    return quoi + taille(octets) + " sur " + taille(poids) + (appareil(m.de)?.versPc ? "" : ", en pause");
  }
  const eux = vises(m);
  if (!eux.length) return quoi + (m.pour.length ? "l'iPhone a été retiré" : "part dès qu'un iPhone arrive");
  if (m.fichiers.every(f => arrive(f, m))) {
    const tous = s => m.fichiers.every(f => eux.every(q => f.chez[q] === s));
    return [quoi + (tous("enregistre") ? "enregistré par " : tous("partage") ? "partagé par " : "reçu par ") + enumerer(eux.map(nomDe)) + ", " + h + " ", coche()];
  }
  const avance = q => m.fichiers.reduce((s, f) => s + partChez(f, q) * f.taille, 0);
  const tetes = eux.length > 1 ? el("span", { class: "tetes" }, ...eux.map(q => el("span", { class: "tete " + couleurDe(q), style: "--q:" + avance(q) / (poids || 1), title: nomDe(q) }))) : null;
  const reste = eux.filter(q => !m.fichiers.every(f => f.chez[q])), encours = reste.filter(q => appareil(q).versTel);
  const octets = reste.reduce((s, q) => s + avance(q), 0);
  if (m.trier && reste.some(q => appareil(q).present)) {
    const n = m.fichiers.filter(f => eux.some(q => f.chez[q])).length, noms = enumerer(eux.map(nomDe));
    return [tetes, ` ${quoi}${n ? `${noms} en garde ${n} pour l'instant` : noms + (eux.length > 1 ? " choisissent" : " choisit")}`];
  }
  if (encours.length) return [tetes, ` ${quoi}${taille(octets)} sur ${taille(poids * reste.length)}`];
  const absents = reste.filter(q => !appareil(q).present);
  if (absents.length) return [tetes, ` ${quoi}attend ${enumerer(absents.map(nomDe))}`];
  return [tetes, " " + quoi + (octets ? "en pause" : "la passe part")];
}

function actions(m) {
  const sortie = [], la = m.fichiers.find(f => m.de !== "pc" && arrive(f, m) && f.la);
  if (la) sortie.push(el("button", { class: "lien", onclick: () => agir("ouvrir", { id: la.id, dossier: true }) }, "Voir dans le dossier"));
  if (m.fichiers.some(f => f.heic === "conversion")) sortie.push(el("span", {}, "Conversion en JPG"));
  else if (m.fichiers.some(f => f.heic === "echec")) sortie.push(el("span", {}, "Conversion en JPG impossible, l'original est intact"));
  else if (m.fichiers.some(f => f.heic && f.la)) sortie.push(el("button", { class: "lien", onclick: () => agir("convertir", { id: m.id }) }, "Convertir en JPG"));
  if (m.texte) sortie.push(el("button", { class: "lien" + (m.de === "pc" ? " discret" : ""), onclick: e => copier(m.texte, e.target) }, "Copier"));
  const autres = (vif?.appareils || []).filter(a => a.id !== m.de && !m.pour.includes(a.id));
  if (autres.length && (m.texte || m.de === "pc" || la))
    sortie.push(el("button", { class: "lien discret", onclick: () => agir("relayer", { id: m.id }) }, autres.length > 1 ? "Passer aussi aux autres" : "Passer aussi à " + autres[0].nom));
  sortie.push(el("button", { class: "lien discret", onclick: () => agir("retirer", { id: m.id }) }, "Retirer"));
  return sortie;
}

async function copier(texte, bouton) {
  await navigator.clipboard.writeText(texte);
  bouton.textContent = "Copié";
  setTimeout(() => bouton.textContent = "Copier", 1500);
}

const lisible = f => f.la && f.statut !== "encours" && f.statut !== "echec";
const fil = new Fil($("fil"), "pc", {
  auteur: m => ({ classe: couleurDe(m.de), nom: m.de !== "pc" && plusieurs() ? nomDe(m.de) : "" }),
  part, arrive, etat, actions,
  attend: (f, m) => m.trier && f.media === "video" && !vises(m).some(q => partChez(f, q)),
  image: f => lisible(f) ? "/api/v/" + f.id : null,
  video: f => lisible(f) ? "/api/video/" + f.id + "#t=0.1" : null,
  cle: () => vif?.appareils.map(a => a.id + a.nom).join() || "",
  titre: f => !lisible(f) ? null : f.ouvrable ? "Ouvrir" : "Montrer dans le dossier",
  toucher: f => agir("ouvrir", { id: f.id }),
  sortir: f => lisible(f) ? `application/octet-stream:${f.nom}:${location.origin}/api/fichier/${f.id}` : null,
});

// ------------------------------------------------------------ la scène

let finJeu;
function direJeu(b) {
  clearTimeout(finJeu);
  const reste = vif.recuA + b.reste * 1000 - performance.now();
  if (!b.serie || reste < -2500) return false;
  finJeu = setTimeout(afficher, (reste > 0 ? reste : reste + 2500) + 20);
  if (reste > 0) scene.dire(pluriel(b.serie, "passe", "passes"), b.serie >= b.record && b.serie > 1 ? "nouveau record" : b.chez === "pc" ? "vite, renvoie-la" : "record " + b.record);
  else scene.dire("La balle est tombée", pluriel(b.serie, "passe", "passes") + ", record " + b.record);
  return true;
}

// Le titre de la fenêtre se lit dans la barre des tâches : on y met l'avancement, ou ce qui reste à voir.
function avancer(copie) {
  let pour = "";
  if (copie) {
    const route = messages.flatMap(m => m.fichiers.filter(f => !arrive(f, m) && part(f, m) > 0).map(f => [f.taille, part(f, m)])), poids = route.reduce((s, [t]) => s + t, 0);
    if (poids) pour = `${Math.floor(100 * route.reduce((s, [t, p]) => s + t * p, 0) / poids)}\u00a0% `;
  } else if (aVoir) pour = `(${aVoir}) `;
  if (document.title !== pour + "Sabi Pass Pass") document.title = pour + "Sabi Pass Pass";
}

function raconter() {
  const eux = vif.appareils, la = eux.filter(a => a.present), noms = enumerer(la.map(a => a.nom));
  const vers = eux.filter(a => a.versTel), depuis = eux.filter(a => a.versPc);
  if (coupe) return scene.dire("Arrêté", "relance depuis l'icône du Bureau");
  if (preparation) return scene.dire(preparation, "je prépare la passe");
  avancer(vers.length || depuis.length);
  if (vers.length || depuis.length) {
    const debit = eux.reduce((s, a) => s + a.versTel + a.versPc, 0);
    const reste = Math.max(...vers.map(a => a.resteTel || 0), ...depuis.map(a => a.restePc || 0));
    const qui = vers.length && depuis.length ? "dans les deux sens" : vers.length ? "vers " + enumerer(vers.map(a => a.nom)) : "depuis " + enumerer(depuis.map(a => a.nom));
    return scene.dire(vitesse(debit), [qui, reste && duree(reste)].filter(Boolean).join(", "));
  }
  if (jongle) return scene.dire(jongle.fini ? "Elle est tombée" : pluriel(jongle.n, "jongle", "jongles"), jongle.fini ? `${pluriel(jongle.n, "jongle", "jongles")}, record ${jongle.record}` : jongle.nouveau ? "nouveau record" : jongle.n < 3 ? "retape-la avant qu'elle tombe" : "record " + jongle.record);
  if (direJeu(vif.balle)) return;
  const attente = messages.filter(m => m.de === "pc").flatMap(m => m.fichiers.filter(f => !arrive(f, m))).length;
  if (la.length > 1) scene.dire(la.length > 3 ? la.length + " appareils sont là" : noms + " sont là", "touche la balle pour jouer");
  else if (vif.exports?.finissent.length) scene.dire("Bientôt prêt", vif.exports.finissent[0].replace(/^(.{26}).+$/, "$1…") + " partira une fois terminé");
  else if (la.length) scene.dire(noms + " est là", { directe: "en liaison directe", partage: "le PC est sur son partage de connexion", box: "par le Wi-Fi" }[la[0].liaison] || "");
  else if (!eux.length) scene.dire("Personne pour l'instant", "scanne le code avec un iPhone");
  else scene.dire(eux.length > 1 ? "Tout le monde dort" : eux[0].nom + " dort", "ouvre la page dessus" + (attente ? ", " + (eux.length > 1 ? pluriel(attente, "fichier attend", "fichiers attendent") : pluriel(attente, "fichier l'attend", "fichiers l'attendent")) : ""));
}

const direct = () => vif.appareils.some(a => a.liaison === "directe" || a.liaison === "partage");

function afficher() {
  if (!vif) return;
  const vide = !messages.length, seul = !vif.appareils.length;
  $("accueil").hidden = !seul;
  $("vide").hidden = !vide || seul;
  if (!$("accueil").hidden && !$("accueil-qr").firstChild) poserQr($("accueil-qr"), "box");
  $("conseil").hidden = !vif.conseil || vif.liaison.etat === "active";

  for (const id of choix) if (!appareil(id)) choix.delete(id);
  const plus = plusieurs();
  scene.troupeDe([
    { id: "pc", genre: "pc", couleur: "indigo", nom: "Ce PC", present: !coupe, caractere: vif.reglages.caractere },
    ...vif.appareils.map(a => ({ ...a, present: a.present && !coupe, choix: plus, ecarte: choix.size > 0 && !choix.has(a.id) })),
  ]);
  scene.couler(coupe ? [] : vif.appareils.flatMap(a => [{ de: "pc", vers: a.id, debit: a.versTel }, { de: a.id, vers: "pc", debit: a.versPc }]));
  scene.jouer(vif.balle);
  coulisses?.maj();
  raconter();
  fil.progres();
  montrerPour();
  montrerAppareils();
  carteBoite.maj(vif.boite);
  if (mur.ouvert) mur.maj(vif.boite);

  montrerMenu();
  montrerPorte();
  if ($("reglages").open) { montrerExports(); $("r-fond").checked = vif.reglages.fond; }
  suivreDirect();
}

// Le menu dit où en est chaque chose, pour ne pas avoir à l'ouvrir.
function montrerMenu() {
  const la = vif.appareils.filter(a => a.present), enDirect = direct() || vif.liaison.etat === "active", b = vif.boite;
  const dire = (id, texte) => { const s = $(id).querySelector("small"); if (s.textContent !== texte) s.textContent = texte; };
  dire("b-qr", !vif.appareils.length ? "Fais entrer le premier" : la.length ? enumerer(la.map(a => a.nom)) + (la.length > 1 ? " sont là" : " est là") : vif.appareils.length > 1 ? `${vif.appareils.length} connus, aucun ici` : vif.appareils[0].nom + " n'est pas là");
  dire("b-boite", b?.ouverte ? "Ouverte, " + compte(b).replace(/^E/, "e") : "Un code à montrer, et chacun y dépose ses fichiers");
  $("b-direct").querySelector("b").textContent = enDirect ? "En direct" : "Passer en direct";
  dire("b-direct", enDirect ? "Les fichiers passent sans la box" : "Quand le Wi-Fi est lent ou absent");
}

// ------------------------------------------------------------ quelqu'un frappe à la porte

const SORTES = { ipad: "Un iPad", android: "Un Android", iphone: "Un iPhone" };
let frappe = "";
function montrerPorte() {
  const d = !coupe && vif.demandes[0], hote = document.querySelector("dialog[open]") || document.body;
  if (d && $("porte").parentElement !== hote) hote.append($("porte")); // un dialogue ouvert rend le reste intouchable
  if ((d?.id || "") === frappe) return;
  frappe = d?.id || "";
  $("porte").hidden = !d;
  scene.toquer(d ? { genre: d.genre, signe: d.signe[0] } : null);
  if (!d) return;
  const qui = SORTES[d.genre] || "Un téléphone";
  $("porte-signe").textContent = d.signe[0];
  $("porte-titre").textContent = qui + " veut entrer";
  $("porte-texte").replaceChildren("Son signe : ", el("b", {}, d.signe[1]), ".", el("br"), "Tu ne vois pas le même sur le téléphone ? Dis non.");
  $("porte").style.animation = "none"; void $("porte").offsetWidth; $("porte").style.animation = ""; // une seconde demande refrappe
  if (!document.hasFocus() && memoire("prevenir") === "1" && window.Notification?.permission === "granted") {
    const n = new Notification(qui + " veut entrer", { body: `Son signe : ${d.signe[1]}.`, tag: "porte", icon: "/favicon.ico", silent: sonsAllumes() });
    n.onclick = () => { focus(); n.close(); };
  }
}
async function repondre(oui) {
  const id = frappe;
  $("porte").hidden = true;
  await agir("entree", { id, oui });
  if ($("qr").open && oui) $("qr").close();
}
$("porte-oui").onclick = () => repondre(true);
$("porte-non").onclick = () => repondre(false);

// Chaque arrivée est fêtée par celui qui reçoit.
let connues = null;
function feter() {
  const maintenant = new Set(messages.flatMap(m => m.fichiers.flatMap(f => m.de === "pc" ? vises(m).filter(q => f.chez[q]).map(q => f.id + ">" + q) : f.statut === "recu" ? [f.id + ">pc"] : [])));
  if (connues) new Set([...maintenant].filter(x => !connues.has(x)).map(x => x.split(">")[1])).forEach(q => scene.feter(q));
  connues = maintenant;
}

function dessinerFil() {
  const deja = !fil.premier, nouveau = fil.maj(messages);
  if (nouveau && deja && nouveau.texte) {
    const vers = nouveau.de === "pc" ? vises(nouveau) : ["pc"];
    if (!surprises.lireMot(nouveau.texte, nouveau.de, vers)) for (const q of vers) scene.lancer(nouveau.de, q, "feuille", .8);
  }
  if (nouveau && deja && nouveau.de !== "pc" && document.hidden) aVoir++;
  prevenir();
  feter();
  afficher();
}

ecouter("/api/flux", {
  accueil: () => { coupe = false; $("alerte").hidden = true; },
  fil: m => { messages = m; if (vif) dessinerFil(); },
  vif: v => {
    const noms = x => x?.appareils.map(a => a.id + a.nom).join(), change = !vif || noms(vif) !== noms(v);
    vif = { ...v, recuA: performance.now() };
    if (change) dessinerFil(); else afficher();
    montrerSuivi();
  },
  geste: g => scene.geste(g.de, "pc", g.quoi),
  occupe: () => mur.ouvert || preparation || $("texte").value || document.querySelector("dialog[open]"),
  coupe: () => { coupe = true; alerter("Sabi Pass Pass est arrêté. Relance-le depuis l'icône du Bureau.", true); afficher(); },
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) { aVoir = 0; if (vif) raconter(); } });

// ------------------------------------------------------------ le guide de l'iPhone, montré ici en même temps

let cleSuivi = "";
function montrerSuivi() {
  const a = vif.appareils.filter(x => x.guide).sort((x, y) => y.guide.n - x.guide.n)[0], g = a?.guide;
  const cle = g ? [a.id, a.nom, g.nom, g.etape, a.soir?.heure].join() : "";
  if (cle === cleSuivi) return;
  cleSuivi = cle;
  if (a?.soir) contexte.heure = a.soir.heure;
  $("suivi").hidden = !g;
  document.body.classList.toggle("suivi-la", !!g);
  if (!g) return $("suivi").replaceChildren();
  const n = GUIDES[g.nom].etapes.length, k = Math.min(g.etape, n - 1), aller = etape => agir("guide", { id: a.id, etape });
  $("suivi").replaceChildren(
    el("header", {}, el("span", {}, "Sur ", el("b", {}, a.nom), `, étape ${k + 1} sur ${n}`), el("button", { "aria-label": "Fermer", title: "Fermer", onclick: () => aller(null) }, icone("fermer"))),
    points(n, k), montrerEtape(g.nom, k, null, true),
    el("div", { class: "rang" }, el("button", { class: "bouton doux", disabled: !k, onclick: () => aller(k - 1) }, "Retour"), el("button", { class: "bouton fort", disabled: k === n - 1, onclick: () => aller(k + 1) }, "Suivant")));
}

// ------------------------------------------------------------ à qui

function viser(id) {
  if (id === null) choix.clear();
  else if (!choix.delete(id)) choix.add(id);
  if (choix.size === vif.appareils.length) choix.clear();
  afficher();
}
let clePour = "";
function montrerPour() {
  $("pour").hidden = !plusieurs();
  const cle = JSON.stringify([vif.appareils.map(a => [a.id, a.nom, a.couleur]), [...choix]]);
  if (cle === clePour) return;
  clePour = cle;
  const avant = document.activeElement?.dataset?.q;
  $("pour").replaceChildren("Pour",
    el("button", { type: "button", class: "puce tous", "data-q": "*", "aria-pressed": String(!choix.size), onclick: () => viser(null) }, "tout le monde"),
    ...vif.appareils.map(a => el("button", { type: "button", class: "puce c-" + a.couleur, "data-q": a.id, "aria-pressed": String(choix.has(a.id)), onclick: () => viser(a.id) }, el("span", { class: "tete" }), a.nom)));
  if (avant) $("pour").querySelector(`[data-q="${avant}"]`)?.focus();
}

let cleAppareils = "", enQuestion = null; // enQuestion : { id, quoi } quand une ligne attend une réponse
function montrerAppareils() {
  const cle = JSON.stringify([vif.appareils.map(a => [a.id, a.nom, a.present]), enQuestion]);
  if (cle === cleAppareils) return;
  cleAppareils = cle;
  $("appareils").hidden = !vif.appareils.length;
  const demander = q => { enQuestion = q; montrerAppareils(); };
  const bouton = (libelle, fort, faire) => el("button", { type: "button", class: "bouton " + (fort ? "fort" : "doux"), onclick: faire }, libelle);
  $("appareils").replaceChildren(...vif.appareils.map(a => {
    const freres = vif.appareils.filter(b => b.id !== a.id && b.genre === a.genre), tete = el("span", { class: "tete" });
    const question = enQuestion?.id === a.id && enQuestion.quoi, li = (...x) => el("li", { class: "c-" + a.couleur, "data-id": a.id }, tete, ...x);
    if (question === "retirer") return li(el("span", { class: "question" }, `${a.nom} ne pourra plus entrer sans ton accord.`),
      bouton("Couper l'accès", true, () => { demander(null); agir("oublier", { id: a.id }); }), bouton("Garder", false, () => demander(null)));
    if (question === "double") return li(el("span", { class: "question" }, `${a.nom} est le même téléphone que :`),
      ...freres.map(b => bouton(b.nom, false, () => { demander(null); agir("fusionner", { id: a.id, avec: b.id }); })), el("button", { class: "lien", onclick: () => demander(null) }, "Annuler"));
    return li(el("strong", {}, a.nom),
      el("span", {}, a.present ? "là en ce moment" : new Date(a.vu * 1000).toDateString() === new Date().toDateString() ? "vu à " + heure(a.vu) : "vu le " + new Date(a.vu * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })),
      el("span", { class: "actes" }, freres.length > 0 && el("button", { class: "lien", onclick: () => demander({ id: a.id, quoi: "double" }) }, "En double ?"), el("button", { class: "lien", onclick: () => demander({ id: a.id, quoi: "retirer" }) }, "Retirer")));
  }));
}

// ------------------------------------------------------------ envoyer

function envoyerUn(fichier, ident, pour, prefixe, suite) {
  return new Promise(fini => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/ajouter");
    x.setRequestHeader("X-Sabi", "1");
    x.setRequestHeader("X-Lot", ident);
    x.setRequestHeader("X-Pour", pour.join(","));
    x.setRequestHeader("X-Nom", encodeURIComponent(fichier.name));
    x.setRequestHeader("X-Suite", suite.filter(f => /\.(mp4|mov|m4v)$/i.test(f.name)).length);
    x.upload.onprogress = e => { preparation = prefixe + Math.floor(100 * e.loaded / (e.total || 1)) + "\u00a0%"; if (vif) raconter(); };
    x.onload = () => { if (x.status !== 200) alerter(fichier.name + " : " + x.responseText); fini(); };
    x.onerror = () => { alerter("Impossible de lire " + fichier.name + "."); fini(); };
    x.send(fichier);
  });
}
let file = Promise.resolve();
function ajouter(fichiers, pour = [...choix]) {
  if (!fichiers.length) return;
  const ident = lot();
  file = file.then(async () => {
    for (const [i, f] of fichiers.entries()) await envoyerUn(f, ident, pour, fichiers.length > 1 ? `${i + 1} sur ${fichiers.length}, ` : "", fichiers.slice(i + 1));
    preparation = null;
    afficher();
  });
}

$("joindre").onclick = () => $("champ").click();
$("champ").onchange = e => { ajouter([...e.target.files]); e.target.value = ""; };

$("saisie").onsubmit = async e => {
  e.preventDefault();
  const texte = $("texte").value.trim();
  if (!texte) return $("champ").click();
  $("texte").value = "";
  $("envoyer").classList.remove("tir");
  void $("envoyer").offsetWidth;
  $("envoyer").classList.add("tir");
  if (!await agir("texte", { texte, pour: [...choix] })) $("texte").value = texte;
};
$("texte").oninput = () => { const r = $("texte").getBoundingClientRect(); scene.ecrire([r.left + Math.min(r.width, 20 + $("texte").value.length * 8), r.top]); };
$("texte").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("saisie").requestSubmit(); } };

// Une capture collée s'appelle toujours « image.png » : on lui donne l'heure pour la reconnaître.
addEventListener("paste", e => {
  const fichiers = [...e.clipboardData?.files || []];
  if (!fichiers.length) return;
  e.preventDefault();
  const maintenant = new Date().toLocaleTimeString("fr-FR").replaceAll(":", "-");
  ajouter(fichiers.map(f => f.name === "image.png" ? new File([f], `Capture ${maintenant}.png`, { type: f.type }) : f));
});

// Un dossier déposé est parcouru en entier.
async function fichiersDe(entree) {
  if (entree.isFile) return [await new Promise((ok, non) => entree.file(ok, non))];
  const lecteur = entree.createReader(), tous = [];
  for (;;) {
    const lus = await new Promise((ok, non) => lecteur.readEntries(ok, non));
    if (!lus.length) return tous;
    for (const e of lus) tous.push(...await fichiersDe(e));
  }
}

// Survol : une cible par appareil, plus une pour tout le monde.
let survol = 0;
let sortant = false; // on fait glisser un fichier du fil vers un dossier : la fenêtre ne doit pas le reprendre
addEventListener("dragstart", () => sortant = true);
addEventListener("dragend", () => sortant = false);
const avecFichiers = e => !sortant && e.dataTransfer && [...e.dataTransfer.types].includes("Files");
function montrerCibles() {
  const eux = vif?.appareils || [];
  const cible = (q, classe, titre, detail) => el("div", { class: "cible " + classe, "data-pour": q }, el("strong", {}, titre), el("span", {}, detail));
  $("depot").replaceChildren(...eux.length > 1
    ? [...eux.map(a => cible(a.id, "c-" + a.couleur, a.nom, a.present ? "lâche ici" : "dort, recevra en ouvrant la page")), cible("", "c-indigo", "Tout le monde", pluriel(eux.length, "appareil", "appareils"))]
    : [cible("", eux.length ? "c-" + eux[0].couleur : "c-indigo", "Lâche, je passe", eux.length ? "à " + eux[0].nom : "au premier iPhone qui arrive")]);
}
const finSurvol = () => { survol = 0; scene.saliver(false); document.body.classList.remove("survol"); scene.regarder(null); };
addEventListener("dragenter", e => { if (avecFichiers(e)) { e.preventDefault(); if (!survol++) { montrerCibles(); scene.saliver(true); } document.body.classList.add("survol"); } });
addEventListener("dragleave", e => { if (avecFichiers(e) && --survol <= 0) finSurvol(); });
addEventListener("dragover", e => {
  if (sortant) return;
  e.preventDefault();
  scene.regarder([e.clientX, e.clientY]);
  const vise = e.target.closest?.(".cible");
  for (const c of $("depot").children) c.classList.toggle("vise", c === vise);
});
addEventListener("drop", async e => {
  e.preventDefault();
  if (sortant) return;
  const q = e.target.closest?.(".cible")?.dataset.pour, pour = q === undefined ? [...choix] : q ? [q] : [];
  finSurvol();
  scene.perso("pc")?.avaler();
  const entrees = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  const directs = [...e.dataTransfer.files];
  try {
    ajouter(entrees.length ? (await Promise.all(entrees.map(fichiersDe))).flat() : directs, pour);
  } catch {
    alerter("Ce dossier n'a pas pu être lu en entier. Dépose directement les fichiers.");
  }
});

// Haut, haut, bas, bas, gauche, droite, gauche, droite, B, A.
const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let pasCode = 0;
addEventListener("keydown", e => {
  pasCode = e.key === CODE[pasCode] ? pasCode + 1 : e.key === CODE[0] ? 1 : 0;
  if (pasCode < CODE.length) return;
  pasCode = 0;
  e.preventDefault();
  surprises.trouver("konami");
  vif?.appareils.forEach(a => scene.decoller(a.id));
  scene.decoller("pc");
  setTimeout(() => scene.disco(), 6200);
});
addEventListener("beforeunload", e => { if (preparation) e.preventDefault(); });

// ------------------------------------------------------------ liaison directe

let vueDirect = null, ajout = null; // ajout : étape demandée pour faire venir un iPhone de plus
const PANNES = {
  WiFiDeviceOff: "Le Wi-Fi du PC est éteint. Allume-le, puis réessaie.",
  NoConnection: "Le PC n'est relié à aucun réseau. Windows a besoin d'une connexion active pour ouvrir la liaison.",
  OperationInProgress: "Windows est déjà en train d'ouvrir un point d'accès. Attends quelques secondes et réessaie.",
};

function etapeDirect() {
  const l = vif.liaison;
  if (l.etat === "demarrage" || l.etat === "erreur") return l.etat;
  if (l.etat !== "active") return direct() ? "partage" : "debut";
  if (ajout) return ajout;
  if (vif.appareils.some(a => a.liaison === "directe")) return "gagne";
  return l.clients ? "page" : "wifi";
}

function suivreDirect() {
  if (!$("direct").open) return;
  const etape = etapeDirect();
  if (etape === vueDirect) return;
  vueDirect = etape;
  const l = vif.liaison, partage = vif.appareils.find(a => a.liaison === "partage");
  const bouton = (libelle, fort, faire) => el("button", { class: "bouton " + (fort ? "fort" : "doux"), onclick: faire }, libelle);
  const ouvrir = libelle => bouton(libelle, true, () => agir("liaison", { ouvrir: true }));
  const fermer = (libelle, fort) => bouton(libelle, fort, () => $("direct").close());
  const aller = (libelle, fort, ou) => bouton(libelle, fort, () => { ajout = ou; suivreDirect(); });
  const couper = () => bouton("Couper la liaison", false, () => { agir("liaison", { ouvrir: false }); $("direct").close(); });
  const titre = t => el("h2", { id: "direct-titre" }, t), p = (...x) => el("p", {}, ...x), rang = (...x) => el("div", { class: "rang" }, ...x);
  const image = quoi => { const d = el("div", { class: "qr", role: "img", "aria-label": "QR code à scanner avec l'iPhone" }); poserQr(d, quoi); return d; };
  const vues = {
    debut: () => [titre("Passer en direct"),
      p("Le PC ouvre son propre Wi-Fi rapide et les iPhones s'y connectent. Les fichiers ne passent plus par la box."),
      p("Le PC garde sa connexion internet et la partage avec eux. Le réseau se coupe quand tu fermes Sabi Pass Pass."),
      rang(ouvrir("Ouvrir la liaison"), fermer("Annuler"))],
    demarrage: () => [titre("J'ouvre la liaison"), el("div", { class: "attente" }, el("i"), "Quelques secondes")],
    wifi: () => [titre("D'abord, le Wi-Fi du PC"), image("wifi"),
      p("Scanne ce code avec l'appareil photo de l'iPhone, puis touche « Rejoindre »."),
      p("Sans scanner : réseau ", el("span", { class: "cle" }, l.ssid), ", mot de passe ", el("span", { class: "cle" }, l.cle), "."),
      rang(aller("C'est rejoint", true, "page"), couper())],
    page: () => [titre("Ensuite, la conversation"), image("directe"),
      p("Scanne ce second code, ou reviens sur la page si elle est déjà ouverte dans Safari."),
      rang(aller("Revoir le Wi-Fi", false, "wifi"), couper())],
    gagne: () => [titre("Vous êtes en direct"),
      p(enumerer(vif.appareils.filter(a => a.liaison === "directe").map(a => a.nom)) + " : les fichiers passent sans la box. Reste près du PC pour aller au plus vite."),
      rang(fermer("C'est parti", true), aller("Ajouter un iPhone", false, "wifi"), couper())],
    partage: () => [titre("Vous êtes déjà en direct"),
      p(partage ? `Le PC est sur le partage de connexion de ${partage.nom} : les fichiers vont droit de l'un à l'autre.` : "Les fichiers passent sans la box."),
      p("Un autre iPhone peut venir en rejoignant ce même réseau, puis en scannant le code de la conversation."),
      rang(fermer("C'est parti", true))],
    erreur: () => [titre("La liaison ne s'ouvre pas"),
      p(PANNES[Object.keys(PANNES).find(k => l.erreur.includes(k))] || "Windows a répondu : " + l.erreur),
      rang(ouvrir("Réessayer"), fermer("Fermer"))],
  };
  $("direct-corps").replaceChildren(el("div", { class: "etape" }, ...vues[etape]()));
}
function ouvrirDirect() {
  if (!vif) return;
  vueDirect = ajout = null;
  $("direct").showModal();
  suivreDirect();
}
$("b-direct").onclick = $("accueil-direct").onclick = ouvrirDirect;
$("conseil-oui").onclick = () => { agir("conseil-vu"); ouvrirDirect(); };
$("conseil-non").onclick = () => agir("conseil-vu");
$("direct").addEventListener("close", () => ajout = null);

// ------------------------------------------------------------ prévenir quand la fenêtre est derrière

const memoire = (cle, valeur) => { try { return valeur === undefined ? localStorage.getItem(cle) : localStorage.setItem(cle, valeur); } catch { return null; } };
let annonces = null; // messages déjà arrivés en entier, avec leur nombre de fichiers
function prevenir() {
  const arrives = new Map(messages.filter(m => m.auto || m.de !== "pc" && m.fichiers.every(f => arrive(f, m))).map(m => [m.id, m.fichiers.length]));
  const neufs = annonces ? messages.filter(m => arrives.has(m.id) && annonces.get(m.id) !== arrives.get(m.id)) : [];
  annonces = arrives;
  if (document.hasFocus() || memoire("prevenir") !== "1" || window.Notification?.permission !== "granted") return;
  for (const m of neufs) {
    const quoi = m.texte || (m.fichiers.length > 1 ? resume(m.fichiers) : m.fichiers[0].nom);
    const n = new Notification(m.auto ? "Prêt pour le téléphone" : nomDe(m.de), { body: quoi.slice(0, 160), tag: m.id, renotify: true, icon: "/favicon.ico", silent: sonsAllumes() });
    n.onclick = () => { focus(); n.close(); };
  }
}

// ------------------------------------------------------------ réglages

function voirVolet(id) {
  for (const b of $("r-volets").children) { const oui = b.dataset.volet === id; b.setAttribute("aria-pressed", String(oui)); $(b.dataset.volet).hidden = !oui; }
  if (id !== "r-troupe") return coulisses?.fermer();
  coulisses ??= new Coulisses($("r-troupe"), { scene, surCaractere: (id, cle) => agir("caractere", { id, cle }), surBalle: balle => agir("reglages", { balle }) });
  coulisses.ouvrir();
}
for (const b of $("r-volets").children) b.onclick = () => { voirVolet(b.dataset.volet); $(b.dataset.volet).scrollTop = 0; };
$("reglages").addEventListener("close", () => coulisses?.fermer());

function montrerReception(souci) {
  const { chemin, origine } = vif.reception, voulu = vif.reglages.reception, note = $("r-reception").querySelector("small");
  note.classList.toggle("ko", !!souci || (origine && !!voulu));
  note.textContent = souci || (origine && voulu ? `${voulu} est introuvable pour l'instant. En attendant, tout arrive dans ${chemin}.` : chemin);
  $("r-reception").querySelector("[data-q=origine]").hidden = !voulu;
}
for (const b of $("r-reception").querySelectorAll("[data-q]")) b.onclick = async () => {
  b.disabled = true; // la fenêtre de Windows peut rester ouverte longtemps
  const r = await fetch("/api/reception", { method: "POST", body: JSON.stringify({ quoi: b.dataset.q }), headers: { "X-Sabi": "1", "Content-Type": "application/json" } }).catch(() => null);
  b.disabled = false;
  montrerReception(r && !r.ok ? await r.text() : ""); // le refus se lit ici : en bas de la fenêtre, ce panneau le cacherait
};

function montrerReglages() {
  const { fichiers, octets, depuis } = vif.bilan;
  $("bilan").textContent = fichiers ? `${pluriel(fichiers, "fichier passé", "fichiers passés")} depuis le ${new Date(depuis * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}, ${taille(octets)} en tout.` : "Rien n'est encore passé par ici.";
  $("r-prevenir").checked = memoire("prevenir") === "1" && window.Notification?.permission === "granted";
  $("r-sons").checked = sonsAllumes();
  $("r-volume").hidden = !sonsAllumes();
  $("r-volume").querySelector("input").value = Math.round(volumeSons() * 100);
  montrerReception();
  $("r-jpg").checked = vif.reglages.jpg;
  $("r-fond").checked = vif.reglages.fond;
  const soirs = vif.appareils.filter(a => a.soir);
  $("r-soirs").querySelector("small").textContent = soirs.length ? soirs.map(a => `${a.nom} : tous les jours à ${a.soir.heure}, ${a.soir.derniere ? `dernière ${jour(a.soir.derniere).toLowerCase()} à ${heure(a.soir.derniere)}, ${pluriel(a.soir.neuves, "nouvelle photo", "nouvelles photos")}` : "pas encore passée"}.`).join(" ")
    : "Les photos du jour partent toutes seules vers ce PC. Elle se règle sur l'iPhone : bouton en haut à droite, puis «\u00a0Prépare ton iPhone\u00a0».";
  for (const b of $("r-rangement").children) b.setAttribute("aria-pressed", String(b.dataset.r === vif.reglages.rangement));
  montrerExports();
  $("surprises-compte").textContent = `${surprises.compte} sur ${surprises.liste.length}`;
  surprises.dessiner($("surprises"));
}
$("b-reglages").onclick = () => { if (vif) { montrerReglages(); $("reglages").showModal(); voirVolet($("r-volets").querySelector("[aria-pressed=true]").dataset.volet); chercherDossiers(); } };
$("r-sons").onchange = e => { allumerSons(e.target.checked); $("r-volume").hidden = !e.target.checked; };
$("r-volume").onchange = e => reglerVolume(e.target.value / 100);
$("r-fond").onchange = e => agir("reglages", { fond: e.target.checked });
$("r-jpg").onchange = e => agir("reglages", { jpg: e.target.checked });
for (const b of $("r-rangement").children) b.onclick = async () => { const r = await agir("reglages", { rangement: b.dataset.r }); if (r) { vif.reglages = r; montrerReglages(); } };
$("r-prevenir").onchange = async e => {
  const oui = e.target.checked && await window.Notification?.requestPermission() === "granted";
  // Dit ici et pas en bas de la fenêtre, où ce panneau cacherait le message.
  if (e.target.checked && !oui) e.target.parentElement.querySelector("small").textContent = "Les notifications de cette fenêtre sont bloquées. Autorise-les dans le navigateur ou dans Windows, puis réessaie.";
  e.target.checked = oui;
  memoire("prevenir", oui ? "1" : "0");
};

// L'envoi automatique : un dossier du PC dont chaque vidéo terminée part vers les téléphones.
let dossiers = [], cleExports = "", choixOuvert = false;
async function chercherDossiers() {
  choixOuvert = false;
  dossiers = await fetch("/api/exports").then(r => r.json()).catch(() => []);
  if (vif) montrerExports();
}
async function reglerExports(d, bouton) {
  if (bouton) bouton.disabled = true; // la fenêtre de Windows peut rester ouverte longtemps
  const r = await agir("exports", d);
  if (bouton) bouton.disabled = false;
  if (r?.ok && d.quoi !== "pour") choixOuvert = false;
  cleExports = "";
  montrerExports();
}
function montrerExports() {
  const x = vif.exports, eux = vif.appareils, cle = JSON.stringify([x, dossiers, choixOuvert, eux.map(a => [a.id, a.nom, a.couleur, a.recevoir])]);
  if (cle === cleExports) return;
  cleExports = cle;
  const pour = x ? eux.filter(a => x.pour.includes(a.id)) : [], vers = pour.length ? pour : eux, perdu = x && x.pour.length > 0 && !pour.length;
  const dit = $("r-exports").querySelector("small"), corps = $("exports");
  dit.className = x?.absent || perdu ? "ko" : "";
  dit.textContent = !x ? "Choisis un dossier de ce PC : chaque vidéo ou photo qui y est terminée partira toute seule. Par exemple, celui où ton logiciel de montage range ses vidéos."
    : x.absent ? "Ce dossier est introuvable. Le disque est peut-être débranché : je reprendrai dès qu'il revient."
    : perdu ? "Le téléphone choisi a été retiré. Touches-en un autre pour reprendre."
    : `Chaque vidéo ou photo terminée dans ce dossier part vers ${vers.length ? enumerer(vers.map(a => a.nom)) : "le premier téléphone qui viendra"}. Ce qui y était déjà ne part pas.`;
  const lien = (nom, faire) => el("button", { type: "button", class: "lien", onclick: faire }, nom), blocs = [];
  if (x) blocs.push(el("div", { class: "dossier-suivi", title: x.dossier }, icone("depart"), el("b", {}, x.nom), lien(choixOuvert ? "Garder celui-ci" : "Changer", () => { choixOuvert = !choixOuvert; montrerExports(); }), lien("Arrêter", () => reglerExports({ quoi: "arreter" }))));
  if (!x || choixOuvert) blocs.push(el("div", { class: "dossiers" },
    ...dossiers.filter(d => d.chemin !== x?.dossier).map(d => el("button", { type: "button", class: "puce", title: d.chemin, onclick: e => reglerExports({ quoi: "choisir", dossier: d.chemin }, e.currentTarget) }, icone("dossier"), d.nom)),
    el("button", { type: "button", class: "puce", id: "exports-autre", onclick: e => reglerExports({ quoi: "parcourir" }, e.currentTarget) }, dossiers.length ? "Un autre dossier" : "Choisir un dossier")));
  else {
    if (eux.length > 1 || perdu) blocs.push(el("div", { class: "dossiers" }, ...eux.map(a => {
      const la = !perdu && vers.includes(a);
      return el("button", { type: "button", class: "puce c-" + a.couleur, "aria-pressed": String(la), onclick: () => {
        const suite = perdu ? [a] : la ? vers.filter(b => b !== a) : [...vers, a];
        if (suite.length) reglerExports({ quoi: "pour", pour: suite.length === eux.length ? [] : suite.map(b => b.id) });
      } }, el("span", { class: "tete" }), a.nom);
    })));
    const sans = vers.filter(a => a.genre !== "android" && !a.recevoir);
    if (sans.length) blocs.push(el("p", {}, `Pour que tout aille droit dans Photos, d'un seul geste : sur ${enumerer(sans.map(a => a.nom))}, ouvre le menu, «\u00a0Prépare ton iPhone\u00a0», puis «\u00a0Recevoir du PC\u00a0».`));
  }
  corps.replaceChildren(...blocs);
}

// ------------------------------------------------------------ la boîte à médias

const mur = new Mur($("mur"), { poserQr, ranger: () => mur.cacher(), jouer: quoi => agir("boite/jeu", { quoi }) });
const carteBoite = new Carte($("carte-boite"), {
  vignette: id => "/api/boite/v/" + id,
  actions: b => b.ouverte ? [["Montrer le code", true, montrerMur], b.photos && ["Ouvrir le dossier", false, () => agir("ouvrir", { boite: true })], ["Fermer la boîte", false, () => agir("boite", { quoi: "fermer" })]]
    : [b.photos && ["Ouvrir le dossier", true, () => agir("ouvrir", { boite: true })], b.photos && vif.appareils.length && [plusieurs() ? "Passer aux téléphones" : "Passer à " + vif.appareils[0].nom, false, () => agir("boite", { quoi: "passer" })],
      ["Rouvrir", false, () => agir("boite", { quoi: "rouvrir" })], ["Ranger", false, () => agir("boite", { quoi: "oublier" })]],
});
function montrerMur() { $("boite").close(); mur.montrer(vif.boite); }
$("b-boite").onclick = () => {
  if (!vif) return;
  if (vif.boite?.ouverte) return montrerMur();
  $("boite").replaceChildren(formulaire(async d => {
    if (!await agir("boite", d)) return $("boite").close();
    for (let i = 0; i < 40 && !vif.boite?.ouverte; i++) await new Promise(r => setTimeout(r, 50));
    if (vif.boite?.ouverte) montrerMur();
  }, () => $("boite").close()));
  $("boite").showModal();
};

// ------------------------------------------------------------ autres boutons

$("b-dossier").onclick = () => agir("ouvrir");
$("b-qr").onclick = () => {
  if (vif?.liaison.etat === "active") { ouvrirDirect(); ajout = "wifi"; return suivreDirect(); }
  poserQr($("qr-image"), "box");
  enQuestion = null;
  $("code-dit").textContent = "";
  $("code-changer").textContent = "Changer le code";
  montrerAppareils();
  $("qr").showModal();
};
$("code-changer").onclick = async () => {
  if (!await agir("code")) return;
  $("accueil-qr").replaceChildren();
  await poserQr($("qr-image"), "box");
  $("code-changer").textContent = "Changer encore";
  $("code-dit").textContent = "Nouveau code. L'ancien ne laisse plus entrer personne, et les téléphones de la liste n'ont rien à refaire.";
};
$("b-vider").onclick = () => $("vider").showModal();
$("vider-oui").onclick = () => { agir("retirer", { tout: true }); $("vider").close(); };
document.querySelectorAll("[data-fermer]").forEach(b => b.onclick = () => b.closest("dialog").close());
document.querySelectorAll("dialog").forEach(d => {
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
  for (const quand of ["toggle", "close"]) d.addEventListener(quand, () => vif && montrerPorte()); // la carte de la porte change d'hôte
});
