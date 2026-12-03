#!/usr/bin/env bash
# Quality gate shared by the Claude Code Stop hook and Husky pre-push (through scripts/gate.sh).
#
#   scripts/verify.sh all              # every project, every test with coverage
#   scripts/verify.sh changed          # only what the change needs, no coverage
#   scripts/verify.sh front backend    # named projects, every test with coverage
#
# Per project: typecheck, lint, tests, build. A project folder without package.json is skipped.
# Each project provides the npm scripts typecheck, lint, lint:files, test:coverage and build.
#
# "changed" checks the files changed since the last state that passed here (else since the merge
# base with origin/main, uncommitted and untracked files included), per project:
#   - source or config changed  -> typecheck, lint, related tests, build
#   - only tests changed        -> typecheck, lint, related tests
#   - only docs (*.md) changed  -> nothing
# Related tests: `vitest related`. A change to config, the lockfile or the test setup runs all tests.
# A state (content hash of the working tree) that already passed is not checked again.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
# shellcheck source-path=SCRIPTDIR source=lib/verify-common.sh
. scripts/lib/verify-common.sh
PROJECTS=(front backend)

kind_of() {
  case "$1" in
    *.md) echo none ;;
    backend/src/*.test.ts | backend/tests/* | backend/vitest.config.ts) echo tests ;;
    front/src/*.test.ts | front/src/*.test.tsx | front/e2e/* | front/vitest.config.ts | front/playwright.config.ts)
      echo tests
      ;;
    *) echo full ;;
  esac
}

all_tests_trigger() {
  case "$1" in
    */package.json | */package-lock.json | */vitest.config.ts | */tsconfig*.json) return 0 ;;
    backend/tests/setup.ts | backend/tests/global-setup.ts) return 0 ;;
    front/next.config.* | front/src/shared/config/test-setup.ts) return 0 ;;
  esac
  return 1
}

ensure_deps() {
  [ -d "$1/node_modules" ] || npm ci --prefix "$1" --no-audit --no-fund
}

run_steps() {
  local p="$1" step
  shift
  for step in "$@"; do
    echo "> $p: $step"
    npm run --silent --prefix "$p" "$step"
  done
}

mode="${1:-all}"
case "$mode" in
  all | changed) ;;
  *) mode=named ;;
esac

tree="$(tree_hash)" || exit 1
key="$mode"
[ "$mode" = changed ] && key="changed-$base"
already_passed() {
  stamp_has "verify-$key-$tree" || stamp_has "verify-all-$tree"
}
if [ "$mode" = changed ] && already_passed; then
  echo "verify: this exact state already passed ($mode), nothing to check"
  exit 0
fi

trap release_lock EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
acquire_lock
if [ "$mode" = changed ] && already_passed; then
  echo "verify: this exact state already passed ($mode), nothing to check"
  exit 0
fi

ran=0
case "$mode" in
  all | named)
    if [ "$mode" = all ]; then targets=("${PROJECTS[@]}"); else targets=("$@"); fi
    for p in "${targets[@]}"; do
      if [ ! -f "$p/package.json" ]; then
        echo "> $p: no project yet, skipped"
        continue
      fi
      ensure_deps "$p"
      run_steps "$p" typecheck lint test:coverage build
      ran=1
    done
    ;;
  changed)
    since="$(last_get "verify-$key")"
    [ -n "$since" ] || since="$base"
    files="$(files_between "$since" "$tree")"
    [ "$since" = "$base" ] && from="merge base ${base:0:7}" || from="last passed state"
    echo "> changes since $from: $(grep -c . <<<"$files" || true) file(s)"
    for p in "${PROJECTS[@]}"; do
      [ -f "$p/package.json" ] || continue
      level=none
      all=0
      sources=()
      while IFS= read -r f; do
        [ -n "$f" ] || continue
        case "$f" in "$p"/*) ;; *) continue ;; esac
        k="$(kind_of "$f")"
        [ "$k" = none ] && continue
        if [ "$k" = full ]; then level=full; elif [ "$level" = none ]; then level=tests; fi
        all_tests_trigger "$f" && all=1
        [ -e "$f" ] && sources+=("${f#"$p"/}")
      done <<<"$files"
      [ "$level" != none ] || continue

      ensure_deps "$p"
      run_steps "$p" typecheck lint
      if [ "$all" = 1 ]; then
        echo "> $p: all tests (config, lockfile or test setup changed)"
        (cd "$p" && npx --no-install vitest run)
      elif [ "${#sources[@]}" -gt 0 ]; then
        echo "> $p: tests related to the change"
        (cd "$p" && npx --no-install vitest related --run --passWithNoTests "${sources[@]}")
      fi
      [ "$level" = full ] && run_steps "$p" build
      ran=1
    done
    ;;
esac

if [ "$mode" != named ] && tree_unchanged_since "$tree"; then
  [ "$mode" = changed ] && last_set "verify-$key" "$tree"
  stamp_write "verify-$key-$tree"
fi
if [ "$ran" = 1 ]; then echo "verify passed ($mode)"; else echo "verify: nothing to check"; fi
