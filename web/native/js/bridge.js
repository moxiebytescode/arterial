// Puts the canvas that Blood draws over the page. Blood runs once, for the canvas and for everything else, so the
// adapter of `ui.web` gets that running module under the names it expects.
const NATIVE_START_MS = 30000;
const nativeUi = {tab:0n, canvas:0n, frames:null, woken:false, stepping:false, lost:0, facts:"", place:"", tor:null};

const nativeExports = () => {
  const run = name => (...args) => call("app_native_" + name,...args);
  const reads = ["quads","tris","icons","runs","glyphs","strokes","images","clips","text","controls","names","surfaces"];
  return {
    get memory() { return wasm.memory; },
    blood_alloc: (...args) => wasm.blood_alloc(...args),
    blood_free: (...args) => wasm.blood_free(...args),
    open_surface(...size) {
      // After a fault, what was on the canvas goes on.
      if (nativeUi.canvas) call("app_native_again",nativeUi.canvas,...size);
      else nativeUi.canvas = call("app_native_open",...size);
      nativeUi.facts = "";
      nativeFacts();
      return nativeUi.canvas;
    },
    step_surface(...event) {
      return nativeCall("step",...event);
    },
    edit_surface(...change) {
      return nativeCall("edit",...change);
    },
    // Blood keeps the canvas as long as the page.
    close_surface() {},
    ...Object.fromEntries(reads.map(name => ["read_surface_" + name,run(name)])),
  };
};

// Something changed outside a step: a message came, or a second passed. Several changes make one frame. Blood may be
// running, and cannot be called again before it is done.
function wakeNative() {
  if (nativeUi.stepping || nativeUi.woken || !nativeUi.frames) return;
  nativeUi.woken = true;
  queueMicrotask(() => {
    nativeUi.woken = false;
    if (stopped || !nativeUi.frames) return;
    call("app_native_changed",nativeUi.canvas);
    nativeUi.frames.step();
  });
}

// Runs Blood for the canvas. What it asked the page for comes right after, in the call stack of the press, so a browser
// still counts it as one. An order may open a community or a dialog, and so make Blood draw again.
function nativeCall(name,...args) {
  const outer = nativeUi.stepping;
  nativeUi.stepping = true;
  try { return call("app_native_" + name,...args); } finally {
    nativeUi.stepping = outer;
    if (!outer) runNativeOrders();
  }
}
const nativeQueue = [], nativeAreas = ["shell","chat","files","dialog","gate","side"];
function runNativeOrders() {
  for (const [ticket,area,text] of nativeQueue.splice(0)) {
    if (stopped) return;
    // `news` is what the pane hears. An order that has nothing to tell only ends.
    const say = last => (news = null) => {
      if (stopped) return;
      // An answer can speak of what changed just now, such as the member who was added.
      if (nativeAreas[area] === "dialog") nativeSecond();
      nativeCall("answer",nativeUi.canvas,ticket,Number(last),utf8.encode(news === null ? "" : JSON.stringify(news)));
      wakeNative();
    };
    const answer = say(true);
    answer.more = say(false);
    // The community that asked. It need not be on screen.
    answer.home = [...homes.values()].find(home => home.tab === call("app_native_whose",nativeUi.canvas,ticket));
    answer.over = () => stopped || !call("app_native_waits",nativeUi.canvas,ticket);
    // Only for a file that Files wants to show: its bytes, and then null if they are no picture. Null ends the errand.
    answer.preview = bytes => {
      if (stopped) return;
      nativeCall("preview",nativeUi.canvas,ticket,utf8.encode(JSON.parse(text).key),Number(!!bytes),bytes || new Uint8Array());
      wakeNative();
    };
    const carry = nativeOrders[nativeAreas[area]];
    if (!carry) { console.warn("Not on the canvas yet: " + nativeAreas[area]); answer(); continue; }
    try {
      const done = carry(JSON.parse(text),answer);
      // Nothing more comes of a file whose picture could be drawn, so that ends the errand too.
      (nativeAreas[area] === "files" ? done?.then(() => { if (!answer.over()) answer(); }) : done)?.catch?.(crash);
    } catch (error) { crash(error); }
  }
}
const nativeDialogs = new Map();
// What the page does itself. A dialog of its own lies above the canvas.
const nativeOrders = {
  shell({name,arg},answer) {
    if (name === "community") {
      const home = homes.get(handle(arg));
      if (home) showHome(home);
    }
    else if (name === "lock") {
      nativeCall("lock",nativeUi.canvas,BigInt(Math.ceil(performance.now())));
      $("lock").click();
    }
    else if (name === "copy") navigator.clipboard.writeText(arg).catch(console.warn);
    else if (name === "tor-retry") { nativeRetryTor(); nativeFacts(); }
    else console.warn("Not on the canvas yet: " + name);
    answer();
  },
  dialog(order,answer) {
    const home = answer.home;
    if (!home) return answer();
    if (!nativeDialogs.has(home)) nativeDialogs.set(home,dialogOrders(nativeDialogPage(home)));
    return nativeDialogs.get(home)(order,answer);
  },
  side({act,text},answer) {
    if (act === "copy") return navigator.clipboard.writeText(text).then(() => answer({ok:true}),() => answer({ok:false}));
    // The browser asks the member during this press.
    if (act === "allow") allowNotifications(tab).catch(crash);
    else if (act === "read-lost") front.readLost().catch(crash);
    answer();
  },
};

