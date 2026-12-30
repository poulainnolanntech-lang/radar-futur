"""Essai de la voix : quelques articles lus avec le vrai programme, avec le temps mis et ce que l'IA entend."""
import json, sys, time
from pathlib import Path
R = Path(__file__).resolve().parent.parent.parent; sys.path.insert(0, str(R / "robot"))
import voix
S = R / ".essai-voix"; S.mkdir(exist_ok=True); res = {}
A = json.loads(voix.ARTICLES.read_text("utf-8")); A.sort(key=lambda a: a.get("date", ""), reverse=True)
FSD = [a for a in A if "FSD" in a["titre"]][:1]
for n, a in enumerate(FSD + [a for a in A if a.get("niveau") == "exceptionnel"][:1] + A[:2]):
    t = voix.texte_a_lire(a); f = S / f"{n}.mp3"; d = time.time()
    try:
        duree = voix.generer(a, t, f); c = time.time()
        import subprocess, numpy as np
        x = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(f), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True).stdout, "<i2").astype(np.float32) / 32768
        e = " ".join(s.text.strip() for s in voix.moteur()["oreille"].transcribe(x, language="fr", beam_size=3)[0])
        res[n] = dict(titre=a["titre"], duree=duree, fait=round(c - d), douteux=voix.MOTEUR.get("douteux"), dit=[p for p, _ in voix.souffles(t)], entendu=e)
    except Exception as e: res[n] = dict(titre=a["titre"], erreur=repr(e)[:400])
(S / "resultat.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), "utf-8")
