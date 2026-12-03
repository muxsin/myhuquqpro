#!/usr/bin/env bash
# Sourced by hooks. A guardrail against bypassing the Edit/Write hooks, not a sandbox.

# shell_strip_messages <command>
# Removes quoted message arguments (git commit -m, gh --title/--body …) so text that only
# talks about a path or a file is not mistaken for touching it.
shell_strip_messages() {
  local s="$1" prev i
  local re="s/((git[[:space:]]+(commit|tag|merge)|gh[[:space:]]+(pr|issue|release)[[:space:]]+[a-z]+)[^;&|]*[[:space:]](-m|-t|-b|--message|--title|--body|--notes)[=[:space:]]+)(\"[^\"]*\"|'[^']*')/\\1MSG/"
  for _ in 1 2 3 4 5 6; do
    prev="$s"
    s="$(sed -E "$re" <<<"$s")"
    [ "$s" = "$prev" ] && break
  done
  printf '%s\n' "$s"
}

# shell_writes_to <command> <path-regex>
# True when a shell command looks like it changes a file whose path matches the regex:
# a redirect into it, tee/cp/mv/rm/touch on it, in-place sed/perl on it, git restore/checkout
# of it, or an interpreter (python/node/…) writing files in a command that names it.
shell_writes_to() {
  local cmd path
  cmd="$(shell_strip_messages "$1")"
  path="$2"
  grep -Eq "$path" <<<"$cmd" || return 1
  # a space after every '>' so a path regex with a leading boundary also matches `>file`
  grep -Eq ">>?[[:space:]]*['\"]?[^[:space:]'\";&|]*$path" <<<"${cmd//>/> }" && return 0
  grep -Eq "(^|[;&|[:space:]])(tee|cp|mv|rm|touch|truncate|install|ln)([[:space:]][^;&|]*)?$path" <<<"$cmd" && return 0
  grep -Eq "(^|[;&|[:space:]])(sed|perl)[[:space:]]+([^;&|]*[[:space:]])?-[a-zA-Z]*i[^;&|]*$path" <<<"$cmd" && return 0
  grep -Eq "git[[:space:]]+(restore|checkout)([[:space:]][^;&|]*)?$path" <<<"$cmd" && return 0
  grep -Eq "(^|[;&|[:space:]/])(python3?|node|ruby|perl|deno|bun|tsx|ts-node)([[:space:]]|$)" <<<"$cmd" &&
    grep -Eq "open\([^)]*['\"][wax]b?['\"]|write_text|write_bytes|writeFile|appendFile|createWriteStream|copyFile|rename|unlink" <<<"$cmd" &&
    return 0
  return 1
}
