# The native desktop

Blood draws the whole desktop on a canvas with its own `ui`, through the `ui.web` adapter at the commit in
`package.lock`. The browser supplies the canvas, keyboard, clipboard, files, storage and network.

Run `web/bundle` and open `build/arterial.html`. This is the offline desktop shipped in releases. It offers Standard
communities and includes no Tor network, introduction broker or update source. The [parity inventory](../../docs/native-ui-parity.md)
tracks browser coverage. The earlier HTML interface is a compatibility fixture built with `web/bundle legacy`.

## Changing the running code

The [signed desktop release](../../docs/updates.md) can replace the Wasm core while a profile is open.
The page keeps its browser objects and assigns stable ids to live Blood roots. For a change confined to
function bodies, the linker checks and both directions of the `std.hot` layout probe must agree before
the new code can attach to the running memory. Rename the generation type for a runtime change or a
change in the meaning of an existing layout.

For a different image the host verifies numeric parameter and result types on both sides of the Wasm
boundary. Every imported function must be supported and every existing export must keep its signature.
The host runs constructors in fresh memory. At activation, Blood encodes each
live root using the version in [generation.blood](wasm/generation.blood). Add new held types to the
layout probe and both handoff dispatchers. Register new roots with `Host.root` and retire their page ids
when the underlying boxes are consumed. The version covers field order, enum tags and meaning. Keep
the old encoding when adding derived drawing fields, or bump `HANDOFF_VERSION` for incompatible changes.
The native bundle and desktop publisher check the checkout against the [frozen schema](handoff-schema.cjs).
Build and sign from the same sources. The builder appends a Wasm custom section with the schema digest
and a hash of the compiler output. The publisher rejects a missing, changed or mismatched stamp before
using the signing key. This assumes a trusted builder. The guard covers packed declarations, manual codecs, root dispatch
and the Blood version. It deliberately includes packed types outside the active roots. Review any change
before recording the reported digest. For incompatible changes, add the digest under a new version.
Changes in meaning alone still require human review. Run `web/native/check-handoff-schema` to exercise
the guard against a same-version reply field swap and a drawing-only change.

The new image must read and reproduce the entire encoding. An active file writer blocks migration.

The host tries the initial frame and a dial, then forces a refresh on a disposable copy of the migrated
desktop. Scene cache misses go to a private instance of the built-in conversation view.
A failed trial or a synchronous refusal from another participant leaves the original session running.
Browser calls resume only after the decision. A trusted release can still fail on a later event.

After `web/native/check-preview build/native-test.html`, run `web/native/check-generation build/native-test.html`
with `CHROME` set. It compiles a changed desktop and an incompatible one in temporary files.
`web/native/check-signed-generation build/native-test.html` is the signed half, and `web/native/check-pieces` runs both.
`CASES` picks its candidates, of `same`, `numeric`, `refresh`, `summary` and `unsupported`.
The signed Connections test opens a second member in another tab. The candidate adds a connection
summary to the running dialog and a field to the desktop. The test requires a new memory, then checks
the moved Chat window, the Apps draft, the earlier message and delivery in both directions. The two members are also
paired directly. After the update their tabs no longer hear each other locally, so the messages can only use that
connection, and neither tab may have made another. A copy of the page that ends the connection has to fail. It repeats
the conversation when a state version is unsupported and when the asset change fails after activation.
Both failures must leave the original generation running. The test uses disposable signing keys
and a mock GitHub release. Give the check a second argument to save screenshots there.

## Views

- A pane is `fn(s: arterial.web.Shell, mut v: ui.View<Msg>, …)`, with its own state and the inside `size: ui.Size` of
  its window as further arguments. It reads and draws. Nothing else happens in it.
- What somebody does comes back as `Msg.Act { name, arg }`. The loop keeps messages until the step is over, runs them
  in order, and then draws again.
- A change to a text that a pane holds itself comes back as `Msg.Edit { name, change }`, and goes to the pane's `edit`.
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
| starts with `side-` | the `Side` of the community |
| starts with `notice-` | the page’s `Notices` |
| `copy` | the clipboard, with the argument as the text |
| anything else | `Shell.handle`, as today |

Apps, the desktop's frames and the gate have messages of their own.

## What the browser must do

