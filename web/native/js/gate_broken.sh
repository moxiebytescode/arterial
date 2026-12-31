#!/bin/sh
# Each copy of gate.js, or of web/static/direct.js that it uses, has one fault, and the tests must fail on it.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
n=0
fault() {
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
for f,s in zip(files,texts): open(out+"/"+f.split("/")[-1],"w").write(s.replace(old,new))' "$out" "$2" "$3" "$here/gate.js" "$here/../../static/direct.js"
  if GATE="$out/gate.js" DIRECT="$out/direct.js" node --test "$here/gate_test.js" >"$out/log" 2>&1; then echo "NOT CAUGHT: $1"; exit; fi
  echo "caught: $1"; touch "$out/caught"
}
fault "the page agrees for the person" "      Shown() { if (!told && !answer.over()) meeting.shown(); }," "      Shown() { meeting.shown(); acts.Agree(); },"
fault "the page agrees when the link opens" "    step(0);
  }" "    meeting?.agree(); step(0);
  }"
fault "nobody hears that the words are shown" "      Shown() { if (!told && !answer.over()) meeting.shown(); }," "      Shown() {},"
fault "words shown to nobody" "if (!told && !answer.over()) meeting.shown();" "meeting.shown();"
fault "a talk that outlives Cancel" "    talk?.leave();" ""
fault "a talk that nobody waits for" "step(!told && answer.over() ? 13 : 0)" "step(0)"
fault "the reason is lost" "typeof why === \"string\" ? why : \"\"" "\"\""
fault "an error of the browser is shown" "typeof why === \"string\" ? why : \"\"" "String(why)"
fault "progress before the person agreed" "if (!agreed || words === state) return;" "if (words === state) return;"
fault "an address without its seal" "if (over() || !call(\"app_guest_cover\"" "if (over() || call(\"app_guest_cover\""
fault "the Tor client goes with the talk" "        tor.kept = true;" ""
fault "a Tor client that nobody ends" "      tor.client.end();" ""
fault "a guest who leaves without hanging up" "if (line) tor.client.close(line);" ""
fault "a cancelled meeting stays connected" "signal.addEventListener(\"abort\",() => connections.end());" ""
fault "a lost connection stays unsaid" "if (news.was || news.why !== \"failed\") lost();" ""
fault "no way is told as a lost connection" "if (news.was || news.why !== \"failed\") lost();" "lost();"
fault "a key prompt after the press" "asked = entry.key === \"No\" ? null : askKey(make," "asked = entry.key === \"No\" ? null : ((...all) => Promise.resolve().then(() => askKey(...all)))(make,"
fault "a profile for whoever left" "        if (answer.over()) return;
        try {" "        try {"
fault "a browser that is not told to give up" "keyRequest?.abort();" ""
fault "a yes to somebody who left" "      if (answer.over()) return;
      await openDatabase();" "      await openDatabase();"
fault "somebody who left takes the lock of the next attempt" "      if (answer.over()) return;
      await navigator.locks" "      await navigator.locks"
fault "nobody hears how far the request is" "tell:step => answer.more({Key:{0:step}})" "tell() {}"
fault "an invite that stays in the address" "    history.replaceState(null,\"\",location.href.split(\"#\")[0]);" ""
fault "an invite that is taken only once the gate asks" "  invite = takeInvite();" "  addEventListener(\"late\",() => { invite = takeInvite(); });"
fault "an invite that is given twice" "    invite = \"\";" ""
fault "a page that stops without a word about the invite" "owed ? words +" "false ? words +"
fault "a word about an invite that did its work" "          owed = false;" ""
fault "a word about an invite that the person dropped" "forget(); owed = false; answer();" "forget(); answer();"
fault "a new link that counts as dropped with the old" "      nativePasted(found);
      // The gate just dropped the invite before this one.
      owed = true;" "      owed = true;
      nativePasted(found);"
fault "a link that comes before the gate and is lost" "    if (!started) invite = found;
    else if" "    if"
fault "a key that nobody forgets" "if (loose) forgetKey(loose.material);" ""
fault "a key that is forgotten while its profile has it" "          loose = null;
" ""
fault "a profile that stays after it failed to open" "          closeStore();" ""
fault "a meeting that cannot end well begins" "if (unable) return lost(LACKS);" ""
fault "nobody looks whether a key can be exchanged" 'lacking("RSA-OAEP",' 'lacking('
fault "the native camera stays on when the page hides" "stopScanOnHide?.(); forget();" "forget();"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
