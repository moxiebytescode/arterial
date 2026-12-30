#!/bin/sh
# Each copy of crypto.js has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
node --test "$here/crypto_test.js" >"$all/log" 2>&1 || { echo "the tests fail without a fault"; cat "$all/log"; exit 1; }
fault() { # NAME CAUGHT OLD NEW
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/../../static/crypto.js" "$all/crypto.js" "$3" "$4"
  if CRYPTO="$all/crypto.js" node --test --test-reporter=tap "$here/crypto_test.js" >"$all/log" 2>&1; then echo "NOT CAUGHT: $1"; exit 1; fi
  grep -q "^not ok .*$2" "$all/log" || { echo "caught for another reason: $1"; cat "$all/log"; exit 1; }
  echo "caught: $1"
}
fault "a key that is wiped only until the first refusal" "a trap wipes every buffer" 'for (const buf of buffers) view(buf).fill(0);
    if (back) for (const buf of buffers) provider.blood_free(...buf);' 'for (const buf of buffers) { view(buf).fill(0); provider.blood_free(...buf); }'
fault "a refusal that hides the trap" "a trap wipes every buffer" "if (back) for" "for"
fault "a key that stays" "a call that comes back" "view(buf).fill(0);" ";"
fault "memory that is never given back" "a call that comes back" "    back = true;
" ""
