#!/usr/bin/env python3
"""Voix des articles de Radar Futur (gratuit, sur GitHub Actions).

Transforme les articles en fichiers audio avec Pocket TTS de Kyutai (synthèse vocale libre, très naturelle,
qui tourne sur processeur), voix française « estelle ». Le texte est d'abord écrit comme on le dit (lib/dire.py),
lu souffle par souffle avec de vraies pauses, puis réécouté par une IA : un passage mal dit ou coupé est relu
avant d'être publié. Les grands sujets du jour et le brief ont la voix de Gemini, tant que son quota le permet. Les fichiers MP3 sont rangés sur une branche à part
« audio » qui ne garde qu'une seule version (pas d'historique qui grossit), puis copiés dans le site au
moment de la publication (dossier site/audio/).

Lancé par .github/workflows/voix.yml. Variables utiles : VOIX_MAX (articles par passage), VOIX_MODELE.
"""
import base64
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "lib"))
from dire import a_dire, phrases   # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
ARTICLES = RACINE / "site" / "data" / "articles.json"
DOSSIER = RACINE / ".voix"                       # contenu de la branche « audio »
MAX_PAR_PASSAGE = int(os.environ.get("VOIX_MAX", "40"))   # en pratique, limité par le temps (VOIX_MINUTES)
MODELE = os.environ.get("VOIX_MODELE", "french_24l")   # modèle français de meilleure qualité
VOIX = os.environ.get("VOIX_NOM", "estelle")
GARDER = int(os.environ.get("VOIX_GARDER", "300"))      # nombre d'articles récents dont on garde la voix
FACON = "souffle-1"                                      # à changer pour refaire toutes les voix
TEMPERATURE = float(os.environ.get("VOIX_TEMPERATURE", "0.65"))   # 0,3 d'origine : trop plat
MAJEURS = int(os.environ.get("VOIX_MAJEURS", "3"))       # articles par jour lus par Gemini
FIN = time.time() + int(os.environ.get("VOIX_MINUTES", "28")) * 60


def lancer(cmd, **kw):
    return subprocess.run(cmd, check=False, text=True, capture_output=True, **kw)


def paragraphes(a):
    """Le titre, le chapô puis chaque paragraphe, sans liens ni mise en forme."""
    l = [a.get("titre", ""), a.get("chapo", "")] + (a.get("corps") or [a.get("resume", "")])
    l = [re.sub(r"\s+", " ", re.sub(r"https?://\S+|\*\*|__", "", m or "")).strip() for m in l]
    total, sortie = 0, []
    for m in l:
        if m and total + len(m) < 12000:
            sortie.append(m)
            total += len(m)
    return sortie


def texte_a_lire(a):
    return "\n".join(paragraphes(a))


def empreinte(t):
    return hashlib.sha1((FACON + MODELE + VOIX + t).encode("utf-8")).hexdigest()[:12]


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


MOTEUR = {}


def moteur():
    """Le modèle de voix et celui qui réécoute, chargés une seule fois pour tout le passage."""
    if not MOTEUR:
        from pocket_tts import TTSModel
        m = TTSModel.load_model(language=MODELE, temp=TEMPERATURE)
        MOTEUR.update(m=m, etat=m.get_state_for_audio_prompt(VOIX))
        try:
            from faster_whisper import WhisperModel
            MOTEUR["oreille"] = WhisperModel("small", device="cpu", compute_type="int8")
        except Exception as e:
            print(f"! pas de réécoute : {str(e)[:160]}")
    return MOTEUR


def souffles(texte):
    """Découpe en souffles : deux phrases courtes s'enchaînent, une longue reste seule. Chaque souffle porte la pause qui le suit."""
    l, ia = [], [False]

    def premiere(m):   # « IA » se dit en entier la première fois, comme à la radio
        if ia[0]:
            return m[0]
        ia[0] = True
        return "intelligence artificielle"
    lignes = [x for x in texte.split("\n") if x.strip()]
    for n, ligne in enumerate(lignes):
        ligne = re.sub(r"\bIA\b", premiere, ligne)
        groupe = []
        for p, fin in phrases(a_dire(ligne)):
            if groupe and groupe[-1][1] == "point" and len(groupe[-1][0]) + len(p) < 210:
                groupe[-1] = (groupe[-1][0] + " " + p, fin)
            else:
                groupe.append((p, fin))
        for i, (p, fin) in enumerate(groupe):
            dernier = i == len(groupe) - 1
            l.append((p, .75 if dernier and n == 0 else .62 if dernier else .4 if fin == "point" else .15))
    return l


