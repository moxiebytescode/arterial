// The browser's half of web/native/input. A canvas has no keyboard for touch screens, no input methods, no clipboard
// and nothing a screen reader could read, so this gives real elements to fields and text. Blood decides everything
// else: what is shown, which part of it, and whether a key was used. js/adapter.json says where the adapter calls this.
import { A11Y_FLAG, EDIT_OP, ROLE } from './abi.js'
import { FACES } from './render.js'

const STATE = 200, DRESS = 201, PIECE = 202, CLOSE = 203
const AREA = 1, SECRET = 2, SHOWN = 4, LONG_LINES = 8, ASLEEP = 16
const RADIO = 12, IMAGE = 13
const GROUPS = { [ROLE.list]: 'list', [ROLE.listItem]: 'listitem', [ROLE.group]: 'radiogroup' }
const EV_MOVE = 3, EV_SCROLL = 6, EV_KEY = 7, EV_CANCEL = 12, EV_KEY_UP = 18
const PRECISE = 0x400000, REPEAT = 16
const BULLET = '•'
// A flag of a button that opens something, also while that is closed. The same as in web/native/look.
export const EXPANDABLE = 64

const bytes = text => new TextEncoder().encode(text).length
const length = text => [...text].length

const kindOf = c =>
  c.dress ? (c.dress.kind & SECRET ? 'secret' : c.dress.kind & AREA ? 'area' : 'line')
    : c.role === ROLE.textField ? 'line'
    : c.role === ROLE.heading ? 'heading'
    : c.role === ROLE.label ? 'text'
    : c.role === IMAGE ? 'image' : c.role === RADIO ? 'radio' : GROUPS[c.role] ?? 'button'
const TAGS = { list: 'div', listitem: 'div', radiogroup: 'div', radio: 'input', secret: 'input', area: 'textarea', line: 'input', heading: 'h2', text: 'p', image: 'img', button: 'button' }

// Takes what is no control out of the list again, and hands it to the control that it follows.
export function prepare(frame) {
  const controls = []
  const open = []
  let last = null
  frame.used = frame.dragged = false
  for (const c of frame.controls) {
    if (c.role === STATE) { frame.scrolled = c.posInSet; frame.used = !!(c.setSize & 1); frame.dragged = !!(c.setSize & 2); continue }
    if (c.role === DRESS) {
      const v = c.posInSet
      last.dress = { kind: v & 255, face: (v >> 8) & 255, size: (v >>> 16) / 16, ink: c.setSize, pad: c.rect }
      last.asleep = !!(v & ASLEEP)
      continue
    }
    if (c.role === CLOSE) { open.pop(); continue }
    if (c.role === PIECE) { (last.pieces ??= []).push(c.rect); continue }
    if (c.role === ROLE.textField) {
      const at = c.name.indexOf('\n')
      c.hint = at < 0 ? '' : c.name.slice(at + 1)
      if (at >= 0) c.name = c.name.slice(0, at)
    }
    last = c
    controls.push(c)
    c.group = open.at(-1)
    c.group?.inside.push(c)
    if (GROUPS[c.role]) { c.inside = []; open.push(c) }
  }
  frame.controls = controls
  return frame
}

// Where each element belongs, asked for one control after another, in the order of reading. The answer is the element that
// has to follow it. The one with the keyboard stays, and the others go around it: taking it out of the page would close
// the keyboard of a phone. What is about to go counts as gone.
export function order(controls, nodes) {
  const live = new Set(controls.map(c => nodes.get(c.id)))
  const last = new Map()
  return (host, b) => {
    const before = last.get(host)
    if (b.parentNode === host || !b.isComposing?.()) last.set(host, b)
    if (b === document.activeElement && b.parentNode === host) return b
    let next = before ? before.nextSibling : host.firstChild
    while (next && !live.has(next)) next = next.nextSibling
    return next
  }
}

export const matches = (b, c) => b.dataset.kind === kindOf(c)

export function element(c) {
  const kind = kindOf(c)
  const b = document.createElement(TAGS[kind])
  b.dataset.kind = kind
  if (kind === 'radio') {
    // The browser's own radio buttons: one stop for Tab, arrows between them, and "1 of 2". The canvas shows them.
    b.type = 'radio'
    Object.assign(b.style, { position: 'absolute', top: '0', left: '0', margin: '0', padding: '0', border: '0', appearance: 'none', background: 'none', boxShadow: 'none', pointerEvents: 'none' })
  }
  if (c.inside) b.setAttribute('role', kind)
  if (c.inside || kind === 'heading' || kind === 'text' || kind === 'image') {
    // Only for screen readers. The canvas shows it.
    Object.assign(b.style, { position: 'absolute', top: '0', left: '0', margin: '0', opacity: '0', overflow: 'hidden', pointerEvents: 'none', userSelect: 'none' })
  }
  return b
}