An answer can come late: after another community came on screen, after a dialog was closed, after the one that asked was
closed or opened again, or twice. `errands.blood` decides who still hears it, and no pane has to.

1. Each opening of a community is a session, and so is the gate. A session's number is never used again.
2. A state that wants something from the browser returns it from `take_order`, as `Ask.Also(order)`, or as
   `Ask.Instead(order)` if it replaces what this pane still waits for. `Ask.Drop` cancels all of that. The order is a
   value that `std.json.encode` takes.
3. The loop drains the orders of the community that was pressed, and calls `nativeOrders.<area>(order, answer)`. That
   runs in the call stack of the press, without a frame, timer or `await` in between, so file choosers, the clipboard and
   passkeys still have the user's gesture.
4. The browser part calls `answer(news)` once, whenever it is done, or `answer.more(news)` first for each step on the
   way. `answer` belongs to that one errand. There is no way to name a community or a pane in it.
5. The loop hands the news to the `tell` of the state that asked, also if its community is not on screen, and draws
   again. News of an errand that is over goes nowhere: answered, replaced, cancelled, or its session ended.

`answer.over()` says whether anybody still listens. A browser part asks it after each `await`, and then stops the camera
or drops the bytes. An order never calls into Blood while Blood is running.

Areas: `gate`, `chat`, `files`, `dialog`, `side`, `shell`. `answer.home` is the community that asked, or nothing for the gate.

## The desktop around the panes

`desktop.blood` draws the wallpaper, bar, communities, windows and dock, and before joining a panel under the windows that
says what the community waits for. `desktop_plan.blood` holds the `Desktop` of the tab: where the parts lie, the window under the hand, how far a
phone's list of communities is pushed along, and what lies over the windows (`Over`: the member's menu, the alerts,
the Tor panel of `tor_panel.blood` or Help, one at a time). `desktop_focus.blood` says where the keyboard goes. Each step:

1. `d.fit(mut s, window, vp, facts)`, before drawing. Without a profile, `d.fit_alone(vp, facts)`.
2. All layers are children of one `v.stack` that fills the scene, in this order: `desktop`, which draws each pane;
   `desktop_over`, which draws the contents of `Over`; dialogs; `desktop_notice`.
3. If `d.takes(name)`, a message goes to `d.act` first. What that returns is routed past the desktop and never to `takes`
   again, which would claim `alert-open` forever. It can be `community`, from a finger on a phone's list. `desk-save` asks
   for `Shell.save_windows`. `Msg.Edit` never goes there.
4. Before a message from inside a pane, `d.front_first(s, app)` brings its window forward.
5. When the messages have run, `d.follow(s, scene, under)`, where `under` is the box of step 2. Its `front` is routed like
   what `act` returns. Its `focus` goes into the surface as `EV_A11Y_ACTION` with `A11Y_ACT_FOCUS`, which draws no ring
   after a press. If a pane or a dialog has a place of its own for the keyboard, that comes after it and wins.
6. If anything changed, `invalidate` the scene. A step without an event draws nothing new by itself.

Before another community comes on screen, `d.leave(mut s)` gets the one that leaves. A window under the hand stays where it
is, and a `desk-save` that comes back is for that community.

While nobody of the community has answered, the dock stays and every app opens. `Shell.opens` says which has its contents:
Settings and Apps, which are about this browser alone, and Chat for somebody who was let in before, with the messages
saved here and nothing to press that would reach the community. The window of any other app says why it is empty.
`Shell.may_do` names what can be done until then, and refuses the rest. `Client.joined` is an answer in this session, and
`Client.kept` that there was one before and no refusal since. A refusal ends both at once and is saved: the dock and
every window go, late answers count for nothing, and nothing can be read after the next unlock either. Models: `waiting_tests.blood` and `desktop_rooms_tests.blood`.

Help dims everything on the layer of the dialogs, because the browser draws the text of fields above the canvas under it.
Nothing behind Help can be reached, and a notice waits until it closes.

`desktop_over` closes with Escape or a press beside it, and the menu with any choice.

A window that comes forward moves to the end of the Tab order, because that is the order of drawing. Tab goes from the
last window to the dock, but Shift+Tab goes from one window to the next one and back, and leaves them only with Tab.

