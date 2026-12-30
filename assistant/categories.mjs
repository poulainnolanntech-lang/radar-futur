// Categories du comparateur et du Labo : chaque produit appartient a UNE categorie,
// et on ne compare que des produits d'une meme categorie (comme sur Fnac, Boulanger ou Apple).
// Partage par le robot (robot/lib/catalogue.mjs), l'assistant (worker.js) et le site (data/categories.json).
//
// specs : caracteristiques techniques affichees dans le tableau comparatif.
//   sens  : 'haut' = plus c'est grand, mieux c'est ; 'bas' = plus c'est petit, mieux c'est ; absent = pas de meilleur.
//   type  : 'nombre' (valeur numerique dans l'unite indiquee), 'texte', 'oui' (oui / non).
// criteres : notes sur 10 donnees par l'IA a partir des donnees trouvees, avec leur poids dans la note globale.

const S = (cle, nom, groupe, type = 'texte', unite = '', sens = '') => ({ cle, nom, groupe, type, ...(unite && { unite }), ...(sens && { sens }) });
const C = (cle, nom, poids = 1) => ({ cle, nom, poids });
const prix = S('prix', 'Prix de lancement', 'Prix', 'nombre', '€', 'bas');
const sortie = S('sortie', 'Sortie', 'Prix');

