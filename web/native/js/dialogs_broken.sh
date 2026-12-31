#!/bin/sh
# Each copy of dialogs.js has one fault, and the tests must fail on it. QR=qrcode.js:jsQR.js names the two unpacked
# libraries, without which the QR test is skipped and its fault is not caught.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
node --test "$here/dialogs_test.js" >"$all/log" 2>&1 || { echo "the tests fail without a fault"; cat "$all/log"; exit 1; }
n=0
fault() {
  n=$((n+1))
  one "$n" "$@" &
  if [ $((n % 4)) = 0 ]; then wait; fi
}
one() {
  out=$all/$1; mkdir "$out"; shift
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/dialogs.js" "$out/dialogs.js" "$2" "$3"
  if DIALOGS="$out/dialogs.js" node --test "$here/dialogs_test.js" >"$out/log" 2>&1; then echo "NOT CAUGHT: $1"; exit; fi
  echo "caught: $1"; touch "$out/caught"
}
fault "a key that was refused goes unnoticed" "catch { session.fail(); } finally { raw.fill(0); }" "catch { } finally { raw.fill(0); }"
fault "the label is not bound" "raw,name)" "raw,\"\")"
fault "the clipboard comes after the press" "Promise.resolve(page.copy(order.text))" "Promise.resolve().then(() => page.copy(order.text))"
fault "a browser that is not told to give up" "keyRequest?.abort();" ""
fault "nobody hears how far the request is" "answer.more({what:\"key-\" + step.toLowerCase()})" "0"
fault "an address without its seal" "if (on) question?.resolve(text); else question?.reject(Error());" "question?.resolve(text);"
fault "a meeting that outlives Cancel" "stop: late => late ? setTimeout(() => control.abort(),1500) : control.abort()," "stop: () => {},"
fault "QR codes that nobody sees go on" "if (answer.over()) return clearInterval(timer);" ""
fault "two timers" "    clearInterval(beat);" ""
fault "a member with another key is called" "if (again && found && !(" "if (false && !("
fault "talks on after Disconnect" "    page.direct.end();" ""
fault "a refused code looks taken" "if (why === \"refused\") refused();" ""
fault "an error that quotes the invite" "error?.name === \"Error\"" "error instanceof Error"
fault "nobody hears that the words are on screen" "try { session.shown(); }" "try { }"
fault "the reason is lost" "typeof why === \"string\" ? why : \"\"" "\"\""
fault "an exception shown as a reason" "typeof why === \"string\" ? why : \"\"" "String(why ?? \"\")"
fault "two members have to compare" "known: true," "known: false,"
fault "a failed meeting keeps its connection" "      link?.close();
      own(" "      own("
fault "an answer counts twice" "pendingOffer = null; applied();" "applied();"
fault "a code of another community" "workspace !== page.workspace ||" ""
fault "a member who left stays connected" "            active.delete(slot);
            own(" "            own("
fault "a lost Tor connection stays unsaid" "answer.more({what:\"live-reach\",on})" "0"
fault "an answer that forgets how the packet came" "answer(line,hop,answer)" "answer(line,0,answer)"
fault "a lock forgets the member" "if (!on) page.forget(); end();" "page.forget(); end();"
fault "turned QR codes" "code.dark(x,y)" "code.dark(x+1,y)"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