// Sets a property only if it is another one: whatever is set again is read out again.
const put = (at, key, value) => { if (at[key] !== value) at[key] = value }

export function named(b, c) {
  c.element = b
  put(b, 'id', `blood-${c.id.toString(16)}`)
  if (c.asleep) return
  const kind = b.dataset.kind
  if (kind === 'heading' || kind === 'text') put(b, 'textContent', c.name)
  else if (kind === 'image') put(b, 'alt', c.name)
  else {
    put(b, 'ariaLabel', c.name)
    if (kind === 'radio') {
      put(b, 'name', `blood-${c.group?.id.toString(16)}`)
      put(b, 'checked', !!(c.flags & A11Y_FLAG.checked))
    } else if (isField(b)) put(b, 'placeholder', c.hint ?? '')
  }
}

function dress(b, c) {
  const d = c.dress
  if (d) {
    const [left, top, right, line] = d.pad
    const area = !!(d.kind & AREA)
    const ink = d.ink >>> 0
    const s = b.style
    const font = (FACES[d.face] ?? FACES[0]).replace('{s}', String(d.size))
    const look = [font, left, top, right, line, ink, d.kind & (AREA | LONG_LINES)].join()
    if (b.look !== look) {
      b.look = look
      const color = `rgb(${ink >>> 24} ${(ink >>> 16) & 255} ${(ink >>> 8) & 255} / ${(ink & 255) / 255})`
      Object.assign(s, {
        position: 'absolute', top: '0', left: '0', margin: '0', border: '0', background: 'transparent',
        boxSizing: 'border-box', minWidth: '0', resize: 'none', pointerEvents: 'auto', userSelect: 'text', borderRadius: '0',
        font, color, padding: area ? `${top}px ${right}px ${top}px ${left}px` : `0 ${right}px 0 ${left}px`,
      })
      if (area) Object.assign(s, {
        lineHeight: `${line}px`, overflow: 'auto', overflowWrap: 'break-word', tabSize: '4', scrollbarWidth: 'thin',
        touchAction: 'none', whiteSpace: d.kind & LONG_LINES ? 'pre' : 'pre-wrap',
      })
    }
  }
  // Windows in front of the field are painted on the canvas below it. What cuts the field would cut an outline around it.
  const [x, y] = c.rect
  const clip = !c.pieces ? '' : `path("${c.pieces.map(([a, o, w, h]) => `M${a - x} ${o - y}h${w}v${h}h${-w}z`).join('')}")`
  if (b.clip !== clip) { b.clip = clip; b.style.clipPath = clip; b.style.outlineOffset = clip && '-2px' }
}

// A password. The element holds what was typed into it. Blood shows its characters only on request, so the element
// sends its whole value each time, and is told only how long the value is.
function bindSecret(b, id, commit) {
  let rev = 0n, seen = -1, known = 0, stale = false, sending = false
  Object.assign(b, { type: 'password', autocomplete: 'new-password', spellcheck: false, autocapitalize: 'off' })
  let composing = false
  b.isComposing = () => composing
  const send = () => {
    sending = true
    try { commit(id, EDIT_OP.paste, 0, known, b.value, rev) } finally { sending = false }
  }
  // Bullets that stand for a value from elsewhere cannot be edited one by one.
  b.onbeforeinput = () => { if (stale) { stale = false; b.value = '' } }
  b.oncompositionstart = () => { composing = true }
  b.oncompositionend = () => { composing = false; send() }
  b.oninput = () => { if (!composing) send() }
  const sync = (c, frame) => {
    if (!c.dress || c.asleep) return
    known = bytes(c.value)
    if (frame.focus === id) rev = frame.focusRev
    const other = seen !== c.posInSet && !sending
    seen = c.posInSet
    const shown = !!(c.dress.kind & SHOWN)
    if (shown) {
      put(b, 'value', c.value)
      stale = false
    } else if (c.value === '') {
      put(b, 'value', '')
      stale = false
    } else if (other || length(b.value) !== length(c.value)) {
      put(b, 'value', BULLET.repeat(length(c.value)))
      stale = true
    }
    put(b, 'type', shown ? 'text' : 'password')
  }
  sync.rev = () => rev
  return sync
}

