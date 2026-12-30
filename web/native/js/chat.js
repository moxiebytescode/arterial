// What Chat asks the browser for: the bytes of an attached file, on their way to the saved profile, and how far the
// member's clock is from UTC. Only a browser can read a `File` and knows the time zone. web/native/chat_state.blood
// decides everything else. web/native/js/check tests this file.

// The seconds east of UTC at `ms`, not now: clocks change twice a year. For the `offset` of `Talk.show`.
const zoneSeconds = ms => -60 * new Date(Number(ms)).getTimezoneOffset() || 0;

{
  // Files by the number that Blood knows them by, with the errand they came through.
  const kept = new Map();
  let last = 0;
  // The errand of each community that hears of files put into its composer. It lasts as long as the community is open.
  const ears = new Map();

  // The bytes go with the session that asked for them.
  function sweep() {
    for (const [id,{ear}] of kept) if (ear.over()) kept.delete(id);
    for (const [at,ear] of ears) if (ear.over()) ears.delete(at);
  }

  async function send(at,{words,file:id,all},answer) {
    const found = kept.get(id);
    let ok = false;
    try {
      // `writeFile` asks whether the form of the page is still there. Here the message has left the composer already.
      ok = !!found && !!await writeFile(at,found.file,document.body,"chat",words,all);
    } catch { fileProblem(at,"unreadable-file"); }
    answer({FileSaved:{file:id,ok}});
  }

  // A changed member list counts in this tab first, and then also after a reload. A refusal comes before either.
  async function change(turn,work,answer) {
    let refused = false;
    const saved = work.catch(error => { refused = true; answer({Refused:{turn,why:error.message}}); });
    // `changed` in portal.js refuses before its first wait.
    await Promise.resolve();
    await Promise.resolve();
    if (refused || stopped) return;
    answer.more({Changed:{0:turn}});
    await saved;
    if (!refused) answer({Saved:{0:turn}});
  }

  nativeOrders.chat = (order,answer) => {
    if (order.ChangeRoom) {
      const {turn,room,title,mask,mark} = order.ChangeRoom;
      return change(turn,front.changeRoom(room,title,mask,mark),answer);
    }
    if (order.Appoint) {
      const {turn,who,on} = order.Appoint;
      return change(turn,front.appoint(who,on),answer);
    }
    if (order === "Listen") {
      ears.set(tab,answer);
      return sweep();
    }
    if (order.SendFile) return send(tab,order.SendFile,answer);
    if (order.Forget) {
      kept.delete(order.Forget[0]);
      answer("Forgotten");
    }
  };

  // Files gives a file to the conversation that it was opened from.
  stageFile = (peer,name,file) => {
    sweep();
    const ear = ears.get(tab);
    if (!ear) return false;
    kept.set(++last,{file,ear});
    ear.more({Picked:{peer,file:{id:last,name,size:file.size}}});
    return true;
  };
}
