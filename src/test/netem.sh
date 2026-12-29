#!/usr/bin/env bash
# Run only in a fresh network namespace, including the Tomcat JVM.
set -eu
if [[ ${1:-} != isolated ]]; then
    exec unshare --user --map-root-user --net "$0" isolated "$@"
fi
[[ $(ip -o link show | cut -d: -f2 | xargs) = lo ]] || exit 1
ip link set lo up
export CATALINA_BASE=$(mktemp -d)
mkdir "$CATALINA_BASE"/{logs,temp,work,webapps}
cp -r "$CATALINA_HOME/conf" "$CATALINA_BASE/"
cp build/libs/zuilen.war "$CATALINA_BASE/webapps/"
if [[ -n ${TLS_PORT:-} ]]; then
    export CATALINA_OPTS="-Dracing.origin=https://127.0.0.1:$TLS_PORT"
fi
"$CATALINA_HOME/bin/catalina.sh" run >"$CATALINA_BASE/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" || true' EXIT
echo "$CATALINA_BASE/server.log"
url="http://127.0.0.1:${PORT:-8080}/zuilen/"
curl --retry 20 --retry-delay 1 --retry-all-errors -fsS "${url}api/status"
if [[ -n ${TLS_PORT:-} ]]; then
    export NODE_EXTRA_CA_CERTS="$CATALINA_BASE/cert.pem"
    openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=127.0.0.1 -addext subjectAltName=IP:127.0.0.1 -keyout "$CATALINA_BASE/key" -out "$NODE_EXTRA_CA_CERTS" 2>"$CATALINA_BASE/key.log"
    node src/test/proxy.mjs "$TLS_PORT" "${PORT:-8080}" "$CATALINA_BASE/key" "$NODE_EXTRA_CA_CERTS" &
    proxy=$!
    trap 'kill "$server" "$proxy" 2>/dev/null || true; wait "$server" || true' EXIT
    url="https://127.0.0.1:$TLS_PORT/zuilen/"
    curl --retry 5 --retry-all-errors --cacert "$NODE_EXTRA_CA_CERTS" -fsS "${url}api/status"
fi
shift
for profile in "${@:-normal}"; do
    case "$profile" in
      lan) delay=2.5; jitter=0; loss=0;;
      good) delay=15; jitter=5; loss=0;;
      normal) delay=30; jitter=15; loss=0.5;;
      fair) delay=60; jitter=30; loss=1;;
      poor) delay=100; jitter=50; loss=3;;
      worst) delay=150; jitter=100; loss=5;;
      *) exit 2;;
    esac
    echo "$profile"
    tc qdisc replace dev lo root netem delay "${delay}ms" "${jitter}ms" loss "$loss%" rate "${RATE:-100mbit}"
    if [[ -n ${OUTAGE:-} ]]; then
        (sleep 8; tc qdisc change dev lo root netem loss 100%; sleep "$OUTAGE"; tc qdisc change dev lo root netem delay "${delay}ms") &
    fi
    node src/test/load.mjs "$url" "${COUNT:-2}" "${SECONDS_PER_TEST:-12}"
    tc -s qdisc show dev lo
done
