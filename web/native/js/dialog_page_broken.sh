#!/bin/sh
# Each copy of dialog_page.js has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
node --test "$here/dialog_page_test.js" >"$all/log" 2>&1 || { echo "the tests fail without a fault"; cat "$all/log"; exit 1; }
n=0
fault() {
  n=$((n+1))
  one "$n" "$@" &
  if [ $((n % 4)) = 0 ]; then wait; fi
}
one() {
  out=$all/$1; mkdir "$out"; shift
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/dialog_page.js" "$out/page.js" "$2" "$3"
  if DIALOG_PAGE="$out/page.js" node --test "$here/dialog_page_test.js" >"$out/log" 2>&1; then echo "NOT CAUGHT: $1"; exit; fi
  echo "caught: $1"; touch "$out/caught"
}
fault "a community opens before it is saved" "await durable;" ""
fault "a community that cannot open is only refused" "if (!stopped) crash(error);" ""
fault "a member reads the ticket" "auth.owner && saved.has" "saved.has"
fault "a Tor community shows its ticket" 'tor ? "" : kept("host")' 'kept("host")'
fault "a Tor community connects directly" "home.tor ? null : " ""
fault "the profile stays behind" "outputs[24].fill(0);" ""
fault "listings of every community" "key.startsWith(listing())" "true"
fault "a forgotten listing comes back" "if (saved.delete(listing() + key)) persist();" "saved.delete(listing() + key);"
fault "the key in use is removed" "key.toBase64() !== vault.used" "key.toBase64() === vault.used"
fault "a key that opens the profile is offered again" "...rememberedKeys(),...listed," ""
fault "a key of somebody who left" "      signal.throwIfAborted();" ""
fault "a request that cannot be taken back" ",{signal,tell});" ");"
fault "Cancel stays while the key is saved" "      tell(\"Saving\");" ""
fault "a refused key is written" "Number(add))) throw refusal();" "Number(add))) {}"
fault "a refused member is called" "return role ? {" "return true ? {"
fault "the wrong side begins" "first:role === 1" "first:role === 2"
fault "a call from the gate is lost" "hear = news; tell();" "hear = news;"
fault "a call from the gate repeats" "    wanted = 0;
" ""
fault "a damaged entry is read" "bytes?.length === 33" "bytes"
fault "the guest's side of a meeting" "factor,true,open" "factor,false,open"
fault "a file carries links" 'location.protocol === "https:" ||' 'location.protocol !== "http:" ||'
fault "a missing clipboard throws" "copy: async text" "copy: text"
fault "no level for a Tor invite" "Number(home.tor),Number(!!introduction().by)" "0,Number(!!introduction().by)"
fault "a new key that nobody forgets" "finally { forgetKey(key.material); }" "finally { }"
fault "a new key that is forgotten before it is saved" "return await change(key.id" "return change(key.id"
fault "the key in use is forgotten" "return change(id,false,[own()]);" "return change(id,false,[own()]).finally(() => forgetKey(vault.material));"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
