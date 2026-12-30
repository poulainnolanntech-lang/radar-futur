#!/usr/bin/env bash
# Enregistre le travail du robot sur main sans jamais échouer sur un fichier fabriqué (meta.json, rss.xml, fiches…).
# Utilisation : bash robot/enregistrer.sh "message" chemin [chemin…]     (code 0 : envoyé ; 10 : rien de nouveau)
#  1. contrôle les données : un fichier illisible ou un site qui perd la moitié de ses articles n'est jamais envoyé ;
#  2. reprend les changements arrivés entre-temps sur main. Là où deux versions du même passage s'opposent, celle du robot
#     (la plus récente) gagne ; tout le reste des changements est gardé ;
#  3. envoie, et recommence si quelqu'un a envoyé au même instant.
set -uo pipefail
message=$1; shift
cd "$(git rev-parse --show-toplevel)"
git config user.name "robot-radar-futur"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
node robot/controle.mjs || { echo "Données refusées : rien n'est envoyé."; exit 1; }
git add -A -- "$@"
if git diff --staged --quiet; then echo "Rien de nouveau à enregistrer."; exit 10; fi
git commit -q -m "$message"
fait=$(git rev-parse HEAD)          # la version du robot, avant tout mélange
for essai in 1 2 3 4 5 6; do
  if git fetch -q origin main; then
    if ! git rebase -q -X theirs origin/main; then
      # il ne reste que les cas « modifié d'un côté, supprimé de l'autre » : la version du robot est gardée
      while [ -d "$(git rev-parse --git-path rebase-merge)" ]; do
        while IFS= read -r -d '' f; do
          if git cat-file -e "$fait:$f" 2>/dev/null; then git checkout -q "$fait" -- "$f"; else git rm -q -f --ignore-unmatch -- "$f"; fi
        done < <(git diff -z --name-only --diff-filter=U)
        GIT_EDITOR=true git rebase --continue >/dev/null || { git rebase --abort; git reset -q --hard "$fait"; break; }
      done
    fi
    # un mélange ligne à ligne peut abîmer un fichier : on remet alors la version entière du robot
    while IFS= read -r f; do
      [ -n "$f" ] || continue
      echo "Mélange illisible, version du robot reprise : $f"; git checkout -q "$fait" -- "$f"
    done < <(node robot/controle.mjs --illisibles)
    git diff --staged --quiet || git commit -q --amend --no-edit
    if git push -q origin HEAD:main; then echo "Enregistré (essai $essai)."; exit 0; fi
  fi
  sleep $((essai * 3))
done
echo "Envoi impossible après 6 essais."; exit 1