// How far each area was scrolled, for when it comes back.
const scrolls = new Map()

export const binder = (c, upstream) => (b, id, commit, settled) => {
  const kind = b.dataset.kind
  const inner = kind === 'secret' ? bindSecret(b, id, commit) : upstream(b, id, commit, settled)
  let fresh = kind === 'area'
  if (fresh) b.onscroll = () => { if (b.isConnected) scrolls.set(id, [b.scrollLeft, b.scrollTop]) }
  const sync = (now, frame) => {
    if (now.rect) dress(b, now)
    if (!now.asleep) inner(now, frame)
    if (fresh) {
      fresh = false
      const at = scrolls.get(id)
      if (at) queueMicrotask(() => { [b.scrollLeft, b.scrollTop] = at })
    }
  }
  sync.rev = inner.rev
  return sync
}

const attribute = (b, name, value) => { if (b.getAttribute(name) !== value) b.setAttribute(name, value) }

// The adapter needs all elements side by side. So a list says which of them are its rows, and a row what is in it.
function group(controls) {
  for (const c of controls) {
    if (!c.inside) continue
    attribute(c.element, 'aria-owns', c.inside.map(x => x.element.id).join(' '))
    if (c.role !== ROLE.listItem) continue
    attribute(c.element, 'aria-posinset', String(c.posInSet))
    attribute(c.element, 'aria-setsize', String(c.setSize))
  }
}

// A long list draws only the rows near what is in view. A row that is scrolled away takes the focus with it, and Tab
// would begin again at the top of the page. `here` is the row with the focus, `gone` says that it was taken away, and
// `rows` are what there is now.
let here = null, gone = false, rows = []
function follow(frame) {
  const on = frame.controls.find(c => c.id === frame.focus)
  if (on) {
    let c = on
    while (c && c.role !== ROLE.listItem) c = c.group
    here = c ? { list: c.group.id, at: c.posInSet } : null
    gone = false
  }
  rows = frame.controls.find(c => here && c.id === here.list)?.inside.filter(c => c.role === ROLE.listItem) ?? []
  if (frame.focus) return
  if (!rows.length || (!gone && rows.some(c => c.posInSet === here.at))) here = null
  gone = !!here
}
// The first or the last control of the row that is nearest to the one that had the focus.
function nearest(back) {
  const all = c => c.inside ? c.inside.flatMap(all) : c.element.tabIndex >= 0 && !c.element.disabled ? [c.element] : []
  const near = rows.filter(c => all(c).length).sort((a, b) => Math.abs(a.posInSet - here.at) - Math.abs(b.posInSet - here.at))[0]
  return near && all(near).at(back ? -1 : 0)
}

// After every drawing. Also gives an open dialog the name of its first heading.
export function settle(frame, accessOverlay) {
  group(frame.controls)
  follow(frame)
  if (!frame.modal || !accessOverlay) return
  const title = frame.controls.find(c => c.overlay && c.role === ROLE.heading)?.name ?? 'Dialog'
  if (accessOverlay.getAttribute('aria-label') !== title) accessOverlay.setAttribute('aria-label', title)
}

// Blood says what is announced. It does not stay in the page, where the reading cursor would find it long after.
export function brief(announcer, region) {
  let timer = 0
  return {
    announce(text, polite) {
      clearTimeout(timer)
      timer = setTimeout(() => { region.textContent = '' }, 2000)
      return announcer.announce(text, polite)
    },
    destroy() { clearTimeout(timer); announcer.destroy() },
  }
}

const KEYS = {
  Backspace: 127, Enter: 13, Escape: 27, ' ': 32, ArrowUp: 63232, ArrowDown: 63233, ArrowLeft: 63234, ArrowRight: 63235,
  Insert: 63271, Delete: 63272, Home: 63273, End: 63275, PageUp: 63276, PageDown: 63277,
}
for (let n = 1; n <= 12; n++) KEYS[`F${n}`] = 63235 + n

const isRadio = node => node?.tagName === 'INPUT' && node.type === 'radio'
export const isField = node => (node?.tagName === 'INPUT' && !isRadio(node)) || node?.tagName === 'TEXTAREA'
export const typed = b => { if (!isRadio(b)) b.type = 'button' }
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

