#!/usr/bin/env python3
"""Voix des articles de Radar Futur (gratuit, sur GitHub Actions).

Transforme les articles en fichiers audio avec Pocket TTS de Kyutai (synthèse vocale libre, très naturelle,
qui tourne sur processeur), voix française « estelle ». Les fichiers MP3 sont rangés sur une branche à part
« audio » qui ne garde qu'une seule version (pas d'historique qui grossit), puis copiés dans le site au
moment de la publication (dossier site/audio/).

Lancé par .github/workflows/voix.yml. Variables utiles : VOIX_MAX (articles par passage), VOIX_MODELE.
"""
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
ARTICLES = RACINE / "site" / "data" / "articles.json"
DOSSIER = RACINE / ".voix"                       # contenu de la branche « audio »
MAX_PAR_PASSAGE = int(os.environ.get("VOIX_MAX", "40"))   # en pratique, limité par le temps (VOIX_MINUTES)
MODELE = os.environ.get("VOIX_MODELE", "french_24l")   # modèle français de meilleure qualité
VOIX = os.environ.get("VOIX_NOM", "estelle")
GARDER = int(os.environ.get("VOIX_GARDER", "300"))      # nombre d'articles récents dont on garde la voix
FIN = time.time() + int(os.environ.get("VOIX_MINUTES", "28")) * 60


def lancer(cmd, **kw):
    return subprocess.run(cmd, check=False, text=True, capture_output=True, **kw)


def texte_a_lire(a):
    morceaux = [a.get("titre", "")]
    if a.get("chapo"):
        morceaux.append(a["chapo"])
    corps = a.get("corps") or [a.get("resume", "")]
    morceaux += corps
    t = " \n".join(m.strip() for m in morceaux if m and m.strip())
    t = re.sub(r"https?://\S+", "", t)                         # pas de liens lus à voix haute
    t = t.replace("&", " et ").replace("%", " pour cent").replace("€", " euros").replace("$", " dollars")
    t = re.sub(r"\bIA\b", "I.A.", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t[:12000]


def empreinte(t):
    return hashlib.sha1((MODELE + VOIX + t).encode("utf-8")).hexdigest()[:12]


def recuperer_branche():
    if DOSSIER.exists():
        shutil.rmtree(DOSSIER)
    DOSSIER.mkdir(parents=True)
    if lancer(["git", "fetch", "--depth=1", "origin", "audio"], cwd=RACINE).returncode == 0:
        archive = subprocess.Popen(["git", "archive", "FETCH_HEAD"], cwd=RACINE, stdout=subprocess.PIPE)
        subprocess.run(["tar", "-x", "-C", str(DOSSIER)], stdin=archive.stdout, check=False)
        archive.wait()
    fichier = DOSSIER / "index.json"
    try:
        return json.loads(fichier.read_text("utf-8"))
    except Exception:
        return {}


def generer(a, texte, sortie):
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "voix.wav"
        r = lancer(["pocket-tts", "generate", "--language", MODELE, "--voice", VOIX, "--text", texte,
                    "--output-path", str(wav), "-q"])
        if r.returncode != 0 or not wav.exists():
            # options qui ont changé selon les versions de Pocket TTS : on réessaie avec la forme la plus simple
            # (le fichier est alors écrit sous le nom par défaut tts_output.wav dans le dossier courant)
            erreur1 = (r.stderr or r.stdout or "échec")[-300:]
            for options in (["--language", MODELE], []):
                r = lancer(["pocket-tts", "generate", *options, "--voice", VOIX, "--text", texte], cwd=tmp)
                defaut = Path(tmp) / "tts_output.wav"
                if r.returncode == 0 and defaut.exists():
                    defaut.rename(wav)
                    break
            if not wav.exists():
                raise RuntimeError(erreur1 + " | " + (r.stderr or r.stdout or "échec")[-300:])
        # MP3 mono 48 kbit/s : léger, lisible partout (iPhone compris)
        r = lancer(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-ar", "24000",
                    "-codec:a", "libmp3lame", "-b:a", "48k", str(sortie)])
        if r.returncode != 0:
            raise RuntimeError(r.stderr[-400:])
    d = lancer(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(sortie)])
    try:
        return round(float(d.stdout.strip()), 1)
    except ValueError:
        return None


