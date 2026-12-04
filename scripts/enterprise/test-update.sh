#!/usr/bin/env bash
# Offline checks for update.sh: signature verification, checksum binding and the
# downgrade guard. Uses stub curl/npm/systemctl and throwaway signing keys.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"
trap 'rm -rf -- "$T"' EXIT
mkdir -p "$T"/{bin,rel,groot/9router,data,cache,lib}
sed "s#/run/9router-update.lock#$T/lock#" "$here/update.sh" > "$T/update.sh"

printf '#!/bin/sh\necho 0\n' > "$T/bin/id"
printf '#!/bin/sh\nexit 0\n' > "$T/bin/systemctl"
cat > "$T/bin/npm" <<E
#!/bin/sh
case "\$1" in
  root) echo "$T/groot" ;;
  install) for a; do case "\$a" in *.tgz) v=\$(basename "\$a" .tgz); echo "{\"version\":\"\${v#9router-}\"}" > "$T/groot/9router/package.json" ;; esac; done ;;
  pack) touch "\$5/9router-snapshot.tgz" ;;
esac
E
cat > "$T/bin/curl" <<E
#!/bin/bash
out=""; url=""
while [ \$# -gt 0 ]; do case "\$1" in -o) out="\$2"; shift ;; --proto|--max-time|--max-filesize|-H) shift ;; http*) url="\$1" ;; esac; shift; done
case "\$url" in
  *releases/latest) echo "{\"tag_name\":\"v\$(cat "$T/latest")\"}" ;;
  *api/health) exit 0 ;;
  *releases/download/*) f="$T/rel/\$(basename "\$url")"; [ -f "\$f" ] || exit 22; cp "\$f" "\$out" ;;
esac
E
chmod +x "$T"/bin/*

ssh-keygen -q -t ed25519 -N '' -f "$T/good"
ssh-keygen -q -t ed25519 -N '' -f "$T/evil"
echo "9router-release namespaces=\"9router-release\" $(cut -d' ' -f1,2 "$T/good.pub")" > "$T/signers"

mk() { echo "payload $1" > "$T/rel/9router-$1.tgz"; (cd "$T/rel" && sha256sum "9router-$1.tgz" > "9router-$1.tgz.sha256"); }
sign() { ssh-keygen -q -Y sign -f "$2" -n 9router-release "$T/rel/9router-$1.tgz.sha256"; }

fails=0
expect() { # name expected-exit expected-message current latest args...
  local name="$1" want="$2" msg="$3" cur="$4" latest="$5"; shift 5
  echo "{\"version\":\"$cur\"}" > "$T/groot/9router/package.json"; echo "$latest" > "$T/latest"; rm -f "$T"/cache/*
  local got=0
  PATH="$T/bin:$PATH" DATA_DIR="$T/data" NINEROUTER_UPDATE_CACHE="$T/cache" NINEROUTER_UPDATE_LIB="$T/lib" \
    NINEROUTER_UPDATE_SIGNERS="$T/signers" UPDATE_BACKUP=0 UPDATE_HEALTH_TIMEOUT=2 \
    bash "$T/update.sh" "$@" >/dev/null 2>"$T/err" || got=$?
  if [[ "$got" == "$want" ]] && grep -qF "$msg" "$T/data/update-status.json"; then echo "ok   $name"
  else echo "FAIL $name (exit $got): $(cat "$T/data/update-status.json" 2>/dev/null)"; fails=$((fails + 1)); fi
}

mk 1.0.0-enterprise.22; sign 1.0.0-enterprise.22 "$T/good"
mk 1.0.0-enterprise.23
mk 1.0.0-enterprise.24; sign 1.0.0-enterprise.24 "$T/evil"
mk 1.0.0-enterprise.25; sign 1.0.0-enterprise.25 "$T/good"
echo "$(printf x | sha256sum | cut -c1-64)  9router-1.0.0-enterprise.25.tgz" > "$T/rel/9router-1.0.0-enterprise.25.tgz.sha256"
mk 1.0.0-enterprise.26
cp "$T/rel/9router-1.0.0-enterprise.22.tgz.sha256" "$T/rel/9router-1.0.0-enterprise.26.tgz.sha256"
cp "$T/rel/9router-1.0.0-enterprise.22.tgz.sha256.sig" "$T/rel/9router-1.0.0-enterprise.26.tgz.sha256.sig"

expect "signed release installs"        0 "Updated to v1.0.0-enterprise.22" 1.0.0-enterprise.21 1.0.0-enterprise.22 --yes
expect "unsigned release refused"       1 "is not signed"                   1.0.0-enterprise.21 1.0.0-enterprise.23 --yes
expect "foreign key refused"            1 "signature is missing or invalid" 1.0.0-enterprise.21 1.0.0-enterprise.24 --yes
expect "checksum edited after signing"  1 "signature is missing or invalid" 1.0.0-enterprise.21 1.0.0-enterprise.25 --yes
expect "signature replayed on new tag"  1 "Malformed checksum file"         1.0.0-enterprise.21 1.0.0-enterprise.26 --yes
expect "latest older is refused"        1 "refusing to downgrade"           1.0.0-enterprise.30 1.0.0-enterprise.22 --from-request
expect "explicit downgrade allowed"     0 "Updated to v1.0.0-enterprise.22" 1.0.0-enterprise.30 unused --yes 1.0.0-enterprise.22
expect "enterprise.9 < enterprise.22"   0 "Updated to v1.0.0-enterprise.22" 1.0.0-enterprise.9  1.0.0-enterprise.22 --from-request
printf 'untouched\n' > "$T/other-file"
rm -f "$T/data/update-status.json"
ln -s "$T/other-file" "$T/data/update-status.json"
ln -s "$T/other-file" "$T/data/update-request"
expect "status and request symlinks are replaced or removed" 0 "Already up to date" 1.0.0-enterprise.22 1.0.0-enterprise.22 --from-request
[[ ! -L "$T/data/update-status.json" && ! -L "$T/data/update-request" ]]
[[ "$(cat "$T/other-file")" == untouched && "$(stat -c %a -- "$T/data/update-status.json")" == 644 ]]
mv "$T/signers" "$T/signers.off"
expect "missing signers file refused"   1 "No release signing key"          1.0.0-enterprise.21 1.0.0-enterprise.22 --yes
(( fails == 0 )) || { echo "$fails update.sh check(s) failed" >&2; exit 1; }