`desktop_tests.blood` replays a model of two overlapping windows and a hand through the pinned `ui.web`, and reads places
and order from the controls that the browser gets. `desktop_rooms_tests.blood` does the same with four more models: a drag
while the community or the size of the screen changes, the keyboard on a wide screen and on a phone, a phone's list of
six communities, and what is said before joining. Each model has at least one broken copy that it catches. Other tests
cover the layout, names and reach at six sizes, keys, edges, notices, which window is painted on top, and the outline of the
wallpaper and its colors, which are opaque so that every browser shows the same. `web/window_places_tests.blood` holds the places to the models of `web/windows_tests.blood`.

## Chat

`chat.blood` draws the pane, `chat_thread.blood` the scene of the signed view, and `chat_composer.blood` what lies below
it. `chat_dialogs` is drawn once at the root, over the windows. There is one `Talk` for each community. The loop:

1. calls `Talk.show(model, scene, now_ms, offset)` before every drawing, and sets `mark`, `has_invites` and `touch`. `offset` is
   `zoneSeconds` of `js/chat.js`: how far the member's clock was from UTC at one time, asked for each message and for now;
2. calls `Talk.watch(win, pane)` after every drawing. If that returns true, it starts again at 1 before the picture goes out,
   at most three times;
3. gives `chat-` acts to `Talk.act`, the edit `chat-draft` to `Talk.edit` and news to `Talk.tell`, each with the `Shell`;
4. calls `Talk.settle` after every `Shell.handle` and when another community comes to the front;
5. then drains `take_order`. `Act`, `Compose`, `ChangeRoom`, `Appoint` and `Focus` are its own work, and `chat_spot` names what
   to focus. It answers `Composed` after a `Compose` and after the act `poll`, and `Changed`, then `Saved` or `Refused`, after
   a change. `Listen`, `SendFile` and `Forget` go to `js/chat.js`.

A button of the signed view comes back as `chat-do`. `arterial.view.deed` looks up what it means now, so a late press does
nothing. Members opens the room editor of the conversation that the deed names, and only for somebody who manages it.

`chat_state_tests.blood` has models of the composer and its files, the room editor with late answers, and the poll form.
`chat_tests.blood` has one of what is on screen in a wide and a narrow window, replayed through the pinned `ui.web`. Broken
copies put a file into the wrong conversation, lose or repeat a message, publish a private room, take the creator out of
one, let a late answer close the next editor, ask a hidden answer and leave a form open.

`chat_keys_tests.blood` has a model of Enter, Shift+Enter and the caret in the composer. It begins with the keys and edits that
Blood gets. Which keys the page passes on is up to `input/js/native.js`: `ui.web` alone keeps Enter in a field to itself.

Only the newest 100 messages are drawn, and 100 more whenever somebody scrolls up to the first. `chat_place.blood` keeps
what they read where it is, or the newest message in view. Best of five optimized native runs on a busy machine, in
milliseconds. A browser was not measured.

| Messages | Drawing all of them | Drawing the newest 100 | Model, scene and a copy, each time |
| --- | --- | --- | --- |
| 100 | 1.4 | 1.2 | 0.2 |
| 1000 | 30.2 | 1.4 | 2.5 |
| 3000 | 72.1 | 5.7 | 7.1 |

`chat_place_tests.blood` has a model of that, turned with a real wheel event, and `chat_time_tests.blood` one of a clock on the
wall while the clocks change in New York, on Lord Howe Island and in Berlin. Each has broken copies that must fail.
`js/check` runs `js/chat.js` in Chrome with the page's `writeFile` and storage, and seven broken copies of it.

## Panes that only tell

`pulse`, `settings`, `alerts` and `profile_menu` draw from a `Side`, one per open community. `notices` draws from the
page’s `Notices`. `help` needs neither, so the gate shows it too. Its text is in `web/guide.blood`, for the page as well.

- Before a drawing, the loop fills in `now_ms`, `ahead` (local time ahead of UTC in minutes, with each date it changes),
  `keys` and `updates` (`Views.standing()`), and once `heart` (`Artwork.drawn()`).
