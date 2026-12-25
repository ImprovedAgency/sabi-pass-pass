"""Certificat de la page sécurisée, sans laquelle Safari n'ouvre pas le menu Partager.

L'iPhone doit faire confiance à une « racine ». Celle-ci est bridée deux fois :
- ses contraintes de nom la limitent à ce PC et aux adresses qu'il prend sur un partage de connexion ;
- sa clé privée n'est jamais écrite : elle signe un seul certificat puis disparaît. Personne, pas même
  cette application, ne peut donc s'en servir pour imiter un autre site.
"""
import ipaddress
import plistlib
import uuid
from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

DUREE = timedelta(days=800)  # iOS refuse au-delà de 825 jours
MARGE = timedelta(days=30)
# Adresses du PC sur le partage de connexion d'un iPhone, et sur son propre point d'accès.
RESEAUX = [ipaddress.ip_network("172.20.10.0/28"), ipaddress.ip_network("192.168.137.0/24")]
ADRESSES = [*(ipaddress.ip_address(f"172.20.10.{n}") for n in range(2, 15)), ipaddress.ip_address("192.168.137.1")]


def _sujet(nom):
    return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, nom)])


def _batir(sujet, emetteur, cle_publique, debut):
    return (x509.CertificateBuilder().subject_name(sujet).issuer_name(emetteur).public_key(cle_publique)
            .serial_number(x509.random_serial_number()).not_valid_before(debut).not_valid_after(debut + DUREE))


def fabriquer_racine(domaine, debut):
    cle = ec.generate_private_key(ec.SECP256R1())
    sujet = _sujet(f"Sabi Pass Pass ({domaine})")
    permis = [x509.DNSName(domaine), *(x509.IPAddress(r) for r in RESEAUX)]
    racine = (_batir(sujet, sujet, cle.public_key(), debut)
              .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
              .add_extension(x509.KeyUsage(False, False, False, False, False, True, False, False, False), critical=True)
              .add_extension(x509.NameConstraints(permitted_subtrees=permis, excluded_subtrees=None), critical=True)
              .add_extension(x509.SubjectKeyIdentifier.from_public_key(cle.public_key()), critical=False)
              .sign(cle, hashes.SHA256()))
    return racine, cle


def signer(racine, cle_racine, noms, debut):
    cle = ec.generate_private_key(ec.SECP256R1())
    certificat = (_batir(_sujet("Sabi Pass Pass"), racine.subject, cle.public_key(), debut)
                  .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
                  .add_extension(x509.KeyUsage(True, False, False, False, False, False, False, False, False), critical=True)
                  .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
                  .add_extension(x509.SubjectAlternativeName(noms), critical=False)
                  .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(cle_racine.public_key()), critical=False)
                  .sign(cle_racine, hashes.SHA256()))
    return certificat, cle


def preparer(dossier, domaine):
    """Renvoie (chaîne, clé, racine), créés au premier appel, si le PC change de nom ou à l'approche de la fin."""
    chaine, cle, racine = dossier / "serveur.pem", dossier / "serveur.cle", dossier / "racine.pem"
    if chaine.exists() and cle.exists() and racine.exists():
        actuel = x509.load_pem_x509_certificate(chaine.read_bytes())
        noms = actuel.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
        if domaine in noms.get_values_for_type(x509.DNSName) and actuel.not_valid_after_utc - MARGE > datetime.now(timezone.utc):
            return chaine, cle, racine
    dossier.mkdir(parents=True, exist_ok=True)
    debut = datetime.now(timezone.utc) - timedelta(days=1)  # tolère une horloge d'iPhone un peu en retard
    autorite, cle_racine = fabriquer_racine(domaine, debut)
    certificat, cle_serveur = signer(autorite, cle_racine, [x509.DNSName(domaine), *map(x509.IPAddress, ADRESSES)], debut)
    pem = serialization.Encoding.PEM
    racine.write_bytes(autorite.public_bytes(pem))
    cle.write_bytes(cle_serveur.private_bytes(pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    chaine.write_bytes(certificat.public_bytes(pem))
    return chaine, cle, racine


def profil(racine):
    """Profil de configuration que l'iPhone propose d'installer."""
    certificat = x509.load_pem_x509_certificate(racine.read_bytes())
    unique = lambda role: str(uuid.uuid5(uuid.NAMESPACE_URL, certificat.fingerprint(hashes.SHA256()).hex() + role)).upper()
    explication = ("Permet à la page Sabi Pass Pass de ce PC d'ouvrir le menu Partager. "
                   "Ce certificat ne vaut pour aucun autre site.")
    return plistlib.dumps({
        "PayloadType": "Configuration", "PayloadVersion": 1, "PayloadIdentifier": "sabi-pass-pass",
        "PayloadUUID": unique("profil"), "PayloadDisplayName": "Sabi Pass Pass", "PayloadDescription": explication,
        "PayloadContent": [{
            "PayloadType": "com.apple.security.root", "PayloadVersion": 1, "PayloadIdentifier": "sabi-pass-pass.racine",
            "PayloadUUID": unique("racine"), "PayloadDisplayName": "Sabi Pass Pass", "PayloadDescription": explication,
            "PayloadContent": certificat.public_bytes(serialization.Encoding.DER),
        }],
    })