// How far local time is ahead of UTC, and since when, for the last two years. A message can be from another season.
let nativeSeasonsOf = [0,[]];
function nativeSeasons() {
  const day = 86400000, today = Math.floor(Date.now()/day);
  if (nativeSeasonsOf[0] === today) return nativeSeasonsOf[1];
  const ahead = at => -new Date(at).getTimezoneOffset(), found = [{at:0,ahead:ahead((today-730)*day)}];
  for (let d = today-730; d <= today; d++) {
    if (ahead(d*day) === ahead((d+1)*day)) continue;
    let [low,high] = [d*day,(d+1)*day];
    while (high-low > 1000) { const middle = Math.floor((low+high)/2); if (ahead(middle) === ahead(d*day)) low = middle; else high = middle; }
    found.push({at:Math.round(high/60000)*60000,ahead:ahead(high)});
  }
  nativeSeasonsOf = [today,found];
  return found;
}

// One Tor client serves the profile. Read it afresh for the visible Tor community only.
function nativeCircuits(home,line) {
  if (!home?.tor || home.tab !== nativeUi.tab || !line?.up || line.paused) return [];
  return call("app_native_wants_circuits",nativeUi.canvas,home.tab) ? line.client?.circuits?.() ?? [] : [];
}

// What the desktop shows and only the page knows. Compared as text, so that nothing is drawn again for the same facts.
function nativeFacts() {
  if (stopped || !nativeUi.canvas) return;
  const typing = document.documentElement.hasAttribute("data-short") && document.activeElement?.matches("#access textarea, #access-overlay textarea");
  const facts = [clock.textContent, matchMedia("(pointer: coarse)").matches, !!typing, JSON.stringify(front?.onion() || ""),
    JSON.stringify({mark:String(front?.auth.rev ?? ""),has_invites:!!front?.auth.invites?.length,
      seasons:nativeSeasons(),keys:!!vault?.used,tor:nativeUi.tor,by:introduction().by ?? "",circuits:nativeCircuits(front,torLine),...nativeAttempt(front?.tor && torLine)})];
  if (JSON.stringify(facts) === nativeUi.facts) return;
  nativeUi.facts = JSON.stringify(facts);
  const [time,coarse,short,onion,about] = facts;
  call("app_native_facts",nativeUi.canvas,utf8.encode(time),Number(coarse),Number(short),utf8.encode(onion),utf8.encode(about));
  wakeNative();
}

