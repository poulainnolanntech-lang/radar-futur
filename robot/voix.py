#!/usr/bin/env python3
"""Voix des articles de Radar Futur (gratuit, sur GitHub Actions).

Transforme les articles en fichiers audio avec Pocket TTS de Kyutai (synthèse vocale libre, très naturelle,
qui tourne sur processeur), voix française « estelle ». Le texte est d'abord écrit comme on le dit (lib/dire.py),
lu souffle par souffle avec de vraies pauses, puis réécouté par une IA : un passage mal dit ou coupé est relu
avant d'être publié. Le brief et le plus d'articles possible ont la voix
de Gemini, bien plus naturelle : plusieurs articles tiennent dans une seule demande, puis le son est découpé. Les fichiers MP3 sont rangés sur une branche à part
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
import urllib.error
import urllib.request
import wave
from datetime import datetime, timedelta, timezone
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


def moteur(seul=False):
    """Le modèle de voix et celui qui réécoute, chargés une seule fois pour tout le passage. seul : seulement celui qui réécoute."""
    if "m" not in MOTEUR and not seul:
        from pocket_tts import TTSModel
        m = TTSModel.load_model(language=MODELE, temp=TEMPERATURE)
        MOTEUR.update(m=m, etat=m.get_state_for_audio_prompt(VOIX))
    if "oreille" not in MOTEUR:
        MOTEUR["oreille"] = None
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
    MOTEUR["douteux"] = len(mal)
    return encoder(x, sr, sortie)


def encoder(x, sr, sortie, debit="56k"):
    """Même niveau sonore pour tous, une fin qui respire, puis MP3."""
    import numpy as np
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
        r = lancer(["ffmpeg", "-y", "-loglevel", "error", "-i", str(son), "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", debit, str(sortie)])
        if r.returncode != 0:
            raise RuntimeError(r.stderr[-400:])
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


GEMINI = {"jour": "", "faits": 0, "vides": []}   # ce qui a été demandé à Google aujourd'hui (son jour change à minuit, heure du Pacifique)
PAR_MODELE = int(os.environ.get("VOIX_GEMINI_PAR_MODELE", "8"))   # sur une dizaine gratuites : le reste sert à la lecture à la demande
CONSIGNE = ("Lis ce texte à voix haute en français, comme une journaliste radio chaleureuse et posée : ton naturel et vivant, "
            "jamais récité, avec de discrètes respirations entre les phrases. N'ajoute aucun mot.{} Texte :\n\n")


def compte_gemini():
    """Remet le compteur à zéro au changement de jour de Google, et dit combien de demandes restent pour maintenant."""
    pacifique = datetime.now(timezone.utc) - timedelta(hours=8)
    if GEMINI["jour"] != pacifique.date().isoformat():
        GEMINI.update(jour=pacifique.date().isoformat(), faits=0, vides=[])
    total = PAR_MODELE * max(1, len(modeles_gemini()))
    part = (pacifique.hour * 60 + pacifique.minute) / 1440
    return min(total, int(total * part) + 7) - GEMINI["faits"]


def appel_google(chemin, corps=None):
    req = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/{chemin}", data=json.dumps(corps).encode() if corps else None,
                                 headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"], "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=400) as r:
        return json.loads(r.read())


def modeles_gemini():
    if "modeles" not in MOTEUR:
        try:
            l = [m["name"].split("/")[-1] for m in appel_google("models?pageSize=1000").get("models", []) if "tts" in m["name"].lower()]
        except Exception as e:
            print(f"! liste des voix Gemini : {str(e)[:120]}")
            l = []
        l.sort(key=lambda m: (-float((re.search(r"\d+(?:\.\d+)?", m) or [0])[0]), "lite" in m))
        MOTEUR["modeles"] = l[:4]
    return MOTEUR["modeles"]


def dire_gemini(texte, plusieurs=False):
    """Le son (24 kHz) d'un texte lu par Gemini, ou None. Un modèle dont le quota du jour est vide n'est plus redemandé avant le lendemain."""
    import numpy as np
    for modele in modeles_gemini():
        if modele in GEMINI["vides"]:
            continue
        attente = 21 - (time.time() - MOTEUR.get("dernier_appel", 0))   # trois demandes par minute au plus
        if attente > 0:
            time.sleep(attente)
        MOTEUR["dernier_appel"] = time.time()
        try:
            r = appel_google(f"models/{modele}:generateContent", {"contents": [{"parts": [{"text": CONSIGNE.format(" Marque un vrai silence entre deux articles." if plusieurs else "") + texte}]}], "generationConfig": {
                "responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Aoede"}}}}})
            GEMINI["faits"] += 1
            pcm = son_seul(base64.b64decode(next(p for p in r["candidates"][0]["content"]["parts"] if "inlineData" in p)["inlineData"]["data"]))
            return np.frombuffer(pcm[:len(pcm) // 2 * 2], "<i2").astype(np.float32) / 32768
        except urllib.error.HTTPError as e:
            print(f"! Gemini {modele} : {e.code}")
            if e.code == 429:
                GEMINI["vides"].append(modele)
        except Exception as e:
            print(f"! Gemini {modele} : {str(e)[:160]}")
    return None


def decouper(x, sr, textes):
    """Retrouve chaque article dans un seul long son : une IA écoute et date chaque mot, on coupe dans le silence qui sépare deux articles.
    Un article dont trop de mots manquent, ou dont la fin n'est pas entendue, n'est pas gardé."""
    import numpy as np
    oreille = moteur(seul=True).get("oreille")
    if not oreille:
        return {}
    n = int(len(x) * 16000 / sr)
    y = np.interp(np.arange(n) * sr / 16000, np.arange(len(x)), np.convolve(x, np.ones(2) / 2, "same")).astype(np.float32)
    entendu = [(m, w.start, w.end) for s in oreille.transcribe(y, language="fr", beam_size=2, word_timestamps=True, condition_on_previous_text=False)[0] for w in (s.words or []) for m in mots(w.word)]
    dits, qui = [], []
    for i, t in enumerate(textes):
        for m in mots(t):
            dits.append(m)
            qui.append(i)
    quand = [None] * len(dits)
    for a, b, k in SequenceMatcher(None, dits, [e[0] for e in entendu], autojunk=False).get_matching_blocks():
        for j in range(k):
            quand[a + j] = entendu[b + j]
    bornes = []
    for i in range(len(textes)):
        ici = [q for q, c in zip(quand, qui) if c == i]
        debut, fin = next((q[1] for q in ici[:9] if q), None), next((q[2] for q in reversed(ici[-7:]) if q), None)
        bornes.append((debut, fin, sum(1 for q in ici if q) / max(1, len(ici))))
    pas = int(.02 * sr)
    force = np.sqrt(np.convolve(x ** 2, np.ones(pas) / pas, "same"))[::pas]
    calme = lambda t0, t1: (lambda z: (z[0] + int(np.argmin(np.convolve(z[1], np.ones(9) / 9, "same")))) * pas)((max(0, int(t0 * sr / pas)), force[max(0, int(t0 * sr / pas)):int(t1 * sr / pas) + 1]))
    coupes = [0]
    for i in range(len(textes) - 1):
        a, b = bornes[i][1], bornes[i + 1][0]
        coupes.append(calme(a, b) if a is not None and b is not None and b > a + .1 else None)
    coupes.append(len(x))
    sortie = {}
    for i, (debut, fin, part) in enumerate(bornes):
        if debut is None or fin is None or part < .78 or coupes[i] is None or coupes[i + 1] is None:
            print(f"  article {i + 1} écarté : {round(part * 100)} % des mots entendus")
            continue
        m = x[max(coupes[i], int((debut - .5) * sr)):coupes[i + 1]]
        fort = np.where(np.convolve(np.abs(m), np.ones(pas) / pas, "same") > .008)[0]
        if len(fort):
            m = m[max(0, fort[0] - int(.06 * sr)):min(len(m), fort[-1] + int(.18 * sr))].copy()
            k = int(.02 * sr)
            m[:k] *= np.linspace(0, 1, k)
            m[-k:] *= np.linspace(1, 0, k)
            sortie[i] = m
    return sortie


def tournee_gemini(articles, index):
    """La voix la plus naturelle pour le plus d'articles possible : plusieurs articles dans une seule demande, les plus importants d'abord."""
    if not os.environ.get("GEMINI_API_KEY"):
        return 0
    limite = (datetime.now(timezone.utc) - timedelta(hours=40)).isoformat()
    attente = [a for a in articles if a.get("date", "") > limite and not a["id"].startswith("brief-") and index.get(a["id"], {}).get("voix") != "gemini" and MOTEUR.setdefault("refus", {}).get(a["id"], 0) < 2]
    attente.sort(key=lambda a: (a.get("niveau") != "exceptionnel", -(a.get("score") or 0) - (6 if a.get("date", "") > (datetime.now(timezone.utc) - timedelta(hours=6)).isoformat() else 0)))
    faits = 0
    for _ in range(6):
        if not attente or compte_gemini() <= 0 or time.time() > FIN - 420 or len(GEMINI["vides"]) >= len(modeles_gemini()):
            break
        lot, total = [], 0
        for a in attente:
            t = "\n\n".join(paragraphes(a))
            if 40 < len(t) < 5200 - total or not lot:
                lot.append((a, t))
                total += len(t)
            if len(lot) >= 6:
                break
        if len(lot) < 3 and not any(a.get("niveau") == "exceptionnel" for a, _ in lot):
            break   # trop peu pour une demande : ils attendront les suivants
        attente = [a for a in attente if a["id"] not in {x["id"] for x, _ in lot}]
        debut = time.time()
        x = dire_gemini("\n\n\n".join(t for _, t in lot), len(lot) > 1)
        if x is None:
            break
        for i, son in decouper(x, 24000, [t for _, t in lot]).items():
            a = lot[i][0]
            index[a["id"]] = {"h": empreinte(texte_a_lire(a)), "d": encoder(son, 24000, DOSSIER / f"{a['id']}.mp3", "64k"), "voix": "gemini", "le": datetime.now(timezone.utc).isoformat(timespec="seconds")}
            faits += 1
            print(f"Voix Gemini : {a['titre'][:70]} ({index[a['id']]['d']} s)")
        print(f"  lot de {len(lot)} articles, {total} signes, {round(len(x) / 24000)} s de son, en {round(time.time() - debut)} s")
    return faits


def generer_gemini(texte, sortie):
    """Un brief : une ou deux demandes, sans découpe."""
    import numpy as np
    if not os.environ.get("GEMINI_API_KEY"):
        return None
    compte_gemini()
    morceaux = [""]
    for p in re.findall(r"[^.!?…]+[.!?…]*\s*", texte):
        if morceaux[-1] and len(morceaux[-1] + p) > 4200:
            morceaux.append("")
        morceaux[-1] += p
    sons = [dire_gemini(m) for m in morceaux]
    return None if any(s is None for s in sons) else encoder(np.concatenate(sons), 24000, sortie, "64k")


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
    # les briefs sont lus en priorité, le plus récent d'abord (texte complet : intro, sujets, conclusion)
    briefs = []
    for f in ("briefs.json", "brief.json"):
        try:
            d = json.loads((ARTICLES.parent / f).read_text("utf-8"))
            briefs += [b for j in d.values() for b in j.values()] if f == "briefs.json" else [d]
        except FileNotFoundError:
            pass
        except Exception as e:
            print(f"! {f} illisible : {e}")
    briefs = sorted({b["id"]: b for b in briefs if b.get("id")}.values(), key=lambda b: b.get("le", ""), reverse=True)
    gardes |= {b["id"] for b in briefs}
    # seules les éditions du jour sont à lire : les autres gardent leur voix, si elles en ont une
    for b in reversed([b for b in briefs if b.get("jour") == briefs[0].get("jour")]):
        corps = [b.get("intro", "")] + [s.get("texte", "") for s in b.get("sujets", [])] + [b.get("conclusion", "")]
        articles = [{"id": b["id"], "titre": "", "corps": [c for c in corps if c], "niveau": "exceptionnel", "date": "9999" + b.get("le", "")}] + articles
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
    try:
        GEMINI.update(json.loads((DOSSIER / "gemini.json").read_text("utf-8")))
    except Exception:
        pass
    def lire_un(a, t, h):
        """Un article ou le brief : vrai s'il est lu."""
        debut, duree, voix = time.time(), None, VOIX
        brief = a["id"].startswith("brief-")
        try:
            if brief:
                try:
                    duree = generer_gemini(t, DOSSIER / f"{a['id']}.mp3")
                except Exception as e:
                    print(f"! voix Gemini : {str(e)[:200]}")
                voix = "gemini" if duree else VOIX
            duree = duree or generer(a, t, DOSSIER / f"{a['id']}.mp3")
        except Exception as e:
            print(f"! {a['id']} : {e}")
            erreurs.append(f"{a['id']} : {str(e)[-500:]}")
            return False
        index[a["id"]] = {"h": h, "d": duree, "voix": voix, "le": datetime.now(timezone.utc).isoformat(timespec="seconds"), **({"essai": 1, "net": 1} if brief else {})}
        print(f"Voix créée : {a['titre'][:70]} ({duree} s, en {round(time.time() - debut)} s)")
        return True

    # 1. le brief, 2. les lots d'articles avec la voix de Gemini, 3. la voix libre pour ceux qui n'en ont encore aucune
    for x in [x for x in a_faire if x[0]["id"].startswith("brief-")]:
        faits += lire_un(*x)
        a_faire.remove(x)
    try:
        faits += tournee_gemini([a for a in articles if a["id"] in gardes], index)
    except Exception as e:
        print(f"! tournée Gemini : {str(e)[:300]}")
        erreurs.append(f"Gemini : {str(e)[-300:]}")
    a_faire = [x for x in a_faire if index.get(x[0]["id"], {}).get("h") != x[2]]
    for x in a_faire:
        if faits >= MAX_PAR_PASSAGE or time.time() > FIN or len(erreurs) >= 3 and faits == 0:
            break
        faits += lire_un(*x)
    # diagnostic lisible depuis la branche audio
    (DOSSIER / "diagnostic.json").write_text(json.dumps({"le": datetime.now(timezone.utc).isoformat(timespec="seconds"), "faits": faits, "a_faire": len(a_faire),
        "erreurs": erreurs[-5:], "gemini": GEMINI, "avec_gemini": sum(v.get("voix") == "gemini" for v in index.values()), "version": lancer(["pip", "show", "pocket-tts"]).stdout[:120]}, ensure_ascii=False, indent=1), "utf-8")
    (DOSSIER / "gemini.json").write_text(json.dumps(GEMINI), "utf-8")
    (DOSSIER / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{faits} voix créée(s), {len(index)} article(s) avec voix, {max(0, len(a_faire) - faits)} en attente.")
    publier_branche()
    if faits:
        (RACINE / "voix-nouveau").write_text(str(faits))   # voix.yml demande alors la publication du site


if __name__ == "__main__":
    principal()
