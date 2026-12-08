#!/bin/zsh
# Usage: ownership.sh <base dir> <lane copy dir> <lane or plan .sil file>
# Lists every file the copy added, changed or deleted relative to the base, and flags any outside the owns paths.
base=$1; copy=$2; sil=$3
owns=($(awk '/^owns:/{f=1;next} /^[a-z-]+:/{f=0} f && /^  - /{print $2}' "$sil"))
echo "owns: ${owns[*]}"
files() { (cd "$1" && find . -type f -not -path './.git/*' | sed 's|^\./||' | sort) }
changed=$( { comm -13 <(files "$base") <(files "$copy");
             comm -23 <(files "$base") <(files "$copy") | sed 's|^|DELETED |';
             comm -12 <(files "$base") <(files "$copy") | while read f; do cmp -s "$base/$f" "$copy/$f" || echo "$f"; done; } )
bad=0; n=0
for f in ${(f)changed}; do
  n=$((n+1)); p=${f#DELETED }; ok=0
  for o in $owns; do
    if [[ $o == */ ]]; then [[ $p == $o* ]] && ok=1; else [[ $p == $o ]] && ok=1; fi
  done
  if (( ok )); then echo "  ok      $f"; else echo "  OUTSIDE $f"; bad=$((bad+1)); fi
done
echo "files changed: $n · outside ownership: $bad"
