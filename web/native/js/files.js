// The browser part of Files: a chosen file on its way into the saved profile, and the bytes and picture of a preview.
// Blood draws and decides the rest. The community is taken when an order comes, because another may be on screen later.
const nativePicture = (() => {
  // One for each community, so that coming back to one shows its own. Only the first frame of an animation is drawn.
  // Blood has looked at the first bytes, so nothing here is ever read as markup.
  const pictures = new Map();
  const clear = (at = tab) => {
    pictures.get(at)?.bitmap?.close();
    pictures.delete(at);
  };
  // `ready` asks for another frame. `failed` is for bytes that are no picture.
  async function show(at,bytes,ready,failed) {
    clear(at);
    const mine = {};
    pictures.set(at,mine);
    try {
      const made = await createImageBitmap(new Blob([bytes]));
      if (pictures.get(at)!==mine) return made.close();
      mine.bitmap = made;
    } catch { if (pictures.get(at)===mine) failed(); return; }
    ready();
  }
  // Whole, in the middle, and never larger than it is.
  function draw(ctx,x,y,w,h) {
    const bitmap = pictures.get(tab)?.bitmap;
    if (!bitmap) return;
    const scale = Math.min(1,w / bitmap.width,h / bitmap.height), wide = bitmap.width * scale, high = bitmap.height * scale;
    ctx.drawImage(bitmap,x + (w - wide) / 2,y + (h - high) / 2,wide,high);
  }
  return {show,draw,clear};
})();
{
  // Another press takes the place of a chooser that is still open.
  let waiting;
  function choose(at,{name,dir,limit},answer) {
    const sealed = name==="pick-encrypted", mine = vault;
    const input = Object.assign(document.createElement("input"),{type:"file",hidden:true,accept:sealed ? ".arterial" : ""});
    waiting?.();
    const close = () => {
      if (waiting===none) waiting = null;
      input.remove();
    };
    const none = () => {
      close();
      if (!answer.over()) answer();
    };
    waiting = none;
    input.addEventListener("cancel",none);
    input.addEventListener("change",async () => {
      let file = input.files[0];
      close();
      if (answer.over()) return;
      if (!file) return answer();
      let problem = "too-large";
      try {
        if (file.size > (sealed ? 2 * limit : limit)) throw Error();
        problem = sealed ? "invalid-export" : "unreadable-file";
        if (sealed) {
          const [inner,bytes] = JSON.parse(new TextDecoder().decode(await openExport(mine,new Uint8Array(await file.arrayBuffer()))));
          file = new File([Uint8Array.fromBase64(bytes)],inner);
        }
        if (answer.over()) return;
        problem = "unreadable-file";
        // It reports its own failures.
        await writeFile(at,file,document.body,"import",dir);
      } catch { if (!answer.over()) fileProblem(at,problem); }
      if (!answer.over()) answer();
    });
    // Firefox and Safari may forget a chooser that is not in the page.
    document.body.append(input);
    // The browser opens it only in the press itself, so nothing above waits.
    input.click();
  }

  // `files-read` says where the parts are before it returns. The page of HTML must not read them as well.
  let asked;
  const own = env.host_file;
  env.host_file = (at,kind,len,name,n,place,p,count,...rest) => {
    if (string(kind,len)!=="preview") return own(at,kind,len,name,n,place,p,count,...rest);
    asked = {place:string(place,p),count:Number(count)};
  };
  // Answers with the bytes, and then with null if they are no picture. Blood ignores that for a text.
  async function preview(at,key,answer) {
    nativePicture.clear(at);
    asked = null;
    act("files-read",key);
    const found = asked, pieces = [];
    try {
      if (!found) throw Error();
      for (let i=0; i<found.count; i++) {
        const sealed = await recordPart(found.place,i);
        if (stopped || answer.over()) return;
        if (!sealed || !call("app_read_file",at,utf8.encode(found.place),BigInt(i),sealed)) throw Error();
        pieces.push(new Blob([outputs[34]]));
      }
      const bytes = new Uint8Array(await new Blob(pieces).arrayBuffer());
      if (stopped || answer.over()) return;
      answer.preview(bytes);
      await nativePicture.show(at,bytes,wakeNative,() => answer.preview(null));
    } catch { if (!stopped && !answer.over()) answer.preview(null); }
  }

  // {name:"pick-import"|"pick-encrypted",dir,limit}, with the limit in bytes, or {name:"preview",key}.
  nativeOrders.files = (order,answer) => order.name==="preview" ? preview(tab,order.key,answer) : choose(tab,order,answer);
}