- `take_order` returns a `SideOrder`. `copy` puts `text` on the clipboard and answers `SideNews { ok }`. `allow` asks for
  browser notifications during the press, then calls `Shell.presence` and `outside-on`. `read-lost` clears what
  `Shell.lost` says. Only `copy` has an answer.
- `Notices.show(session)` goes before the first drawing of a community, `end(session)` when it closes, and
  `file(session, shell, before)` after files are done or failed. That last notice can stay when another community comes
  on screen, so it is no status. `Herald.hear_page` gets it from `Notices.page_words`.
- The bell and notice bar share the latest signed result for the desktop and for conversations.
  `Views.standing().reports` names the offered and running releases separately. A failed discovery
  or a check that found nothing changes neither row. Closing the banner leaves the bell unread.
  Opening a row takes the keyboard to Updates in Settings. Reading or dismissing a row clears its
  banner. The page remembers these choices across community switches until it closes.
  Only `Notices.page_words` announces these changes. Settings shows check details as ordinary text.
- For `alert-open`, take `alert_topic(shell, arg)` before `Shell.handle`. Once Chat has its new scene, `alert_focus` gives
  the ids that may get the focus. The first one that the next frame has gets it.
- `side-key-text` is an `Edit` of a field that can’t change. Drop it.

Their tests compare the text with the HTML of the page at every size, press every button, and run `ui.lint_layout`.
Models of two communities’ notices, the key and the heartbeat are replayed through the pinned `ui.web`. Broken copies say a
notice again at each redraw, show it twice after a switch, clear two with one press, take a refused copy for a good one,
hear a late answer and beat while paused. Controls that are scrolled out of view are pressed in a tall frame only. Tab in a
pane that scrolls belongs to `web/native/input`.

## Two approvals before a direct connection

In a Standard community an address leaves only after both people approved what both could read.

1. Once the words or the code are on screen, `Dialogs` orders `meet-shown`, and `js/dialogs.js` calls `session.shown()`.
   A dialog that waits behind another one is not on screen.
2. The button orders `meet-direct`, which calls `session.direct()`. The dialog then shows what `session.note` says.
3. `session.fail(why)` ends it. The person reads `why` if it is a text of `web/introduction.blood`.

`take_orders` needs 32 fresh random bytes on every call, because `HostTalk` makes its secrets from them.

`host_consent_tests.blood` replays a model of both people through the real dialogs and a real `Introduction` on each
side. Its broken copies agree alone, agree before the words are on screen, never say that they are, or say it too soon,
leave a cancelled talk running and lose the reason. `dialogs_test.js` and `dialogs_broken.sh` check the browser part.

`js/dialog_page.js` gives `dialogOrders` the rest of the page. `nativeDialogPage(home)` is its `page`, and
`nativeDialogPlace(home)` reads the facts for `Dialogs.show`. It comes after `portal.js` and `dialogs.js`, before any
profile opens, because it replaces the panel's `devices`. `dialog_page_test.js` and `dialog_page_broken.sh` check it.

`web/native/js/test` runs every `*_test.js` and every `*_broken.sh`, also in `./check` and in CI. It needs no browser.

## Files and Directory

`arterial.web.FilesView` and `DirectoryView` in `web/files_view.blood` say what there is and what can be done.
`files.blood`, `files_inspector.blood` and `directory.blood` only draw it. Both read the `Shell` and hold nothing. The loop:

1. gives `files` the time of `files_view().detail.at` as the member reads it, the offset `scene.scroll_of(files_scroll(s,
   under))` from before each drawing, and `look.is_phone` of the page. Only the entries near that offset are drawn, so it
   draws again after a scroll. `under` is the `v.scope_id()` that the pane is drawn under;
2. puts the text of the act `copy` on the clipboard, for the fingerprint and digest of a file;
3. calls `s.preview_due()` before each drawing. For a key it sends the order `{name:"preview",key}` to `js/files.js`, which
   calls `answer.preview(bytes)`, and `answer.preview(null)` if reading failed or, as a second answer, if the bytes are no
   picture. Both go to `s.show_preview`. `nativePicture.draw` fills `PICTURE_SLOT` with the picture of the community on
   screen, and `nativePicture.clear(at)` drops that of a community that closes;