def dire_un(texte, graine):
    """Un souffle : le son sans les blancs du bord, avec la fin des mots bien gardée."""
    import numpy as np
    import torch
    o = moteur()
    torch.manual_seed(graine)
    x = o["m"].generate_audio(o["etat"], texte, frames_after_eos=5).numpy().astype(np.float32).ravel()
    sr = o["m"].sample_rate
    n = int(.01 * sr)
    fort = np.where(np.convolve(np.abs(x), np.ones(n) / n, "same") > .006)[0]
    if len(fort):
        x = x[max(0, fort[0] - int(.04 * sr)):min(len(x), fort[-1] + int(.12 * sr))].copy()
    k = min(int(.008 * sr), len(x) // 2)   # pas de petit clic aux bords
    if k:
        x[:k] *= np.linspace(0, 1, k)
        x[-k:] *= np.linspace(1, 0, k)
    return x


def mots(t):
    t = a_dire(t).lower().replace("œ", "oe")
    return [m for m in re.findall(r"[a-zà-ÿ]+", t.replace("-", " ").replace("'", " ")) if len(m) > 1]


def mal_dits(l, sons, sr):
    """Réécoute tout et rend les souffles où trop de mots manquent, ou dont le dernier mot n'est pas entendu."""
    import numpy as np
    oreille = moteur().get("oreille")
    if not oreille:
        return {}
    x = np.concatenate([np.concatenate([s, np.zeros(int(.3 * sr), np.float32)]) for s in sons])
    n = int(len(x) * 16000 / sr)
    x = np.interp(np.arange(n) * sr / 16000, np.arange(len(x)), np.convolve(x, np.ones(2) / 2, "same")).astype(np.float32)
    entendu = mots(" ".join(s.text for s in oreille.transcribe(x, language="fr", beam_size=2, condition_on_previous_text=False)[0]))
    dits, qui = [], []
    for i, (p, _) in enumerate(l):
        for m in mots(p):
            dits.append(m)
            qui.append(i)
    trouve = [False] * len(dits)
    for op, a, b, c, d in SequenceMatcher(None, dits, entendu, autojunk=False).get_opcodes():
        for k in range(a, b):
            if op == "equal":
                trouve[k] = True
            elif op == "replace":   # « oled » entendu « olaide » : assez proche, c'est l'écriture qui change
                trouve[k] = any(SequenceMatcher(None, dits[k], e).ratio() >= .6 for e in entendu[max(c, c + k - a - 2):min(d, c + k - a + 3)])
    notes = {}
    for i in range(len(l)):
        ici = [t for t, q in zip(trouve, qui) if q == i]
        if ici:
            part = sum(ici) / len(ici)
            if part < .74 or not any(ici[-2:]):
                notes[i] = part - (0 if any(ici[-2:]) else .5)
    return notes


def generer(a, texte, sortie):
    import numpy as np
    l = souffles(texte)
    sr = moteur()["m"].sample_rate
    base = int(hashlib.sha1(texte.encode()).hexdigest()[:6], 16)
    sons = [dire_un(p, base + i) for i, (p, _) in enumerate(l)]
    mal = mal_dits(l, sons, sr)
    relus = len(mal)
    for tour in (1, 2):
        if not mal:
            break
        essai = [dire_un(l[i][0], base + i + 1000 * tour) if i in mal else s for i, s in enumerate(sons)]
        apres = mal_dits(l, essai, sr)
        for i in list(mal):   # on garde la nouvelle lecture seulement si elle est mieux entendue
            if apres.get(i, 1) > mal[i]:
                sons[i] = essai[i]
                if i in apres:
                    mal[i] = apres[i]
                else:
                    del mal[i]
    if relus:
        print(f"  relus : {relus}, encore douteux : {[l[i][0][:70] for i in mal]}")
    hasard = random.Random(base)
    x = np.concatenate([m for (_, pause), s in zip(l, sons) for m in (s, np.zeros(int(pause * hasard.uniform(.88, 1.14) * sr), np.float32))])
    x = np.concatenate([x, np.zeros(int(.35 * sr), np.float32)])
    fort = np.sqrt(np.mean(x[np.abs(x) > .01] ** 2)) if (np.abs(x) > .01).any() else 1
    x = np.clip(x * min(.13 / fort, .97 / max(1e-6, np.abs(x).max())), -1, 1)
    with tempfile.TemporaryDirectory() as tmp:
        son = Path(tmp) / "voix.wav"
        with wave.open(str(son), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes((x * 32767).astype("<i2").tobytes())
        r = lancer(["ffmpeg", "-y", "-loglevel", "error", "-i", str(son), "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "56k", str(sortie)])
        if r.returncode != 0:
            raise RuntimeError(r.stderr[-400:])
    MOTEUR["douteux"] = len(mal)
    return round(len(x) / sr, 1)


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
        jour = datetime.now(timezone.utc).date().isoformat()
        grand = a.get("niveau") == "exceptionnel" and a.get("date", "")[:10] >= jour and sum(v.get("voix") == "gemini" and v.get("le", "")[:10] == jour for k, v in index.items() if not k.startswith("brief-")) < MAJEURS and not MOTEUR.get("gemini_vide")
        try:
            duree = None
            if a["id"].startswith("brief-") or grand:
                try:
                    duree = generer_gemini(t, DOSSIER / f"{a['id']}.mp3")
                except Exception as e:
                    print(f"! voix Gemini : {str(e)[:200]}")
                voix = "gemini" if duree else VOIX
                if not duree:
                    MOTEUR["gemini_vide"] = True   # quota du jour atteint : on n'insiste pas à chaque article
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
    # diagnostic lisible depuis la branche audio
    (DOSSIER / "diagnostic.json").write_text(json.dumps({"le": datetime.now(timezone.utc).isoformat(timespec="seconds"), "faits": faits, "a_faire": len(a_faire),
        "erreurs": erreurs[-5:], "version": lancer(["pip", "show", "pocket-tts"]).stdout[:120]}, ensure_ascii=False, indent=1), "utf-8")
    (DOSSIER / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{faits} voix créée(s), {len(index)} article(s) avec voix, {len(a_faire) - faits} en attente.")
    publier_branche()
    if faits:
        (RACINE / "voix-nouveau").write_text(str(faits))   # voix.yml demande alors la publication du site


if __name__ == "__main__":
    principal()