export const CATEGORIES = [
  {
    id: 'smartphone', nom: 'Smartphones', singulier: 'smartphone', famille: 'Mobile',
    mots: ['smartphone', 'téléphone', 'telephone', 'iphone', 'galaxy s', 'galaxy a', 'galaxy z', 'pixel', 'xiaomi', 'redmi', 'poco', 'oneplus', 'honor', 'oppo', 'vivo', 'realme', 'nothing phone', 'motorola', 'fairphone'],
    specs: [S('ecran', 'Taille d\'écran', 'Écran', 'nombre', 'pouces'), S('dalle', 'Dalle', 'Écran'), S('definition', 'Définition', 'Écran'), S('frequence', 'Rafraîchissement', 'Écran', 'nombre', 'Hz', 'haut'), S('luminosite', 'Luminosité max', 'Écran', 'nombre', 'nits', 'haut'),
      S('puce', 'Processeur', 'Performances'), S('ram', 'Mémoire vive', 'Performances', 'nombre', 'Go', 'haut'), S('stockage', 'Stockage', 'Performances', 'nombre', 'Go', 'haut'),
      S('capteur', 'Capteur principal', 'Photo', 'nombre', 'Mpx', 'haut'), S('ultra_grand_angle', 'Ultra grand-angle', 'Photo', 'nombre', 'Mpx', 'haut'), S('zoom', 'Téléobjectif', 'Photo'), S('selfie', 'Caméra selfie', 'Photo', 'nombre', 'Mpx', 'haut'),
      S('batterie', 'Batterie', 'Autonomie', 'nombre', 'mAh', 'haut'), S('charge', 'Charge filaire', 'Autonomie', 'nombre', 'W', 'haut'), S('charge_sans_fil', 'Charge sans fil', 'Autonomie', 'nombre', 'W', 'haut'),
      S('poids', 'Poids', 'Design', 'nombre', 'g', 'bas'), S('epaisseur', 'Épaisseur', 'Design', 'nombre', 'mm', 'bas'), S('etancheite', 'Étanchéité', 'Design'),
      S('systeme', 'Système', 'Logiciel'), S('mises_a_jour', 'Mises à jour promises', 'Logiciel', 'nombre', 'ans', 'haut'), prix, sortie],
    criteres: [C('ecran', 'Écran'), C('performances', 'Performances'), C('photo', 'Photo', 1.3), C('autonomie', 'Autonomie', 1.2), C('design', 'Design et solidité', 0.7), C('logiciel', 'Logiciel et suivi', 0.8), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'tablette', nom: 'Tablettes', singulier: 'tablette', famille: 'Mobile',
    mots: ['tablette', 'ipad', 'galaxy tab', 'xiaomi pad', 'redmi pad', 'surface pro', 'lenovo tab', 'oneplus pad', 'honor pad'],
    specs: [S('ecran', 'Taille d\'écran', 'Écran', 'nombre', 'pouces'), S('dalle', 'Dalle', 'Écran'), S('definition', 'Définition', 'Écran'), S('frequence', 'Rafraîchissement', 'Écran', 'nombre', 'Hz', 'haut'),
      S('puce', 'Processeur', 'Performances'), S('ram', 'Mémoire vive', 'Performances', 'nombre', 'Go', 'haut'), S('stockage', 'Stockage', 'Performances', 'nombre', 'Go', 'haut'),
      S('batterie', 'Batterie', 'Autonomie', 'nombre', 'mAh', 'haut'), S('charge', 'Charge', 'Autonomie', 'nombre', 'W', 'haut'), S('stylet', 'Stylet', 'Usages'), S('clavier', 'Clavier', 'Usages'), S('cellulaire', '4G / 5G', 'Usages'),
      S('poids', 'Poids', 'Design', 'nombre', 'g', 'bas'), S('systeme', 'Système', 'Logiciel'), prix, sortie],
    criteres: [C('ecran', 'Écran', 1.2), C('performances', 'Performances'), C('autonomie', 'Autonomie'), C('usages', 'Polyvalence (stylet, clavier)'), C('logiciel', 'Logiciel'), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'pc-portable', nom: 'PC portables', singulier: 'PC portable', famille: 'Informatique',
    mots: ['pc portable', 'ordinateur portable', 'laptop', 'macbook', 'zenbook', 'vivobook', 'thinkpad', 'xps', 'spectre', 'envy', 'yoga', 'swift', 'aspire', 'rog', 'legion', 'omen', 'galaxy book', 'surface laptop', 'chromebook'],
    specs: [S('ecran', 'Taille d\'écran', 'Écran', 'nombre', 'pouces'), S('dalle', 'Dalle', 'Écran'), S('definition', 'Définition', 'Écran'), S('frequence', 'Rafraîchissement', 'Écran', 'nombre', 'Hz', 'haut'),
      S('processeur', 'Processeur', 'Performances'), S('graphique', 'Carte graphique', 'Performances'), S('ram', 'Mémoire vive', 'Performances', 'nombre', 'Go', 'haut'), S('stockage', 'Stockage', 'Performances', 'nombre', 'Go', 'haut'),
      S('autonomie', 'Autonomie annoncée', 'Autonomie', 'nombre', 'h', 'haut'), S('batterie', 'Batterie', 'Autonomie', 'nombre', 'Wh', 'haut'),
      S('poids', 'Poids', 'Design', 'nombre', 'kg', 'bas'), S('epaisseur', 'Épaisseur', 'Design', 'nombre', 'mm', 'bas'), S('ports', 'Connectique', 'Connectique'), S('wifi', 'Wi-Fi', 'Connectique'), S('systeme', 'Système', 'Logiciel'), prix, sortie],
    criteres: [C('performances', 'Performances', 1.2), C('ecran', 'Écran'), C('autonomie', 'Autonomie', 1.1), C('portabilite', 'Portabilité'), C('connectique', 'Connectique', 0.6), C('finition', 'Clavier et finition', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'mini-pc', nom: 'Mini PC et PC fixes', singulier: 'mini PC', famille: 'Informatique',
    mots: ['mini pc', 'mini-pc', 'mac mini', 'mac studio', 'nuc', 'pc fixe', 'tour gaming', 'imac'],
    specs: [S('processeur', 'Processeur', 'Performances'), S('graphique', 'Carte graphique', 'Performances'), S('ram', 'Mémoire vive', 'Performances', 'nombre', 'Go', 'haut'), S('stockage', 'Stockage', 'Performances', 'nombre', 'Go', 'haut'),
      S('ports', 'Connectique', 'Connectique'), S('wifi', 'Wi-Fi', 'Connectique'), S('consommation', 'Consommation', 'Usage', 'nombre', 'W', 'bas'), S('bruit', 'Bruit', 'Usage'), S('volume', 'Dimensions', 'Usage'), S('systeme', 'Système', 'Logiciel'), prix, sortie],
    criteres: [C('performances', 'Performances', 1.4), C('connectique', 'Connectique'), C('silence', 'Silence et chauffe'), C('evolutivite', 'Évolutivité', 0.6), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'ecran-pc', nom: 'Écrans PC', singulier: 'écran PC', famille: 'Informatique',
    mots: ['écran pc', 'ecran pc', 'moniteur', 'monitor', 'odyssey', 'ultragear', 'écran gaming', 'ecran gaming', 'studio display', 'pro display'],
    specs: [S('taille', 'Diagonale', 'Image', 'nombre', 'pouces'), S('dalle', 'Dalle', 'Image'), S('definition', 'Définition', 'Image'), S('frequence', 'Rafraîchissement', 'Image', 'nombre', 'Hz', 'haut'), S('reponse', 'Temps de réponse', 'Image', 'nombre', 'ms', 'bas'),
      S('luminosite', 'Luminosité', 'Image', 'nombre', 'nits', 'haut'), S('hdr', 'HDR', 'Image'), S('incurve', 'Incurvé', 'Ergonomie'), S('pied', 'Réglages du pied', 'Ergonomie'), S('ports', 'Connectique', 'Connectique'), S('usb_c', 'Charge USB-C', 'Connectique', 'nombre', 'W', 'haut'), prix, sortie],
    criteres: [C('image', 'Qualité d\'image', 1.4), C('jeu', 'Réactivité en jeu'), C('ergonomie', 'Ergonomie', 0.6), C('connectique', 'Connectique', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'tv', nom: 'Téléviseurs', singulier: 'téléviseur', famille: 'Image et son',
    mots: ['tv', 'téléviseur', 'televiseur', 'télévision', 'oled', 'qled', 'mini-led', 'bravia', 'neo qled', 'ambilight'],
    specs: [S('taille', 'Diagonale', 'Image', 'nombre', 'pouces'), S('dalle', 'Technologie', 'Image'), S('definition', 'Définition', 'Image'), S('frequence', 'Rafraîchissement', 'Image', 'nombre', 'Hz', 'haut'), S('luminosite', 'Luminosité', 'Image', 'nombre', 'nits', 'haut'), S('hdr', 'Formats HDR', 'Image'),
      S('hdmi21', 'Ports HDMI 2.1', 'Jeu', 'nombre', '', 'haut'), S('vrr', 'VRR / ALLM', 'Jeu'), S('son', 'Puissance audio', 'Son', 'nombre', 'W', 'haut'), S('systeme', 'Système', 'Interface'), prix, sortie],
    criteres: [C('image', 'Qualité d\'image', 1.5), C('jeu', 'Jeu vidéo'), C('son', 'Son', 0.7), C('interface', 'Interface', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'ecouteurs', nom: 'Écouteurs sans fil', singulier: 'paire d\'écouteurs', famille: 'Image et son',
    mots: ['écouteurs', 'ecouteurs', 'airpods', 'galaxy buds', 'pixel buds', 'earbuds', 'true wireless', 'wf-1000', 'freebuds', 'jabra elite', 'nothing ear'],
    specs: [S('reduction_bruit', 'Réduction de bruit active', 'Son', 'oui'), S('codecs', 'Codecs', 'Son'), S('audio_spatial', 'Audio spatial', 'Son', 'oui'), S('autonomie', 'Autonomie (écouteurs)', 'Autonomie', 'nombre', 'h', 'haut'), S('autonomie_totale', 'Autonomie avec boîtier', 'Autonomie', 'nombre', 'h', 'haut'),
      S('charge_sans_fil', 'Boîtier sans fil', 'Autonomie', 'oui'), S('etancheite', 'Étanchéité', 'Confort'), S('poids', 'Poids d\'un écouteur', 'Confort', 'nombre', 'g', 'bas'), S('multipoint', 'Multipoint', 'Connexion', 'oui'), S('bluetooth', 'Bluetooth', 'Connexion'), prix, sortie],
    criteres: [C('son', 'Qualité sonore', 1.4), C('anc', 'Réduction de bruit', 1.1), C('confort', 'Confort'), C('autonomie', 'Autonomie'), C('appels', 'Appels', 0.6), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'casque', nom: 'Casques audio', singulier: 'casque', famille: 'Image et son',
    mots: ['casque', 'headphones', 'airpods max', 'wh-1000', 'quietcomfort', 'momentum', 'casque gaming'],
    specs: [S('type', 'Type', 'Son'), S('reduction_bruit', 'Réduction de bruit active', 'Son', 'oui'), S('codecs', 'Codecs', 'Son'), S('autonomie', 'Autonomie', 'Autonomie', 'nombre', 'h', 'haut'), S('charge', 'Charge rapide', 'Autonomie'),
      S('poids', 'Poids', 'Confort', 'nombre', 'g', 'bas'), S('pliable', 'Pliable', 'Confort', 'oui'), S('multipoint', 'Multipoint', 'Connexion', 'oui'), S('filaire', 'Prise jack / USB-C audio', 'Connexion'), prix, sortie],
    criteres: [C('son', 'Qualité sonore', 1.4), C('anc', 'Réduction de bruit', 1.1), C('confort', 'Confort', 1.1), C('autonomie', 'Autonomie'), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'enceinte', nom: 'Enceintes connectées', singulier: 'enceinte', famille: 'Image et son',
    mots: ['enceinte', 'speaker', 'homepod', 'sonos', 'jbl', 'echo', 'nest audio', 'soundbar', 'barre de son', 'marshall'],
    specs: [S('type', 'Type', 'Son'), S('puissance', 'Puissance', 'Son', 'nombre', 'W', 'haut'), S('autonomie', 'Autonomie', 'Autonomie', 'nombre', 'h', 'haut'), S('etancheite', 'Étanchéité', 'Usage'), S('assistant', 'Assistant vocal', 'Usage'), S('connexion', 'Connexion (Bluetooth, Wi-Fi, AirPlay)', 'Usage'), S('poids', 'Poids', 'Usage', 'nombre', 'kg', 'bas'), prix, sortie],
    criteres: [C('son', 'Qualité sonore', 1.5), C('puissance', 'Puissance'), C('usage', 'Polyvalence'), C('autonomie', 'Autonomie', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'montre', nom: 'Montres connectées', singulier: 'montre connectée', famille: 'Mobile',
    mots: ['montre connectée', 'montre', 'apple watch', 'galaxy watch', 'pixel watch', 'garmin', 'amazfit', 'fitbit', 'huawei watch', 'bracelet connecté'],
    specs: [S('ecran', 'Écran', 'Écran'), S('taille', 'Taille du boîtier', 'Écran', 'nombre', 'mm'), S('autonomie', 'Autonomie', 'Autonomie', 'nombre', 'jours', 'haut'), S('gps', 'GPS', 'Sport'), S('capteurs', 'Capteurs santé', 'Santé'), S('ecg', 'ECG', 'Santé', 'oui'),
      S('etancheite', 'Étanchéité', 'Sport'), S('paiement', 'Paiement sans contact', 'Usage', 'oui'), S('cellulaire', 'Version 4G', 'Usage', 'oui'), S('compatibilite', 'Compatibilité', 'Usage'), S('poids', 'Poids', 'Confort', 'nombre', 'g', 'bas'), prix, sortie],
    criteres: [C('sante', 'Santé et sport', 1.3), C('autonomie', 'Autonomie', 1.2), C('ecran', 'Écran'), C('applis', 'Applications et usages'), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'console', nom: 'Consoles de jeu', singulier: 'console', famille: 'Jeu vidéo',
    mots: ['console', 'playstation', 'ps5', 'xbox', 'nintendo switch', 'switch 2', 'steam deck', 'rog ally', 'legion go', 'console portable'],
    specs: [S('type', 'Type', 'Usage'), S('processeur', 'Processeur', 'Performances'), S('graphique', 'Puce graphique', 'Performances'), S('ram', 'Mémoire', 'Performances', 'nombre', 'Go', 'haut'), S('stockage', 'Stockage', 'Performances', 'nombre', 'Go', 'haut'),
      S('definition', 'Définition max', 'Image'), S('ecran', 'Écran intégré', 'Image'), S('frequence', 'Fréquence max', 'Image', 'nombre', 'Hz', 'haut'), S('autonomie', 'Autonomie', 'Usage', 'nombre', 'h', 'haut'), S('lecteur', 'Lecteur de disques', 'Usage', 'oui'), S('poids', 'Poids', 'Usage', 'nombre', 'g', 'bas'), prix, sortie],
    criteres: [C('performances', 'Performances', 1.2), C('catalogue', 'Catalogue de jeux', 1.3), C('confort', 'Confort de jeu'), C('services', 'Services en ligne', 0.6), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'appareil-photo', nom: 'Appareils photo', singulier: 'appareil photo', famille: 'Image et son',
    mots: ['appareil photo', 'appareil hybride', 'boitier hybride', 'hybride plein format', 'hybride aps-c', 'reflex', 'alpha', 'eos r', 'lumix', 'x-t', 'z6', 'z8', 'gopro', 'caméra d\'action', 'camera d\'action', 'insta360', 'osmo'],
    specs: [S('type', 'Type', 'Image'), S('capteur', 'Capteur', 'Image'), S('definition', 'Définition', 'Image', 'nombre', 'Mpx', 'haut'), S('stabilisation', 'Stabilisation', 'Image'), S('video', 'Vidéo max', 'Vidéo'), S('rafale', 'Rafale', 'Rapidité', 'nombre', 'i/s', 'haut'),
      S('autofocus', 'Autofocus', 'Rapidité'), S('viseur', 'Viseur', 'Ergonomie'), S('autonomie', 'Autonomie', 'Ergonomie', 'nombre', 'photos', 'haut'), S('poids', 'Poids', 'Ergonomie', 'nombre', 'g', 'bas'), S('tropicalise', 'Tropicalisation', 'Ergonomie', 'oui'), prix, sortie],
    criteres: [C('image', 'Qualité d\'image', 1.4), C('video', 'Vidéo'), C('rapidite', 'Rapidité et autofocus'), C('ergonomie', 'Ergonomie'), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'voiture-electrique', nom: 'Voitures électriques', singulier: 'voiture électrique', famille: 'Mobilité',
    mots: ['voiture électrique', 'voiture electrique', 'tesla model', 'renault 5', 'r5', 'mégane e-tech', 'megane e-tech', 'id.3', 'id.4', 'id.7', 'ioniq', 'ev3', 'ev6', 'ev9', 'byd', 'mg4', 'e-208', 'e-2008', 'ë-c3', 'zoe', 'polestar', 'xpeng', 'twingo électrique', 'suv électrique', 'berline électrique'],
    specs: [S('autonomie', 'Autonomie WLTP', 'Autonomie', 'nombre', 'km', 'haut'), S('batterie', 'Batterie utile', 'Autonomie', 'nombre', 'kWh', 'haut'), S('consommation', 'Consommation', 'Autonomie', 'nombre', 'kWh/100 km', 'bas'),
      S('recharge_dc', 'Recharge rapide max', 'Recharge', 'nombre', 'kW', 'haut'), S('recharge_10_80', 'Recharge 10 à 80 %', 'Recharge', 'nombre', 'min', 'bas'), S('recharge_ac', 'Chargeur embarqué', 'Recharge', 'nombre', 'kW', 'haut'),
      S('puissance', 'Puissance', 'Performances', 'nombre', 'ch', 'haut'), S('acceleration', '0 à 100 km/h', 'Performances', 'nombre', 's', 'bas'), S('transmission', 'Transmission', 'Performances'),
      S('longueur', 'Longueur', 'Habitabilité', 'nombre', 'm'), S('coffre', 'Coffre', 'Habitabilité', 'nombre', 'L', 'haut'), S('places', 'Places', 'Habitabilité', 'nombre', '', 'haut'), S('v2l', 'Recharge bidirectionnelle (V2L)', 'Équipement', 'oui'), prix, sortie],
    criteres: [C('autonomie', 'Autonomie', 1.4), C('recharge', 'Recharge', 1.2), C('habitabilite', 'Habitabilité'), C('conduite', 'Conduite et performances', 0.8), C('techno', 'Technologies à bord', 0.7), C('rapport', 'Rapport qualité-prix', 1.3)]
  },
  {
    id: 'velo-electrique', nom: 'Vélos électriques', singulier: 'vélo électrique', famille: 'Mobilité',
    mots: ['vélo électrique', 'velo electrique', 'vae', 'vanmoof', 'cowboy', 'decathlon btwin', 'e-bike', 'vélo cargo', 'velo cargo'],
    specs: [S('type', 'Type', 'Usage'), S('moteur', 'Moteur', 'Assistance'), S('couple', 'Couple', 'Assistance', 'nombre', 'Nm', 'haut'), S('batterie', 'Batterie', 'Autonomie', 'nombre', 'Wh', 'haut'), S('autonomie', 'Autonomie annoncée', 'Autonomie', 'nombre', 'km', 'haut'),
      S('transmission', 'Transmission', 'Usage'), S('freins', 'Freins', 'Usage'), S('poids', 'Poids', 'Usage', 'nombre', 'kg', 'bas'), S('antivol', 'Antivol / suivi GPS', 'Usage'), prix, sortie],
    criteres: [C('assistance', 'Assistance', 1.2), C('autonomie', 'Autonomie', 1.1), C('confort', 'Confort'), C('equipement', 'Équipement', 0.8), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'trottinette', nom: 'Trottinettes électriques', singulier: 'trottinette', famille: 'Mobilité',
    mots: ['trottinette', 'scooter électrique', 'ninebot', 'xiaomi electric scooter', 'segway'],
    specs: [S('puissance', 'Puissance moteur', 'Performances', 'nombre', 'W', 'haut'), S('vitesse', 'Vitesse max', 'Performances', 'nombre', 'km/h'), S('batterie', 'Batterie', 'Autonomie', 'nombre', 'Wh', 'haut'), S('autonomie', 'Autonomie annoncée', 'Autonomie', 'nombre', 'km', 'haut'),
      S('roues', 'Roues', 'Confort'), S('suspension', 'Suspensions', 'Confort'), S('freins', 'Freins', 'Sécurité'), S('etancheite', 'Étanchéité', 'Sécurité'), S('poids', 'Poids', 'Usage', 'nombre', 'kg', 'bas'), S('charge_max', 'Charge max', 'Usage', 'nombre', 'kg', 'haut'), prix, sortie],
    criteres: [C('autonomie', 'Autonomie', 1.2), C('confort', 'Confort'), C('securite', 'Sécurité', 1.1), C('portabilite', 'Portabilité', 0.8), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'aspirateur-robot', nom: 'Aspirateurs robots', singulier: 'aspirateur robot', famille: 'Maison connectée',
    mots: ['aspirateur robot', 'robot aspirateur', 'roborock', 'roomba', 'deebot', 'dreame l', 'dreame x', 'robot laveur'],
    specs: [S('aspiration', 'Puissance d\'aspiration', 'Nettoyage', 'nombre', 'Pa', 'haut'), S('lavage', 'Lavage des sols', 'Nettoyage'), S('station', 'Station (vidage, lavage)', 'Autonomie'), S('autonomie', 'Autonomie', 'Autonomie', 'nombre', 'min', 'haut'),
      S('navigation', 'Navigation', 'Intelligence'), S('obstacles', 'Évitement d\'obstacles', 'Intelligence'), S('hauteur', 'Hauteur', 'Usage', 'nombre', 'cm', 'bas'), S('bruit', 'Bruit', 'Usage', 'nombre', 'dB', 'bas'), S('matter', 'Matter / assistants', 'Usage'), prix, sortie],
    criteres: [C('nettoyage', 'Nettoyage', 1.4), C('navigation', 'Navigation', 1.1), C('autonomie', 'Autonomie et station'), C('appli', 'Application', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'aspirateur-balai', nom: 'Aspirateurs balais', singulier: 'aspirateur balai', famille: 'Maison connectée',
    mots: ['aspirateur balai', 'aspirateur-balai', 'dyson v', 'dyson gen', 'dreame z', 'rowenta x-force', 'tineco', 'shark', 'aspirateur sans fil'],
    specs: [S('aspiration', 'Puissance d\'aspiration', 'Nettoyage', 'nombre', 'AW', 'haut'), S('autonomie', 'Autonomie max', 'Autonomie', 'nombre', 'min', 'haut'), S('batterie_amovible', 'Batterie amovible', 'Autonomie', 'oui'), S('reservoir', 'Réservoir', 'Usage', 'nombre', 'L', 'haut'),
      S('accessoires', 'Accessoires', 'Usage'), S('detecteur', 'Détection de poussière', 'Intelligence'), S('poids', 'Poids', 'Usage', 'nombre', 'kg', 'bas'), S('bruit', 'Bruit', 'Usage', 'nombre', 'dB', 'bas'), prix, sortie],
    criteres: [C('nettoyage', 'Nettoyage', 1.4), C('autonomie', 'Autonomie'), C('maniabilite', 'Maniabilité'), C('entretien', 'Entretien', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'robot-tondeuse', nom: 'Robots tondeuses', singulier: 'robot tondeuse', famille: 'Maison connectée',
    mots: ['robot tondeuse', 'tondeuse robot', 'automower', 'worx landroid', 'segway navimow', 'mammotion', 'luba'],
    specs: [S('surface', 'Surface max', 'Tonte', 'nombre', 'm²', 'haut'), S('navigation', 'Navigation (fil, RTK, vision)', 'Intelligence'), S('sans_fil', 'Sans câble périphérique', 'Intelligence', 'oui'), S('pente', 'Pente max', 'Tonte', 'nombre', '%', 'haut'),
      S('coupe', 'Largeur de coupe', 'Tonte', 'nombre', 'cm', 'haut'), S('bruit', 'Bruit', 'Usage', 'nombre', 'dB', 'bas'), S('antivol', 'Antivol / 4G', 'Usage'), prix, sortie],
    criteres: [C('tonte', 'Qualité de tonte', 1.3), C('navigation', 'Navigation', 1.2), C('installation', 'Installation', 0.8), C('appli', 'Application', 0.7), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'carte-graphique', nom: 'Cartes graphiques', singulier: 'carte graphique', famille: 'Composants',
    mots: ['carte graphique', 'geforce', 'rtx', 'radeon', 'rx 9', 'rx 7', 'arc b', 'gpu'],
    specs: [S('puce', 'Puce', 'Performances'), S('vram', 'Mémoire vidéo', 'Performances', 'nombre', 'Go', 'haut'), S('type_memoire', 'Type de mémoire', 'Performances'), S('bus', 'Bus mémoire', 'Performances', 'nombre', 'bits', 'haut'),
      S('consommation', 'Consommation (TGP)', 'Consommation', 'nombre', 'W', 'bas'), S('upscaling', 'Upscaling (DLSS, FSR, XeSS)', 'Technologies'), S('rt', 'Ray tracing', 'Technologies'), S('connectique', 'Sorties vidéo', 'Connectique'), prix, sortie],
    criteres: [C('performances', 'Performances en jeu', 1.5), C('technologies', 'Technologies'), C('consommation', 'Consommation et chauffe', 0.8), C('rapport', 'Rapport qualité-prix', 1.4)]
  },
  {
    id: 'processeur', nom: 'Processeurs', singulier: 'processeur', famille: 'Composants',
    mots: ['processeur', 'ryzen', 'core ultra', 'core i', 'intel core', 'cpu'],
    specs: [S('coeurs', 'Cœurs', 'Performances', 'nombre', '', 'haut'), S('threads', 'Threads', 'Performances', 'nombre', '', 'haut'), S('frequence', 'Fréquence max', 'Performances', 'nombre', 'GHz', 'haut'), S('cache', 'Cache', 'Performances', 'nombre', 'Mo', 'haut'),
      S('tdp', 'TDP', 'Consommation', 'nombre', 'W', 'bas'), S('socket', 'Socket', 'Compatibilité'), S('graphique', 'Graphique intégré', 'Compatibilité'), S('npu', 'NPU (IA)', 'Technologies', 'nombre', 'TOPS', 'haut'), prix, sortie],
    criteres: [C('jeu', 'Performances en jeu', 1.2), C('creation', 'Performances en création', 1.1), C('consommation', 'Consommation', 0.8), C('rapport', 'Rapport qualité-prix', 1.3)]
  },
  {
    id: 'ssd', nom: 'SSD et stockage', singulier: 'SSD', famille: 'Composants',
    mots: ['ssd', 'nvme', 'disque dur', 'samsung 990', 'wd black', 'crucial t', 'kingston fury'],
    specs: [S('capacite', 'Capacité', 'Stockage', 'nombre', 'Go', 'haut'), S('interface', 'Interface', 'Stockage'), S('format', 'Format', 'Stockage'), S('lecture', 'Lecture séquentielle', 'Performances', 'nombre', 'Mo/s', 'haut'), S('ecriture', 'Écriture séquentielle', 'Performances', 'nombre', 'Mo/s', 'haut'),
      S('endurance', 'Endurance', 'Fiabilité', 'nombre', 'To écrits', 'haut'), S('garantie', 'Garantie', 'Fiabilité', 'nombre', 'ans', 'haut'), S('dissipateur', 'Dissipateur', 'Fiabilité', 'oui'), prix, sortie],
    criteres: [C('performances', 'Performances', 1.3), C('fiabilite', 'Fiabilité et garantie'), C('rapport', 'Prix au gigaoctet', 1.4)]
  },
  {
    id: 'liseuse', nom: 'Liseuses', singulier: 'liseuse', famille: 'Mobile',
    mots: ['liseuse', 'kindle', 'kobo', 'pocketbook', 'boox', 'e-reader'],
    specs: [S('ecran', 'Taille d\'écran', 'Écran', 'nombre', 'pouces'), S('resolution', 'Résolution', 'Écran', 'nombre', 'ppp', 'haut'), S('couleur', 'Écran couleur', 'Écran', 'oui'), S('eclairage', 'Éclairage chaud réglable', 'Écran', 'oui'),
      S('stylet', 'Stylet / prise de notes', 'Usages', 'oui'), S('stockage', 'Stockage', 'Usages', 'nombre', 'Go', 'haut'), S('etancheite', 'Étanchéité', 'Usages'), S('formats', 'Formats et librairie', 'Usages'), S('poids', 'Poids', 'Confort', 'nombre', 'g', 'bas'), prix, sortie],
    criteres: [C('ecran', 'Confort de lecture', 1.4), C('usages', 'Fonctions'), C('librairie', 'Librairie et formats'), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'drone', nom: 'Drones', singulier: 'drone', famille: 'Image et son',
    mots: ['drone', 'dji mini', 'dji air', 'dji mavic', 'dji avata', 'dji neo', 'dji flip'],
    specs: [S('poids', 'Poids', 'Vol', 'nombre', 'g', 'bas'), S('autonomie', 'Autonomie de vol', 'Vol', 'nombre', 'min', 'haut'), S('portee', 'Portée', 'Vol', 'nombre', 'km', 'haut'), S('capteur', 'Capteur', 'Image'), S('video', 'Vidéo max', 'Image'),
      S('obstacles', 'Détection d\'obstacles', 'Sécurité'), S('categorie_vol', 'Catégorie réglementaire', 'Sécurité'), prix, sortie],
    criteres: [C('image', 'Qualité d\'image', 1.3), C('vol', 'Vol et autonomie', 1.1), C('securite', 'Sécurité'), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'videoprojecteur', nom: 'Vidéoprojecteurs', singulier: 'vidéoprojecteur', famille: 'Image et son',
    mots: ['vidéoprojecteur', 'videoprojecteur', 'projecteur', 'xgimi', 'epson eh', 'benq w', 'samsung freestyle', 'ultra courte focale'],
    specs: [S('technologie', 'Technologie', 'Image'), S('definition', 'Définition', 'Image'), S('luminosite', 'Luminosité', 'Image', 'nombre', 'lumens', 'haut'), S('contraste', 'Contraste', 'Image'), S('focale', 'Focale', 'Installation'),
      S('taille_image', 'Taille d\'image max', 'Installation', 'nombre', 'pouces', 'haut'), S('systeme', 'Système intégré', 'Usage'), S('son', 'Son', 'Usage', 'nombre', 'W', 'haut'), S('bruit', 'Bruit', 'Usage', 'nombre', 'dB', 'bas'), prix, sortie],
    criteres: [C('image', 'Qualité d\'image', 1.4), C('installation', 'Facilité d\'installation'), C('usage', 'Usages et son', 0.8), C('rapport', 'Rapport qualité-prix', 1.2)]
  },
  {
    id: 'routeur-wifi', nom: 'Routeurs et Wi-Fi', singulier: 'routeur', famille: 'Informatique',
    mots: ['routeur', 'wi-fi 7', 'wifi 7', 'mesh', 'deco', 'orbi', 'eero', 'répéteur', 'repeteur', 'box internet', 'freebox', 'livebox', 'bbox'],
    specs: [S('norme', 'Norme Wi-Fi', 'Wi-Fi'), S('debit', 'Débit théorique', 'Wi-Fi', 'nombre', 'Mbit/s', 'haut'), S('bandes', 'Bandes', 'Wi-Fi'), S('mesh', 'Mesh', 'Couverture', 'oui'), S('couverture', 'Couverture annoncée', 'Couverture', 'nombre', 'm²', 'haut'),
      S('ports', 'Ports Ethernet', 'Connectique'), S('port_max', 'Port le plus rapide', 'Connectique', 'nombre', 'Gbit/s', 'haut'), S('securite', 'Sécurité et contrôle parental', 'Logiciel'), prix, sortie],
    criteres: [C('debit', 'Débits', 1.2), C('couverture', 'Couverture', 1.2), C('logiciel', 'Logiciel'), C('rapport', 'Rapport qualité-prix', 1.2)]
  }
];

const sansAccents = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const categorie = id => CATEGORIES.find(c => c.id === id) || null;

// Devine la categorie d'apres un nom de produit ou un libelle libre (« écran », « ordinateur portable »...).
// Renvoie l'id, ou '' si rien ne correspond (l'IA tranche alors).
export function devinerCategorie(texte) {
  const t = ` ${sansAccents(texte)} `;
  let meilleur = '', score = 0;
  for (const c of CATEGORIES) {
    for (const m of [c.id.replace(/-/g, ' '), sansAccents(c.singulier), sansAccents(c.nom), ...c.mots.map(sansAccents)]) {
      if (m && t.includes(m.length <= 3 ? ` ${m} ` : m) && m.length > score) { meilleur = c.id; score = m.length; }
    }
  }
  return meilleur;
}

// Note globale = moyenne ponderee des criteres renseignes (null si moins de 2 criteres notes).
export function noteGlobale(cat, notes) {
  let total = 0, poids = 0, n = 0;
  for (const c of cat?.criteres || []) {
    const v = Number(notes?.[c.cle]);
    if (notes?.[c.cle] === null || notes?.[c.cle] === undefined || !isFinite(v)) continue;
    total += Math.max(0, Math.min(10, v)) * c.poids; poids += c.poids; n++;
  }
  return n >= 2 ? Math.round(total / poids * 10) / 10 : null;
}

// Version legere pour le site (data/categories.json)
export const categoriesPourSite = () => CATEGORIES.map(({ mots, ...c }) => c);