// The dialogs count time by themselves, and know of a community what `Shell` doesn't.
function nativeSecond() {
  if (stopped || !nativeUi.canvas) return;
  const now = BigInt(Math.ceil(performance.now()));
  if (front?.tab && front.tab === nativeUi.tab && typeof nativeDialogPlace !== "undefined") {
    const place = JSON.stringify(nativeDialogPlace(front)), known = String(front.tab) + place;
    if (known !== nativeUi.place) {
      // While the gate is still on the canvas nobody takes it, so it is said again.
      if (nativeCall("dialogs",nativeUi.canvas,now,utf8.encode(place))) nativeUi.place = known;
      wakeNative();
    }
  }
  if (nativeCall("tick",nativeUi.canvas,now)) wakeNative();
  nativeFacts();
}

// A trap in Blood ends the session like everywhere else. Any other fault only takes the picture, so the canvas starts
// again with what Blood holds. What fails four times would do so forever.
function nativeMayRetry(error) {
  if (error instanceof WebAssembly.RuntimeError || ++nativeUi.lost > 3) return false;
  console.warn(error);
  return true;
}
function nativeFailed(error) {
  if (stopped) return;
  nativeUi.frames = null;
  if (nativeMayRetry(error)) startNative().catch(crash); else crash(error);
}

// Elements of the page that lie where Blood left room for them, by the number of the place.
const nativePlaces = new Map();
function nativePlace(slot, element) {
  nativePlaces.get(slot)?.remove();
  nativePlaces.delete(slot);
  if (!element) return;
  Object.assign(element.style,{position:"absolute",display:"none"});
  nativePlaces.set(slot,element);
  $("surface").append(element);
  wakeNative();
}

// Opens the sessions of a profile that is saved, for the gate. A Tor community is open at once, and hears nobody before
// its line is up.
function nativeOpen({ats,action,dial}, answer) {
  openProfile(ats,action);
  if (stopped) return;
  if (dial) front.dial(1,true);
  const line = front.tor && torLine;
  if (!line || line.up) return answer({Opened:{tor:false}});
  answer.more({Opened:{tor:true}});
  const since = performance.now();
  const tell = up => ({Tor:{stage:up ? "" : line.client?.stage || "",retry:!up && !!line.client?.canRetry,seconds:Math.floor((performance.now()-since)/1000),up}});
  const timer = setInterval(() => {
    if (answer.over()) return end();
    answer.more(tell(false));
  },1000);
  function end() { clearInterval(timer); line.changed.delete(changed); }
  function changed(ready) {
    if (!ready) return;
    end();
    if (!answer.over()) answer(tell(true));
  }
  line.changed.add(changed);
  answer.more(tell(false));
}
// A link that came while the page was open. Only the gate can use one.
function nativePasted(link) {
  if (stopped || !nativeUi.canvas) return;
  nativeCall("pasted",nativeUi.canvas,utf8.encode(link));
  wakeNative();
}
// What is said of a Tor community that is not connected.
function nativeAttempt(line) {
  const trying = !!line && !line.up;
  return {stage:trying ? line.client?.stage || "" : "",retry:trying && !!line.client?.canRetry};
}
function nativeRetryTor() {
  if (!stopped && torLine && !torLine.up && torLine.client?.canRetry) torLine.client.retry();
}

// The picture of a file lies where Blood left room for it. js/files.js has it.
const NATIVE_PICTURE = 3;
function nativePainted(frame, ink) {
  for (const [slot,element] of nativePlaces) {
    const at = frame.surfaces.find(s => s.slotId === slot && s.visible);
    element.style.display = at ? "block" : "none";
    if (at) ["left","top","width","height"].forEach((side,i) => { element.style[side] = at.rect[i] + "px"; });
  }
  const at = frame.surfaces.find(s => s.slotId === NATIVE_PICTURE && s.visible);
  if (!at || typeof nativePicture === "undefined") return;
  const scale = ink.canvas.width / innerWidth, [x,y,w,h] = at.rect, clip = at.clip;
  ink.save();
  ink.setTransform(scale,0,0,scale,0,0);
  ink.beginPath();
  ink.rect(...clip);
  ink.clip();
  nativePicture.draw(ink,x,y,w,h);
  ink.restore();
}