// Blood calls the key for shortcuts Cmd: that is Command on a Mac and Ctrl elsewhere.
const modsOf = e => (e.shiftKey ? 2 : 0) | (e.altKey ? 4 : 0) |
  (isMac ? (e.metaKey ? 1 : 0) | (e.ctrlKey ? 8 : 0) : (e.ctrlKey ? 1 : 0) | (e.metaKey ? 8 : 0))

const EDITS = new Set(['a', 'c', 'v', 'x', 'y', 'z', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])

// The code to send for a key, or 0 if it is not ours.
export function codeOf(e) {
  if (e.key === 'Tab' || e.isComposing || e.keyCode === 229) return 0
  const typed = e.getModifierState?.('AltGraph') && e.key.length === 1
  const bare = typed || !(e.ctrlKey || e.metaKey || e.altKey)
  const key = !bare && e.key.length === 1 ? e.key.toLowerCase() : e.key
  if (isField(e.target)) {
    // Text and moving in it belong to the field. Escape already comes from the adapter.
    if (bare) {
      if (key === 'Enter' ? e.shiftKey : !(key === 'ArrowUp' || key === 'ArrowDown') || e.target.tagName === 'TEXTAREA') return 0
    } else if (EDITS.has(key) || (e.altKey && !e.ctrlKey && !e.metaKey)) return 0
  } else if (bare && (key === 'PageUp' || key === 'PageDown')) return 0
  return KEYS[key] ?? (key.length === 1 ? key.codePointAt(0) : 0)
}

function keys(surface, send, listen) {
  const down = new Map()
  const ours = node => surface.contains(node) || node === document.body
  listen(window, 'keydown', e => {
    if (e.defaultPrevented || !ours(e.target)) return
    const code = codeOf(e)
    if (!code) return
    e.stopImmediatePropagation()
    // Only moving goes on while a key is held. Pressing a button again and again does not.
    if (e.repeat && !e.key.startsWith('Arrow')) {
      if (down.get(e.code)?.used) e.preventDefault()
      return
    }
    const mods = modsOf(e)
    const frame = send(EV_KEY, mods | (e.repeat ? REPEAT : 0), code)
    const used = !!frame?.used
    down.set(e.code, { code, used })
    if (used) e.preventDefault()
  }, { capture: true })
  listen(window, 'keyup', e => {
    const was = down.get(e.code)
    if (!was) return
    down.delete(e.code)
    // A button would take the release of a space bar as another press.
    if (was.used) e.preventDefault()
    send(EV_KEY_UP, modsOf(e), was.code)
  }, { capture: true })
  // After the adapter, which has to hear that somebody uses the keyboard.
  listen(window, 'keydown', e => {
    if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || !gone || document.activeElement !== surface) return
    const to = nearest(e.shiftKey)
    if (!to) return
    e.preventDefault()
    to.focus({ preventScroll: true })
  })
  // The adapter tells Blood when the page loses the focus, and that ends whatever a key had begun.
  listen(window, 'blur', () => down.clear())
}

const SLACK = 8
// After this many milliseconds a finger that rests on text selects some.
const HOLD = 500

// Whether an area has more text that way: further down or to the right for numbers above 0.
function hasMore(b, x, y) {
  const can = (d, at, room) => d < 0 ? at > 0 : d > 0 && at < room - 1
  return b.tagName === 'TEXTAREA' && (can(y, b.scrollTop, b.scrollHeight - b.clientHeight) || can(x, b.scrollLeft, b.scrollWidth - b.clientWidth))
}

