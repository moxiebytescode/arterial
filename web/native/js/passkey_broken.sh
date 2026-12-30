#!/bin/sh
# Each copy of passkey.js has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
node --test "$here/passkey_test.js" >"$all/log" 2>&1 || { echo "the tests fail without a fault"; cat "$all/log"; exit 1; }
n=0
fault() {
  n=$((n+1))
  one "$n" "$@" &
  if [ $((n % 4)) = 0 ]; then wait; fi
}
one() {
  out=$all/$1; mkdir "$out"; shift
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/../../static/passkey.js" "$out/passkey.js" "$2" "$3"
  if PASSKEY="$out/passkey.js" node --test "$here/passkey_test.js" >"$out/log" 2>&1; then echo "NOT CAUGHT: $1"; exit; fi
  echo "caught: $1"; touch "$out/caught"
}
fault "the first request cannot be taken back" "credentials.create({signal," "credentials.create({"
fault "the second request cannot be taken back" "credentials.get({signal," "credentials.get({"
fault "the browser is asked after the press" "    signal?.throwIfAborted();
    watch();" "    signal?.throwIfAborted();
    await null;
    watch();"
fault "a second request that nobody hears of" 'tell?.("Again");' ""
fault "whoever left is asked again" "      signal?.throwIfAborted();
      if (registration)" "      if (registration)"
fault "whoever left is asked at all" "    signal?.throwIfAborted();
    watch();" "    watch();"
fault "the second request has no ten seconds of its own" 'tell?.("Again"); watch();' 'tell?.("Again");'
fault "a clock for somebody who left" 'signal?.addEventListener("abort",quiet);' ""
fault "a clock after the key came" "finally { quiet(); }" "finally { }"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
