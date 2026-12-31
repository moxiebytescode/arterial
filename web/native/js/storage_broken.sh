#!/bin/sh
# Each copy of web/static/storage.js has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
. "$here/broken.sh"
whole "$here/storage_test.js"
n=0
fault() { # NAME CAUGHT OLD NEW
  n=$((n+1))
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/../../static/storage.js" "$all/$n.js" "$3" "$4"
  export STORAGE="$all/$n.js"
  caught "$1" "$2" "$here/storage_test.js" "$all/log" || exit 1
}
fault "an order that broke Blood never ends" "the order whose answer broke Blood ends" "  storageEnded(what === 5" "  if (inside) return;
  storageEnded(what === 5"
fault "a save that reached the disk is told as lost" "the order whose answer broke Blood ends" "what === 5 ? {Done:{of:ticket || db}} : " ""
fault "a read that Blood never took looks like a save" "the order whose answer broke Blood ends" "what === 5 ? {Done" "what ? {Done"
fault "a database that never opened keeps everybody waiting" "a database that opens into a broken Blood does not keep anybody waiting" ': {Failed:{of:ticket || db,' ': {Failed:{of:ticket,'
fault "Blood is entered again" "the order whose answer broke Blood ends" "!inside && intoBlood" "intoBlood"
