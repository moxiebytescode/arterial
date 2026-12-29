// The browser's half of web/native/input. A canvas has no keyboard for touch screens, no input methods, no clipboard
// and nothing a screen reader could read, so this gives real elements to fields and text. Blood decides everything
// else: what is shown, which part of it, and whether a key was used. js/adapter.json says where the adapter calls this.
import { EDIT_OP, ROLE } from './abi.js'
import { FACES } from './render.js'

const STATE = 200, DRESS = 201, PIECE = 202
const AREA = 1, SECRET = 2, SHOWN = 4, LONG_LINES = 8, ASLEEP = 16
const RADIO = 12, IMAGE = 13
const EV_SCROLL = 6, EV_KEY = 7, EV_CANCEL = 12, EV_KEY_UP = 18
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
    : c.role === IMAGE ? 'image' : 'button'
const TAGS = { secret: 'input', area: 'textarea', line: 'input', heading: 'h2', text: 'p', image: 'img', button: 'button' }

// Takes what is no control out of the list again, and hands it to the control that it follows.
export function prepare(frame) {
  const controls = []
  let last = null
  frame.used = false
  for (const c of frame.controls) {
    if (c.role === STATE) { frame.scrolled = c.posInSet; frame.used = c.setSize === 1; continue }
    if (c.role === DRESS) {
      const v = c.posInSet
      last.dress = { kind: v & 255, face: (v >> 8) & 255, size: (v >>> 16) / 16, ink: c.setSize, pad: c.rect }
      last.asleep = !!(v & ASLEEP)
      continue
    }
    if (c.role === PIECE) { (last.pieces ??= []).push(c.rect); continue }
    if (c.role === ROLE.textField) {
      const at = c.name.indexOf('\n')
      c.hint = at < 0 ? '' : c.name.slice(at + 1)
      if (at >= 0) c.name = c.name.slice(0, at)
    } else if (c.role === RADIO) c.role = ROLE.switch
    last = c
    controls.push(c)
  }
  frame.controls = controls
  return frame
}

export const matches = (b, c) => b.dataset.kind === kindOf(c)

export function element(c) {
  const kind = kindOf(c)
  const b = document.createElement(TAGS[kind])
  b.dataset.kind = kind
  if (kind === 'heading' || kind === 'text' || kind === 'image') {
    // Only for screen readers. The canvas shows it.
    Object.assign(b.style, { position: 'absolute', top: '0', left: '0', margin: '0', opacity: '0', overflow: 'hidden', pointerEvents: 'none', userSelect: 'none' })
  }
  return b
}

// Sets a property only if it is another one: whatever is set again is read out again.
const put = (at, key, value) => { if (at[key] !== value) at[key] = value }

export function named(b, c) {
  if (c.asleep) return
  const kind = b.dataset.kind
  if (kind === 'heading' || kind === 'text') put(b, 'textContent', c.name)
  else if (kind === 'image') put(b, 'alt', c.name)
  else {
    put(b, 'ariaLabel', c.name)
    if (kind !== 'button') put(b, 'placeholder', c.hint ?? '')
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
        touchAction: 'pan-x pan-y', whiteSpace: d.kind & LONG_LINES ? 'pre' : 'pre-wrap',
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

// Gives an open dialog the name of its first heading.
export function settle(frame, accessOverlay) {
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

const isField = node => node?.tagName === 'INPUT' || node?.tagName === 'TEXTAREA'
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
  // The adapter tells Blood when the page loses the focus, and that ends whatever a key had begun.
  listen(window, 'blur', () => down.clear())
}

const SLACK = 8

// A finger that moves scrolls what lies under it. If nothing there scrolls, it drags, like a mouse.
function touch(surface, send, listen) {
  let pan = null, coast = 0
  const before = surface.style.touchAction
  surface.style.touchAction = 'none'
  const scroll = (phase, dx, dy) => send(EV_SCROLL, PRECISE | phase, Math.round(dx * 16), Math.round(dy * 16))
  const stop = () => { if (coast) cancelAnimationFrame(coast); coast = 0 }
  const mine = e => pan && e.pointerId === pan.id
  listen(surface, 'pointerdown', e => {
    stop()
    if (e.pointerType !== 'touch' || !e.isPrimary || isField(e.target)) return
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, mode: 'wait', vx: 0, vy: 0, seen: surface.scrolled }
  }, { capture: true })
  listen(surface, 'pointermove', e => {
    if (!mine(e) || pan.mode === 'drag') return
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y
    e.stopImmediatePropagation()
    if (pan.mode === 'wait') {
      if (Math.hypot(dx, dy) < SLACK) return
      const frame = scroll(2 << 16, dx, dy)
      if (!frame || frame.scrolled === pan.seen) { pan.mode = 'drag'; return }
      pan.mode = 'pan'
      send(EV_CANCEL)
    } else scroll(3 << 16, dx, dy)
    const ms = Math.max(1, e.timeStamp - pan.at)
    pan.vx = pan.vx * 0.4 + dx / ms * 0.6
    pan.vy = pan.vy * 0.4 + dy / ms * 0.6
    pan.x = e.clientX; pan.y = e.clientY; pan.at = e.timeStamp
  }, { capture: true })
  const end = e => {
    if (!mine(e)) return
    const p = pan
    pan = null
    if (p.mode !== 'pan') return
    let seen = scroll(5 << 16, 0, 0)?.scrolled
    // A finger that rested before it was lifted throws nothing.
    if (e.type === 'pointercancel' || e.timeStamp - p.at > 60) return
    let last = performance.now()
    const glide = now => {
      const ms = Math.max(1, now - last)
      last = now
      const fade = Math.exp(-ms / 325)
      const frame = scroll(3 << 19, p.vx * ms, p.vy * ms)
      p.vx *= fade; p.vy *= fade
      if (!frame || frame.scrolled === seen || Math.hypot(p.vx, p.vy) < 0.02) { coast = 0; return }
      seen = frame.scrolled
      coast = requestAnimationFrame(glide)
    }
    coast = requestAnimationFrame(glide)
  }
  listen(surface, 'pointerup', end, { capture: true })
  listen(surface, 'pointercancel', end, { capture: true })
  return () => { stop(); surface.style.touchAction = before }
}

// An area scrolls before what is around it does.
function wheel(surface, listen) {
  listen(surface, 'wheel', e => {
    const b = e.target
    if (b.tagName !== 'TEXTAREA') return
    const can = (d, at, room) => d < 0 ? at > 0 : d > 0 && at < room - 1
    if (can(e.deltaY, b.scrollTop, b.scrollHeight - b.clientHeight) || can(e.deltaX, b.scrollLeft, b.scrollWidth - b.clientWidth)) e.stopImmediatePropagation()
  }, { capture: true, passive: true })
}

export function listenTo(surface, send, listen, cleanups) {
  const tell = (...a) => { const f = send(...a); if (f) surface.scrolled = f.scrolled; return f }
  keys(surface, tell, listen)
  cleanups.push(touch(surface, tell, listen))
  wheel(surface, listen)
}