def son_seul(b):
    """Google rend un fichier WAV avec d'autres informations après la voix : lues comme du son, elles faisaient un bruit de vieille radio."""
    if b[:4] != b"RIFF":
        return b
    i = 12
    while i + 8 <= len(b):
        n = int.from_bytes(b[i + 4:i + 8], "little")
        if b[i:i + 4] == b"data":
            return b[i + 8:i + 8 + n] if 0 < n <= len(b) - i - 8 else b[i + 8:]
        i += 8 + n + (n & 1)
    return b[44:]


def generer_gemini(texte, sortie):
    """Le brief du matin, avec la voix la plus naturelle (Gemini). Fait une fois à l'avance : la lecture part ensuite aussitôt."""
    cle = os.environ.get("GEMINI_API_KEY")
    if not cle:
        return None
    base = "https://generativelanguage.googleapis.com/v1beta/models"

    def appel(url, corps=None):
        req = urllib.request.Request(url, data=json.dumps(corps).encode() if corps else None,
                                     headers={"x-goog-api-key": cle, "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=150) as r:
            return json.loads(r.read())
    modeles = [m["name"].split("/")[-1] for m in appel(f"{base}?pageSize=1000").get("models", []) if "tts" in m["name"].lower()]
    modeles.sort(key=lambda m: (-float((re.search(r"\d+(?:\.\d+)?", m) or [0])[0]), "lite" in m))
    morceaux = [""]
    for p in re.findall(r"[^.!?…]+[.!?…]*\s*", texte):
        if morceaux[-1] and len(morceaux[-1] + p) > 1800:
            morceaux.append("")
        morceaux[-1] += p
    for modele in modeles[:4]:
        try:
            pcm = b""
            for m in morceaux:
                r = appel(f"{base}/{modele}:generateContent", {"contents": [{"parts": [{"text": m}]}], "generationConfig": {
                    "responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Aoede"}}}}})
                pcm += son_seul(base64.b64decode(next(p for p in r["candidates"][0]["content"]["parts"] if "inlineData" in p)["inlineData"]["data"]))
            fin = len(pcm) / 48000
            r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "-",
                                "-af", f"afade=t=in:d=0.02,afade=t=out:st={max(0, fin - 0.12):.2f}:d=0.12,apad=pad_dur=0.35", "-codec:a", "libmp3lame", "-b:a", "64k", str(sortie)], input=pcm, capture_output=True, check=False)
            if r.returncode == 0:
                return round(len(pcm) / 48000, 1)
        except Exception as e:
            print(f"! Gemini {modele} : {str(e)[:160]}")
    return None


def publier_branche():
    env = dict(os.environ)
    depot, jeton = env.get("GITHUB_REPOSITORY"), env.get("GITHUB_TOKEN")
    if not depot or not jeton:
        print("Pas de GITHUB_TOKEN : branche audio non publiée (essai local).")
        return
    g = lambda *c: lancer(["git", *c], cwd=DOSSIER)
    if (DOSSIER / ".git").exists():
        shutil.rmtree(DOSSIER / ".git")
    g("init", "-q")
    g("checkout", "-q", "-b", "audio")
    g("add", "-A")
    g("-c", "user.name=Radar Futur", "-c", "user.email=robot@radar-futur.invalid", "commit", "-qm", "Voix des articles")
    r = g("push", "-f", "-q", f"https://x-access-token:{jeton}@github.com/{depot}.git", "audio")
    if r.returncode != 0:
        raise SystemExit("Publication de la branche audio impossible : " + r.stderr[-300:])


