"""Essai de la voix : le même texte lu de plusieurs façons, puis réécouté par une IA qui écrit ce qu'elle entend."""
import json, os, re, sys, time, wave
from pathlib import Path
import numpy as np
R = Path(__file__).resolve().parent.parent.parent; sys.path.insert(0, str(R / "robot" / "lib"))
from dire import a_dire, phrases
from pocket_tts import TTSModel
import torch
S = R / ".essai-voix"; S.mkdir(exist_ok=True)
BRUT = "Tesla FSD : la France attend toujours. En Europe, l'homologation obtenue aux Pays-Bas en avril 2026 a permis d'activer la technologie dans 15 pays, grâce au principe de reconnaissance mutuelle. Bien que 22 États membres aient voté en faveur de l'extension, le déploiement en France dépend d'une décision de la Commission européenne, attendue pour janvier 2027. Le Galaxy S27 Ultra, lui, coûte 1 299 € et embarque 16 Go de mémoire. L'IA progresse vite, mais qui la contrôle vraiment ? Ce blocage illustre la complexité des règles face aux technologies de conduite de niveau 2."
def blanc(s, sr): return np.zeros(int(s * sr), np.float32)
def bords(x, sr):
    """enlève le silence des bords, en gardant l'attaque et la fin des mots"""
    e = np.abs(x); n = int(.01 * sr); m = np.convolve(e, np.ones(n) / n, "same"); i = np.where(m > .006)[0]
    return x if not len(i) else x[max(0, i[0] - int(.04 * sr)):min(len(x), i[-1] + int(.12 * sr))]
def par_phrases(m, etat, texte, groupes=False):
    sr = m.sample_rate; l = []; morceaux = phrases(texte)
    if groupes:   # deux phrases d'un même souffle : l'intonation s'enchaîne au lieu de repartir à zéro
        g = []
        for p, fin in morceaux:
            if g and len(g[-1][0]) + len(p) < 230 and g[-1][1] == "point": g[-1] = (g[-1][0] + " " + p, fin)
            else: g.append((p, fin))
        morceaux = g
    for p, fin in morceaux:
        x = bords(m.generate_audio(etat, p, frames_after_eos=5).numpy().astype(np.float32).ravel(), sr)
        l += [x, blanc(.38 if fin == "point" else .14, sr)]
    return np.concatenate(l)
def ecrire(nom, x, sr):
    with wave.open(str(S / f"{nom}.wav"), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
res = {}
for nom, langue, temp, pas, texte, mode in [("b-chiffres", "french_24l", None, 1, a_dire(BRUT), "tout"), ("c-05", "french_24l", .5, 1, a_dire(BRUT), "phrases"), ("d-065", "french_24l", .65, 1, a_dire(BRUT), "phrases"), ("e-065-groupes", "french_24l", .65, 1, a_dire(BRUT), "groupes"), ("f-petit-065", "french", .65, 1, a_dire(BRUT), "phrases")]:
    try:
        torch.manual_seed(7); d = time.time(); m = TTSModel.load_model(language=langue, temp=temp, sampler_decode_steps=pas); etat = m.get_state_for_audio_prompt("estelle"); c = time.time()
        x = m.generate_audio(etat, texte).numpy().ravel() if mode == "tout" else par_phrases(m, etat, texte, mode == "groupes")
        ecrire(nom, x, m.sample_rate); res[nom] = dict(charge=round(c - d, 1), fait=round(time.time() - c, 1), duree=round(len(x) / m.sample_rate, 1))
    except Exception as e: res[nom] = dict(erreur=str(e)[:400])
from faster_whisper import WhisperModel
def a16(f):
    """le son en 16 kHz, lu directement (la bibliothèque de décodage de faster-whisper casse selon les versions)"""
    with wave.open(str(f)) as x: sr = x.getframerate(); d = np.frombuffer(x.readframes(x.getnframes()), "<i2").astype(np.float32) / 32768
    n = int(len(d) * 16000 / sr); return np.interp(np.arange(n) * sr / 16000, np.arange(len(d)), np.convolve(d, np.ones(2) / 2, "same")).astype(np.float32)
w = WhisperModel("small", device="cpu", compute_type="int8")
for f in sorted(S.glob("*.wav")):
    d = time.time(); t = " ".join(s.text.strip() for s in w.transcribe(a16(f), language="fr", beam_size=3)[0]); res[f.stem].update(entendu=t, ecoute=round(time.time() - d, 1))
(S / "resultat.json").write_text(json.dumps(dict(dit=a_dire(BRUT), res=res), ensure_ascii=False, indent=1), "utf-8"); print(json.dumps(res, ensure_ascii=False, indent=1))
