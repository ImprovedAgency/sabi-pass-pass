// Sabi Pass Pass : l'accompagnement pas à pas. Chaque étape dessine l'écran de l'iPhone, et la balle se pose
// là où il faut toucher. L'iPhone et le PC montrent la même étape, car le guide disparaît quand on est dans Réglages.

import { el, svg, icone, coche } from "./commun.js";

// ------------------------------------------------------------ les icônes d'applis, redessinées en simple

const carre = (fond, ...traits) => svg("svg", { class: "app-ic", viewBox: "0 0 60 60", "aria-hidden": "true" }, svg("rect", { width: 60, height: 60, rx: 14, fill: fond }), ...traits);
const engrenage = (couleur, s = 1) => svg("g", { fill: "none", stroke: couleur, transform: `translate(30 30) scale(${s})` },
  svg("circle", { r: 18.5, "stroke-width": 5, "stroke-dasharray": "3.6 2.2" }), svg("circle", { r: 14, "stroke-width": 4 }), svg("circle", { r: 4, "stroke-width": 3 }),
  ...[0, 120, 240].map(a => svg("path", { d: "M0-4V-13", "stroke-width": 3, transform: `rotate(${a})` })));
const APPLIS = {
  reglages: () => carre("#8e8e93", svg("rect", { width: 60, height: 60, rx: 14, fill: "#d9d9de", opacity: .35 }), engrenage("#3a3a3f")),
  general: () => carre("#8e8e93", engrenage("#fff", .82)),
  raccourcis: () => carre("#262a56",
    svg("rect", { x: 21, y: 10, width: 25, height: 25, rx: 7, fill: "#ff5f7a", transform: "rotate(45 33.5 22.5)" }),
    svg("rect", { x: 14, y: 25, width: 25, height: 25, rx: 7, fill: "#38c6f4", opacity: .92, transform: "rotate(45 26.5 37.5)" })),
  photos: () => carre("#fff", ...["#ff9f0a", "#ffd60a", "#9bd64a", "#30c46c", "#32ade6", "#5e6ce0", "#bf5af2", "#ff375f"].map((c, i) =>
    svg("ellipse", { cx: 30, cy: 17.5, rx: 6.4, ry: 10, fill: c, opacity: .8, transform: `rotate(${i * 45} 30 30)` }))),
  safari: () => carre("#f4f6fb", svg("circle", { cx: 30, cy: 30, r: 24, fill: "#1d8bf8" }), svg("path", { d: "M43 17 33.4 33.4 26.6 26.6z", fill: "#ff453a" }), svg("path", { d: "M17 43 26.6 26.6 33.4 33.4z", fill: "#fff" })),
  sabi: () => el("img", { class: "app-ic", src: new URL("icone-180.png", import.meta.url).href, alt: "" }),
  messages: () => carre("#34c759", svg("path", { d: "M30 14c-10 0-18 6.4-18 14.4 0 4.8 2.9 9 7.3 11.6-.3 2.4-1.5 4.4-3.3 6 3.6-.2 6.8-1.5 9.2-3.6 1.5.3 3.1.5 4.8.5 10 0 18-6.5 18-14.5S40 14 30 14z", fill: "#fff" })),
  mail: () => carre("#1d8bf8", svg("rect", { x: 11, y: 17, width: 38, height: 26, rx: 5, fill: "#fff" }), svg("path", { d: "M13 20 30 33 47 20", fill: "none", stroke: "#1d8bf8", "stroke-width": 3 })),
  repeter: () => carre("#8e8e93", svg("path", { d: "M18 26v-2a6 6 0 0 1 6-6h17M36 12l6 6-6 6M42 34v2a6 6 0 0 1-6 6H19M24 48l-6-6 6-6", fill: "none", stroke: "#fff", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round" })),
  web: () => carre("#34c759", svg("g", { fill: "none", stroke: "#fff", "stroke-width": 3 }, svg("circle", { cx: 30, cy: 30, r: 16 }), svg("ellipse", { cx: 30, cy: 30, rx: 7, ry: 16 }), svg("path", { d: "M14 30H46" }))),
};
const appli = nom => APPLIS[nom]();
export const contexte = { heure: "21:30" }; // l'heure de la copie du soir, reprise dans les dessins
const PARTAGER = "M12 15V3.5M7.8 7.4 12 3.2l4.2 4.2M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16";
const trait = d => svg("svg", { class: "ic", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d }));
const partage = () => trait(PARTAGER);

// ------------------------------------------------------------ l'iPhone dessiné

const ici = (oui, classe = "") => classe + (oui ? " ici" : "");
const doigt = () => el("i", { class: "doigt" });
const tel = (...contenu) => el("div", { class: "tel" }, el("div", { class: "tel-ecran" }, el("i", { class: "ilot" }), ...contenu));
const android = (...contenu) => { const t = tel(...contenu); t.classList.add("android"); return t; };
const telBas = (...contenu) => { const t = tel(...contenu); t.classList.add("bas"); return t; };
const film = (...vues) => el("div", { class: "guide-film" }, ...vues);

const barre = (gauche, titre, droite, vise) => el("div", { class: "i-barre" }, el("span", {}, gauche || ""), el("b", {}, titre),
  droite ? el("span", { class: ici(vise) }, droite, vise && doigt()) : el("span"));
const grand = titre => el("div", { class: "i-grand" }, titre);
const groupe = (...lignes) => el("div", { class: "i-groupe" }, ...lignes);
const legende = texte => el("div", { class: "i-legende" }, texte);
const interrupteur = etat => el("i", { class: "i-inter " + etat }); // on, off, allume (off puis on), eteint (on puis off)
function ligne(titre, { app, detail, valeur, inter, vise, suite = true, classe = "" } = {}) {
  return el("div", { class: ici(vise, "i-ligne " + classe) }, app && appli(app), el("span", { class: "i-nom" }, titre, detail && el("small", {}, detail)),
    valeur && el("em", {}, valeur), inter ? interrupteur(inter) : suite && el("i", { class: "i-suite" }), vise && doigt());
}
const demande = (titre, texte, boutons, vise) => el("div", { class: "i-voile" }, el("div", { class: "i-demande" }, el("b", {}, titre), texte && el("p", {}, texte),
  el("div", {}, ...boutons.map(b => el("span", { class: ici(b === vise) }, b, b === vise && doigt())))));
const grille = (vise, ...applis) => el("div", { class: "i-grille" }, ...applis.map(([nom, texte]) => el("div", { class: ici(nom === vise) }, appli(nom), el("small", {}, texte), nom === vise && doigt())));
const accueil = vise => tel(el("div", { class: "i-accueil" }, grille(vise, ["photos", "Photos"], ["messages", "Messages"], ["reglages", "Réglages"], ["mail", "Mail"], ["safari", "Safari"], ["raccourcis", "Raccourcis"], ["sabi", "Sabi Pass Pass"])));
const jeton = (texte, vise) => el("span", { class: ici(vise, "i-jeton") }, texte, vise && doigt());
const action = (...suite) => el("div", { class: "i-action" }, ...suite);
const phrase = (...suite) => el("div", { class: "i-phrase" }, appli("web"), el("span", {}, ...suite));
const editeur = (...suite) => tel(barre("", "Nouveau raccourci", "OK"), ...suite);
const image = nom => el("img", { class: "i-image", src: new URL(nom, import.meta.url).href, alt: "" });
const automate = (...suite) => tel(barre("‹", "Automatisation", "OK"), ...suite);
const pas = (nom, ...suite) => el("div", { class: "i-action i-pas" }, el("div", { class: "i-phrase" }, appli(nom), el("span", {}, ...suite)));
const TROUVER = () => pas("photos", "Rechercher ", jeton("Toutes les photos"), " où ", jeton("2 derniers jours"));
const page = () => el("div", { class: "i-page" }, el("i"), el("i"), el("i"));

// ------------------------------------------------------------ les étapes
// texte et aide : **gras** pour ce qui est écrit à l'écran. faire : nom d'un bouton fourni par la page de l'iPhone.

export const GUIDES = {
  icone: {
    titre: "Une icône sur l'écran d'accueil", app: "sabi",
    get pourquoi() { return "Pour revenir ici d'un geste, sans rescanner le code." + (contexte.garde ? " Elle s'ouvre même sans le PC." : ""); },
    etapes: [
      { titre: "Touche le bouton Partager", texte: "C'est le carré avec une flèche, en bas de Safari. Tu ne le vois pas ? Touche d'abord le bouton à côté de l'adresse, puis **Partager**.",
        dessin: () => telBas(page(), el("div", { class: "i-safari" }, trait("M15 5 8 12l7 7"), el("span", { class: "i-adresse" }, "Sabi Pass Pass"), el("span", { class: "ici" }, partage(), doigt()))) },
      { titre: "Choisis « Sur l'écran d'accueil »", texte: "Fais défiler la liste vers le bas pour la trouver.", aide: "Elle n'y est pas ? Descends tout en bas, touche **Modifier les actions** et ajoute-la.",
        dessin: () => tel(barre("", "Sabi Pass Pass", "✕"), groupe(ligne("Copier", { suite: false }), ligne("Ajouter aux favoris", { suite: false }), ligne("Sur l'écran d'accueil", { suite: false, vise: true }), ligne("Modifier les actions", { suite: false, classe: "i-bleu" }))) },
      { titre: "Éteins « Ouvrir comme app web »", texte: "Touche ensuite **Ajouter** en haut à droite. Si cet interrupteur n'existe pas sur ton iPhone, touche juste **Ajouter**.", aide: "Pourquoi l'éteindre ? L'icône ouvre alors Safari, où l'enregistrement et le partage des fichiers marchent le mieux.",
        dessin: () => film(tel(barre("Annuler", "Écran d'accueil", "Ajouter"), groupe(ligne("Sabi Pass Pass", { app: "sabi", suite: false })), groupe(ligne("Ouvrir comme app web", { inter: "eteint", vise: true }))),
          tel(barre("Annuler", "Écran d'accueil", "Ajouter", true), groupe(ligne("Sabi Pass Pass", { app: "sabi", suite: false })), groupe(ligne("Ouvrir comme app web", { inter: "off" })))) },
      { titre: "C'est prêt", texte: "Touche cette icône quand tu veux revenir, sans rescanner le code.", faire: "adresseFragile",
        aide: "Tu avais déjà une icône ? Supprime l'ancienne : elle garde l'adresse d'avant, et ne saurait pas s'ouvrir sans le PC.",
        dessin: () => accueil("sabi") },
    ],
  },

  recevoir: {
    titre: "« Recevoir du PC » droit dans Photos", app: "raccourcis", pourquoi: "Un geste, et tout ce que le PC t'a passé se range dans Photos. Sans certificat, et même page fermée.",
    etapes: [
      { titre: "Copie l'adresse de réception", texte: "Elle dit au raccourci où chercher tes photos. Garde-la pour toi : elle ouvre ta conversation.", faire: "adresseRecevoir", bouton: "Copier l'adresse",
        dessin: () => tel(page(), el("div", { class: "i-copie" }, el("span", {}, "http://ton-pc.local/…"), el("span", { class: "ici" }, "Copier", doigt()))) },
      { titre: "Ouvre un raccourci vide", texte: "Le bouton t'emmène directement au bon endroit dans l'app Raccourcis.", faire: "raccourcis", bouton: "Ouvrir Raccourcis",
        aide: "Rien ne s'ouvre ? L'app Raccourcis a peut-être été effacée. Cherche « Raccourcis » dans l'App Store, elle est gratuite et vient d'Apple.",
        dessin: () => film(accueil("raccourcis"), tel(barre("", "Tous les raccourcis", "＋", true), el("div", { class: "i-tuiles" }, el("i"), el("i")))) },
      { titre: "Ajoute « Obtenir le contenu de l'URL »", texte: "Touche **Rechercher** en bas, écris **contenu de l'URL** et touche l'action. Puis touche **URL** en bleu, appuie longtemps dans le champ et choisis **Coller**.",
        dessin: () => film(editeur(el("div", { class: "i-cherche" }, "contenu de l'URL"), groupe(ligne("Obtenir le contenu de l'URL", { app: "web", suite: false, vise: true }))),
          editeur(el("div", { class: "i-bulle" }, el("span", { class: "ici" }, "Coller", doigt())), action(phrase("Obtenir le contenu de ", jeton("http://…"))))) },
      { titre: "Ajoute « Obtenir les URL de l'entrée »", texte: "Cherche **URL de l'entrée** et touche cette action. Elle se met dessous toute seule : il n'y a rien à régler.",
        aide: "Selon la version d'iOS, elle s'appelle « Obtenir les URL de l'entrée » ou « Obtenir l'URL de l'entrée ». C'est la même.",
        dessin: () => editeur(el("div", { class: "i-cherche" }, "URL de l'entrée"), groupe(ligne("Obtenir les URL de l'entrée", { suite: false, vise: true }))) },
      { titre: "Ajoute « Répéter chaque élément »", texte: "Cherche **répéter** et touche **Répéter chaque élément**. Les photos arriveront une par une, sans en oublier.",
        dessin: () => editeur(el("div", { class: "i-cherche" }, "répéter"), groupe(ligne("Répéter chaque élément", { app: "repeter", suite: false, vise: true }), ligne("Répéter", { app: "repeter", suite: false }))) },
      { titre: "Encore « Obtenir le contenu de l'URL »", texte: "Ajoute-la une deuxième fois, et fais-la glisser entre **Répéter** et **Fin de la récurrence**. Elle doit parler de **Répéter l'élément**.",
        aide: "Un autre mot est écrit à la place ? Touche-le, puis choisis la variable **Répéter l'élément** au-dessus du clavier. Certaines versions l'appellent « Élément de répétition ».",
        dessin: () => editeur(pas("repeter", "Répéter pour chaque élément"), el("div", { class: "i-dedans" }, action(phrase("Obtenir le contenu de ", jeton("Répéter l'élément", true)))), pas("repeter", "Fin de la récurrence")) },
      { titre: "Ajoute « Enregistrer dans l'album photo »", texte: "Cherche **album photo**, touche l'action, et fais-la glisser elle aussi dans la boucle, juste sous la précédente.",
        dessin: () => telBas(el("div", { class: "i-dedans" }, action(phrase("Obtenir le contenu de ", jeton("Répéter l'élément"))), pas("photos", "Enregistrer dans ", jeton("Récents", true))), pas("repeter", "Fin de la récurrence")) },
      { titre: "Donne-lui son nom exact", texte: "Touche **Nouveau raccourci** en haut, puis **Renommer**. Écris **Recevoir du PC**, sans rien changer : le bouton de cette page l'appelle par ce nom.",
        dessin: () => tel(el("div", { class: "i-barre" }, el("span"), el("b", { class: "ici" }, "Nouveau raccourci", doigt()), el("span", {}, "OK")), groupe(ligne("Renommer", { suite: false }), ligne("Choisir une icône", { suite: false }), ligne("Dupliquer", { suite: false }))) },
      { titre: "Essaie-le", texte: "Passe une photo depuis le PC, puis touche ▶ en bas. La première fois, l'iPhone pose deux questions : choisis **Toujours autoriser**.", faire: "essaiRecevoir",
        aide: "Tu peux aussi dire « Dis Siri, recevoir du PC », ou l'ajouter à l'écran d'accueil depuis ⓘ. Seules les photos et les vidéos passent par là, le reste s'enregistre dans la page.",
        dessin: () => film(telBas(barre("‹", "Recevoir du PC", "OK"), pas("photos", "Enregistrer dans ", jeton("Récents")), el("div", { class: "i-lecture" }, el("span", { class: "ici" }, "▶", doigt()))),
          tel(page(), demande("Autoriser « Recevoir du PC » à se connecter à ton PC ?", "", ["Refuser", "Autoriser une fois", "Toujours autoriser"], "Toujours autoriser"))) },
    ],
  },

  partager: {
    titre: "Le menu Partager", app: "reglages", pourquoi: "Pour envoyer un fichier reçu dans WhatsApp, Mail ou AirDrop, sans passer par Fichiers.",
    etapes: [
      { titre: "Télécharge le profil de ton PC", texte: "Un profil est un petit réglage que ton PC donne à l'iPhone. Safari te demande la permission : touche **Autoriser**, puis **Fermer**.", faire: "certificat", bouton: "Télécharger le profil",
        aide: "Rien ne se passe ? Cette page doit être ouverte dans Safari, pas dans Chrome ni dans une autre appli. Le profil ne vaut que pour ce PC et ne peut servir à aucun autre site.",
        dessin: () => tel(page(), demande("Autoriser ?", "Ce site web essaie de télécharger un profil de configuration.", ["Ignorer", "Autoriser"], "Autoriser")) },
      { titre: "Ouvre l'app Réglages", texte: "C'est l'icône grise avec un engrenage. Fais la suite dans les 8 minutes : après, l'iPhone efface le profil et il faut reprendre à l'étape 1.", faire: "reglages", bouton: "Ouvrir Réglages",
        dessin: () => accueil("reglages") },
      { titre: "Touche « Profil téléchargé »", texte: "La ligne est tout en haut de Réglages, juste sous ton nom.", faire: "profil",
        aide: "Pas de ligne ? Regarde dans **Général**, puis **VPN et gestion de l'appareil**. S'il n'y a rien là non plus, reprends à l'étape 1.",
        dessin: () => tel(grand("Réglages"), groupe(ligne("Ton nom", { app: "sabi", detail: "Compte Apple, iCloud" })), groupe(ligne("Profil téléchargé", { vise: true })), groupe(ligne("Général", { app: "general" }))) },
      { titre: "Touche « Installer »", texte: "C'est en haut à droite. Tape le code de ton iPhone, puis touche encore **Installer** jusqu'au bout. « Non vérifié » en rouge est normal : le profil vient de ton PC, pas d'une entreprise.",
        aide: "L'iPhone refuse ou te fait attendre une heure ? C'est la **Protection en cas de vol de l'appareil**. Refais-le depuis chez toi ou ton travail, là où l'iPhone a ses habitudes.",
        dessin: () => film(tel(barre("Annuler", "Installer le profil", "Installer", true), groupe(ligne("Sabi Pass Pass", { app: "general", detail: "Non vérifié", suite: false, classe: "i-rouge" })), groupe(ligne("Contient", { valeur: "Certificat", suite: false }))),
          tel(barre("Annuler", "Saisissez le code", ""), el("div", { class: "i-code" }, ...Array.from({ length: 6 }, () => el("i"))))) },
      { titre: "Va dans Général, puis Informations", texte: "Reste dans Réglages et reviens à la première page. Touche **Général**, puis **Informations**, tout en haut.", faire: "confiance",
        dessin: () => film(tel(grand("Réglages"), groupe(ligne("Ton nom", { app: "sabi", detail: "Compte Apple, iCloud" })), groupe(ligne("Général", { app: "general", vise: true }), ligne("Accessibilité"), ligne("Appareil photo"))),
          tel(barre("‹", "Général", ""), groupe(ligne("Informations", { vise: true }), ligne("Mise à jour logicielle")), groupe(ligne("AirDrop"), ligne("Stockage iPhone")))) },
      { titre: "Allume « Sabi Pass Pass »", texte: "Descends tout en bas d'Informations et touche **Réglages des certificats**. Allume **Sabi Pass Pass**, puis touche **Continuer**.",
        aide: "Tu ne vois pas **Réglages des certificats** ? Le profil n'est pas encore installé : reprends à l'étape 3.",
        dessin: () => film(tel(barre("‹", "Informations", ""), groupe(ligne("Capacité", { valeur: "128 Go", suite: false }), ligne("Disponible", { valeur: "41 Go", suite: false })), groupe(ligne("Réglages des certificats", { vise: true }))),
          tel(barre("‹", "Certificats", ""), legende("Activer la confiance totale pour les certificats racine"), groupe(ligne("Sabi Pass Pass", { inter: "allume", vise: true })))) },
      { titre: "Reviens ici", texte: "Rouvre Safari. La page vérifie toute seule, et le bouton Partager se met à marcher.", faire: "verifier", bouton: "Vérifier maintenant",
        dessin: () => tel(barre("", "Photo de vacances.jpg", "✕"), grille("messages", ["messages", "Messages"], ["mail", "Mail"], ["photos", "Photos"], ["safari", "AirDrop"]), groupe(ligne("Copier", { suite: false }), ligne("Enregistrer l'image", { suite: false }))) },
    ],
  },

  raccourci: {
    titre: "« Envoyer au PC » partout", app: "raccourcis", pourquoi: "Depuis Photos ou WhatsApp, tu touches Partager puis « Envoyer au PC », sans ouvrir cette page.",
    etapes: [
      { titre: "Copie l'adresse de ton PC", texte: "Elle dit au raccourci où envoyer tes fichiers. Garde-la pour toi : elle ouvre ta conversation.", faire: "adresse", bouton: "Copier l'adresse",
        dessin: () => tel(page(), el("div", { class: "i-copie" }, el("span", {}, "http://ton-pc.local/…"), el("span", { class: "ici" }, "Copier", doigt()))) },
      { titre: "Ouvre un raccourci vide", texte: "Le bouton t'emmène directement au bon endroit dans l'app Raccourcis.", faire: "raccourcis", bouton: "Ouvrir Raccourcis",
        aide: "Rien ne s'ouvre ? L'app Raccourcis a peut-être été effacée. Cherche « Raccourcis » dans l'App Store, elle est gratuite et vient d'Apple.",
        dessin: () => film(accueil("raccourcis"), tel(barre("", "Tous les raccourcis", "＋", true), el("div", { class: "i-tuiles" }, el("i"), el("i")))) },
      { titre: "Cherche « contenu de l'URL »", texte: "Touche **Rechercher** en bas, écris **contenu de l'URL**, puis touche **Obtenir le contenu de l'URL**.",
        aide: "Il y a plusieurs actions qui se ressemblent. La bonne commence par « Obtenir le contenu » et a une icône verte.",
        dessin: () => editeur(el("div", { class: "i-cherche" }, "contenu de l'URL"), groupe(ligne("Obtenir le contenu de l'URL", { app: "web", suite: false, vise: true }), ligne("Obtenir l'URL de l'entrée", { suite: false }))) },
      { titre: "Colle l'adresse", texte: "Touche **URL** en bleu dans l'action. Appuie longtemps dans le champ, puis touche **Coller**.",
        dessin: () => film(editeur(action(phrase("Obtenir le contenu de ", jeton("URL", true)))), editeur(el("div", { class: "i-bulle" }, el("span", { class: "ici" }, "Coller", doigt())), action(phrase("Obtenir le contenu de ", jeton("http://…"))))) },
      { titre: "Remplace GET par POST", texte: "Touche la petite flèche au bout de l'action (ou **En afficher plus**). À la ligne **Méthode**, choisis **POST**.",
        dessin: () => film(editeur(action(el("div", { class: "ici i-plus" }, phrase("Obtenir le contenu de ", jeton("http://…")), el("i", { class: "i-suite" }), doigt()))),
          editeur(action(phrase("Obtenir le contenu de ", jeton("http://…")), ligne("Méthode", { valeur: "POST", suite: false, vise: true }), ligne("En-têtes")))) },
      { titre: "Ajoute un champ Fichier", texte: "À la ligne **Corps** (ou « Demander le corps »), choisis **Formulaire**. Touche ensuite **Ajouter un nouveau champ**, puis **Fichier**.",
        dessin: () => film(editeur(action(ligne("Méthode", { valeur: "POST", suite: false }), ligne("Corps", { valeur: "Formulaire", suite: false, vise: true }))),
          editeur(action(ligne("Ajouter un nouveau champ", { suite: false, classe: "i-bleu" })), groupe(ligne("Texte", { suite: false }), ligne("Fichier", { suite: false, vise: true })))) },
      { titre: "Remplis ce champ", texte: "À gauche, écris **fichier**. À droite, touche la case et choisis la variable **Entrée du raccourci**.",
        aide: "La variable est proposée juste au-dessus du clavier. Si on te demande de choisir un fichier, appuie longtemps sur la case, puis **Sélectionner une variable**.",
        dessin: () => editeur(action(ligne("Méthode", { valeur: "POST", suite: false }), ligne("Corps", { valeur: "Formulaire", suite: false }), el("div", { class: "i-champ" }, el("span", {}, "fichier"), jeton("Entrée du raccourci", true)))) },
      { titre: "Donne-lui son nom", texte: "Touche **Nouveau raccourci** en haut, puis **Renommer**. Écris **Envoyer au PC**.",
        dessin: () => tel(el("div", { class: "i-barre" }, el("span"), el("b", { class: "ici" }, "Nouveau raccourci", doigt()), el("span", {}, "OK")), groupe(ligne("Renommer", { suite: false }), ligne("Choisir une icône", { suite: false }), ligne("Dupliquer", { suite: false }))) },
      { titre: "Mets-le dans le menu Partager", texte: "Touche ⓘ, allume **Dans la feuille de partage**, puis touche **OK**.",
        aide: "Tu ne vois pas ⓘ ? Il est en bas de l'écran, ou derrière le nom du raccourci en haut.",
        dessin: () => tel(barre("", "Détails", "OK"), groupe(ligne("Ajouter à l'écran d'accueil", { suite: false })), groupe(ligne("Dans la feuille de partage", { inter: "allume", vise: true }), ligne("Afficher sur Apple Watch", { inter: "off" }))) },
      { titre: "Essaie-le", texte: "Dans Photos, choisis une photo et touche Partager. Descends jusqu'à **Envoyer au PC**. La première fois, touche **Toujours autoriser**.", faire: "essai",
        aide: "Une grosse vidéo bloque ? Dans **Réglages**, **Raccourcis**, **Avancés**, allume **Autoriser le partage de grandes quantités de données**. Ou passe par le + de cette page.",
        dessin: () => film(tel(barre("", "1 photo", "✕"), grille(null, ["messages", "Messages"], ["mail", "Mail"], ["photos", "Photos"], ["safari", "AirDrop"]), groupe(ligne("Envoyer au PC", { app: "raccourcis", suite: false, vise: true }))),
          tel(page(), demande("Autoriser «\u00a0Envoyer au PC\u00a0» à envoyer 1 image ?", "", ["Refuser", "Autoriser une fois", "Toujours autoriser"], "Toujours autoriser"))) },
    ],
  },

  soir: {
    titre: "La copie du soir", app: "photos", pourquoi: "Chaque soir, les photos du jour partent toutes seules vers le PC.", attend: "Fais d'abord « Envoyer au PC » partout",
    etapes: [
      { titre: "Choisis l'heure", texte: "Prends un moment où tu es chez toi, avec le PC allumé. Il démarrera Sabi Pass Pass tout seul pour être prêt à cette heure-là.", faire: "heure", bouton: "Garder cette heure",
        aide: "Le PC était éteint un soir ? Ce n'est pas grave : le lendemain, la copie rattrape les 2 derniers jours, sans jamais garder deux fois la même photo.",
        dessin: () => image("soir.webp") },
      { titre: "Va dans Automatisation", texte: "Dans l'app Raccourcis, touche l'onglet **Automatisation** en bas, puis **+** en haut à droite.", faire: "automatisation", bouton: "Ouvrir Raccourcis",
        aide: "Pas de + ? Sur certaines versions, le bouton s'appelle **Créer une automatisation personnelle**.",
        dessin: () => film(telBas(grand("Raccourcis"), el("div", { class: "i-tuiles" }, el("i"), el("i")), el("div", { class: "i-onglets" }, el("span", {}, "Raccourcis"), el("span", { class: "ici" }, "Automatisation", doigt()), el("span", {}, "Galerie"))), tel(barre("", "Automatisation", "＋", true), page())) },
      { titre: "Choisis « Heure de la journée »", texte: "Mets la même heure qu'ici, puis **Chaque jour**. Choisis aussi de l'exécuter sans te demander, puis touche **Suivant**.",
        aide: "Selon la version d'iOS, l'option s'appelle **Exécuter immédiatement**, ou bien il faut éteindre **Demander avant d'exécuter**. Si une liste s'affiche ensuite, prends l'automatisation vide.",
        dessin: () => film(tel(barre("‹", "Automatisation", ""), groupe(ligne("Heure de la journée", { vise: true }), ligne("Alarme"), ligne("Sommeil")), groupe(ligne("Arriver"), ligne("Partir"))),
          tel(barre("‹", "Quand", "Suivant", true), groupe(ligne("Heure de la journée", { valeur: contexte.heure, suite: false })), groupe(ligne("Chaque jour", { valeur: "✓", suite: false }), ligne("Chaque semaine", { suite: false })), groupe(ligne("Exécuter immédiatement", { valeur: "✓", suite: false })))) },
      { titre: "Ajoute « Rechercher des photos »", texte: "Touche **Ajouter une action**, cherche **rechercher des photos** et touche-la.",
        dessin: () => automate(el("div", { class: "i-cherche" }, "rechercher des photos"), groupe(ligne("Rechercher des photos", { app: "photos", suite: false, vise: true }), ligne("Prendre une photo", { suite: false }))) },
      { titre: "Garde les 2 derniers jours", texte: "Touche **Ajouter un filtre**. Change les mots en bleu pour que la ligne parle de la date de prise de vue, dans les 2 derniers jours.",
        aide: "Touche le premier mot bleu pour choisir la date, le deuxième pour « dans les derniers », puis écris 2 et choisis jours. Laisse **Limiter** éteint.",
        dessin: () => film(automate(action(el("div", { class: "i-phrase" }, appli("photos"), el("span", {}, "Rechercher ", jeton("Toutes les photos"))), ligne("Ajouter un filtre", { suite: false, classe: "i-bleu", vise: true }), ligne("Limiter", { inter: "off" }))),
          automate(action(el("div", { class: "i-phrase" }, appli("photos"), el("span", {}, "Rechercher ", jeton("Toutes les photos"))), el("div", { class: "i-filtre" }, jeton("Date de prise de vue"), " dans les derniers ", jeton("2 jours", true)), ligne("Limiter", { inter: "off" })))) },
      { titre: "Ajoute « Répéter chaque élément »", texte: "Cherche **répéter** en bas et touche **Répéter chaque élément**. Tes photos partiront une par une, sans en oublier.",
        dessin: () => automate(el("div", { class: "i-cherche" }, "répéter"), groupe(ligne("Répéter chaque élément", { app: "repeter", suite: false, vise: true }), ligne("Répéter", { app: "repeter", suite: false }))) },
      { titre: "Ajoute « Exécuter le raccourci »", texte: "Fais-la glisser entre **Répéter** et **Fin de la récurrence**. Touche **Raccourci** et choisis **Envoyer au PC**.",
        dessin: () => automate(pas("repeter", "Répéter pour chaque élément"), el("div", { class: "i-dedans" }, pas("raccourcis", "Exécuter ", jeton("Envoyer au PC", true))), pas("repeter", "Fin de la récurrence")) },
      { titre: "Donne-lui chaque photo", texte: "Touche la petite flèche de cette action. À la ligne **Entrée**, choisis la variable **Répéter l'élément**, puis touche **OK**.",
        aide: "Sur certaines versions, la variable s'appelle « Élément de répétition ». Elle est proposée au-dessus du clavier.",
        dessin: () => automate(el("div", { class: "i-dedans" }, action(el("div", { class: "i-phrase" }, appli("raccourcis"), el("span", {}, "Exécuter ", jeton("Envoyer au PC"))), el("div", { class: "i-champ" }, el("span", {}, "Entrée"), jeton("Répéter l'élément", true)))), pas("repeter", "Fin de la récurrence")) },
      { titre: "Essaie tout de suite", texte: "Rouvre ton automatisation et touche ▶ en bas. Quand l'iPhone demande, choisis **Toujours autoriser** : ce soir, il ne demandera plus rien.", faire: "essaiSoir",
        aide: "Pas de ▶ ? Attends l'heure choisie avec l'iPhone déverrouillé : il posera sa question à ce moment-là.",
        dessin: () => film(telBas(barre("‹", "Automatisation", "OK"), TROUVER(), el("div", { class: "i-lecture" }, el("span", { class: "ici" }, "▶", doigt()))),
          tel(page(), demande("Autoriser «\u00a0Automatisation\u00a0» à envoyer 12 images ?", "", ["Refuser", "Autoriser une fois", "Toujours autoriser"], "Toujours autoriser"))) },
    ],
  },

  android: {
    titre: "Une icône sur l'écran d'accueil", app: "sabi", pourquoi: "Pour revenir ici d'un geste, sans rescanner le code.",
    etapes: [
      { titre: "Touche ⋮ en haut à droite", texte: "C'est le menu de Chrome. Choisis ensuite **Ajouter à l'écran d'accueil**.", aide: "Avec Samsung Internet, le menu est en bas : touche **≡**, puis **Ajouter la page à**, puis **Écran d'accueil**. Avec Firefox, c'est le même ⋮ que Chrome.",
        dessin: () => film(android(el("div", { class: "i-chrome" }, el("span", { class: "i-adresse" }, "Sabi Pass Pass"), el("span", { class: "ici" }, "⋮", doigt())), page()),
          android(el("div", { class: "i-chrome" }, el("span", { class: "i-adresse" }, "Sabi Pass Pass"), el("span", {}, "⋮")), groupe(ligne("Nouvel onglet", { suite: false }), ligne("Favoris", { suite: false }), ligne("Ajouter à l'écran d'accueil", { suite: false, vise: true }), ligne("Version pour ordinateur", { suite: false })))) },
      { titre: "Touche « Ajouter »", texte: "L'icône se pose sur ton écran d'accueil. Le PC doit être allumé, avec Sabi Pass Pass ouvert dessus.", faire: "adresseFragile",
        dessin: () => film(android(page(), demande("Ajouter à l'écran d'accueil", "Sabi Pass Pass", ["Annuler", "Ajouter"], "Ajouter")), android(el("div", { class: "i-accueil" }, grille("sabi", ["photos", "Photos"], ["messages", "Messages"], ["mail", "Mail"], ["sabi", "Sabi Pass Pass"])))) },
    ],
  },
};

// Espaces insécables : ni « ? » ni « » » ne doit se retrouver seul au début d'une ligne.
const lier = texte => texte.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
const riche = texte => lier(texte).split("**").map((t, i) => i % 2 ? el("strong", {}, t) : t);

// Une étape complète : le dessin, puis ce qu'il faut faire. Les gestes possibles sont ajoutés par la page.
export function montrerEtape(nom, k, gestes = null, surPc = false) {
  const e = GUIDES[nom].etapes[k];
  if (surPc && e.bouton) gestes = el("p", {}, ...riche(`Le bouton **${e.bouton}** est sur l'iPhone.`));
  const dessin = el("div", { class: "dessin", "aria-hidden": "true" }, e.dessin());
  return el("div", { class: "etape" }, dessin,
    el("h3", { tabindex: "-1" }, lier(e.titre)), el("p", {}, ...riche(e.texte)), gestes,
    e.aide && el("details", { class: "coup-de-main" }, el("summary", {}, "Ça coince ?"), el("p", {}, ...riche(e.aide))));
}
export const points = (total, k) => el("div", { class: "points", role: "img", "aria-label": `Étape ${k + 1} sur ${total}` }, ...Array.from({ length: total }, (_, i) => el("i", { class: i < k ? "fait" : i === k ? "la" : "" })));

// ------------------------------------------------------------ le guide sur l'iPhone

const MEMOIRE = "guide";
const DUREE = 30 * 60e3; // Safari peut recharger la page pendant qu'on est dans Réglages : on reprend où on en était

export class Guide {
  // gestes : { nom: (guide) => [éléments] } pour les étapes qui ont un bouton à elles.
  // etats() : par guide, "fait", "a-faire", ou "declare" quand rien ne permet de vérifier et qu'on croit la personne.
  constructor(hote, { gestes, etats, surEtape, surFermer }) {
    Object.assign(this, { hote, gestes, etats, surEtape, nom: null, k: 0, titre: "Prépare ton iPhone" });
    this.tete = el("div", { class: "guide-tete" });
    this.corps = el("div", { class: "guide-corps" });
    this.verdict = el("p", { class: "verdict", role: "status" });
    this.rang = el("div", { class: "rang" });
    hote.append(this.tete, this.corps, el("div", { class: "guide-pied" }, this.verdict, this.rang));
    this.apres = surFermer;
    hote.addEventListener("cancel", () => this.fermer());
    let x0 = null, y0 = 0;
    this.corps.addEventListener("touchstart", e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
    this.corps.addEventListener("touchend", e => {
      if (x0 === null || !this.nom) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) this.aller(this.k + (dx < 0 ? 1 : -1));
    });
  }
  get ouvert() { return this.hote.open; }
  get dernier() { return GUIDES[this.nom].etapes.length - 1; }
  lu() { try { return JSON.parse(localStorage.getItem(MEMOIRE)) || {}; } catch { return {}; } }
  retenir() {
    const m = this.lu();
    if (this.nom) Object.assign(m, { nom: this.nom, quand: Date.now(), etapes: { ...m.etapes, [this.nom]: this.k } });
    else delete m.nom;
    try { localStorage.setItem(MEMOIRE, JSON.stringify(m)); } catch { /* mémoire refusée : le guide repart du début */ }
  }
  finir(nom) {
    const m = this.lu();
    m.finis = { ...m.finis, [nom]: true };
    if (m.etapes) delete m.etapes[nom];
    try { localStorage.setItem(MEMOIRE, JSON.stringify(m)); } catch { /* idem */ }
  }
  reprendre() {
    const m = this.lu();
    if (m.nom && GUIDES[m.nom] && Date.now() - m.quand < DUREE && this.etats()[m.nom] !== "fait") this.ouvrir(m.nom, m.etapes?.[m.nom]);
  }
  dire(texte, bon) {
    this.verdict.classList.toggle("bon", !!bon);
    this.verdict.textContent = texte;
  }
  montrer() { if (!this.hote.open) this.hote.showModal(); }
  fermer() {
    this.nom = null;
    this.retenir();
    this.hote.close();
    this.surEtape(null, 0);
    this.apres?.();
  }

  sommaire() {
    this.nom = null;
    this.dire("");
    const etats = this.etats(), m = this.lu();
    this.tete.replaceChildren(this.croix());
    const lignes = Object.entries(GUIDES).filter(([nom]) => etats[nom]).map(([nom, g]) => {
      const attend = etats[nom] === "attend", fait = etats[nom] === "fait" || etats[nom] === "declare" && m.finis?.[nom], etape = m.etapes?.[nom] || 0;
      return el("li", {}, el("button", { type: "button", class: fait ? "fait" : attend ? "attend" : "", "data-guide": nom, onclick: () => attend ? this.ouvrir("raccourci", m.etapes?.raccourci) : this.ouvrir(nom, fait ? 0 : etape) },
        appli(g.app), el("b", {}, g.titre), el("small", {}, g.pourquoi),
        el("span", { class: "ou" }, ...(fait ? [coche(), "Fait"] : [attend ? lier(g.attend) : etape ? `Reprendre à l'étape ${etape + 1} sur ${g.etapes.length}` : `${g.etapes.length} étapes`]))));
    });
    this.corps.replaceChildren(el("div", { class: "etape" }, el("h2", { id: "guide-titre", tabindex: "-1" }, this.titre),
      el("p", {}, "Chaque partie se fait une seule fois. Rien n'est obligatoire."), el("ul", { class: "parties" }, ...lignes)));
    this.rang.replaceChildren(el("button", { type: "button", class: "bouton doux", id: "guide-fermer", onclick: () => this.fermer() }, "Fermer"));
    this.surEtape(null, 0);
    this.montrer();
    this.corps.scrollTop = 0;
  }
  ouvrir(nom, etape = 0) {
    this.nom = nom;
    this.k = -1;
    this.montrer();
    this.aller(Math.min(etape, GUIDES[nom].etapes.length - 1), true);
  }
  croix() { return el("button", { type: "button", class: "croix", "aria-label": "Fermer le guide", onclick: () => this.fermer() }, icone("fermer")); }

  // muet : l'étape vient du PC, inutile de la lui renvoyer
  aller(k, neuf, muet) {
    const g = GUIDES[this.nom], n = g.etapes.length;
    if (k < 0) return this.sommaire();
    if (k >= n) { if (this.etats()[this.nom] === "declare") this.finir(this.nom); return this.sommaire(); }
    const sens = neuf ? 0 : k > this.k ? 1 : -1;
    this.k = k;
    this.retenir();
    this.dire("");
    const faire = g.etapes[k].faire, gestes = faire && this.gestes[faire]?.(this);
    this.tete.replaceChildren(el("button", { type: "button", class: "tous", onclick: () => this.sommaire() }, trait("M15 5 8 12l7 7"), g.titre), this.croix(), points(n, k));
    const vue = montrerEtape(this.nom, k, gestes?.length ? el("div", { class: "gestes" }, ...gestes) : null);
    vue.style.setProperty("--sens", sens);
    this.corps.replaceChildren(vue);
    this.corps.scrollTop = 0;
    const fort = !vue.querySelector(".gestes .fort");
    this.rang.replaceChildren(
      el("button", { type: "button", class: "bouton doux", id: "guide-retour", onclick: () => this.aller(this.k - 1) }, "Retour"),
      el("button", { type: "button", class: "bouton " + (fort ? "fort" : "doux"), id: "guide-suite", onclick: () => this.aller(this.k + 1) }, k === n - 1 ? "Terminer" : "Suivant"));
    if (!neuf) vue.querySelector("h3").focus({ preventScroll: true });
    if (!muet) this.surEtape(this.nom, k);
  }
  // Le geste de l'étape est fait : c'est « Suivant » qui doit attirer l'œil maintenant.
  avancer() { this.rang.lastChild.className = "bouton fort"; this.corps.querySelectorAll(".gestes .fort").forEach(b => b.classList.replace("fort", "doux")); }
}
