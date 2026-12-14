#!/usr/bin/env bash
set -euo pipefail
umask 077

env_file=.env.production
compose_file=compose.production.yaml
compose=(docker compose --env-file "$env_file" -f "$compose_file")
candidate_file=
backup_file=
previous_image=
rollback_needed=0

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

start_ui() {
  "${compose[@]}" up -d --no-build --pull never --wait --wait-timeout 120 ui &&
    curl --fail --silent --show-error --max-time 15 --output /dev/null http://127.0.0.1:3000/api/health
}

finish() {
  local status=$?
  trap '' HUP INT TERM

  if [[ $rollback_needed == 1 && ! -e $candidate_file ]]; then
    printf 'Deployment failed. Restoring the previous configuration.\n' >&2
    if [[ -z $previous_image ]] && ! "${compose[@]}" stop ui; then
      printf 'Could not stop the failed first deployment. Check the UI container.\n' >&2
    fi

    if mv -fT -- "$backup_file" "$env_file"; then
      if [[ -n $previous_image ]]; then
        if start_ui; then
          printf 'Restored %s and verified its health.\n' "$previous_image" >&2
        else
          printf 'The previous environment file was restored. The UI failed its health check.\n' >&2
        fi
      fi
    else
      printf 'Could not restore %s. The original is saved at %s.\n' "$env_file" "$backup_file" >&2
      backup_file=
    fi
  fi

  if [[ -n $candidate_file ]]; then rm -f -- "$candidate_file"; fi
  if [[ -n $backup_file ]]; then rm -f -- "$backup_file"; fi
  exit "$status"
}

main() {
  local digest=${1:-}
  if [[ $# != 1 || ! $digest =~ ^[0-9a-f]{64}$ ]]; then
    fail 'Pass a 64-character lowercase hexadecimal image digest.'
  fi
  [[ -f $env_file && ! -L $env_file && -f $compose_file ]] ||
    fail "Run from the deployment directory with a regular $env_file and $compose_file."

  exec 9>.milog-ui-deploy.lock
  flock -n 9 || fail 'Could not acquire the UI deployment lock.'

  trap finish EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM

  # Let the deployment files drive image selection even if the SSH shell exports these variables.
  unset MILOG_UI_DIGEST MILOG_UI_REPOSITORY
  backup_file=$(mktemp ./.env.production.previous.XXXXXX)
  cp -- "$env_file" "$backup_file"
  candidate_file=$(mktemp ./.env.production.next.XXXXXX)
  # Validate there is exactly one assignment before touching the real environment file.
  awk -v digest="$digest" '
    /^[[:blank:]]*(export[[:blank:]]+)?MILOG_UI_DIGEST[[:blank:]]*=/ {
      count++
      $0 = "MILOG_UI_DIGEST=" digest
    }
    { print }
    END { if (count != 1) exit 1 }
  ' "$backup_file" > "$candidate_file" || fail "Expected exactly one MILOG_UI_DIGEST assignment in $env_file."

  local candidate_compose=(docker compose --env-file "$candidate_file" -f "$compose_file")
  local candidate_image running_container
  "${candidate_compose[@]}" config --quiet ui
  candidate_image=$("${candidate_compose[@]}" config --images ui)
  [[ $candidate_image =~ ^[^[:space:]@]+@sha256:${digest}$ ]] || fail 'Compose did not resolve the requested image digest.'

  if ! previous_image=$("${compose[@]}" config --images ui 2>/dev/null) ||
    [[ ! $previous_image =~ ^[^[:space:]@]+@sha256:[0-9a-f]{64}$ ]]; then
    running_container=$("${candidate_compose[@]}" ps --quiet ui)
    [[ -z $running_container ]] || fail "Set the running image digest in $env_file before deploying so it can be restored."
    previous_image=
  fi

  if [[ -n $previous_image && $previous_image != "$candidate_image" ]]; then
    printf 'Previous image %s\n' "$previous_image"
    if ! docker image inspect "$previous_image" >/dev/null 2>&1; then
      "${compose[@]}" pull ui
    fi
  fi

  printf 'Pulling %s\n' "$candidate_image"
  "${candidate_compose[@]}" pull ui
  cmp -s -- "$env_file" "$backup_file" || fail "$env_file changed during the pull. Review the file and retry."

  if [[ $candidate_image != "$previous_image" ]]; then
    rollback_needed=1
    mv -fT -- "$candidate_file" "$env_file"
  fi

  start_ui || fail 'The deployed UI did not become healthy.'
  rollback_needed=0
  printf 'Deployed and healthy %s\n' "$candidate_image"
}

main "$@" </dev/null
