#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf 'Usage: %s <ssh-target> <image-digest>\n' "${0##*/}"
  printf 'Use the MILOG_UI_DIGEST value from the GitHub Actions run summary.\n'
}

if [[ ${1:-} == --help ]]; then
  usage
  exit 0
fi
if [[ $# != 2 || -z $1 || $1 == -* ]]; then
  usage >&2
  exit 2
fi

target=$1
digest=${2#MILOG_UI_DIGEST=}
digest=${digest#sha256:}
if [[ ! $digest =~ ^[0-9a-f]{64}$ ]]; then
  printf 'The image digest must contain 64 lowercase hexadecimal characters.\n' >&2
  exit 2
fi

identity_file="$HOME/.ssh/milog-prod-admin-2026"
if [[ ! -r $identity_file ]]; then
  printf 'SSH identity is unreadable at %s\n' "$identity_file" >&2
  exit 1
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
exec ssh -T -o IdentitiesOnly=yes -i "$identity_file" -- "$target" \
  "cd /opt/milog-ui && exec bash -s -- $digest" < "$script_dir/apply-ui-digest.sh"