4. takes `files_before(s)` before a message, and afterwards focuses the first of `files_focus` that the scene has;
5. sends `pick-import` and `pick-encrypted` as `{name,dir,limit}`, the limit in bytes. `js/files.js` saves the file for the
   community that asked, reports what went wrong, and answers without a value.

`files_tests.blood` replays a model of a folder and a file in a wide and a narrow window, and one of a long folder that must
scroll as if all of it were drawn. `directory_tests.blood` has one of the listing and an admin, and measures both panes at
eight widths. `centre_tests.blood` has one of an empty folder in windows of six sizes. `web/files_view_tests.blood` has models of late previews and of a file that waits for a yes.
`e2e/native-files-check` takes `js/files.js` through every way of three steps in Chrome and Firefox. All have broken copies.

## What screen readers hear

`ui.web` makes elements of buttons, checkboxes and fields, with their state. A button that opens something sets
`Press.expandable`, so that it also says when that is closed. Everything else is silent, also a text that a pane marks
as live. So a pane shows what just happened with `look.status`, and the loop has it said:

1. After the last drawing of a turn, the loop gives `look.news(decl)` to its `Herald`, with the session on screen.
2. The `Herald` returns what is new: a text that appeared or changed. It is said once, not with every drawing, and not
   again after another community was on screen. What a session shows when it is first drawn is not news, except the
   community's own notice, `notice_words`: that somebody was removed is new to whoever comes there. If a text
   changed while another community was on screen, it is said when its own comes back.
3. A text that goes and comes back is said again, because something happened again. One that only moves, as notices do
   on a phone, or that comes at two places at once, is said once.
   The answer to a press is an exception. If a second copy or a form that is still wrong ends with the words that are there
   already, the loop calls `Herald.again` with them, and they are said once more. `outcome.blood` finds the words.
4. What the page shows whatever community is on screen, such as a file that failed in another one, is no status. The loop
   gives its words to `Herald.hear_page`, which knows no change of community.
5. A new message is announced in the words of the signed view, `Views.spoken`. `Herald.hear_message` says each once, and
   never an older one after a newer one of the same community.
6. `host_native_say` hands each text to `nativeAnnounce` in the page. That belongs to `web/native/input`. It only touches
   the page, because Blood is still running, and nothing else may put these texts in a live region.

A status never contains a password, a key or an invite. The words would go into the page, where other software reads
them. As a second guard, the loop passes the secrets that are being typed, and the `Herald` keeps a text silent that
contains one of 8 or more characters. A pane that holds such a field has to give them to the loop.

What belongs together is marked on the box around it, first thing in that box: `input.list` with an `input.item` in each
row, and `input.radios` around buttons with `Press.radio`. A pane that draws only some rows tells `input.list` how many come
before them and how many there are. Then a screen reader says "3 of 40", and Tab goes on at the nearest row if the one with
the keyboard was scrolled away. Answers are the browser's own radio buttons: one stop for Tab, and arrows between them.
`lists_tests.blood` compares the panes with the shell, `input/groups_tests.blood` has the model of what is read, and
`e2e/input_rows.blood` that of the lost row. `web/native/input/check` runs all of it in browsers. Each has broken copies.
The input check runs one worker per browser, target (standalone fields or the desktop gate) and part: the steps,
at the gate also the fingers of `e2e/input_swipe.blood`, and each of two shares of the broken copies. `BROWSERS` picks `chrome`, `firefox` or both, and `TARGETS` picks `input`, `gate` or both.
Each worker runs its normal steps and broken copies in separate profiles. The parent waits for
every worker and fails if any phase fails. The scheduler test in `e2e/input_workers_tests.blood`
checks the full set of calls with each phase failing in turn.

## Places that the browser fills

The numbers are in `message.blood`: composer 1, source editor 2, picture 3, camera 4. Declare them with `v.surface`.

## Files

- The loop is `web/native/wasm/exports.blood`, with `turn.blood`, `road.blood` and `gate_room.blood`, which have the tests. Each
  change to the pinned adapter, in `web/native/adapter` and `web/native/input/js/adapter.json`, is a replacement that has
  to match exactly once. Those of the input come first.
- `web/native/js/bridge.js` runs the page: it starts Blood and the canvas, carries orders out, and tells Blood what only the
  page knows. After a fault the canvas starts again without losing what is on it.