// A finger that moves drags what Blood says it took hold of, like a mouse. Anywhere else it no longer presses anything,
// and scrolls what lies under it whenever that has more that way: the text of an area, or the pane. Hearing of a press
// gives a field the keyboard, so on a field the press waits until the finger is lifted without having moved.
function touch(surface, send, listen) {
  let pan = null, coast = 0, swiped = false
  const before = surface.style.touchAction
  surface.style.touchAction = 'none'
  // `text` is the area that scrolls, if one does. Safari scrolls it only by whole pixels, so the rest is kept for later.
  const scroll = (phase, dx, dy, text) => {
    if (!text) return send(EV_SCROLL, PRECISE | phase, Math.round(dx * 16), Math.round(dy * 16))
    const x = Math.trunc(text.x -= dx), y = Math.trunc(text.y -= dy)
    text.x -= x; text.y -= y
    text.area.scrollBy(x, y)
    return { scrolled: `${text.area.scrollLeft} ${text.area.scrollTop}` }
  }
  const stop = () => { if (coast) cancelAnimationFrame(coast); coast = 0 }
  const mine = e => pan && e.pointerId === pan.id
  listen(surface, 'pointerdown', e => {
    if (pan?.mode === 'tap') return
    stop()
    if (e.pointerType !== 'touch' || !e.isPrimary) return
    const press = isField(e.target) ? e : null
    if (press) e.stopImmediatePropagation()
    swiped = false
    pan = { press, id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, mode: 'wait', vx: 0, vy: 0 }
  }, { capture: true })
  listen(surface, 'pointermove', e => {
    if (!mine(e) || pan.mode === 'drag') return
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y
    const field = pan.press?.target
    const begins = pan.mode === 'wait'
    if (begins && Math.hypot(dx, dy) >= SLACK) {
      if (field && field === document.activeElement && e.timeStamp - pan.at > HOLD) { e.stopImmediatePropagation(); pan = null; return }
      if (send()?.dragged) { pan.mode = 'drag'; return }
      pan.mode = 'pan'
      if (field) {
        swiped = true
        // Blood scrolls what is under the pointer, and has not heard of this one.
        const box = surface.getBoundingClientRect()
        send(EV_MOVE, 0, Math.round((pan.x - box.x) * 16), Math.round((pan.y - box.y) * 16))
      }
      pan.seen = send(EV_CANCEL)?.scrolled
    }
    e.stopImmediatePropagation()
    if (pan.mode === 'wait') return
    // What scrolls first goes on until the finger is lifted.
    if (field && !pan.scrolls) {
      const across = Math.abs(dx) > Math.abs(dy)
      if (hasMore(field, across ? -dx : 0, across ? 0 : -dy)) pan.text = { area: field, x: 0, y: 0 }
    }
    const frame = scroll((begins ? 2 : 3) << 16, dx, dy, pan.text)
    pan.scrolls ||= !!pan.text || frame?.scrolled !== pan.seen
    const ms = Math.max(1, e.timeStamp - pan.at)
    pan.vx = pan.vx * 0.4 + dx / ms * 0.6
    pan.vy = pan.vy * 0.4 + dy / ms * 0.6
    pan.x = e.clientX; pan.y = e.clientY; pan.at = e.timeStamp
  }, { capture: true })
  const end = e => {
    if (!mine(e)) return
    const p = pan
    if (p.press && p.mode === 'wait' && e.type === 'pointerup') {
      // A new event, because Firefox does not send one again that was stopped.
      p.mode = 'tap'
      p.press.target.dispatchEvent(new PointerEvent('pointerdown', p.press))
    }
    pan = null
    if (p.mode !== 'pan') return
    let seen = scroll(5 << 16, 0, 0, p.text)?.scrolled
    // A finger that rested before it was lifted throws nothing.
    if (e.type === 'pointercancel' || e.timeStamp - p.at > 60) return
    let last = performance.now()
    const glide = now => {
      const ms = Math.max(1, now - last)
      last = now
      const fade = Math.exp(-ms / 325)
      const frame = scroll(3 << 19, p.vx * ms, p.vy * ms, p.text)
      p.vx *= fade; p.vy *= fade
      if (!frame || frame.scrolled === seen || Math.hypot(p.vx, p.vy) < 0.02) { coast = 0; return }
      seen = frame.scrolled
      coast = requestAnimationFrame(glide)
    }
    coast = requestAnimationFrame(glide)
  }
  listen(surface, 'pointerup', end, { capture: true })
  listen(surface, 'pointercancel', end, { capture: true })
  // A browser may take a short swipe for a tap, and would focus the field.
  listen(surface, 'touchend', e => { if (swiped && e.cancelable) e.preventDefault() }, { passive: false })
  return () => { stop(); surface.style.touchAction = before }
}

// An area scrolls before what is around it does.
function wheel(surface, listen) {
  listen(surface, 'wheel', e => {
    if (hasMore(e.target, e.deltaX, e.deltaY)) e.stopImmediatePropagation()
  }, { capture: true, passive: true })
}

export function listenTo(surface, send, listen, cleanups) {
  keys(surface, send, listen)
  cleanups.push(touch(surface, send, listen))
  wheel(surface, listen)
}