// Blood's renderer submits successive bands to the same texture, copying each over the text
// below it in the same task. Check that exact operation before attaching a device to the page.
function nativeLayers(device, format, target) {
  const make = width => Object.assign(document.createElement("canvas"),{width,height:1});
  const source = make(1), gpu = source.getContext("webgpu"), ink = make(2).getContext("2d");
  gpu.configure({device,format,viewFormats:[target],alphaMode:"premultiplied"});
  try {
    const view = gpu.getCurrentTexture().createView({format:target});
    for (const x of [0,1]) {
      const commands = device.createCommandEncoder();
      commands.beginRenderPass({colorAttachments:[{view,loadOp:"clear",storeOp:"store",clearValue:[0,0,0,1-x]}]}).end();
      device.queue.submit([commands.finish()]);
      ink.drawImage(source,x,0);
    }
    const pixels = ink.getImageData(0,0,2,1).data;
    return call("app_native_composite",pixels[3],pixels[7],nativeUi.lost !== 0);
  } finally { gpu.unconfigure(); }
}

// A driver that never answers must not keep the gate from opening.
async function nativeGraphics(pending, discard) {
  let timer, expired = false;
  const timeout = new Promise((_,reject) => {
    timer = setTimeout(() => { expired = true; reject(Error("Graphics setup timed out")); },3000);
  });
  try {
    return await Promise.race([pending.then(value => {
      if (expired) discard?.(value);
      return value;
    }),timeout]);
  } finally { clearTimeout(timer); }
}

const NATIVE_FONTS = ['400 14px "OpenMono Kinky"','700 14px "OpenMono Kinky"','500 14px "OpenMono Cond"'];
// How much narrower to draw this font, so that a letter is as wide as Blood counts in `Type.pitch` of web/native/look.
// That is 1 for the fonts of the page. All fonts are here or refused before the first picture.
const nativeWidths = new Map();
function nativeNarrow(ink, face, size, text, width) {
  let wide = nativeWidths.get(ink.font);
  if (wide === undefined) nativeWidths.set(ink.font,wide = ink.measureText("M").width);
  let narrow = (face === 16 ? .53 : .6) * size / wide;
  // The fallback glyph for an ellipsis can occupy two columns even in a monospace font.
  if (text.includes("…")) narrow = Math.min(narrow,width / ink.measureText(text).width);
  return narrow < .995 ? narrow : 1;
}
async function startNative() {
  // Text is painted once, not again when its font arrives. A browser may refuse a font. Then it uses one of its own.
  await Promise.all(NATIVE_FONTS.map(font => document.fonts.load(font).catch(console.warn)));
  // It can also fail before the first picture. If nativeFailed hears of it, another start is under way.
  for (let frames; !frames;) {
    const lost = nativeUi.lost;
    try { frames = await native_host.start({exports:nativeExports(),fail:nativeFailed,painted:nativePainted,captureScroll:true}); }
    catch (error) {
      if (nativeUi.lost !== lost) return;
      if (stopped || !nativeMayRetry(error)) throw error;
      continue;
    }
    if (nativeUi.lost !== lost) return;
    nativeUi.frames = frames;
  }
  for (const words of nativeSaid.splice(0)) nativeAnnounce(words);
}

// What a screen reader is to say. Blood calls this in the middle of a step, so it only touches the page. The first words
// can come before the canvas is ready.
const nativeSaid = [];
function nativeAnnounce(words) {
  if (nativeUi.frames) nativeUi.frames.announce(words);
  else nativeSaid.push(words);
}

// Open the row before focus makes the community mark its messages seen.
openNativeBanner = (home,id) => {
  if (!nativeUi.canvas || !home?.tab) return;
  if (!nativeCall("banner_ready",nativeUi.canvas,home.tab)) return window.focus();
  showHome(home);
  if (stopped || tab !== home.tab) return;
  nativeCall("banner",nativeUi.canvas,tab,utf8.encode(id));
  window.focus();
  presence(tab);
  wakeNative();
};

