#!/usr/bin/env bash
set -euo pipefail

release_id=${1:?provide a release identifier}
archive=${2:?provide the uploaded tar archive}
domain=${3:?provide the HTTPS origin hostname}
prefix=${4:-}
[[ $release_id =~ ^[a-f0-9]{7,40}$ && $domain =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]]
[[ -z $prefix || $prefix =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]]

base=/opt/maipick
release=$base/releases/$release_id
caddy_file=/etc/caddy/Caddyfile
site=/etc/caddy/maipick.caddy
if [[ -n $prefix ]]; then site=/etc/caddy/maipick-origin.caddy; fi
env_file=/etc/maipick/production.env

install -d -m 0755 "$base/releases" /etc/maipick
previous=$(readlink "$base/current" || true)
test ! -e "$release"
install -d -m 0755 "$release"
tar -xzf "$archive" --no-same-owner --no-same-permissions -C "$release"
test -f "$release/server/main.mjs"
if [[ -z $prefix ]]; then test -f "$release/dist/index.html"; fi
/usr/bin/node --check "$release/server/main.mjs"
install -m 0644 "$release/deploy/maipick.service" /etc/systemd/system/maipick.service

if [[ ! -e "$env_file" ]]; then
  printf 'MAIPICK_ORIGINS=https://%s\n' "$domain" > "$env_file"
  chmod 0640 "$env_file"
fi

if [[ -n $prefix ]]; then
  legacy_route=$(printf 'handle_path /%s/* {\n\treverse_proxy 127.0.0.1:18787\n}\n' "$prefix")
  api_route=$(printf 'handle_path /%s/* {\n\troute {\n\t\treverse_proxy /api/* 127.0.0.1:18787\n\t\trespond 404\n\t}\n}\n' "$prefix")
  if [[ ! -e "$site" ]]; then
    printf '%s\n' "$api_route" > "$site"
  elif [[ $(<"$site") == "$legacy_route" ]]; then
    site_backup=$site.maipick-before.$release_id
    cp -p "$site" "$site_backup"
    printf '%s\n' "$api_route" > "$site"
    if ! caddy validate --config "$caddy_file" --adapter caddyfile || ! systemctl reload caddy; then
      cp -p "$site_backup" "$site"
      systemctl reload caddy
      exit 1
    fi
  elif [[ $(<"$site") != "$api_route" ]]; then
    printf 'Unexpected MaiPick Caddy route in %s\n' "$site" >&2
    exit 1
  fi
elif [[ ! -e "$site" ]]; then
  printf '%s {\n\tencode gzip zstd\n\treverse_proxy 127.0.0.1:18787\n}\n' "$domain" > "$site"
fi

if ! grep -E "^[[:space:]]*import ${site//./\\.}$" "$caddy_file" >/dev/null; then
  backup=$caddy_file.maipick-before.$release_id
  candidate=$(mktemp /etc/caddy/maipick-config.XXXXXX)
  cp -p "$caddy_file" "$backup"
  cp -p "$caddy_file" "$candidate"
  if [[ -n $prefix ]]; then
    python3 - "$candidate" "$domain" "$site" <<'PY'
import sys
from pathlib import Path
path = Path(sys.argv[1])
anchor = f"{sys.argv[2]} {{\n"
source = path.read_text(encoding="utf-8")
if source.splitlines(keepends=True).count(anchor) != 1:
    raise SystemExit("Existing origin site did not match exactly once")
source = source.replace("\nimport /etc/caddy/maipick.caddy\n", "\n")
path.write_text(source.replace("\n" + anchor, f"\n{anchor}\timport {sys.argv[3]}\n", 1), encoding="utf-8")
PY
  else
    printf '\nimport %s\n' "$site" >> "$candidate"
  fi
  if ! caddy validate --config "$candidate" --adapter caddyfile; then
    rm -f "$candidate"
    exit 1
  fi
  mv -Tf "$candidate" "$caddy_file"
  if ! systemctl reload caddy; then
    cp -p "$backup" "$caddy_file"
    systemctl reload caddy
    exit 1
  fi
fi

activate() {
  ln -s "$1" "$base/current.next"
  mv -Tf "$base/current.next" "$base/current"
  systemctl restart maipick
}

systemctl daemon-reload
if ! activate "$release" || ! curl --fail --silent --show-error --retry 4 --retry-connrefused \
  --max-time 8 http://127.0.0.1:18787/api/account; then
  if [[ -n "$previous" ]]; then activate "$previous"; else systemctl stop maipick; fi
  exit 1
fi
systemctl enable maipick
