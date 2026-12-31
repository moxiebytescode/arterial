#!/bin/sh
# Each copy of gate.js, or of web/static/direct.js that it uses, has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
. "$here/broken.sh"
whole "$here/gate_test.js"
n=0
fault() { # NAME CAUGHT OLD NEW
  n=$((n+1))
  one "$n" "$@" &
  if [ $((n % 4)) = 0 ]; then wait; fi
}
one() {
  out=$all/$1; mkdir "$out"; shift
  python3 -c 'import sys
out,old,new,*files=sys.argv[1:]
texts=[open(f).read() for f in files]
assert sum(s.count(old) for s in texts)==1,old
for f,s in zip(files,texts): open(out+"/"+f.split("/")[-1],"w").write(s.replace(old,new))' "$out" "$3" "$4" "$here/gate.js" "$here/../../static/direct.js"
  export GATE="$out/gate.js" DIRECT="$out/direct.js"
  if caught "$1" "$2" "$here/gate_test.js" "$out/log"; then touch "$out/caught"; fi
}
fault "the page agrees for the person" "only the person's press agrees" "      Shown() { if (!told && !answer.over()) meeting.shown(); }," "      Shown() { meeting.shown(); acts.Agree(); },"
fault "the page agrees when the link opens" "only the person's press agrees" "    step(0);
  }" "    meeting?.agree(); step(0);
  }"
fault "nobody hears that the words are shown" "only the person's press agrees" "      Shown() { if (!told && !answer.over()) meeting.shown(); }," "      Shown() {},"
fault "words shown to nobody" "words that nobody sees any more are not shown" "if (!told && !answer.over()) meeting.shown();" "meeting.shown();"
fault "a talk that outlives Cancel" "Forget" "    talk?.leave();" ""
fault "a talk that nobody waits for" "words that nobody sees any more are not shown" "step(!told && answer.over() ? 13 : 0)" "step(0)"
fault "the reason is lost" "the reason reaches the person" "typeof why === \"string\" ? why : \"\"" "\"\""
fault "an error of the browser is shown" "the reason reaches the person" "typeof why === \"string\" ? why : \"\"" "String(why)"
fault "progress before the person agreed" "only the person's press agrees" "if (!agreed || words === state) return;" "if (words === state) return;"
fault "an address without its seal" "no description of the connection passes without Blood's seal" "if (over() || !call(\"app_guest_cover\"" "if (over() || call(\"app_guest_cover\""
fault "the Tor client goes with the talk" "the Tor client that brought an invite stays for its community" "        tor.kept = true;" ""
fault "a Tor client that nobody ends" "Forget" "      tor.client.end();" ""
fault "a guest who leaves without hanging up" "whoever leaves over Tor hangs up first" "if (line) tor.client.close(line);" ""
fault "a cancelled meeting stays connected" "Forget" "signal.addEventListener(\"abort\",() => connections.end());" ""
fault "a lost connection stays unsaid" "texts go over the direct connection once it is open" "if (news.was || news.why !== \"failed\") lost();" ""
fault "no way is told as a lost connection" "texts go over the direct connection once it is open" "if (news.was || news.why !== \"failed\") lost();" "lost();"
fault "a key prompt after the press" "a key prompt starts inside the press" "asked = entry.key === \"No\" ? null : askKey(make," "asked = entry.key === \"No\" ? null : ((...all) => Promise.resolve().then(() => askKey(...all)))(make,"
fault "a profile for whoever left" "whoever left gets no profile" "        if (answer.over()) return;
        try {" "        try {"
fault "a browser that is not told to give up" "a request for a passkey says how far it is" "keyRequest?.abort();" ""
fault "a yes to somebody who left" "a yes or no to somebody who left opens no store and takes no lock" "      if (answer.over()) return;
      await openDatabase();" "      await openDatabase();"
fault "somebody who left takes the lock of the next attempt" "somebody who leaves while the page looks for the profile takes no lock from the next attempt" "      if (answer.over()) return;
      await navigator.locks" "      await navigator.locks"
fault "nobody hears how far the request is" "a request for a passkey says how far it is" "tell:step => answer.more({Key:{0:step}})" "tell() {}"
fault "an invite that stays in the address" "an invite leaves the address before the gate asks" "    history.replaceState(null,\"\",location.href.split(\"#\")[0]);" ""
fault "an invite that is taken only once the gate asks" "an invite leaves the address before the gate asks" "  invite = takeInvite();" "  addEventListener(\"late\",() => { invite = takeInvite(); });"
fault "an invite that is given twice" "an invite leaves the address before the gate asks" "    invite = \"\";" ""
fault "a page that stops without a word about the invite" "whatever stops the page says so if an invite is lost" "owed ? words +" "false ? words +"
fault "a word about an invite that did its work" "whatever stops the page says so if an invite is lost" "          owed = false;" ""
fault "a word about an invite that the person dropped" "whatever stops the page says so if an invite is lost" "forget(); owed = false; answer();" "forget(); answer();"
fault "a new link that counts as dropped with the old" "a new link that ends the one before is still owed" "      nativePasted(found);
      // The gate just dropped the invite before this one.
      owed = true;" "      owed = true;
      nativePasted(found);"
fault "a link that comes before the gate and is lost" "a link that comes before the gate asks takes the place of the first" "    if (!started) invite = found;
    else if" "    if"
fault "a key that nobody forgets" "a key that opens no profile is forgotten" "if (loose) forgetKey(loose.material);" ""
fault "a key that is forgotten while its profile has it" "a key that opens no profile is forgotten" "          loose = null;
" ""
fault "a profile that stays after it failed to open" "a key that opens no profile is forgotten" "          closeStore();" ""
fault "a meeting that cannot end well begins" "nobody meets anybody in a browser that lacks what it takes" "if (unable) return lost(LACKS);" ""
fault "nobody looks whether a key can be exchanged" "nobody meets anybody in a browser that lacks what it takes" 'lacking("RSA-OAEP",' 'lacking('
fault "the native camera stays on when the page hides" "pagehide stops a scan before timers resume and rejects a late camera grant" "stopScanOnHide?.(); forget();" "forget();"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
