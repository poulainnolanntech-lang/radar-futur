"""Prépare un texte pour être lu à voix haute.

La voix libre (Pocket TTS) n'a appris que des mots : « 2026 », « 22 » ou « niveau 2 » écrits en chiffres devenaient
des sons au hasard (« avril ad control »). Ici, tout ce qui n'est pas un mot est écrit comme on le dit.
"""
import re

from num2words import num2words

# Sigles que l'on dit comme un mot ; les autres s'épellent.
MOTS = {"NASA": "Nasa", "OLED": "Oled", "AMOLED": "Amoled", "QLED": "Culède", "LED": "Lède", "RAM": "Rame", "ROM": "Rome", "SIM": "Sime", "ESA": "Éza", "OTAN": "Otan", "CNIL": "Cnile", "ANSSI": "Anssi",
        "CERN": "Cerne", "NAND": "Nande", "GAFAM": "Gafam", "ARCEP": "Arcep", "ARCOM": "Arcom", "INRIA": "Inria", "SMIC": "Smic", "NATO": "Nato", "UNESCO": "Unesco", "IFA": "Ifa", "MAX": "Max", "PRO": "Pro", "ULTRA": "Ultra", "AIR": "Air",
        "PLUS": "Plus", "MINI": "Mini", "NOTHING": "Nothing", "NVIDIA": "Nvidia", "ASUS": "Asus", "LIDAR": "Lidar", "ASIC": "Azique", "BIOS": "Bioce", "DRAM": "Drame", "VRAM": "Vé rame", "DLSS": "D.L.S.S.", "SAAS": "Sasse", "CEO": "PDG",
        "ECOVACS": "Ecovacs", "SONOS": "Sonos", "BOSE": "Bose", "TESLA": "Tesla", "SPACEX": "Space X", "HONOR": "Honor", "OPPO": "Oppo", "MERCOSUR": "Mercosur", "COVID": "Covid", "PIN": "Pine", "WIFI": "Wifi", "JPEG": "Jipègue", "RAID": "Raide"}
LETTRES = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", ["a", "bé", "cé", "dé", "eu", "effe", "gé", "ache", "i", "ji", "ka", "elle", "emme", "enne", "o", "pé", "cu", "erre", "esse", "té", "u", "vé", "double vé", "ixe", "i grec", "zède"]))
UNITES = [(r"km/h", "kilomètres heure"), (r"kWh", "kilowattheures"), (r"MWh", "mégawattheures"), (r"GWh", "gigawattheures"), (r"TWh", "térawattheures"), (r"mAh", "milliampères heure"), (r"kW", "kilowatts"), (r"MW", "mégawatts"), (r"GW", "gigawatts"),
          (r"GHz", "gigahertz"), (r"MHz", "mégahertz"), (r"kHz", "kilohertz"), (r"Hz", "hertz"), (r"Gbit/s|Gb/s|Gbps", "gigabits par seconde"), (r"Mbit/s|Mb/s|Mbps", "mégabits par seconde"), (r"Go/s", "gigaoctets par seconde"), (r"Mo/s", "mégaoctets par seconde"), (r"To/s", "téraoctets par seconde"),
          (r"Po", "pétaoctets"), (r"To|TB", "téraoctets"), (r"Go|GB", "gigaoctets"), (r"Mo|MB", "mégaoctets"), (r"Ko|KB", "kilooctets"), (r"Mpx|MP", "mégapixels"), (r"px", "pixels"), (r"nm", "nanomètres"), (r"µm", "micromètres"), (r"mm", "millimètres"), (r"cm", "centimètres"),
          (r"km²", "kilomètres carrés"), (r"m²", "mètres carrés"), (r"m³", "mètres cubes"), (r"km", "kilomètres"), (r"kg", "kilos"), (r"mg", "milligrammes"), (r"ms", "millisecondes"), (r"min", "minutes"), (r"dB", "décibels"), (r"Nm", "newtons mètres"), (r"°C|° C", "degrés"), (r"°F", "degrés Fahrenheit"), (r"°", "degrés"),
          (r"ch", "chevaux"), (r"W", "watts"), (r"V", "volts"), (r"g", "grammes"), (r"m", "mètres"), (r"s", "secondes"), (r"L", "litres")]