// Until every pane is drawn by Blood, the page behind the canvas goes on as before, out of sight and out of reach.
{
  const behind = showHome;
  showHome = home => {
    behind(home);
    if (stopped || !tab) return;
    if (nativeUi.tab !== tab) nativeUi.facts = "";
    nativeUi.tab = tab;
    nativeCall("show",nativeUi.canvas,tab);
    nativeSecond();
    nativeFacts();
    wakeNative();
  };
  // Plain HTML, since Blood may be what failed. The words are fixed: an error can quote what somebody typed.
  const end = stop;
  stop = (title,words) => {
    if (stopped) return;
    end(title,words);
    nativeUi.frames = null;
    const again = Object.assign(document.createElement("button"),{textContent:"Reload",onclick:() => location.reload()});
    $("stopped").append(again);
    again.focus();
  };
  // The gate is on the canvas too, so it comes before any profile. js/gate.js loads what it needs.
  boot = async () => {
    let late;
    try {
      if (!await startBlood()) return;
      nativeUi.tor = [null,"Private","Public"][torKind()] ?? null;
      document.body.dataset.native = "yes";
      for (const id of ["bar","communities","shelf","desktop","gate"]) $(id).inert = true;
      await Promise.race([startNative(),new Promise((_,reject) => { late = setTimeout(() => reject(Error("The canvas did not start")),NATIVE_START_MS); })]);
    } catch (error) {
      console.error(error);
      return stop("Arterial could not start","This browser could not load or draw it. Nothing was opened or changed. Reload, or try a recent browser.");
    } finally { clearTimeout(late); }
    loading();
    // From here on Blood says what it waits for, also for Tor. The page's own screens would lie over it.
    loading = connectingScreen = () => {};
    nativeFacts();
    document.body.dataset.ready = "yes";
  };
  const noticed = fileNotice;
  fileNotice = (at,before) => {
    noticed(at,before);
    if (stopped || !nativeUi.canvas) return;
    nativeCall("file",nativeUi.canvas,at,utf8.encode(before || ""));
    wakeNative();
  };
  setInterval(nativeSecond,1000);
  // A mouse or a finger came. The fields change their size with it.
  matchMedia("(pointer: coarse)").addEventListener("change",nativeFacts);
  // `ui` exports a callback for windows of the computer, and that brings these along. On a canvas nothing calls them. If
  // something does, the page has to stop, because no window is there.
  for (const name of ["a11y_update","font_metrics","gpu_fence","measure_text","present_frame","set_ime_cursor","set_overlay_hits","toggle_fullscreen"])
    env["blood_ui_" + name] = () => { throw Error("Blood asked for a window of the computer: " + name); };
  env.host_native_order = (ticket, area, text, n) => { nativeQueue.push([ticket,area,string(text,n)]); };
  env.host_native_zone = ms => BigInt(zoneSeconds(ms));
  env.host_native_say = (words, n) => nativeAnnounce(string(words,n));
  const painted = env.host_paint;
  env.host_paint = (...pane) => { painted(...pane); wakeNative(); };
}

// Live generations. Only the signed release host supplies bytes. A wasm32 Blood
// cdylib owns one memory, a private function table and one stack pointer. Bind
// the new code to that same memory at a call boundary. Never copy the heap,
// rerun constructors or replay initializers over a running workspace.
function nativeUint(bytes, cursor) {
  let n = 0;
  for (let shift = 0; shift <= 28; shift += 7) {
    const b = bytes[cursor.at++];
    if (b === undefined || (shift === 28 && b > 15)) break;
    n += (b & 127) * 2 ** shift;
    if (b < 128) return n;
  }
  throw Error("Invalid Wasm length");
}

function nativeSections(bytes) {
  const sections = new Map(), cursor = {at:8};
  while (cursor.at < bytes.length) {
    const id = bytes[cursor.at++], size = nativeUint(bytes,cursor);
    if (cursor.at + size > bytes.length || sections.has(id)) throw Error("Invalid Wasm section");
    if (id) sections.set(id,bytes.subarray(cursor.at,cursor.at + size));
    cursor.at += size;
  }
  return sections;
}