- Browser parts of a pane are `web/native/js/<area>.js`.
- `web/bundle native` and `web/native/bundle` write the same desktop to `build/native.html`. Pass `OUT.html` to `web/native/bundle` to choose another path. `web/native/check-build
  [PAGE [CONNECT [CONF]]]` checks it. CONF is the file of the network, and `CONNECT` is what `build/embed network CONF
  [public]` prints. The policy has to be word for word the expected one. The script, each module, the evaluator, the Tor
  client and the network have to be what was built or given, and a page without CONF may have neither of the last two. It
  swaps, cuts, removes and repeats each of them in copies of the page, and each copy has to be noticed for that part.
- `CHROME=... web/native/js/surface-check [PAGE]` puts a button, an input and a textarea over the canvas under every style of
  the page, and fails if one of them would hide what is drawn. The styles of the old page are stronger than those of
  `ui.web`, so `surface.css` has to clear them.
- **Build a Tor preview with `web/native/preview CONF OUT.html`.** CONF is the client file of the public Tor
  network, which is not in the repository. Create then offers Standard and Tor and selects neither, and the page asks no
  online broker. The offline build still offers only Standard.
  `preview` replaces no file. `web/native/check-handoff PAGE CONF public` checks a page that is already there.
  For GitHub updates, use `web/native/preview updates github VIEW.pub.pem desktop DESKTOP.pub.pem CONF OUT.html`.
  Give it two distinct Ed25519 public keys. Check that page with
  `web/native/check-handoff PAGE CONF public updates github VIEW.pub.pem desktop DESKTOP.pub.pem`.
  This checks the keys in their assigned roles and the policy for the repository’s releases and tagged files.
  Without the update arguments the check requires a page with updates disabled.
  `web/native/check-preview OUT.html` does all this with a made-up network on this computer, also in CI, which can never build
  for the public one.
- The page tries Blood’s WebGPU renderer first. Before it draws the desktop, it copies two layers from the
  same texture in one task. Blood checks that the first was opaque and the second transparent. Repeating the
  first layer would hide the words underneath, as seen in Safari. An unavailable device, a failed trial or
  a setup operation taking over three seconds selects Canvas 2D. After a drawing failure the page restarts
  on Canvas 2D with the same Blood state. Reloading allows another trial.
  `drawing_tests.blood` checks the choice against a finite model and catches trusting the first layer alone.
  `check-drawing` checks the guards in builds and handoffs. `CHROME=... web/native/js/paint-check [PAGE]`
  counts pixels in Chat on both paths, destroys a working device and simulates repeated copies. Skipping
  the trial in the simulation must make the words disappear. `PARTS` picks what it looks at, of `words`, `fresh`,
  `first` and `broken`.
- A browser may refuse the fonts of the page. It then draws in its own, and `nativeNarrow` in `bridge.js` makes that as
  narrow as `Type.pitch` counts, or titles lose their ends. WebKit refused the three files of `web/fonts` until they were
  packed again with fontTools, with the same letters and widths. The ellipsis can still come from a wider font,
  so the renderer measures lines containing one against the width Blood reserved. `paint-check` simulates a wide
  ellipsis and damages the fonts to exercise both cases.
- `CHROME=... web/native/js/entrance-check PREVIEW` presses each way into a dialog or panel, in a Standard community that
  opens with a passkey and in one on Tor. PREVIEW comes from `check-preview`. Blood opens no dialog before the page said
  what it knows of the community. It says so while the gate is still there, and `Canvas.known` keeps it until the gate is
  gone. The check stops the clock that would say it again a second later. Deaf buttons have to be noticed.
- `CHROME=... web/native/js/fault-check [PAGE]` makes the drawing fail. The canvas starts again up to three times. `ui.web`
  would let the old one go on beside it, and both would hear each press, so the adapter ends the old one first.
- `CHROME=... web/native/js/voice-check [PAGE]` hears what the loop gives to screen readers. Trouble with files that two
  communities have at once is said once. While the gate shows a link that lets people in, a text with that link in it is
  not said, not by the page either. `Herald.turn` decides both, and `herald_tests.blood` has its model. The page says the
  trouble of a community off screen, and that community says it once more when it comes on screen.
- `web/native/js/chrome.js` drives Chrome for these checks.