MONNAIES = {"€": "euros", "$": "dollars", "£": "livres", "¥": "yens"}
GRANDS = r"(?:millions?|milliards?|mille|billions?)"
MOIS = r"(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)"
ORDRES = {"1er": "premier", "1re": "première", "1ère": "première", "2nd": "second", "2nde": "seconde"}


def nombre(s):
    """« 1 200,50 » → mille deux cents virgule cinquante."""
    s = re.sub(r"[\s\u202f\u00a0]", "", s).replace(",", ".")
    try:
        if "." in s:
            ent, dec = s.split(".", 1)
            zeros = len(dec) - len(dec.lstrip("0"))
            reste = dec.lstrip("0")
            suite = " ".join(["zéro"] * zeros + ([num2words(int(reste), lang="fr")] if reste else []))
            return f"{num2words(int(ent or 0), lang='fr')} virgule {suite}" if suite else num2words(int(ent or 0), lang="fr")
        if len(s) > 1 and s.startswith("0"):
            return " ".join(["zéro"] * (len(s) - len(s.lstrip("0")))) + (" " + num2words(int(s), lang="fr") if s.strip("0") else "")
        return num2words(int(s), lang="fr") if len(s) <= 15 else " ".join(num2words(int(c), lang="fr") for c in s)
    except (ValueError, OverflowError):
        return s


def epeler(m):
    return " ".join(LETTRES.get(c, c) for c in m)


def sigle(m):
    m = m.group(0)
    if m in MOTS:
        return MOTS[m]
    # cinq lettres ou plus avec des voyelles bien réparties : une marque écrite en capitales, ça se lit
    if len(m) >= 5 and re.search(r"[AEIOUY]", m) and not re.search(r"[^AEIOUY]{4}", m):
        return m.capitalize()
    return epeler(m)


N = r"\d{1,3}(?:[\u202f\u00a0 ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?"


