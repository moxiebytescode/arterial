#!/bin/sh
# Each copy of dialogs.js has one fault, and the tests must fail on it. QR=qrcode.js:jsQR.js names the two unpacked
# libraries, without which the QR test is skipped and its fault is not caught.
set -eu
here=$(dirname "$0"); all=$(mktemp -d); trap 'rm -r "$all"' EXIT
. "$here/broken.sh"
whole "$here/dialogs_test.js"
n=0
fault() { # NAME CAUGHT OLD NEW
  n=$((n+1))
  one "$n" "$@" &
  if [ $((n % 4)) = 0 ]; then wait; fi
}
one() {
  out=$all/$1; mkdir "$out"; shift
  python3 -c 'import sys;s=open(sys.argv[1]).read();assert s.count(sys.argv[3])==1,sys.argv[3];open(sys.argv[2],"w").write(s.replace(sys.argv[3],sys.argv[4]))' "$here/dialogs.js" "$out/dialogs.js" "$3" "$4"
  export DIALOGS="$out/dialogs.js"
  if caught "$1" "$2" "$here/dialogs_test.js" "$out/log"; then touch "$out/caught"; fi
}
fault "a key that was refused goes unnoticed" "a wrapped key opens with the private key and its label alone" "catch { session.fail(); } finally { raw.fill(0); }" "catch { } finally { raw.fill(0); }"
fault "the label is not bound" "a wrapped key opens with the private key and its label alone" "raw,name)" "raw,\"\")"
fault "the clipboard comes after the press" "a clipboard and a key prompt are asked for before the press is over" "Promise.resolve(page.copy(order.text))" "Promise.resolve().then(() => page.copy(order.text))"
fault "a browser that is not told to give up" "a request for a key says how far it is" "keyRequest?.abort();" ""
fault "nobody hears how far the request is" "a request for a key says how far it is" "answer.more({what:\"key-\" + step.toLowerCase()})" "0"
fault "an address without its seal" "an address waits for what Blood sealed" "if (on) question?.resolve(text); else question?.reject(Error());" "question?.resolve(text);"
fault "a meeting that outlives Cancel" "an address waits for what Blood sealed" "stop: late => late ? setTimeout(() => control.abort(),1500) : control.abort()," "stop: () => {},"
fault "QR codes that nobody sees go on" "moving QR codes stop when they are told to" "if (answer.over()) return clearInterval(timer);" ""
fault "two timers" "moving QR codes stop when they are told to" "    clearInterval(beat);" ""
fault "a member with another key is called" "a remembered member whose key changed is forgotten and not called" "if (again && found && !(" "if (false && !("
fault "talks on after Disconnect" "a direct connection reports itself" "    page.direct.end();" ""
fault "a refused code looks taken" "a pasted code that fails after Disconnect says nothing" "if (why === \"refused\") refused();" ""
fault "an error that quotes the invite" "an error that quotes a pasted invite is not shown" "error?.name === \"Error\"" "error instanceof Error"
fault "nobody hears that the words are on screen" "the words are said to be on screen before the agreement" "try { session.shown(); }" "try { }"
fault "the reason is lost" "the words are said to be on screen before the agreement" "typeof why === \"string\" ? why : \"\"" "\"\""
fault "an exception shown as a reason" "the words are said to be on screen before the agreement" "typeof why === \"string\" ? why : \"\"" "String(why ?? \"\")"
fault "two members have to compare" "two members have nothing to compare" "known: true," "known: false,"
fault "a failed meeting keeps its connection" "two members have nothing to compare" "      link?.close();
      own(" "      own("
fault "an answer counts twice" "codes that people carry go both ways" "pendingOffer = null; applied();" "applied();"
fault "a code of another community" "a pasted code that fails after Disconnect says nothing" "workspace !== page.workspace ||" ""
fault "a member who left stays connected" "a member who goes is no longer shown as connected" "            active.delete(slot);
            own(" "            own("
fault "a lost Tor connection stays unsaid" "a live link says when its Tor connection goes and comes back" "answer.more({what:\"live-reach\",on})" "0"
fault "an answer that forgets how the packet came" "a direct connection reports itself" "answer(line,hop,answer)" "answer(line,0,answer)"
fault "a lock forgets the member" "only a lock keeps the member to reconnect to" "if (!on) page.forget(); end();" "page.forget(); end();"
fault "turned QR codes" "a QR code that Blood draws from these modules is read back by the scanner" "code.dark(x,y)" "code.dark(x+1,y)"
wait
[ "$(ls "$all"/*/caught | wc -l)" = "$n" ]
