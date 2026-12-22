#!/usr/bin/env bash
# The push gate (Husky pre-push).
#
#   scripts/gate.sh changed   # every push: verify changed, audit, E2E for the changed screens
#                             # (front/e2e/spec-map.txt), desktop width only; shellcheck and
#                             # receive-release tests when a deploy/ or scripts/ script changed
#   scripts/gate.sh full      # verify all, audit, every E2E spec at every width, Lighthouse
#
# `GATE=full git push` runs the full gate on a push. The gate holds the verify lock, and a state
# that already passed the same gate is not checked again.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# shellcheck source-path=SCRIPTDIR source=lib/verify-common.sh
. scripts/lib/verify-common.sh
mode="${1:-changed}"
case "$mode" in
  full | changed) ;;
  *)
    echo "gate: unknown mode '$mode' (use changed or full)" >&2
    exit 2
    ;;
esac

tree="$(tree_hash)" || exit 1
key="$mode"
[ "$mode" = changed ] && key="changed-$base"
already_passed() {
  [ "$mode" = changed ] && { stamp_has "gate-$key-$tree" || stamp_has "gate-full-$tree"; }
}
if already_passed; then
  echo "gate: this exact state already passed ($mode), nothing to check"
  exit 0
fi

trap release_lock EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
acquire_lock
if already_passed; then
  echo "gate: this exact state already passed ($mode), nothing to check"
  exit 0
fi

since="$(last_get "gate-$key")"
[ "$mode" = changed ] && [ -n "$since" ] || since="$base"
files="$(files_between "$since" "$tree")"

case "$mode" in
  full) bash scripts/verify.sh all ;;
  changed) bash scripts/verify.sh changed ;;
esac

for p in front backend; do
  if [ -f "$p/package.json" ]; then
    echo "> $p: npm audit"
    (cd "$p" && npm audit --omit=dev --audit-level=high)
  fi
done

if [ "$mode" = full ] || grep -qE '^(deploy|scripts)/.*\.sh$' <<<"$files"; then
  if ! command -v shellcheck >/dev/null; then
    echo "gate: shellcheck is missing (brew install shellcheck)" >&2
    exit 1
  fi
  echo "> scripts: shellcheck, receive-release tests"
  shellcheck -x -S warning deploy/scripts/*.sh deploy/tests/*.sh scripts/*.sh
  bash deploy/tests/receive-release.test.sh
fi

# Specs to run for the changed front files: "ALL", or one spec file name per line.
e2e_specs() {
  local map=front/e2e/spec-map.txt f rel best specs prefix rest
  while IFS= read -r f; do
    case "$f" in front/*) ;; *) continue ;; esac
    rel="${f#front/}"
    case "$rel" in
      *.md | src/*.test.ts | src/*.test.tsx | vitest.config.ts | e2e/spec-map.txt) continue ;;
      e2e/*.spec.ts)
        [ -e "$f" ] && basename "$f"
        continue
        ;;
      e2e/*)
        echo ALL
        return
        ;;
      src/* | app/*) ;;
      *)
        echo ALL
        return
        ;;
    esac
    best=""
    specs=""
    if [ -f "$map" ]; then
      while read -r prefix rest; do
        case "$prefix" in "" | \#*) continue ;; esac
        case "$rel" in
          "$prefix"*) if [ "${#prefix}" -gt "${#best}" ]; then best="$prefix" specs="$rest"; fi ;;
        esac
      done <"$map"
    fi
    if [ -z "$best" ]; then
      echo ALL
      return
    fi
    tr ' ' '\n' <<<"$specs"
  done <<<"$files"
}

run_e2e() {
  local out="test-results/run-$$"
  if (cd front && npx --no-install playwright test --output "$out" "$@"); then
    rm -rf "front/$out"
  else
    echo "E2E output: front/$out" >&2
    return 1
  fi
}

if [ ! -f front/package.json ] || [ ! -d front/e2e ]; then
  echo "> E2E skipped: no front/e2e yet"
elif [ "$mode" = full ]; then
  echo "> E2E: every spec, every width"
  run_e2e
  bash scripts/lighthouse.sh
else
  specs="$(e2e_specs | sort -u)"
  if [ -z "$specs" ]; then
    echo "> E2E skipped: no front change reaches a screen"
  elif grep -qx ALL <<<"$specs"; then
    echo "> E2E: every spec, desktop (a shared front file changed)"
    run_e2e --project=desktop
  else
    echo "> E2E: $(tr '\n' ' ' <<<"$specs")(desktop)"
    filters=()
    while IFS= read -r spec; do filters+=("e2e/${spec//./\\.}\$"); done <<<"$specs"
    run_e2e --project=desktop "${filters[@]}"
  fi
fi

if tree_unchanged_since "$tree"; then
  [ "$mode" = changed ] && last_set "gate-$key" "$tree"
  stamp_write "gate-$key-$tree"
fi
echo "gate passed ($mode)"