def principal():
    articles = json.loads(ARTICLES.read_text("utf-8"))
    index = recuperer_branche()
    # on ne garde que les voix des articles récents encore sur le site
    gardes = {a["id"] for a in sorted(articles, key=lambda a: a.get("date", ""), reverse=True)[:GARDER]}
    # le brief du matin est lu en priorité (texte complet : intro, sujets, conclusion)
    brief_f = ARTICLES.parent / "brief.json"
    if brief_f.exists():
        try:
            b = json.loads(brief_f.read_text("utf-8"))
            corps = [b.get("intro", "")] + [s.get("texte", "") for s in b.get("sujets", [])] + [b.get("conclusion", "")]
            articles = [{"id": b["id"], "titre": "", "corps": [c for c in corps if c], "niveau": "exceptionnel", "date": "9999"}] + articles
            gardes.add(b["id"])
        except Exception as e:
            print(f"! brief illisible : {e}")
    for ident in list(index):
        if ident not in gardes:
            index.pop(ident, None)
            (DOSSIER / f"{ident}.mp3").unlink(missing_ok=True)
    # à faire : articles sans voix (ou dont le texte a changé), les plus importants et les plus récents d'abord
    ordre = {"complet": 0, "moyen": 1, "breve": 2}
    a_faire = []
    for a in articles:
        if a["id"] not in gardes:
            continue
        t = texte_a_lire(a)
        if len(t) < 40:
            continue
        h = empreinte(t)
        refaire = a["id"].startswith("brief-") and os.environ.get("GEMINI_API_KEY") and "voix" in index.get(a["id"], {}) and (index[a["id"]]["voix"] != "gemini" and not index[a["id"]].get("essai") or index[a["id"]]["voix"] == "gemini" and not index[a["id"]].get("net"))
        if index.get(a["id"], {}).get("h") != h or refaire:
            a_faire.append((a, t, h))
    # les plus récents d'abord (ils viennent d'être publiés), les articles majeurs en tête
    a_faire.sort(key=lambda x: x[0].get("date", ""), reverse=True)
    a_faire.sort(key=lambda x: x[0].get("niveau") != "exceptionnel")
    faits = 0
    erreurs = []
    for a, t, h in a_faire:
        if faits >= MAX_PAR_PASSAGE or time.time() > FIN:
            break
        debut = time.time()
        voix = VOIX
        try:
            duree = None
            if a["id"].startswith("brief-"):
                try:
                    duree = generer_gemini(t, DOSSIER / f"{a['id']}.mp3")
                except Exception as e:
                    print(f"! voix Gemini du brief : {str(e)[:200]}")
                voix = "gemini" if duree else VOIX
            duree = duree or generer(a, t, DOSSIER / f"{a['id']}.mp3")
        except Exception as e:
            print(f"! {a['id']} : {e}")
            erreurs.append(f"{a['id']} : {str(e)[-500:]}")
            if len(erreurs) >= 3 and faits == 0:
                break   # même erreur à chaque fois : inutile d'insister pendant 28 minutes
            continue
        index[a["id"]] = {"h": h, "d": duree, "voix": voix, "le": datetime.now(timezone.utc).isoformat(timespec="seconds"), **({"essai": 1, "net": 1} if a["id"].startswith("brief-") else {})}
        faits += 1
        print(f"Voix créée : {a['titre'][:70]} ({duree} s, en {round(time.time() - debut)} s)")
    # diagnostic lisible depuis le site (branche audio) : version de Pocket TTS, aide de la commande, dernières erreurs
    aide = lancer(["pocket-tts", "generate", "--help"])
    (DOSSIER / "diagnostic.json").write_text(json.dumps({"le": datetime.now(timezone.utc).isoformat(timespec="seconds"), "faits": faits, "a_faire": len(a_faire),
        "erreurs": erreurs[-5:], "aide": (aide.stdout or aide.stderr)[-2500:], "version": lancer(["pip", "show", "pocket-tts"]).stdout[:300]}, ensure_ascii=False, indent=1), "utf-8")
    (DOSSIER / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{faits} voix créée(s), {len(index)} article(s) avec voix, {len(a_faire) - faits} en attente.")
    publier_branche()
    if faits:
        (RACINE / "voix-nouveau").write_text(str(faits))   # voix.yml demande alors la publication du site


if __name__ == "__main__":
    principal()
