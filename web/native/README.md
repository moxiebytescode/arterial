# The native desktop

Blood draws the whole desktop on a canvas with its own `ui`, through the `ui.web` adapter at the commit in
`package.lock`. The browser supplies the canvas, keyboard, clipboard, files, storage and network.

**Status:** the package and its message exist. The loop, the exports, the bundle and the page described below are
being built, and no page uses them yet.

## Views

- A pane is `fn(s: arterial.web.Shell, mut v: ui.View<Msg>, …)`, with its own state and the inside `size: ui.Size` of
  its window as further arguments. It reads and draws. Nothing else happens in it.
- What somebody does comes back as `Msg.Act { name, arg }`. The loop keeps messages until the step is over, runs them
  in order, and then draws again.
- A package with a message of its own is mounted with `v.scope(key, wrap, body)`. It never names `arterial.native`.
- The loop holds one state per pane and community beside its `Shell`. The gate has one for the page, since it runs
  before there is a `Shell`.

## Who gets a message

| Name | Goes to |
| --- | --- |
| starts with `chat-` | the chat state |
| starts with `dialog-` | the dialogs |
| `appoint` | the chat state, as `chat-appoint` |
| `invite`, `saved-invites` | the dialogs, as `dialog-invite`, `dialog-saved` |
| `pick-import`, `pick-encrypted` | the browser part of Files |
| anything else | `Shell.handle`, as today |

Apps, the desktop's frames and the gate have messages of their own.

## What the browser must do

1. A state that wants something from the browser returns it from `take_order`, as a value that `std.json.encode` takes.
2. The loop drains the orders of every area right after a step, and passes them to `nativeOrders.<area>(order)`. That
   runs in the call stack of the press that caused it, without a frame, timer or `await` in between, so file choosers,
   the clipboard and passkeys still have the user's gesture.
3. The answer goes back with `nativeTell("<area>", news)`, at any later time. The loop hands it to the state's `tell`
   and draws again.

An order never calls into Blood while Blood is running. Areas: `gate`, `chat`, `files`, `dialog`, `shell`.

## Places that the browser fills

The numbers are in `message.blood`: composer 1, source editor 2, picture 3, camera 4. Declare them with `v.surface`.

## Files

- The loop, the exports in `web/wasm/native.blood`, `web/native/bundle`, the changes to the pinned adapter and the
  canvas fonts belong together. Each change to the adapter is a replacement that has to match exactly once.
- Browser parts of a pane are `web/native/js/<area>.js`.
- `web/native/bundle [OUT.html]` will write `build/native.html`, and never `build/arterial.html`.
