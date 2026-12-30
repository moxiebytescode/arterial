// What a person can see and press on a canvas page. e2e/native.blood puts this in before any script of the page runs,
// so the page carries no code for tests. It only watches: every answer comes from the canvas calls that really
// happened, the accessibility mirror as it stands, and the picture that the browser took.
(() => {
  if (globalThis.nativeProbe) return;

  // Every text a 2D canvas was told to draw, with the part of it that its clips let through, in canvas pixels.
  const kept = new WeakMap();
  const of = ctx => {
    let k = kept.get(ctx);
    if (!k) kept.set(ctx, k = {runs:[], clip:null, stack:[], path:null});
    return k;
  };
  const meet = (a, b) => {
    if (!a || !b) return a ?? b;
    const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]);
    return [x, y, Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - x), Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - y)];
  };
  const box = (ctx, x, y, w, h) => {
    const m = ctx.getTransform();
    const at = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]);
    const xs = at.map(p => p[0]), ys = at.map(p => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  };
  const join = (a, b) => {
    if (!a) return b;
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
    return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
  };
  const proto = CanvasRenderingContext2D.prototype;
  const watch = (name, before) => {
    const own = proto[name];
    if (own) proto[name] = function (...args) { before(this, args); return own.apply(this, args); };
  };
  watch("save", ctx => { const k = of(ctx); k.stack.push(k.clip); });
  watch("restore", ctx => { const k = of(ctx); if (k.stack.length) k.clip = k.stack.pop(); });
  watch("beginPath", ctx => { of(ctx).path = null; });
  // Only rectangles are followed. A clip of another shape is taken as no clip, and the picture has the last word.
  for (const name of ["rect", "roundRect"]) watch(name, (ctx, [x, y, w, h]) => { const k = of(ctx); k.path = join(k.path, box(ctx, x, y, w, h)); });
  watch("clip", (ctx, args) => { const k = of(ctx); if (!(args[0] instanceof Path2D)) k.clip = meet(k.clip, k.path); });
  watch("clearRect", (ctx, [x, y, w, h]) => {
    const k = of(ctx), gone = meet(k.clip, box(ctx, x, y, w, h));
    k.runs = k.runs.filter(({box:b}) => {
      const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      return cx < gone[0] || cy < gone[1] || cx > gone[0] + gone[2] || cy > gone[1] + gone[3];
    });
  });
  watch("reset", ctx => { kept.delete(ctx); });
  watch("fillText", (ctx, [words, x, y]) => {
    const m = ctx.measureText(words), k = of(ctx);
    let whole = box(ctx, x - m.actualBoundingBoxLeft, y - m.actualBoundingBoxAscent,
      m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
    // Firefox can report only one visual run in the ink bounds of an isolated
    // bidi line. Include its full advance before clipping and checking actual pixels.
    if (/[\u2066-\u2068]/.test(words)) {
      const offset = ctx.textAlign === "right" ? m.width : ctx.textAlign === "center" ? m.width / 2 : 0;
      whole = join(whole, box(ctx, x - offset, y - m.actualBoundingBoxAscent,
        m.width, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    }
    k.runs.push({text:String(words), box:meet(k.clip, whole), whole, ink:ctx.fillStyle});
  });
  // Setting the size of a canvas empties it.
  for (const name of ["width", "height"]) {
    const own = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, name);
    Object.defineProperty(HTMLCanvasElement.prototype, name, {...own, set(n) { own.set.call(this, n); const ctx = drawn.get(this); if (ctx) kept.delete(ctx); }});
  }
  const drawn = new WeakMap();
  // A desktop may copy GPU layers only after two separate samples reached a scratch canvas in order.
  const gpu = new WeakSet(), samples = new WeakMap();
  let copies = 0, fresh = false;
  watch("drawImage", (ctx, [from]) => {
    if (!gpu.has(from)) return;
    if (!from.isConnected && from.width === 1 && from.height === 1 && ctx.canvas.width === 2 && ctx.canvas.height === 1) {
      samples.set(ctx,(samples.get(ctx) ?? 0) + 1);
    } else if (!fresh) copies++;
  });
  const readPixels = proto.getImageData;
  proto.getImageData = function (...args) {
    const result = readPixels.apply(this,args);
    if (samples.get(this) === 2) fresh = result.data[3] === 255 && result.data[7] === 0;
    return result;
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const ctx = getContext.call(this, kind, ...rest);
    if (ctx && kind === "2d") drawn.set(this, ctx);
    if (ctx && kind === "webgpu") gpu.add(this);
    return ctx;
  };
  // A closed shadow tree could hide a whole page of HTML from `foreign`.
  const shadows = [];
  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) { const root = attachShadow.call(this, init); shadows.push([this, root]); return root; };

  // What the page asks of the browser and the person. `direct` says that it asked while the press was still being
  // handled, before any timer, frame or answer: a browser may refuse a file chooser or a key that comes later. An
  // `await` of something that is ready already still counts as direct. While `holding`, nothing is really asked,
  // and the check answers when it likes, also too late or twice.
  const asks = [];
  let holding = false;
  const PRESSES = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "keydown", "touchend"];
  function asking(what, go, tell) {
    const now = globalThis.event;
    const one = {what, active:navigator.userActivation?.isActive ?? true, direct:!!now?.isTrusted && PRESSES.includes(now.type), tell};
    asks.push(one);
    if (!holding) return go();
    return tell ? undefined : new Promise((ok, no) => { one.ok = ok; one.no = no; });
  }
  // Text for the clipboard. The next Control+C copies it, and the page hears nothing of that key.
  let laid = null;
  for (const type of ["keydown", "keyup", "beforecopy", "copy"]) addEventListener(type, e => {
    if (laid === null || type.startsWith("key") && e.key !== "c") return;
    e.stopImmediatePropagation();
    if (type === "beforecopy") e.preventDefault();
    if (type !== "copy") return;
    e.clipboardData.setData("text/plain", laid);
    e.preventDefault();
    laid = null;
  }, true);
  const over = (owner, name, what) => {
    const own = owner?.[name];
    if (own) owner[name] = function (...args) { return asking(what, () => own.apply(this, args)); };
  };
  over(globalThis.CredentialsContainer?.prototype, "get", "passkey");
  over(globalThis.CredentialsContainer?.prototype, "create", "passkey");
  over(globalThis.Clipboard?.prototype, "writeText", "copy");
  over(globalThis.Clipboard?.prototype, "readText", "paste");
  over(globalThis.MediaDevices?.prototype, "getUserMedia", "camera");
  over(globalThis.Notification, "requestPermission", "notify");
  for (const name of ["click", "showPicker"]) {
    const owner = name === "click" ? HTMLElement.prototype : HTMLInputElement.prototype, own = owner[name];
    if (own) owner[name] = function () {
      if (this.localName !== "input" || this.type !== "file") return own.call(this);
      return asking("files", () => own.call(this), files => {
        const held = new DataTransfer();
        for (const [file, words] of files) held.items.add(new File([words], file));
        this.files = held.files;
        this.dispatchEvent(new Event("input", {bubbles:true}));
        this.dispatchEvent(new Event("change", {bubbles:true}));
      });
    };
  }

  // Everything a live region came to say, in order. One that is hidden or inert says nothing. A region is emptied before it speaks, so a repeat is heard again.
  const said = [], LIVE = "[aria-live], [role=status], [role=alert]";
  new MutationObserver(changes => {
    for (const el of new Set(changes.map(({target}) => (target.nodeType === 1 ? target : target.parentElement)?.closest(LIVE)))) {
      const words = el?.textContent.trim();
      if (words && el.getAttribute("aria-live") !== "off" && !el.closest("[inert]") && el.checkVisibility({visibilityProperty:true})) said.push(words);
    }
  }).observe(document, {subtree:true, childList:true, characterData:true});

  // Cameras that a check handed out. Each is a moving picture made here, and no real one is ever used.
  const cameras = [];

  const surface = () => document.getElementById("surface");
  const mirrors = () => [...document.querySelectorAll("#access, #access-overlay")];
  const round = (...n) => n.map(v => Math.round(v * 10) / 10);
  const inView = r => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  const seen = el => el.checkVisibility({opacityProperty:true, visibilityProperty:true, contentVisibilityAuto:true});

  /** The texts on the canvases, in the order they were drawn, in CSS pixels. `cut` is how much of the width is missing. */
  function texts() {
    const out = [];
    for (const canvas of surface()?.querySelectorAll("canvas") ?? []) {
      const ctx = drawn.get(canvas), at = canvas.getBoundingClientRect();
      if (!ctx || !seen(canvas) || !canvas.width || !canvas.height) continue;
      const sx = at.width / canvas.width, sy = at.height / canvas.height;
      for (const {text, box:b, whole, ink} of of(ctx).runs) {
        const [x, y, w, h] = round(at.left + b[0] * sx, at.top + b[1] * sy, b[2] * sx, b[3] * sy);
        // Less than half of it is no text that anyone can read.
        if (w > 0 && h > 0 && b[2] * b[3] >= whole[2] * whole[3] / 2 && x + w > 0 && y + h > 0 && x < innerWidth && y < innerHeight) out.push({text, x, y, w, h, ink:String(ink), cut:round((whole[2] - b[2]) * sx)[0]});
      }
    }
    return out;
  }

  const kindOf = el => el.getAttribute("role") ?? (el.type === "radio" ? "radio" : el.matches("input, textarea") ? "field" : "button");
  // These say what belongs together, and nobody can press them.
  const groups = new Set(["list", "listitem", "radiogroup"]);
  const nameOf = el => el.getAttribute("aria-label") ?? "";
  /** The controls of the accessibility mirror: what the keyboard and a screen reader get. */
  function controls() {
    return mirrors().flatMap(m => [...m.querySelectorAll("button, input, textarea, [role]")]).filter(el => el.dataset.offscreen !== "1" && !groups.has(kindOf(el))).map(el => {
      const r = el.getBoundingClientRect(), [x, y, w, h] = round(r.left, r.top, r.width, r.height);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const on = cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight;
      const top = on ? document.elementFromPoint(cx, cy) : null;
      return {
        kind:kindOf(el), name:nameOf(el), value:el.value ?? "", about:el.getAttribute("aria-description") ?? "", x, y, w, h,
        enabled:!el.disabled && el.getAttribute("aria-disabled") !== "true" && !el.closest("[inert]"), inside:on && r.width > 0 && r.height > 0, free:!!top && !!surface()?.contains(top),
        pressed:el.getAttribute("aria-pressed") ?? el.getAttribute("aria-checked") ?? (el.type === "radio" ? String(el.checked) : ""), expanded:el.getAttribute("aria-expanded") ?? "",
        secret:el.type === "password", readonly:!!el.readOnly,
      };
    });
  }

  const clear = colour => /^(transparent|rgba\(.*, 0\)|.*\/ 0\))$/.test(colour);
  const call = el => el.localName + (el.id ? "#" + el.id : "");
  /** HTML that a person sees and that stands in for the canvas. `allow` names real portals, such as a camera. */
  function foreign(allow) {
    const out = [], ours = new Set([...(surface()?.children ?? [])].filter(el => el.localName === "canvas"));
    const roots = [document.documentElement, ...shadows.map(([, root]) => root)];
    for (const [host] of shadows) if (host.isConnected) out.push(call(host) + " has a shadow tree");
    for (const el of roots.flatMap(root => [...(root === document.documentElement ? [root] : []), ...root.querySelectorAll("*")])) {
      const page = el === document.documentElement || el === document.body;
      if (!el.isConnected || !page && !seen(el) || allow && el.closest(allow)) continue;
      const style = getComputedStyle(el), r = el.getBoundingClientRect();
      if (style.backgroundImage !== "none") out.push(call(el) + " has a picture behind it");
      if (page) continue;
      // Words for a screen reader may be HTML, as long as nobody sees them.
      if (!inView(r) || r.width <= 1 && r.height <= 1 && style.overflow !== "visible") continue;
      if (el.matches("canvas") ? !ours.has(el) : el.matches("img, svg, video, iframe, object, embed, picture, select, progress, meter, dialog, hr")) { out.push(call(el)); continue; }
      const shows = colour => !clear(colour);
      if (shows(style.backgroundColor) && el !== surface()) out.push(call(el) + " has a colour behind it");
      if (["Top", "Right", "Bottom", "Left"].some(s => parseFloat(style["border" + s + "Width"]) > 0 && shows(style["border" + s + "Color"]))) out.push(call(el) + " has a border");
      if (style.boxShadow !== "none") out.push(call(el) + " has a shadow");
      for (const part of ["::before", "::after"]) {
        const words = getComputedStyle(el, part).content;
        if (!["none", "normal", '""'].includes(words)) out.push(call(el) + part + " shows " + words);
      }
      if (!shows(style.color)) continue;
      // Upstream lets the browser draw the text of a field in the mirror. Nothing else may.
      const field = el.matches("input, textarea") && mirrors().some(m => m.contains(el));
      if (el.matches("input, textarea") && !field && (el.value || el.placeholder)) out.push(call(el) + " shows " + (el.value || el.placeholder).slice(0, 40));
      const words = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join("").trim();
      if (words && !el.matches("input, textarea, script, style, title")) out.push(call(el) + " shows " + words.slice(0, 40));
    }
    return out;
  }

  // The picture that the browser took of the page, HTML and canvases together, as a person sees it.
  let picture, before;
  async function developed(png) {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(image.width, image.height), ctx = canvas.getContext("2d", {willReadFrequently:true});
    ctx.drawImage(image, 0, 0);
    return {ctx, scale:image.width / innerWidth, width:image.width, height:image.height};
  }
  async function look(png) {
    before = picture;
    picture = await developed(png);
    return true;
  }
  // A page writes in a few colours, again and again.
  const inks = new Map(), pot = new OffscreenCanvas(1, 1).getContext("2d", {willReadFrequently:true});
  const colour = ink => {
    if (!inks.has(ink)) {
      pot.clearRect(0, 0, 1, 1);
      pot.fillStyle = ink;
      pot.fillRect(0, 0, 1, 1);
      inks.set(ink, [...pot.getImageData(0, 0, 1, 1).data]);
    }
    return inks.get(ink);
  };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function pixels({x, y, w, h}) {
    const s = picture.scale, left = Math.max(0, Math.floor(x * s)), top = Math.max(0, Math.floor(y * s));
    const right = Math.min(picture.width, Math.ceil((x + w) * s)), bottom = Math.min(picture.height, Math.ceil((y + h) * s));
    return right > left && bottom > top ? picture.ctx.getImageData(left, top, right - left, bottom - top).data : [];
  }
  const eachColour = data => {
    const counts = new Map();
    // Most pixels are like the one before them, so a run of them is counted at once.
    let last = -1, run = 0;
    for (let i = 0; i < data.length; i += 4) {
      const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      if (k === last) { run++; continue; }
      if (run) counts.set(last, (counts.get(last) ?? 0) + run);
      last = k;
      run = 1;
    }
    if (run) counts.set(last, (counts.get(last) ?? 0) + run);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => [[k >> 16, (k >> 8) & 255, k & 255], n]);
  };
  /** Whether the picture has the ink of `run` on another ground. A window over it, or ink like the ground, has not. */
  function inked(run) {
    const found = eachColour(pixels(run));
    if (found.length < 2) return false;
    const ink = colour(run.ink), ground = found[0][0], apart = far(ink, ground);
    if (ink[3] < 40 || apart < 48) return false;
    // Emoji bring colours of their own.
    const own = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(run.text);
    let hits = 0;
    for (const [c, n] of found) if (own ? far(c, ground) > 48 : far(c, ink) < apart / 2) hits += n;
    return hits >= Math.max(3, run.text.replace(/\s/g, "").length * 2);
  }
  /** Whether anything at all was drawn in a box. */
  const drawnIn = b => varied(pixels(b));
  /** The part of a box that is on the screen, in whole pixels, for a picture of its own. Empty if there is none. */
  function part({x, y, w, h}) {
    const left = Math.max(0, Math.floor(x)), top = Math.max(0, Math.floor(y));
    const right = Math.min(innerWidth, Math.ceil(x + w)), bottom = Math.min(innerHeight, Math.ceil(y + h));
    return right > left && bottom > top ? [left, top, right - left, bottom - top] : [];
  }
  /** Whether anything at all is in a picture of one part. The pictures of the whole page stay as they are. */
  async function marked(png) {
    const {ctx, width, height} = await developed(png);
    return varied(ctx.getImageData(0, 0, width, height).data);
  }
  const varied = data => {
    for (let i = 4; i < data.length; i += 4) if (data[i] !== data[0] || data[i + 1] !== data[1] || data[i + 2] !== data[2]) return true;
    return false;
  };

  /** How many pixels of a box are bright, white or red. Words and icons are, and the wallpaper and the grounds are not. */
  function light(b) {
    const data = pixels(b);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > 180) n++;
    return Math.round(n / picture.scale ** 2);
  }

  /** Pairs of readable texts that lie on each other, as lines do when a paragraph is not broken right. */
  function tangled() {
    const all = texts().filter(inked), out = [];
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (w > 2 && h > Math.min(a.h, b.h) / 3) out.push(a.text + " / " + b.text);
    }
    return out;
  }
  /** Readable texts that begin or end inside a character: half a flag, a family without its rest, a loose skin tone. */
  const split = () => texts().filter(inked).map(t => t.text).filter(t =>
    /^[\p{M}\u200d\u{1f3fb}-\u{1f3ff}]/u.test(t) || /\u200d(?=$|…)/u.test(t) || (t.match(/[\u{1f1e6}-\u{1f1ff}]+/gu) ?? []).some(run => [...run].length % 2));
  /** How many pixels in and around a box are not what they were in the picture before. */
  function changed({x, y, w, h}) {
    if (!before || before.width !== picture.width || before.height !== picture.height) return 0;
    const around = {x:x - 6, y:y - 6, w:w + 12, h:h + 12}, now = pixels(around), last = picture;
    picture = before;
    const then = pixels(around);
    picture = last;
    let n = 0;
    for (let i = 0; i < now.length; i += 4) if (far([now[i], now[i + 1], now[i + 2]], [then[i], then[i + 1], then[i + 2]]) > 40) n++;
    return n;
  }

  globalThis.nativeProbe = {
    tangled, changed, split,
    hold(on) { holding = on; return true; },
    asked:() => asks.map(({what, active, direct}) => ({what, active, direct})),
    /** Answers request `n`, as often as this is called. A file chooser takes [name, text] pairs. */
    answer(n, value) { const one = asks[n]; if (one.tell) one.tell(value); else one.ok(value); return true; },
    camera(n) {
      const canvas = document.createElement("canvas");
      canvas.getContext("2d").fillRect(0, 0, 1, 1);
      const stream = canvas.captureStream(5);
      cameras.push(...stream.getTracks());
      asks[n].ok(stream);
      return true;
    },
    filming:() => cameras.filter(track => track.readyState === "live").length,
    refuse(n) { asks[n].no(new DOMException("The person said no.", "NotAllowedError")); return true; },
    texts, controls, foreign, look,
    /** The texts that are in the picture too. Call `look` first. */
    inked:() => texts().filter(inked),
    drawnIn, part, marked, light,
    /** Every control with what is bright in its box, all from the last picture. */
    lit:() => controls().map(control => ({control, light:light(control)})),
    /** Copies from WebGPU before the browser proved it can copy successive layers. */
    copies:() => copies,
    focus() { const el = document.activeElement; return el && mirrors().some(m => m.contains(el)) ? {kind:kindOf(el), name:nameOf(el), value:el.value ?? ""} : null; },
    said:() => said,
    lay(text) { laid = text; return true; },
    /** Whether that text was copied. Either way, the page hears its keys again. */
    laid() { const done = laid === null; laid = null; return done; },
    /** What a screen reader does to press a control. The browser ignores it for one that is disabled. */
    press(kind, name) { controls(); const el = mirrors().flatMap(m => [...m.querySelectorAll("button, input[type=radio], [role]")]).find(e => kindOf(e) === kind && nameOf(e) === name); el?.click(); return !!el; },
  };
})();
