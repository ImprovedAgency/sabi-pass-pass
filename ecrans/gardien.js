// Le gardien : il garde sur le téléphone une copie de la page, pour que l'icône s'ouvre même quand le PC est introuvable.
// Le serveur écrit au-dessus de ces lignes VERSION et FICHIERS, la liste de ce que la page utilise.
// Il ne touche ni aux photos, ni aux messages, ni aux envois : ils passent tout droit.

const ICI = new URL("./", location.href).href, COFFRE = `page ${ICI} ${VERSION}`;
const PATIENCE = 2500;  // le temps laissé au PC pour répondre avant de sortir la copie
const RANCUNE = 20000;  // après une panne, le reste de la page vient de la copie sans attendre à chaque fichier
let panne = 0;

addEventListener("install", e => e.waitUntil((async () => {
  const coffre = await caches.open(COFFRE);
  await coffre.addAll([ICI, ...FICHIERS.map(nom => ICI + "s/" + nom)].map(a => new Request(a, { cache: "no-cache" })));
  await skipWaiting();
})()));

addEventListener("activate", e => e.waitUntil((async () => {
  for (const nom of await caches.keys()) if (nom.startsWith(`page ${ICI} `) && nom !== COFFRE) await caches.delete(nom);
  await clients.claim();
})()));

async function servir(adresse, page) {
  const garde = async () => (await caches.open(COFFRE)).match(adresse);
  if (!page && Date.now() - panne < RANCUNE) { const copie = await garde(); if (copie) return copie; }
  const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), PATIENCE);
  try {
    const r = await fetch(adresse, { signal: arret.signal, cache: "no-cache" });
    clearTimeout(minuteur);
    if (page) panne = 0;
    return r;
  } catch (erreur) {
    panne = Date.now();
    const copie = await garde();
    if (!copie) throw erreur;
    // La page doit savoir qu'elle est une copie, et de quelle version : elle se rafraîchira en retrouvant le PC.
    return page ? new Response((await copie.text()).replace("<html", `<html data-copie="${VERSION}"`), { headers: copie.headers }) : copie;
  }
}

addEventListener("fetch", e => {
  const { method, mode, url } = e.request, adresse = url.split(/[?#]/)[0];
  if (method !== "GET" || !adresse.startsWith(ICI)) return;
  const page = adresse === ICI;
  if (page ? mode === "navigate" : adresse.startsWith(ICI + "s/")) e.respondWith(servir(adresse, page));
});
