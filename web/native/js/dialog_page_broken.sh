#!/bin/sh
# Each copy of dialog_page.js has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
. "$here/broken.sh"
whole "$here/dialog_page_test.js"
n=0
fault() { # NAME CAUGHT OLD NEW
  n=$((n+1))
  one "$n" "$@" &
  if [ $((n % 4)) = 0 ]; then wait; fi
}
one() {
  out=$all/$1; mkdir "$out"; shift
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/dialog_page.js" "$out/page.js" "$3" "$4"
  export DIALOG_PAGE="$out/page.js"
  if caught "$1" "$2" "$here/dialog_page_test.js" "$out/log"; then touch "$out/caught"; fi
}
fault "a community opens before it is saved" "an added community opens only once it is saved" "await durable;" ""
fault "a community that cannot open is only refused" "a refused community says why" "if (!stopped) crash(error);" ""
fault "a member reads the ticket" "only the creator has a listing and a ticket" "auth.owner && saved.has" "saved.has"
fault "a Tor community shows its ticket" "only the creator has a listing and a ticket" 'tor ? "" : kept("host")' 'kept("host")'
fault "a Tor community connects directly" "a Tor community has no direct connections" "home.tor ? null : " ""
fault "the profile stays behind" "the profile for another device leaves no copy behind" "outputs[24].fill(0);" ""
fault "listings of every community" "listings stay with their community" "key.startsWith(listing())" "true"
fault "a forgotten listing comes back" "listings stay with their community" "if (saved.delete(listing() + key)) persist();" "saved.delete(listing() + key);"
fault "the key in use is removed" "a second key excludes every known one" "key.toBase64() !== vault.used" "key.toBase64() === vault.used"
fault "a key that opens the profile is offered again" "a second key excludes every known one" "...rememberedKeys(),...listed," ""
fault "a key of somebody who left" "whoever left adds no key" "      signal.throwIfAborted();" ""
fault "a request that cannot be taken back" "whoever left adds no key" ",{signal,tell});" ");"
fault "Cancel stays while the key is saved" "a second key excludes every known one" "      tell(\"Saving\");" ""
fault "a refused key is written" "a key that Blood refuses changes nothing" "Number(add))) throw refusal();" "Number(add))) {}"
fault "a refused member is called" "a member is reached with the key of the two" "return role ? {" "return true ? {"
fault "the wrong side begins" "a member is reached with the key of the two" "first:role === 1" "first:role === 2"
fault "a call from the gate is lost" "a call from the gate waits for the dialogs and comes once" "hear = news; tell();" "hear = news;"
fault "a call from the gate repeats" "a call from the gate waits for the dialogs and comes once" "    wanted = 0;
" ""
fault "a damaged entry is read" "a remembered member is read" "bytes?.length === 33" "bytes"
fault "the guest's side of a meeting" "a meeting is the member's side" "factor,true,open" "factor,false,open"
fault "a file carries links" "a page from a file or over plain HTTP carries no invite" 'location.protocol === "https:" ||' 'location.protocol !== "http:" ||'
fault "a missing clipboard throws" "without a clipboard the answer is a refusal" "copy: async text" "copy: text"
fault "no level for a Tor invite" "an invite comes with its level" "Number(home.tor),Number(!!introduction().by)" "0,Number(!!introduction().by)"
fault "a new key that nobody forgets" "a second key excludes every known one" "finally { forgetKey(key.material); }" "finally { }"
fault "a new key that is forgotten before it is saved" "a second key excludes every known one" "return await change(key.id" "return change(key.id"
fault "the key in use is forgotten" "a second key excludes every known one" "return change(id,false,[own()]);" "return change(id,false,[own()]).finally(() => forgetKey(vault.material));"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
