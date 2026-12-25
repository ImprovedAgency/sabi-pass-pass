// Retrouver le PC quand il ne répond plus à son adresse, et comprendre ce que dit un code scanné.

const lire = cle => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } };
const garder = (cle, valeur) => { try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* mémoire refusée : on cherchera moins bien */ } };

export async function repond(base, delai) {
  try { return (await (await fetch(base + "/ping", { signal: AbortSignal.timeout(delai) })).json()).app === "sabi-pass-pass"; }
  catch { return false; }
}

// Ce que le téléphone retient de son PC, à chaque visite : son nom, et la dernière fois qu'ils se sont vus.
export const nomLocal = pc => /^[a-z0-9-]+$/i.test(pc || "") ? pc.toLowerCase() + ".local" : null;
export const retenir = donnees => garder("pc", { ...lire("pc"), ...donnees });
export const souvenir = () => lire("pc") || {};

// Seules les adresses que le certificat du PC couvre : il prouve que c'est bien lui, et le code secret ne part pas ailleurs.
export function adressesSures({ pc, sur } = souvenir(), ici = location.origin) {
  const hotes = [nomLocal(pc), ...Array.from({ length: 13 }, (_, i) => "172.20.10." + (i + 2)), "192.168.137.1"];
  return sur ? hotes.filter(Boolean).map(h => `https://${h}:${sur}`).filter(a => a !== ici) : [];
}
export async function retrouver(delai = 3000) {
  try { return await Promise.any(adressesSures().map(async a => { if (await repond(a, delai)) return a; throw 0; })); }
  catch { return null; }
}

// ------------------------------------------------------------ ce que dit un code

const PRIVEE = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$|^localhost$|\.local$/;

// quoi : "pc" (le sien), "autre-pc", "boite", "wifi", ou "etranger". Un code qui mène hors du réseau n'est jamais suivi.
export function comprendre(texte, ici = location) {
  if (/^WIFI:/i.test(texte)) return { quoi: "wifi" };
  let u;
  try { u = new URL(texte); } catch { return { quoi: "etranger" }; }
  const [, genre] = u.pathname.match(/^\/([tb])\/[\w-]{6,40}\/$/) || [];
  if (!genre || !/^https?:$/.test(u.protocol) || !PRIVEE.test(u.hostname) || u.username) return { quoi: "etranger" };
  const url = u.origin + u.pathname;
  if (genre === "b") return { quoi: "boite", url };
  if (u.pathname === ici.pathname) return { quoi: "pc", url, ici: u.host === ici.host };
  return { quoi: u.hostname === ici.hostname ? "pc" : "autre-pc", url, ici: false };
}
