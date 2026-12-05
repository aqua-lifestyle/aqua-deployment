#!/bin/sh
# Paste into the separately authorized Dashboard Shell for the specified live instance.
# Run read-only; never print secrets or the process environment.
set -eu
export LC_ALL=C
fail() { printf '%s\n' 'WEB_HOST_MAPPING_UNVERIFIABLE' >&2; exit 1; }
service=${RENDER_SERVICE_ID:-}
instance=${RENDER_INSTANCE_ID:-}
revision=${RENDER_GIT_COMMIT:-}
test "$service" = 'srv-d9f0k8e1a83c73d8n1b0' || fail
printf '%s\n' "$instance" | grep -Eq "^${service}-[a-z0-9]{5}$" || fail
printf '%s\n' "$revision" | grep -Eq '^[a-f0-9]{40}$' || fail
path=/app/AqualLifeStyle.Web.Host.dll
entry=$(tr '\000' '\n' < /proc/1/cmdline) || fail
test "$entry" = "$(printf 'dotnet\nAqualLifeStyle.Web.Host.dll')" || fail
test "$(readlink /proc/1/cwd)" = '/app' || fail
exec 3< "$path"
fd=/proc/self/fd/3
snapshot() {
  test "$path" -ef "$fd" || fail
  major=$(stat -Lc '%Hd' "$fd") || fail
  minor=$(stat -Lc '%Ld' "$fd") || fail
  inode=$(stat -Lc '%i' "$fd") || fail
  device=$(printf '0*%x:0*%x' "$major" "$minor") || fail
  grep -Eq "^[^ ]+ +[^ ]+ +[^ ]+ +${device} +${inode} +/app/AqualLifeStyle\.Web\.Host\.dll[[:space:]]*$" /proc/1/maps || fail
  awk '{print $22}' /proc/1/stat || fail
  stat -Lc '%d:%i:%s:%y:%z' "$fd" || fail
}
before=$(snapshot) || fail
result=$(sha256sum "$fd") || fail
digest=${result%% *}
after=$(snapshot) || fail
test "$before" = "$after" || fail
printf '%s\n' "$digest" | grep -Eq '^[a-f0-9]{64}$' || fail
printf '{"serviceId":"%s","instanceId":"%s","sourceSha":"%s","observedAt":"%s","webHostAssemblySha256":"%s"}\n' \
  "$service" "$instance" "$revision" "$(date -u '+%Y-%m-%dT%H:%M:%S.%NZ')" "$digest"