def a_dire(t):
    t = re.sub(r"https?://\S+|www\.\S+", "", t)
    t = t.replace("\u202f", "\u00a0").replace("’", "'").replace("‑", "-").replace("…", "...")
    for k, v in ORDRES.items():
        t = re.sub(rf"\b{k}\b", v, t)
    t = re.sub(r"\b(\d+)(?:e|è|ème|eme)\b", lambda m: num2words(int(m[1]), lang="fr", to="ordinal"), t)
    t = re.sub(r"\b(\d{1,2})(?:er)?\s*/\s*(\d{1,2})\s*/\s*(\d{4})\b", lambda m: f"{nombre(m[1])} {['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'][min(12, max(1, int(m[2]))) - 1]} {nombre(m[3])}", t)
    t = re.sub(r"\b(\d{1,2})\s*(?:h|H|:)\s*(\d{2})\b(?!\s*:)", lambda m: f"{nombre(m[1])} heures" + (f" {nombre(m[2])}" if m[2] != "00" else ""), t)
    t = re.sub(r"\b(\d{1,2})\s*h\b", lambda m: f"{nombre(m[1])} heure" + ("s" if int(m[1]) > 1 else ""), t)
    # sommes : « 1,5 million d'euros » reste tel quel, « 499 € », « $30 », « 1,2 Md€ »
    t = re.sub(rf"([$€£])\s?({N})(?:\s?({GRANDS}))?", lambda m: f"{m[2]} {m[3] + ' de' if m[3] else ''} {MONNAIES[m[1]]}", t)
    t = re.sub(rf"({N})\s?(?:Md|Mds)\s?([$€£])?", lambda m: f"{m[1]} milliards" + (f" de {MONNAIES[m[2]]}" if m[2] else ""), t)
    t = re.sub(rf"({N})\s?M([$€£])", lambda m: f"{m[1]} millions de {MONNAIES[m[2]]}", t)
    t = re.sub(rf"({GRANDS})\s?(?:de\s|d')?\s?([$€£])", lambda m: f"{m[1]} " + ("" if m[1] == "mille" else "d'" if m[2] == "€" else "de ") + MONNAIES[m[2]], t)
    t = re.sub(r"\s?([$€£¥])", lambda m: " " + MONNAIES[m[1]], t)
    t = re.sub(r"\s?%", " pour cent", t)
    t = re.sub(rf"(?<![\w])[-−](?=\d)", "moins ", t)
    t = re.sub(rf"(?<=\d)\s?[x×]\s?(?=\d)", " par ", t)
    for u, dit in UNITES:
        t = re.sub(rf"(?<=\d)[\s\u00a0]?(?:{u})(?![\w/²³])", " " + dit, t)
    t = re.sub(rf"\b({N})\s?[-–]\s?({N})\b(?=[\s.,;)]|$)", r"\1 à \2", t) if re.search(r"\d\s?[-–]\s?\d", t) else t
    t = re.sub(r"(?<=\d)\s?[\"″]", " pouces", t)
    t = t.replace("&", " et ").replace("+", " plus ").replace("@", " arobase ").replace("#", " ").replace("~", "environ ").replace("≈", "environ ").replace("=", " égale ").replace(" / ", ", ").replace("/", " ")
    t = re.sub(r"\bn[°º]\s?", "numéro ", t, flags=re.I)
    # « WH-1000XM6 », « S27 », « H100 », « 5G », « 4K » : les lettres d'un côté, les nombres de l'autre
    def reference(m):
        return " ".join((MOTS.get(x) or (epeler(x) if x.isupper() and len(x) <= 4 else x)) if x.isalpha() else x for x in re.findall(r"[A-Za-zÀ-ÿ]+|\d+(?:[.,]\d+)?", m[0]))
    t = re.sub(r"(?<![\w'])(?=[\w-]*\d)(?=[\w-]*[A-Z])[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?!\w)", reference, t)
    t = re.sub(r"\b([A-Z]{1,4})-?(\d+)([A-Z]{0,3})\b", lambda m: f"{epeler(m[1]) if m[1] not in MOTS else MOTS[m[1]]} {m[2]}" + (f" {epeler(m[3])}" if m[3] else ""), t)
    t = re.sub(r"\b(\d+)([A-Z]{1,3})\b", lambda m: f"{m[1]} {epeler(m[2])}", t)
    t = re.sub(r"([a-zà-ÿ])(\d)", r"\1 \2", t)
    t = re.sub(r"\bIA\b", "i.a.", t)
    t = re.sub(r"\b([A-Z]{2,})s?\b", sigle, t)
    t = t.replace("i.a.", "i a")
    t = re.sub(rf"\b(\d{{1,2}})\.(\d+)\.(\d+)\b", lambda m: " point ".join(nombre(x) for x in m.groups()), t)
    t = re.sub(r"\b(\d{1,3})\.(\d{3})\b(?![.,]\d)", r"\1\2", t)
    t = re.sub(rf"(?<![\d])(?:{N})", lambda m: nombre(m[0]), t)
    t = re.sub(r"\d+", lambda m: " " + nombre(m[0]) + " ", t)
    t = re.sub(r"[«»“”\"()\[\]{}*_|<>^]", " ", t)
    t = re.sub(r"\s+([,.;:!?])", r"\1", t)
    t = re.sub(r"\s*[–—]\s*", ", ", t)
    t = re.sub(r"\s+", " ", t).strip()
    # élisions : « de 1,5 » devient « d'un virgule cinq », « milliards de euros » devient « milliards d'euros »
    t = re.sub(r"\bde (?=un virgule|euros\b)", "d'", t)
    return re.sub(r",\s*([.,;:!?])", r"\1", t)


def phrases(t, maxi=230):
    """Découpe comme on respire : une phrase à la fois. Une phrase trop longue se coupe à une virgule, jamais au milieu d'un groupe de mots."""
    sortie = []
    for p in re.findall(r"[^.!?]+(?:[.!?]+|$)", re.sub(r"(?<=\d)\.(?=\d)", "·", t)):
        p = p.replace("·", ".").strip()
        if not re.search(r"\w", p):
            continue
        while len(p) > maxi:
            coupe = [m.end() for m in re.finditer(r"[,;:]\s", p) if 70 <= m.end() <= maxi]
            if not coupe:
                break
            sortie.append((p[:coupe[-1]].strip().rstrip(",;:") + ",", "virgule"))
            p = p[coupe[-1]:].strip()
        sortie.append((p if p[-1] in ".!?" else p + ".", "point"))
    return sortie