function nativeSame(a,b) {
  return a === b || !!a && !!b && a.length === b.length && a.every((byte,i) => byte === b[i]);
}

function nativeLength(n) {
  const out = [];
  while (n > 127) { out.push((n & 127) | 128); n >>>= 7; }
  return [...out,n];
}

// Only accept this linker's image shape. In particular there can be no start
// function, imported table, extra mutable global or passive data segment.
// The table's slots, all function signatures and static bytes are identical.
async function nativeReplacement(original, bytes) {
  const old = nativeSections(original), next = nativeSections(bytes);
  if (!WebAssembly.validate(bytes) || [...next.keys()].join() !== "1,2,3,4,5,6,7,9,10,11" ||
      old.size !== next.size || !nativeSame(next.get(6),[1,127,1,65,128,128,192,0,11]) ||
      next.get(5)[0] !== 1 || next.get(5)[1] !== 0 ||
      [...next].some(([id,data]) => id !== 10 && !nativeSame(data,old.get(id)))) throw Error("Different image layout");
  const imports = next.get(2), cursor = {at:0}, count = nativeUint(imports,cursor);
  // Append the memory import after the functions so their indices stay put.
  const bound = Uint8Array.from([...nativeLength(count + 1),...imports.subarray(cursor.at),
    4,108,105,118,101, 6,109,101,109,111,114,121, 2,...next.get(5).subarray(1)]); // live.memory
  next.set(2,bound);
  next.delete(5);
  next.delete(11);
  const parts = [bytes.subarray(0,8)];
  for (const [id,data] of next) parts.push(Uint8Array.of(id,...nativeLength(data.length)),data);
  return WebAssembly.compile(await new Blob(parts).arrayBuffer());
}

async function nativeEmbeddedBytes(id, packed = $(id).textContent) {
  const stream = new Response(Uint8Array.fromBase64(packed)).body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function stageNativeGeneration(bytes) {
  const previous = wasm, restart = {status:"restart-required"};
  try {
    const copy = new Uint8Array(bytes);
    const original = await nativeEmbeddedBytes("binary");
    const module = await nativeReplacement(original,copy);
    // Run both generations on a fresh workspace with no host capabilities.
    const base = await embeddedModule("binary");
    const isolated = Object.fromEntries(WebAssembly.Module.imports(base).map(({name}) =>
      [name,() => { throw Error("Unexpected trial effect"); }]));
    // The first frame requests gate facts. A dial emits its first carrier
    // order. Neither leaves the disposable image.
    isolated.host_native_order = () => {};
    isolated.host_emit = () => {};
    const trial = new WebAssembly.Instance(base,{env:isolated}).exports;
    trial.__wasm_call_ctors();
    const probe = trial.app_native_layout();
    const canvas = trial.app_native_open(800,600,0);
    const candidate = new WebAssembly.Instance(module,{env:isolated,live:trial}).exports;
    if (!candidate.app_native_accept_layout(probe)) return restart;
    candidate.app_native_changed(canvas);
    const header = candidate.blood_alloc(32 * 4,16);
    if (!header || !candidate.app_native_step(canvas,0n,0,0,0,0,header,32)) return restart;
    const dial = candidate.app_dialer_open();
    if (!dial || candidate.app_dialer(dial,0,0,0n,0) <= 0 || !trial.app_native_accept_layout(candidate.app_native_layout())) return restart;
    // Instantiation cannot touch live memory. There are no data or start sections.
    const replacement = new WebAssembly.Instance(module,{env,live:previous}).exports;
    let pending = true, reversible = false;
    return {
      status:"ready",
      activate() {
        if (!pending || stopped || inside || nativeUi.stepping || wasm !== previous) return false;
        pending = false;
        wasm = replacement;
        // Only the rest of this synchronous activation may roll back. Once
        // events resume we cannot undo calls or their external effects.
        reversible = true;
        queueMicrotask(() => {
          reversible = false;
          if (wasm === replacement) wakeNative();
        });
        return true;
      },
      rollback() {
        pending = false;
        if (reversible && wasm === replacement) wasm = previous;
      },
    };
  } catch { return restart; }
}
