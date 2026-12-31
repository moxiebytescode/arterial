# Verification and browser tests

These results come from one Linux x86-64 virtual machine with 8 cores, Blood 0.0.24, Chrome for Testing 159.0.8154.112 and Firefox 162.0.2, both in headless mode.

Start with the [community guide](baseline.md) for user workflows. See [native browser coverage](native-ui-parity.md) for the canvas desktop and [GitHub checks](#github) for the release process.

## The delivery model

`replay/model.blood` is a finite model of one item. It covers the transport policy, lost and late requests, retries without a limit, restarts of both apps, and members who are revoked and let back in. It calls no core or mailbox code. `blood test replay` does the following:

- **Explores every state.** The model has 22,020 states, and its rules hold in all of them.
- **Takes every transition on the real code.** Two real clients and the real mailbox run on a fake clock, network, and disk. After each step, the test compares them with the model.
- **Keeps a refusal.** Somebody who was refused sends nothing until their app restarts, and after that only the question to come in. Once they are let in, a letter that waited goes out. Whether they were refused is read from the answers, not from what the client says or saves.
- **Runs 100 seeded histories of 400 steps.** Each history has 12 messages, 6 of them with files. Requests overlap, get lost, arrive late, and repeat.
- **Breaks the rules on purpose.** Each break must fail the check:

| Break | Where it was tried |
| --- | --- |
| The stores forget what was received and finished | Model and real code |
| Each retry uses a new id | Model and real code |
| A Tor-only workspace falls back to the gateway | Model and real code |
| The recipient confirms before it saves | Model |
| The sender treats silence as success | Model |
| The node serves a revoked sender | Model |
| A restarted app forgets that it was refused | Model and real code |
| The app sends a letter again that it shows as refused | Model and real code |

**A refused letter can still arrive in one case.** The sender gives up on one copy while it is still travelling, and is told for the next one that the recipient is gone. If the recipient is let back in and the first copy reaches the node after that, the node takes it. The recipient then sees the letter once, but the sender's app keeps showing it as refused, also after a restart. The node takes such a copy only while its time is at most 5 minutes from the node's clock. The model allows this one exception and no other, and two tests record it on the real code. The app has no way yet to remove somebody and let the same member back in, so only the tests get there.

The replay found one bug in the mailbox. After a lost answer and a revoked recipient, a retry was told that an item the node already had was refused. The bug is fixed and has a regression test.

## What the verification results mean

Run these from the project root after installing the pinned compiler with
`./setup`. The normal `./check` includes the Blood tests. These
commands isolate the models and exercise additional generated inputs without
starting Chrome or contacting a network.

```sh
blood=.toolchain/blood-0.0.28/blood
"$blood" test replay tor
"$blood" test tor/transport_tests.blood --seeds 8:16
"$blood" test 'tor.packet boundaries and retransmits preserve the stream' --fuzz 256
```

### Exhaustive checks

- **Windows** in `web/windows_tests.blood`. Five models, each replayed on the real shell and the style sheet it draws.
  - *Order* follows three of the six apps through open, focus, minimize, close, the desktop button and turning into
    a phone and back, in all 148 states and for two choices of three apps. It says which windows lie where, which has the
    focus, what the dock marks and which single window a phone shows. The title of a window can be reached by the
    keyboard exactly when the window can move. Broken copies keep a closed window, ignore a press on a window
    behind, hand the focus to the next one, show every window on a phone, or show none after a minimize.
  - *Steps* says where windows without a place of their own stand. Three open ones never share a step. A broken copy
    counts the open windows instead, and gives one step twice.
  - *Yard* puts one window on a coarse grid and walks it one cell at a time until something stops it. The shell
    computes the same place at once. It covers moving, sizing, maximizing, a smaller and larger browser window, a phone
    and a reload, in 2,610 states. Broken copies leave the desktop, use the place on a phone, forget it, or keep one that
    was canceled. Another test pulls all eight edges every way.
  - *Drag* says what the profile has while a hand holds a window and something else is saved: the place before,
    because the hand can still take the window back. Broken copies save the place under the hand, or keep a canceled one.
  - *Held key* says what the profile has while an arrow key repeats: the old place until the key is up or something
    else is saved. Losing the focus counts as
    the key coming up. Broken copies save at every repeat, never, or not when the focus is lost.

  `e2e/windows.blood` (`windows`, in Chrome and Firefox) uses a real pointer and keys, and checks that Close empties every
  app and Minimize keeps its contents. Nineteen broken copies of the page must each fail at their own step. Among them: two
  steps in one place, a window measured while it opens at 97% of its size, a double press on an edge that maximizes,
  and a save at every key repeat. The model in `e2e/window_keys.blood` gives the way of Tab and Shift+Tab through a title
  bar and into the window behind, and the page takes all 12 transitions. Copies whose title cannot be reached, or whose window
  does not come forward, are caught. A held arrow key must also be saved when Tab takes the focus
  away before it comes up, and a copy that does not listen for that is caught. All this needs a page with the focus, and
  the check fails without it. Firefox starts on a small `data:` page for that reason: on `about:blank` it puts the focus
  into its address bar, and no page opened after that has it, not even in a visible window.

  The page also saves a held key at `blur`, `visibilitychange` and `pagehide`. Both browsers send it these events by hand, one
  at a time and before the key comes up. Each must start one write, and further events or the key coming up no other. Three
  copies that miss one of the events are caught. Such an event shows that the page listens. It does not show that the write
  ends when a browser really hides or closes the page.

  The title and the edges can lie in selected text, which a browser would drag instead of the window. The model in
  `e2e/window_text.blood` has 8 states and 28 transitions: the whole page is selected or not, and a pull of the title, an edge
  or the text itself follows. The page takes them all. One broken copy lets the browser take the window's pointer, and
  one stops every drag of text.

  `e2e/compact.blood` is about small and low windows. It has five models of what must be in view and take a press, and one
  tour through each step of each in the page. Style sheets with one rule broken must fail at the step and with the
  words that the check names.
  - *Small windows*: the list or the conversation in Chat, and the list or the details in Files, at 320 by 240, 320 by 520 and
    960 by 560 pixels. 6 states for each app, and 8 broken copies. The width where one column ends is checked to the pixel.
  - *Short screen*: a file offer and a room at 1280 by 800, 780 by 420 and 780 by 380, maximized or not, in 12 states and 54
    transitions. Nothing is scrolled by the check. `alerts` runs it with two communities and 3 broken copies, and again
    with one community, a longer file name and 1 broken copy.
  - *Writing*: a message, one with a file picked, and a poll, at 320 by 240, 700 by 240 and 960 by 560, in 9 states and 30
    transitions, with 3 broken copies. Chrome repeats the four steps on a phone held sideways, 844 by 390.
  - *Filters*: the buttons of release 3 in a shared and in a private room, in 12 states and 60 transitions each, with 3
    broken copies. All four must be in view after every repaint, and at least 60 pixels must stay for messages.
  - Settings must be a column in the middle when maximized, also at 780 by 380, and scroll to every heading and control when not.

  The tours alone: `blood test arterial.e2e -k "every step of"`. In a browser they are part of `windows`, `alerts` and
  `updates`. Not covered: a file name so long that its card alone fills a low conversation, larger text, Directory and Pulse in
  a low window, and a real phone. At 320 by 240 fewer than 60 pixels are left for messages while a poll is written.

  A window opens at 97% of its size and is drawn whole only at the end of its opening. With little processor time that can
  take more than two seconds. The check lets a window finish opening before it measures it, and does not count that time
  against the two seconds of each step.

  A move is written to the encrypted profile in the background. The check waits for the end of that write before it
  reloads. A copy with a slow disk must pass too. Its windows also stay a pixel short of their size for 700 ms while they
  open. Leaving the page before the write has ended can lose the last move,
  and leaving with an arrow key down can lose the whole run of repeats. The profile then opens with the place before it,
  and the check accepts only those two. A finger drags windows only in `page-desk`. Not covered:
  placement after a switch of community, and all six apps in one model.
- **Blood apps** in `web/apps_tests.blood`. Two models, each replayed on the real shell with answers written by hand as
  `runtime/ABI.md` has them. They run neither the evaluator nor a browser.
  - *BenchRule* says what is on the stage after every button, answer, failure and late answer. Broken copies count a
    late answer, do not tell the worker to stop, lose the state, clear the screen after a failed press, leave
    the worker of an app that failed when the window closes, or only minimize on Close.
  - *Nesting* says in which groups every text stands, for all sequences of up to five calls. Broken copies close
    groups too late or draw rows as columns.
- **Calls that are cut off** in `e2e/cut_off.blood`, part of `windows`. When Firefox shuts down the process of a page that
  was left, it ends the running script without even running `finally`. A call into Blood then never returns, and the
  next event used to run into the workspace that it had taken out. The page now lets nothing enter Blood while a call has
  not returned. The first event it turns away stops the page with the usual message, but in a task of its own, which a
  page on its way out never reaches. The model has every order of events, calls, their ends and leaving. It proves
  that Blood is never entered in the middle of a call, that a sound page turns nothing away, that a page on its way out
  reports nothing, and that any other page says that it stopped. For the last one it assumes that events keep coming,
  that tasks and leaving are not held up for ever, and that a page is kept after leaving at most once. Five broken rules
  are caught: no flag, silence, a report at once, a flag that stays up and one that comes down too early. So are two broken
  callers. A call that is turned away leaves the orders of an earlier call where the page reads them. One caller takes the
  refusal for the answer 0 and follows those again, and the other takes a real 0 for a refusal.

  The page takes five ways through the model. Firefox really ends two calls of a page that is left, and Chrome one of a page
  that stays, with `Runtime.terminateExecution`. In both, an event comes from inside a call and a call fails, and the
  profile opens again after each. A silent copy is caught in both, and one without the flag and one that reports at once
  in Firefox. A leave counts as a cut only if no end is heard for 3 seconds after the call should have ended, and a later
  one still takes it back. The callers that follow orders are the community link, the Tor dialer, its carrier, the tabs' connections
  and the remembered device. Each is asked once with an answer and once with a refusal, with known answers in place of
  Blood's. Nine copies with one wrong line are caught. Not covered: a script that Firefox ends in a page that stays, for
  which there is no command.
- **Half-saved calls** in `e2e/half_saved.blood`, part of `windows`. Blood writes into the page's memory, and all that a call
  wrote is saved together when it returns. The page also saves by itself when a listing or a paired device is forgotten and
  when keys change. After a call that never came back it now refuses to, and stops with the usual message. The model has calls
  of two writes that finish, are cut off or fail, and both kinds of save in between. It proves that half a call never reaches the
  disk, that a finished call does, and that a refusal is reported. Four broken rules are caught.

  In the page a call is ended right after its first write: Chrome cuts it off, and in both browsers one fails there.
  Forgetting a listing, Disconnect, withdrawing consent and a change of keys that waits for the disk must then leave the
  disk as it was, and the profile must open again with everything. Whole calls and the same saves in a sound page must reach
  the disk. A later call saves everything too, so a save of the page's own counts only if its write is queued before the
  change returns. Copies without either guard, one that never saves by itself, one that leaves it to a later save and, in
  Chrome, a silent one and one where only another refused call stops the page are caught. Not covered: a real security key,
  and Forget for a paired device, which needs a broker. It shares its code with Disconnect.
- **Opening again after a page was left** in `e2e/reopen.blood`, part of `windows`. Firefox can keep a page's profile lock for a
  moment after the page is left, if that page is still busy. The checks in `windows` wait up to 10 seconds for it before they press
  Unlock. In both browsers the wait must fail while another tab has the profile, that tab must keep it, and Unlock must say so.
  Then that tab leaves its page, and the waiting tab must open the profile. In Firefox the page that is left stays busy for
  5 seconds, and Unlock pressed without the wait must be refused. Left alone, Firefox often cuts such a page off, and its lock
  goes at once. Two Firefox settings in this check's own profile make the lock stay every time. How often it stays without
  them is not checked. The rule for two tabs is in the model of `web/keys_tests.blood`.
- **Live updates** in `web/updates_tests.blood`, `web/releases_tests.blood`, `web/release_site_tests.blood`
  and `view/migration_tests.blood`. A model that knows only numbers follows checks, late and forged answers,
  damaged files, releases that fail to start, to take the state or to draw, Tor profiles and restarts. It is
  replayed on the real policy. Eight broken copies trust an unsigned or older list, hear a late answer, skip
  the hash or the trial, take old state, drop the release to return to, or ask over Tor. The way chosen
  through three releases is compared with every possible one. The migration model runs the real steps, and
  five broken ones are caught. `e2e/updates.blood` (`updates`, in Chrome and Firefox) replaces releases 1 to 4
  in an open page on a local website while another member writes. The page, draft, filter and connection must
  stay. With Files selected, both browsers follow all six transitions between desktop, portrait and landscape
  in `e2e/filter_sizes.blood`. Files and All must stay within reach. Hiding the row must fail because All is
  unreachable. Seven of its lists are forged, old, damaged, wrong or without a way on. It lets a release fail in its
  migration and while drawing, and opens the profile again. A Tor profile and an ordinary page must not ask.
  Copies of the page that reload, take any list or die with a release are caught. The keys are made for each
  run. `web/reveal_tests.blood` opens notifications about a message and a poll that an earlier filter hides,
  with the real release 3 and state from release 2. Not covered: a release that loops forever, and a real
  website. See [updates.md](updates.md).
- **Scenes**, which releases for the canvas desktop give in place of HTML, in `view/scene_tests.blood` and
  `web/scene_updates_tests.blood`. For 2,208 conversations a scene has the same words, times, actions, button names,
  pressed states and vote shares as the HTML of release 3, and a screen reader hears the same. Nine releases with one
  of these wrong are noticed. A model with its own table of what can be done with a file and a poll checks what the page
  offers. A page that takes any answer and one that keeps old buttons are caught.
  A second model follows both kinds of pages, each with its own signed list. It has the wrong list served in its
  place, the end of support, the chosen filter, rollback, and a release that cannot be shown and has none to go back to.
  Pages that read the other kind's list, take a list for a newer page, start a release unread, leave an earlier answer
  on screen, lose the choice, or do not notice that nothing can be shown are caught.
  In `updates` a page with the real release 10 goes to a real release 11 (`e2e/eleventh`) and back when its scene is
  bad. A copy that asks for the list for HTML is caught. That page has no canvas. What the canvas shows is not covered here.
- **Live links** in `replay/live_link_tests.blood`. A model of who may be handed what, without formats or
  records, is replayed on real invites: before and after the first admin, made by an admin, for Tor, volunteer
  tickets, damaged and forged ones, and one above the size limit. The sender’s offer, its answer and the
  receiver’s preview must name the same invite. It catches a receiver that goes by the old prefix, a rule that
  ignores the signed transport and one that ignores the size. `web/live_invite_tests.blood` checks the 15-minute
  window at its last and first moment and catches an end that is too late or too early.
- **Invite a friend** in `web/friend_tests.blood`. The independent model checks the challenge,
  comparison, local approval, expiry at 15 minutes, replacement and single release. It catches implementations
  that skip proof or approval, or that end too late or too early. The `linktest` scenario below uses a fragment with local WebRTC
  and one scanned QR with simulated Tor. It checks hide and resume, matching words, a declined
  Standard request, receipt, and saving a guest profile without management rights.
  These fixtures exercise browser behavior with synthetic data. They do not validate public
  connectivity, a physical camera, messaging app link handling or cryptographic security.

- **Tor invitation and profile handoff** in `tor/handoff_tests.blood`. The models catch keeping
  a temporary address after closing and handing an entry connection to the wrong ticket.
  They check both clocks, a lost volunteer, expiry of the signed directory, repeat attempts
  and preservation of the other hosted addresses. A separate model checks the old circuit's
  cleanup deadline and remote close, and catches tearing down alongside the receipt.
  `tor/calls_tests.blood` lets a simulated relay discard queued data on circuit destruction.
  Both clients run the real stream code. The host receives exactly the receipt before closure
  and receives nothing with the old premature teardown.
  The five-state model in `e2e/receiver.blood` covers the local key, Tor availability and
  cancellation. Chrome and Firefox replay 32 startup sequences against the page with a
  controlled client, including a deliberately premature key notification.
  The browser `linktest` retrieves an existing
  guest ticket, compares the bytes and checks that changing the preview ends the connection.
  Run `web/check tor "handoff resend"` with the private Snowflake fixture for two independent
  browser profiles. Both scenarios require an actual chat delivery, a single Tor start per tab
  and no extra receiver service. The resend scenario also checks the roster and original ticket.
  The community driver accepts a loopback page URL in place of the page directory for these two
  scenarios to exercise the hosted link option. Its test-only timestamps are relative to each
  page's own clock. Subtract the guest's first `friendAction` from its first `directory` to
  measure Request to Tor ready. Count offers and distinguish an explicit empty pool from
  a broker error. The invitation and Save measurements use the driver's clock.

- **Introductions in a Standard community** in `e2e/introduction.blood`. The model has two members who look for each other over
  Tor and then connect directly. Each must ask. Tor may live only while its member looks, a broker may never be asked, and
  a wait that ends must say so. Two devices that cannot reach each other directly must both hear of it and be able to try again.
  Broken copies connect before consent, ask a broker when Tor breaks down or when the time is over, keep Tor after the
  introduction or after a cancel, stay silent at the end, or stay stuck on a connection that failed.
  The browser part `introduction` (Chrome and Firefox, in `./check`) takes every step of the model in two tabs of the real page. Only the
  Tor client is a stand-in, so the test decides when both can meet. It runs the page as deployed, and a copy that also
  knows a broker, which must stay unused. A member who reloads and asks again must reach the one who still waits. Friend invites and device links are checked as well: until
  both people have said that the words or the codes match, in either order, neither tab may have made a direct connection. A refusal by either side, a late approval and a Tor that never comes must leave none.
  A 15-minute link shows nothing to share until callers can find its address, says so when they no longer can, and brings the exact invite twice with no direct connection at all.
  These links ask Tor for an address of one use, which leaves no record in the browser.
  `web/check tor introduction` repeats this with two browser profiles on the private Tor network, in Chrome and Firefox. After the introduction it
  kills the only volunteer and sends messages and a 400,000-byte file, so they cannot have used Tor. It then disconnects, tries again
  without a volunteer, cancels, and connects with codes exchanged by hand. Public STUN addresses are recorded, never used, and fail the check.
  `web/check tor links` does the same for the other two links. A 15-minute link starts with no volunteer, so nothing may be shown to
  share until one is there and the address is published; it then brings the exact invite with no direct connection. A device link connects only after
  phone and desktop have both approved.
  Ten copies of the page with one rule taken out must each fail at their own step: another introducer, a broker when Tor breaks down, Tor
  that stays, a public STUN server, an inviter, a guest, a desktop and a phone whose page each agrees by itself, a 15-minute link shown while nobody can find its address, and a guest who keeps Tor after one.

- **A field above a phone's keyboard** in `e2e/native_steady.blood`. The model says which part of the page can be seen with the
  keyboard down, up, or up with the page moved under it, on a phone upright and on its side, and when the bar and dock give
  way. Meanwhile the composer gains and loses the focus, and controls before it come, go and change places. A focused composer
  must be inside the visible part once the page is drawn, must not move without something happening, and must never be
  taken out of the page. Broken copies keep the surface as high as the page, leave the bar and dock to a timer, or insert
  the composer again. The part `page-steady-walk` takes every action in every state on the real page. It also runs the page's own
  rule for the order of its controls on every change of up to three controls around the focused one.
  `page-steady` and `page-steady-bare`, which has no `moveBefore`, watch the composer, a dialog and the gate frame by frame:
  in view after 200 ms, then still for 2 seconds. Three broken pages must each fail for their own reason.
  `web/native/gate_try_tests.blood` follows a password while it is tried: its field stays, takes what is typed, and
  never offers the profiles of an earlier password. After a refusal the next letter begins another password. Broken copies
  cover the form, drop letters, offer the wrong profiles or add to the refused password.
  `web/native/gate_place_tests.blood` puts the gate at the top above a keyboard, so that a refusal does not move the field, and
  `web/native/input/reach_tests.blood` scrolls a field back into view when the surface gets smaller.
  **No software keyboard and no physical iPhone was used.** The checks set `visualViewport` themselves in Chrome and
  Firefox. They reproduce the defects found in the page, and say nothing about what Safari does on its own.

- **A finger on a form that scrolls** in `e2e/input_swipe.blood`. The model has every start (blank, a button, a field of one line,
  an area), every place of the area's text and of the pane around it (no room, top, middle, end), and a tap, a swipe either
  way or one that goes sideways first. It proves that at most one of the two scrolls, that one does if either has room that way, that the text goes before the
  pane, and that a swipe never focuses a field while a tap does. Broken copies leave out fields, let the pane go first, scroll both, or
  focus as the finger comes down. `web/native/input/check` with `TARGETS=gate` tries all 112 touches on the Join form in Chrome and Firefox
  and compares each with the model. At 390 × 640 it swipes from every field of the Create form there and back, looks where a tap puts
  the caret, and reaches the last control from fields above a simulated keyboard. Six broken pages must each fail at
  their own step. The one whose short swipe still counts as a tap runs only in Chrome, because Firefox's simulated finger does not tap then.
  A form is always two pixels higher than its window, also with room to spare. The check does not count that as scrolling.
  **No physical iPhone was used.** What Safari does with a finger that rests on text or drags the ends of a selection is unknown.

- **A finger that changes its direction** in the same file. The model *Hand* follows one touch on a blank place, a button or a
  handle, in a pane without room or at its top, middle or end, through any number of movements: within a tap, sideways, up and down.
  It proves that a touch that moved never presses while a tap does, that whatever nothing took scrolls as soon as there is room
  that way, also after movements that scrolled nothing, and that a handle drags from its first movement and never scrolls. It
  assumes that the finger stays over the same pane. Broken copies lock the touch once a movement scrolls nothing, press after a
  movement, ignore taps, or scroll at a handle. The step `hand` of `web/native/input/check` makes all 187 touches of up to two
  movements on the stand in Chrome and Firefox and compares how far the pane went, what was pressed and where the drag ended.
  Copies of the page with the lock, and with a press after a movement, must each fail for that. At the gate the step
  `turns` swipes sideways or down and then up on the Create form, and leaves **Generate password** unpressed under a finger that moved.
  In `page-desk` a finger moves a window by its title and widens it by its edge. The model of the phone's list of communities in
  `web/native/desktop_rooms_tests.blood` also has a finger that goes up or down on a community. It must not
  open it, and a broken copy does.
  There is no slider in the page. **No physical phone was used.**

- **Leaving a request for a passkey** in `web/native/key_wait_tests.blood`. The model has a first and a second request, saving,
  open, Cancel, a new try and answers that come late. It proves that only the current attempt saves or opens, and that
  every wait for a passkey can be left at once. That a wait ends is proved only if the person presses Cancel. The model is replayed on the drawn
  gate at Create, Join, Link a device and Unlock, and on Unlock keys, with a browser that ignores being told to give up.
  Models without Cancel, that take a late answer, or whose Cancel waits for the browser each fail for their own reason, and so do
  copies of the page's state that do the same, empty the form or stay silent. `web/passkeys_check.mjs` checks the two
  requests, taking them back and the ten seconds with the module of the page. `e2e/gate_leave.blood`, part of `e2e/gate-check`, does all of it in Chrome on the
  real page, and compares the saved profiles before and after. Its answers are made in the page. **Safari with Touch ID is
  untested**: these checks show that the wait is never a dead end, and nothing about why a browser would not answer.

- **Friend links on the native desktop** in `e2e/native_tor.blood`. Run `web/check tor "canvasmeet canvastor"` with the private
  Snowflake fixture. Chrome and Firefox each open two profiles. The model tracks what each person sees, who has approved,
  when a direct connection is allowed and which messages each person has read. Both people compare the same three words.
  In `canvasmeet` either person can approve first. The other can still refuse. Once both approve and the guest joins,
  they chat both ways over a direct connection with Tor closed. In `canvastor` only the inviter approves and the devices
  must never connect directly. Each part checks a decline and a cancellation before joining.
  The model tests include early connections, exposure on Tor, an invite after refusal, a lost cancellation and a missing
  message. The browser checks also run altered pages that approve automatically or omit the guest’s cancellation.

- **Link a device** in `replay/membership_tests.blood`. The phone model checks a valid creator transfer,
  a wrong network, a volunteer ticket, roster updates, management attempts and reopening. It catches a
  broken copy that makes the phone a second writer. A separate test follows an admin edit from both
  a linked creator and a linked admin and compares the exact signed packet.
  The approval model in `web/device_link_tests.blood` checks expiry, replacement and single release
  against the Blood transitions and catches both skipped approval and a listener that stops when hidden.
  The browser scenario feeds QR pixels through a synthetic camera, hides and restores the desktop QR,
  checks that the approval dialog returns from the background, compares the codes and checks that
  preview waits for approval and imports the profile. Standard uses local WebRTC with simulated signaling.
  The Chrome passkey test keeps a virtual authenticator across fresh test storage, checks that a claimed key
  is refused, then saves and reopens a linked profile with the same credential. The key ownership model
  in `web/keys_tests.blood` covers the shared availability rule and rejects a key taken from another profile.
  The simulated Tor case also checks reopening and message delivery. Offline coverage checks that no QR appears, pastes the encrypted code and rejects a wrong key.
  Run the scenario alone with
  `build/baseline "$browser" "$PWD/build/legacy.html" "$dir" linktest` after building the browser fixtures.

- **Files** in `web/files_tests.blood`. The one-part model tracks consent, the return address, the hash list, a failed write, retry and reload. A separate check tries all 16 combinations of owner and reader access at publication and at download. It drives the real file request, authorization, sealing, storage and decoding code. Broken copies send without a request, send to a helper as well, keep a damaged part or count a failed write. The three-member browser check observes the third tab’s incoming traffic, profile writes and part store. It also forces a storage failure and retries. The preparation model in `web/web_tests.blood` changes conversations, folders, windows, communities and access before finishing. It catches copies that use the current view, change the selection, lose progress or expose a fingerprint. The browser holds the second part while the sender opens another chat and community, then checks the original offer and the new draft.
- **The browser's database** in `pkg/indexeddb/indexeddb_tests.blood`. The model has several saves and reads on the way, two
  databases, a browser that commits, refuses, ends without a reason, repeats itself or closes, and an order when too much
  waits. The real package follows it. Six broken copies save half, report before the commit, tell twice, take another
  database's news, take orders after the end, or forget who waits. `pkg/indexeddb/example/check` runs an app of its own in two
  tabs of Chrome and Firefox and `indexeddb.js` alone, and closes tabs and kills the browser in the middle of saves. Eight
  broken copies of the script must be caught. A separate test lists 0 to 3 records with every limit from 0 to 4, and catches one
  that hands a limit of 0 to the browser, which takes it for none.
- **Limits of the packages** in the tests of each of the four. A small model has an order just below, at and above each limit
  in the README. The real package follows it, and copies with one limit moved by one, in either direction, do not.
- **Arterial's records** in `web/storage_tests.blood`. The model has a profile that is created and saved while saves are
  refused, and says what opens again. Four broken copies write over somebody's profile, go on after a refusal, believe a save
  too early, or do not hear a closed database. `web/native/js/storage_test.js` breaks
  Blood in the middle of an answer, and every order of the page still has to end. On the current desktop `page-storage` does this with the real page, see
  [native-ui-parity.md](native-ui-parity.md).
- **A failed attachment** in `web/web_tests.blood`. The model follows two conversations and a second community while a file is saved,
  fails, returns and is sent again. The draft keeps its For all choice and waits in memory until its own conversation is on
  screen. It returns once, only to an empty composer, and is dropped if the member lost the room. Another file starts as Download.
  Broken copies forget the choice, lose the draft, use the conversation on screen, overwrite a newer edit, restore behind
  another community, keep it without access or restore it twice. `e2e/drafts.blood` (`drafts`, in Chrome and Firefox) forces a full disk, an
  abort whose `tx.error` is null and a failed erase in the page. It checks Accept and Decline in the second member’s tab after the retry.
  Seven edited pages must each fail at their own step. The `switching` part fails a write behind another community.
  Locking or reloading the page forgets a waiting draft.
- **Files on several devices** in `web/shelves_tests.blood`. The owner and the reader have two devices each, and a helper
  is connected. The owner’s devices come and go while three devices ask for one file. Requests and answers cross the real
  connections in `web/peers.blood` and use the real authorization, sealing and storage code. Broken copies ask only the
  owner’s first device, ask everyone, fill the reader’s other device, or keep the file from the owner’s own. A second model checks that a busy
  device keeps only a reader’s newest request for a part. Its broken copy keeps the old ones. The choice of the next file in
  `web/wasm/files.blood` is reached only by the browser checks. The `devices` part of
  the Standard checks and the `mesh` part of the Tor check close the first device and finish from the second, in Tor with a file half way.
- Run `web/check tor tabs` for the transfer and reload checks in Chrome and Firefox on the private Tor network.
- Run `web/check files` separately to transfer 256 MiB between Chrome profiles, reject one byte more, lock and reload partway through, send chat and compare the saved plaintext byte for byte. It reports elapsed times, renderer peak resident memory and the browser’s storage estimate.
  In one run with other checks active, import took 131.1 seconds and the transfer including reload took 131.8 seconds. A chat message arrived in 207 ms. The highest renderer readings before export were 230,884 KiB for the owner and 233,276 KiB for the reader. These are process high-water marks sampled before reload and at completion, excluding browser services and the export. The plaintext matched the input. During the separate 4 MiB Tor check, chat arrived in 291 ms in Chrome and 168 ms in Firefox. These are single observations, not latency bounds.

- **Notification drawer** in `web/alerts_tests.blood`. The model follows messages and a question, a file offer in a direct
  conversation or a poll in a room, while the person reads, dismisses, opens, answers, switches community and reloads. After each step it
  compares the drawn rows, their state and the bell’s count with the real `Shell`. Broken copies accept an offer when its row is opened,
  ring for the conversation in front, forget a dismissed question after a reload, open the wrong conversation, or count a message as read
  while another community is on screen.
  A second model follows a download from one person and from a private room, through its end, a switch of community and the loss of the
  room. Broken copies tell nothing, tell twice, take the community for the one on screen, or keep the row after the room is gone.
  Examples, not models, check hostile names, a repeated letter, a removed member and a row that is out of date.
- **Encryption** in `pkg/webcrypto/webcrypto_tests.blood`. The model has two keys, answers that come late, twice or from nowhere,
  text that does not open, and an update of the module in between. The real package follows it. Seven broken copies use a nonce
  again, believe a wrong signature or take a refusal for data. This model also covers `web/ciphers.blood`, which only chooses
  what the package is asked for. `web/ciphers_tests.blood` has those rounds and labels by hand, and `web/ciphers_check.mjs` opens
  with the current page what the earlier code sealed, and the other way round. It also counts the keys and raw bytes that stay
  after a profile opened, failed to open or got other keys, and starts no pairing in a browser that lacks an algorithm. The private
  key of a pairing has to be gone after it, also one that came after Cancel. The same check drives the page’s own `save` through
  each way in which three saves can fail, and through a module that breaks on an answer.
- **Passkeys** in `pkg/passkey/passkey_tests.blood`. The model has a new and a known key, a second request, keys that did not
  check the person or are another one, taking back at every point, late and repeated answers, and an update of the module in
  between. The real package follows it, and nine broken copies do not. This model also covers `web/passkeys.blood`, which only
  chooses what a key is asked for and the words. `web/passkeys_tests.blood` has Arterial’s input and label for a key by hand, and a model of which refusals offer a password. `pkg/passkey/example/check` runs the package’s example in Chrome with a virtual authenticator, and
  looks for the secret in the memory of the module. In Firefox it asks and takes the request back, but no key answers.
  `e2e/gate_keys.blood`, part of `e2e/gate-check`, adds, uses and removes a backup key on the current desktop in Chrome, also
  with a full disk, and catches a page that saves no backup and one that does not exclude the keys in use. No real key and
  nothing in Safari was tested.
- **Browser notifications** in `web/outside_tests.blood`. The model covers the choice, the browser’s permission, the tab in
  front or behind, arrivals, reading, a click, a lock and an unlock. The page’s own part, such as closing one at a lock, is a stand-in here.
  Broken copies show one without the choice, one for each arrival or one while the tab is in front, leave one behind when
  permission ends or after a lock, or do nothing when chosen.
  In both files each broken copy must fail at the named step and show the fault it was given.
- **Delivery after recovery** in `replay/progress_tests.blood`. Before recovery,
  losses, restarts and route changes may repeat. Recovery eventually happens,
  the route stays up, the reader stays open, grants remain valid, and each
  continuously enabled sender or receiver gets a turn. Under these assumptions
  the model eventually stays sent, displayed once, saved and confirmed. Removing
  retries must expose a repeating failure. A permanent outage is outside the claim.
- **Every tab helps** in `replay/helpers_tests.blood`. Three tabs run the real client and the real
  `Delivery` while people come and go. `replay/tabs.blood` stands for the page and the link. Four
  versions run: a direct message, a room message, a room message with a file entry, and a direct
  message with a file entry whose holders kept no signatures, as old builds did. In the room
  versions the reader is also taken out and let back in, which makes new epochs. Broken cases: only the
  creator holds mail, a tab hears its own echo, packets change on the way, helpers refuse
  everything, helpers lose the signed original, tabs keep the rooms they opened with, and the client
  misses any one kind of news.
- **Three devices** in `replay/devices_tests.blood`. One model covers an incoming letter (61 states)
  and a sent copy (37 states). The clients and one mailbox replay discovery, a third device joining before, during or after delivery, posting, any reader first,
  restarts before reading, repeated replies, the last millisecond of a week and the warning on return.
  Cleanup assumes another request reaches the mailbox. The broken copies skip discovery, omit a sent copy,
  finish on the first receipt, forget a saved item, expire early, freeze the expiry clock, miss the warning,
  admit a fourth device or keep a message queued while only its self-copy is waiting. The model retries that copy after reopening.
  Examples also check file entries, polls, votes, a late receipt and a quiet device giving up its place. The `devices` part of the Standard
  checks and the `tabs` part of the Tor check exercise writing from two devices, reading on three and reopening devices.
- **A missing direct connection** in `replay/crowd_tests.blood`. Three groups of eight devices share one reachable mailbox.
  Each client posts once. The real client and Delivery show all 24 posts exactly once on each device, including the
  other devices’ own posts. The last arrived on the ninth poll in this rotation. This is one schedule, not a general bound.
- **Directory choices** in the same file. One member chooses, closes the tab and returns, while another
  comes and goes. The broken case never passes a choice on.
- **One request, one result** in the same file. One request gets junk, refusals, answers and the end of
  its wait in any order, and must have one result. Broken cases: junk counts as an answer, the wait
  never ends, and the page passes the same news on twice.
- **Peer connections** in `pkg/webrtc/webrtc_tests.blood`. The model has an old and a new connection, late and repeated
  events, a foreign channel, a refused answer, a message that is too long and a full buffer. The real package follows it, calling and
  answering. Eight broken copies use old numbers, open or end twice, take any channel, any length or never fill. In both
  browsers `pkg/webrtc/example/check` shows that `webrtc.js` hands over no message above the limit.
- **Volunteer connection** in `web/volunteer_tests.blood`. The model has a first volunteer and its replacement, what the
  browser finds and reports, the broker's answers, and a page without WebRTC. There is one connection at a time, the broker is
  asked once for each, bytes pass only while it is open, and whatever ends it leads to the next. The real code follows it with a
  stand-in for the browser. Eight broken copies keep a lost connection, hear the one before, take an old answer, wait for one that is
  unsteady, ignore a refused answer or a page without WebRTC, forget the address, or ask twice. When to try again, and the two
  silent minutes that end the client, are in `web/snow_tests.blood`.
- **Direct connections** in `web/direct_tests.blood`. One model
  puts packets together from pieces, and one passes them on between three devices. Eight broken copies take text for bytes,
  too much, or a wrong header, or keep a relay that has to end.
- **Community link** in `web/link_tests.blood`. It starts from the community's signed transport record
  and checks which way the link opens. Then it follows one small and one large request, with the route
  changing at any time, and checks each deadline to the millisecond, for Standard and for Tor. A request
  with no way out is held until the next route report, for at most a minute. If that report says that
  it can leave, it does. Otherwise it ends as not sent, and the core asks again. Broken
  cases: a Tor community uses another way, a lost route goes unseen, nobody watches the clock, and a
  packet that stayed counts as sent. News that a packet moves, or that nobody is left to answer, is
  covered too, and a link that ignores either is caught.
- **Connections between members' tabs**, see [below](#members-tabs-over-tor).
- **Tor connection attempts** in `web/reconnect_tests.blood`. Openings, failures and late reports
  from an earlier attempt, in half seconds. Broken cases: old reports count, a carrier is closed
  twice, nobody watches the clock, and every connection counts as a good one. The model covers the
  decisions. That bytes arrive in order rests on the Snowflake and Tor's own checks.
  `web/check tor` kills a volunteer during a transfer.
- **What the onion says** in `web/onion_tests.blood`. Tor becomes ready, fails and loses its volunteer while two
  members, another device of the same member and a member of a second community come and go. The real `Dialer` and
  `Homes` replay every step. Broken cases: a first attempt that fails looks like a lost connection, failed attempts are hidden, a loss
  counts as a failed attempt, an interruption looks connected, another community’s members or the member’s own device
  count, and Tor alone counts as a member. Separate examples cover the clock and the words. That Tor and its volunteer
  report a loss in time is outside the model. Until then the onion can still say connected.
- **A guest's first request** in `web/startup_tests.blood`. Two communities share one Tor
  connection. A creator can answer locally. A guest waits for a complete greeting in its own
  community. The model covers partial greetings, the other community, repeated greetings
  and reconnects. It catches a guest incorrectly treated as the creator.
- **Community updates** in `replay/membership_tests.blood`. One member joins at revision 2 and hears every later one, older
  ones, a forgery and another community's update in any order, closes and reopens, and can be cut off before saving. The
  model has 10 states and 80 steps, and says which members and rooms each revision shows. Broken cases: an unsigned update is
  followed, an older one takes a newer one back, and an update is not saved. The step that also puts an update into the core and
  the mailbox (`settle` in `web/wasm/exports.blood`) has no Blood test. The browser checks run it.
- **Admins** in `replay/admins_tests.blood`. A creator, two admins and a member hear each other in any order.
  Each admin makes at most one change. One role can end and start again, and old copies can arrive late. The model
  explores 11,440 states and 287,757 transitions. The implementation replays these for invites and private room
  changes with a stand-in signature provider. Broken copies accept a member’s signature, forget a role ended,
  keep whichever change arrived first or hide a lost change. A separate replay refuses a private room selection
  after an update and catches a copy that uses the current roster in place of the one shown. Separate examples cover a third admin, forks, limits,
  guests, volunteers and the move from older records. The proof assumes one writer for the creator.
- **Several communities** in `replay/communities_tests.blood`. One member's profile gets a second community. Both have a member
  with the same name and the same rooms. The member adds, switches, reads, hears each community in front and behind, gets a packet of
  the other one, locks and unlocks, and can be cut off before or after saving. The model has 262 states and 2,229 steps for each kind of
  profile, and runs against the real rules for places, the core, the mailbox, the seal and the list. Broken cases: both
  use the same entries, one seals with the other's keys, one mailbox has the other's roster, a packet goes to the
  other, Tor and Standard share a window, one is added twice, messages count as read behind, a crash leaves half a community, and a reload
  forgets the second. A second, small model fills a profile: a ninth Tor community is refused, and Standard ones have no such
  limit. Its broken case adds the ninth. The joins between these parts in `web/wasm/exports.blood` and the page have no Blood test. The
  browser checks run them.
- **Hardware keys** in `web/keys_tests.blood`. Two tabs, two keys of one profile, a third key and one that belongs to
  another profile. Keys are added and removed, tabs unlock, write, export and import, a record is damaged, and a change
  can stop before, during or after its write. The model has 465 states and 11,643 steps, and runs against the real rules
  in `web/vault.blood` with a stand-in for encryption. Broken cases: either key alone cannot open, a removed key still
  opens, a damaged profile opens, two keys open one profile twice, a change takes two writes, earlier exports are lost,
  the key in use can be removed, and another profile's key can join.
- **Directory** in `replay/directory_tests.blood`. Each of two members can
  publish, withdraw, read or be revoked. Conformance checks the real mailbox
  against nine states and 72 transitions. Snapshot refinement also checks the
  exact replies and keeps distinct disk contents after revocation. Swapping
  members gives six symmetry classes. The full check still uses both identities.
- **Mailbox histories** in `replay/history_tests.blood`. For a lost first
  response and all six service orders of overlapping retry, acknowledgment and
  list calls, Blood must find a sequential explanation consistent with the
  observed replies and call intervals. The intervals are simulated. This does
  not check thread safety or every possible history. A store that forgets
  receipts must fail.
- **Calls to a hosted address** in `tor/calls_tests.blood`. See [below](#hosting-an-onion-address).
- **Snowflake** in `tor/transport_tests.blood`. All 64 transitions of a
  three-packet model run against the Blood decoder, including duplicates, gaps,
  a foreign conversation and inputs after closure. A 4 MB replay compares each batch with a separate
  record of the bytes that can pass the first gap. The sender model in
  `tor/snow_sender_tests.blood` checks credit, retries and acknowledgments across handoff.
  `tor/patience_tests.blood` checks when data is repeated, against the smoothing of RFC 6298 computed in another way. Broken
  cases: always half a second, a clock that measures nothing, waits that do not grow, and the time without a
  volunteer taken for a round trip. A second model drops any of six packets. It also counts the bytes on slow
  simulated lines.
  `web/snow_tests.blood` checks which addresses leave in an offer, deadlines, the pace of tries, what the broker
  is told about the router, and stale volunteer data. Broken cases: no address, home addresses, the address
  behind the router, a volunteer that cannot be reached changes nothing, and the broker is asked too often.
  A separate model advances only the second offer for an explicit empty pool. It checks
  both jitter endpoints, duplicate and late answers, malformed replies and the third-offer
  deadline. A broken copy accidentally advances the third offer too.
  `web/link_tests.blood` catches a switch to a direct route. The startup regression in
  `tor/client.blood` also checks that rolling the clock back after timeout
  cannot revive the link. These checks cover neither anonymity nor public Tor.
- **The network of a build** in `web/network_tests.blood`. 2,560 combinations with one or two STUN servers. An ordinary build takes
  only a file on this computer, one with the word `public` only a public file, and a check, release or CI
  run never one. Broken cases: a build that needs no word, one that ignores who runs it, and one that
  looks only at the entry. `web/check-build` shows the same with the real `web/bundle`, and catches a copy
  that always says the word.
- **Relay lists and missing volunteers** in `tor/refresh_tests.blood`. When 60 clients ask for a new list, how
  often they ask while the bridge has only the old one, and which relays are blamed while there is no volunteer.
  Broken cases: a request every three seconds, and the time without a volunteer counts.

In `replay/helpers_tests.blood` the post-quantum signature is a stand-in that fits one signer and one
frame. The tests therefore notice wrong or swapped arguments, but they do not check ML-DSA itself. Single
tests there also cover which room packets a reader keeps from a helper, and how signed messages are preserved.

### Sampled checks and reproduction

`replay/simulation_tests.blood` varies which failures can coincide in 96
schedules on the real clients and mailbox. It requires coverage of offline
queues, file entries, late uploads, loss and route changes, then checks
drainage after faults stop. A faulty host must produce a replayable wrong-route
failure. The delivery campaigns also vary history length up to 256 steps.
The sweep replays its planted fallback from a minimized tape. Snowflake
properties compare split and repeated frames to the original payload and
check that malformed length prefixes permanently stop the decoder.

Only exhaustive checks require a proved verdict. Passing generated cases
is evidence for those samples. For a CLI fuzz failure, rerun the exact test
name with `--replay TOKEN` instead of `--fuzz 256`. For an in-process
`verify` failure, use the reported token with the matching library driver
(`replay_simulate`, `replay_trace` or the driver's `replay` option). These
tokens are scoped to the driver. Keep the test name and generator unchanged
when replaying.

## Hosting an onion address

**In Blood.** `tor/calls_tests.blood` runs real clients, a host and its callers, on a small network inside the
test. What the relays there do, and their half of the key exchange, are written from the specification. They share the
client's encryption, digests and parsing, which the checks against standard Tor cover. They can lose an acknowledgment,
refuse, fall silent or die. The first two parts below are exhaustive. The stories are samples.

- **Commands.** A table says which relay command may do something, on which kind of circuit and at which stage: 414
  cases. Broken cases: a relay on the way opens the port, a second stream opens, and a repeated word from the
  meeting relay starts a second introduction.
- **One attempt.** Each of the three introduction points works, loses the acknowledgment, refuses, stays silent, or is
  missing from the caller's relay list. The port is right or wrong, and the caller is a member or not: 500 cases. Broken
  cases: an unlisted point is used, every introduction has a new key, only the last tried point is checked, a wrong
  port opens, and a silent point is waited for.
- **Stories.** Both sides send more than their windows hold. One member calls without end while another gets
  through. Two of eight relays die, one with an introduction point. Two of eight fall silent, while one introduction
  circuit stays whole, and the caller gets through at the second call at the latest. A relay leaves the list. The roster changes. The period changes. A missing descriptor makes the caller wait between attempts, checked just before and at the end of each retry window.

`tor/revision_tests.blood` reloads that host, sets its clock back an hour and right again, and starts a new period: every order
of these, 4 states. Each run also hosts a second address of its own, as one of several devices does, and the page may keep a time
for the first only. Relays must take each new descriptor of both, and its revision must not be the time or the time in the period. The
numbers are compared with sums made by OpenSSL. Broken cases: no saved time, a trace of every second address, the clock as the revision, and the seconds
of the period as the revision.

`tor/path_tests.blood` writes relay lists in which one relay, or two, differ in one thing: network, family lists, family ids,
a flag. For each of six uses the model names every pair of middle and end that may occur, and the client must draw exactly
those: 348 cases. Broken cases: families, networks, the MiddleOnly flag, the other flags or the weights are ignored. A second
test compares 20,000 draws with exact shares from a separate program.

`tor/loading_tests.blood` lets pieces of a document, error answers and time arrive in every order. The client waits as long as
a document grows, up to ten minutes, and never through more than a minute of silence. Broken cases: a minute for everything,
no limit, and error answers that count. Compressed documents that are damaged or unpack to more than 16 MiB are refused.
[`tor/check-list`](tor.md#the-full-relay-list) loads a saved public relay list in both browsers. It is run by hand.

The rules on their own are in `tor/host_tests.blood`. The periods, descriptors, keys and handshake have tests beside them.

**Against the standard Tor program.** `tor/check-host` needs `TOR` and `TOR_GENCERT`. Run its modes one at a time.
`TESTNET_BASE` moves its ports.

| Mode | What must hold | Copies that must be caught |
| --- | --- | --- |
| `network` | A standard caller reaches a standard service. On a network with one replica and one holder, the only copy is on the relay that the specification names | Settings ignored. A second copy on a wrong relay |
| `host` | A standard caller and our caller reach our host, with 3 MB down and 1.5 MB up intact. A wrong port gets nothing. A host that restarts with its key is reached again within seconds. When a relay with an introduction point is killed, both callers get through and the point is replaced. Each descriptor is stored once, in the right place | Wrong period. Revision that starts at 1. Proof keyed from the wrong place. Layer not reversed |
| `long` | Standard callers reach our host every few seconds through the end of a run of the shared random values, when the periods change, and the middle of the next, when callers change to the other period. The place of the descriptor is checked once in each half | No renewal |

Each copy must fail for its own reason, such as a relay that refuses an old revision. GitHub does not run these.

Not checked on a real network: a silent relay, a member's proof, a descriptor published again after an hour, and a
point replaced after 18 hours. Not checked at all: hosting for hours, or on the public network.

## Members' tabs over Tor

`web/peers.blood` decides how members' tabs connect. It is a pure value, so its tests run several tabs against each other
in one program, with a stand-in for Tor that can lose, delay and close connections.

| Test | What must hold | Broken cases |
| --- | --- | --- |
| `web/peers_tests.blood` | Two tabs that stay end up with one connection, whoever calls first, leaves or returns, and can use it | The second connection stays. Each side closes the other's. A dead connection goes unseen |
| `web/places_tests.blood` | All pairs connect after devices start together or separately, leave or lose Tor. Once calls succeed, six rounds suffice and addresses stop changing. Two plus two devices and three plus one | One shared address only. Stop after the first connection. Both devices or neither look for a third. A place stays occupied. A different device with the same key answers |
| `web/seats_tests.blood` | Three devices for each member, three pending calls per member and two for strangers together, and hosting after every new connection to Tor | One device. Only two pending calls. The newest pushes the others out. A silent one stays. Hosted only once |
| `web/cargo_tests.blood` | A request that lost its connection goes out again, or its end is told. Large data keeps to its budget. A member's pile stays bounded when a paused line is replaced. Questions in turn reach everyone, a rare one too | Not sent again. A loss untold. The first member takes the whole budget. A frozen one keeps it. No budget. A pause ignored. Always the same tab asked. One circle for all questions |
| `web/greeting_tests.blood` | No answer before everything is proved | An answer before the check. Another member's card. A card or signature that nobody checks |
| `web/frames_tests.blood` | Small packets pass large ones, and packets arrive whole | One queue. A dropped packet joined to the next. A repeated number. Damage unseen |
| `web/unkind_tests.blood` | One member cannot make the others wait for long: an answer in crumbs, a slow reader, a question ignored, a call refused again and again. Only a right greeting gets an answer | Any piece counts as progress. The others wait for a slow reader. Only one tab is asked. Late reports taken for new ones. Rests that never grow, or start again after any connection |
| `web/storm_tests.blood` | One connection for every two, and every request ends, after random events. 12 samples | The second connection stays |
| `web/homes_tests.blood` | One tab in two communities: a caller gets into the one whose address they called, with its card only. The two share one budget for files and one limit for what they hold, and their greetings have nothing in common | One community's connections answer for the other. Every call goes to the first. A member of one is let into the other. No common limit. A whole budget for each. Losing Tor without telling each waiting community |
| `tor/addresses_tests.blood` | Two addresses of one Tor client have their own rosters, places for calls and points. A ninth address is refused unless already saved. The two addresses of a community share the same pending call limit. Five saved communities can host ten addresses | The wrong profile size. One roster for both. One set of places. The points of one looked up at the other. Separate limits for a single community. One address per saved community |
| `tor/calls_tests.blood`, `tor/pause_tests.blood` | The host shows which member calls, and holds back a sender | A pause forgotten |

Some mistakes are tried on the model only, because the real tab has no switch for them: one device, the newest pushing others
out, and the first member taking the whole budget. `web/check tor` and `tor/check-crowd` are not part of `./check`.

`tor/check-crowd` puts the real Tor client and these connections on a private network, without a browser. It takes about two
minutes. `TOR` and `TOR_GENCERT` name the standard programs, and `TESTNET_BASE` moves the ports.

| Part | What must hold |
| --- | --- |
| `guests` | A newcomer who is not on the others' rosters yet connects with all. A stranger gets no byte. A member who calls without end does not keep another out. Three devices of one member connect, and a fourth gets no place |
| `load` | A tab that stops working holds a bounded pile from a member who keeps sending, and another member still gets through. Everything arrives later. A file reaches the others past a frozen tab |
| `many` | All 276 connections, chat and a file to 23 devices, then all connections after replacing one device |
| `eight`, `slow` | Eight members have 28 connections, and a message is not held up by a file, also when the sender has 1 Mbit/s. They print the [measured numbers](tor-hosting.md#measured) |

`web/check tor` runs the page. In `mesh`, two members each open two devices. With the creator away each sends a post and all four see each post once. The first device of one member then sends a 4 MB file. The second downloads it, the first closes during the reader’s download, and the second gives the rest. Its
`two` part has one member in two communities in one tab. A copy of the page that gives everything to the first community
must deliver nothing in the second. In `admins`, the creator locks their tab and an admin invites a guest.
After the admin locks their tab too, the guest and another member exchange messages. The guest model in
`web/peers_tests.blood` replaces an invited guest and catches a copy that keeps both keys.

### Recorded behavior

`replay/membership_tests.blood` holds what the page's JavaScript did before the rules for invites, community records and room
updates moved to Blood: hashes of 43 values it made, and 88 values with its answer to each. Both sides used the same
stand-ins for randomness and the post-quantum provider. With a stand-in that accepts every signature, three forged records must
get in. `web/gate_tests.blood` does the same for the gate's buttons, with copies that skip one question.

Two differences are deliberate: Blood refuses a number written as `3.0`, and drops unknown fields when it writes a record again. No
version of the page writes either.

## Real browsers

`./check` ends with `web/check peers`, which drives the desktop in separate Chrome profiles. `web/check firefox` runs the
same checks in Firefox, apart from passkeys, because only Chrome can simulate a security key, and the 360-pixel page. `web/check tor` drives a Tor
community in Chrome and Firefox. [Verification](baseline.md#verification) lists what each one covers.

The admins part of both runs checks appointments in Directory, an invite and a private room while the creator
is away, the creator’s return, competing invites from two admins, an invite lost during a save and a change that missed removal. A second
profile then makes live links after the first admin, for a saved invite and a new one. The broker is a channel between its tabs.
Each link works in its last minute, with the clock moved on as sleep does, and sends nothing at 15 minutes.
When only the receiver sleeps, the test also requires a broken page that counts awake time alone to accept
the exact expired invite. With
`EARLIER` set to a bundle from before admins it checks an old invite, a queued message through reload and the earlier
page refusing the new record and invite. The old live page has no warning for unknown updates.

Firefox takes commands on a WebSocket, and Chrome on a pipe. `e2e/firefox` joins the two, so both browsers run the same test
code. `FIREFOX` names the program if `firefox` is not on the path. Firefox hides local addresses behind `.local` names, so the
direct links need multicast DNS (UDP port 5353) on this computer. A firewall that drops it makes that part fail.

`e2e/rules.blood`, part of `web/check peers`, checks four rules that live in the page's JavaScript, where
no Blood test sees them. Three independent profiles run the original and permissive pages
(`signatures`), both early-reply copies and the publication walks (`durability`), and both held-file cases (`revision`).
Every copy must be caught. Each held write still gets the full 1.5-second observation window.
The community checks split the live switching and reload sequence (`switching`) from the
broken routing and transport separation cases (`isolation`).

| Rule | How it is checked | Copies that must be caught |
| --- | --- | --- |
| An answer waits until what it reports is saved | One tab's IndexedDB transaction is kept open. No answer may leave until it commits | One answers other tabs early. One answers its own core early |
| A request needs its post-quantum signature | A real request is sent again with one bit of the ML-DSA signature changed, at the start, middle and end. Only the unchanged one may get an answer | One accepts every signature |
| A held packet carries the community's revision from when it leaves | The check puts a file entry on the held lane while the creator adds a room. It must leave with the new revision and arrive | One reads the revision when the file is queued |
| Other tabs learn of a member or room change only once it is saved | `e2e/publication.blood` holds each save of the creator's page, then commits or aborts it. Two changes may wait at once. Requests and old announcements arrive at every point. A guest tab and the reopened creator must agree on the rooms | One answers a request early. One answers an old announcement early. One announces early. One sends the latest list when an earlier one is saved |

The model beside the last rule is exhaustive for two changes with at most three packets waiting for each save. A test
requires that the five walks on the page take every action at every number of made and saved changes. The walks use a
Standard community and a synthetic peer on its channel. A request may still carry the number of a change that is
being saved. That number is only a hint, and the list itself stays back.

The `tabs` part compares the dock with its own list of the five apps: name, order, state and description of each button, before
unlock, after it, after Lock and after the next unlock. A copy of the page whose locked dock leaves out Apps must fail. So must a dock,
locked or open, where Apps is missing, in another place, in the wrong state, or has a wrong or no description. What the dock opens
is in the model of the app in front in `web/web_tests.blood`.

`e2e/focus.blood`, also part of `web/check peers`, walks the page by the control that has the focus. After each step the focus
must be on a named control: the one that replaced it, the one that opened a dialog, or the first field still empty. One copy
forgets the focus when it paints and one when a dialog closes. Each must fail at its own step.
The same run shortens the conversation, as a phone’s keyboard does. The newest message must stay in view, also in a
Chat opened again after scrolling up. A third copy never follows, and a fourth forgets it once Chat was closed. Both must
hide the message.

`e2e/alerts.blood` drives the drawer in both browsers with two communities. It opens an offer without accepting it, opens a
finished download, dismisses a poll, returns the focus on Escape, and checks the drawer at five sizes. A stand-in for the
browser’s `Notification` then records every permission request and notification. It checks the default, a refusal, a browser without
them, the fixed words, a click, an old notification and a lock. A click must also close Connections and an open dialog, and show the newest
message of a conversation left further up. One edited copy leaves the drawer and Connections in front, stays at the old messages
and leaves a notification behind after a lock. Each fault must show by itself after the right conversation has opened. These are
examples in a real page. The models above cover the decisions behind them.
The bar of a Tor community is measured from 320 to 600 pixels: no two controls overlap, each can be pressed, and the name has room. The sizes from
before the bell must fail. The linking scenario chooses a notification while a device is being paired. The pairing must hide and resume, and a request
for approval must stay in front. A dialog that is only closed must fail. The operating system’s own notifications are not covered.

The same scenario checks the drawer on a phone, in `e2e/side.blood`. A model with three states (closed, first rows in view, last rows in
view) gives the expected result of each press, key, scroll and repaint. Both browsers take every transition at 320 × 740 with
fourteen long rows, and at 320 × 568 with text about twice as large. After each step the drawer must stand at the right edge, Close and
**Mark all as read** must be in reach, the first or last row must be in reach, and the conversation behind must not have moved. Closing must
give the focus back to the bell. Seven broken copies must each fail for their own reason: a bottom sheet, a header that scrolls away, a
list that does not scroll, a page that moves behind the drawer, the same page with frames of 200 ms, small targets and a forgotten focus.
After each turn of the wheel the check waits until nothing has scrolled for twelve of the page’s own frames, so the slow page is caught
at the same step as the fast one. Chrome also checks reduced motion.

Run `onion` and `alerts` in full headless Chrome as well as the headless shell when changing these checks.
`switch_tab` only selects where the driver sends commands. Use `foreground` before measuring a resized panel or scrolling
by wheel. Full Chrome can pause animation frames and wheel input in a hidden tab. Keep the tab hidden for the checks
that exercise notifications while the user is away.

The model of the app in front and the community access model in `web/web_tests.blood` and the approval model in
`web/device_link_tests.blood` cover the underlying actions. For placement, the three-state Blood model
in `e2e/panels.blood` covers raising and lowering the keyboard and turning the phone to landscape and
back. Chrome’s `switching` scenario exercises these four transitions on Help, Add a community, Connections
and the profile menu. It checks the right edge, visible height, access to the system bar or Close,
and a forced bottom sheet. The `onion` scenario samples the Tor panel in portrait and landscape.

The same `switching` scenario in `e2e/communities.blood` checks a focused composer at 320, 360 and
393 pixels wide and in 844 × 390 landscape. It checks the newest message, dock and Send. Forcing the page
back to full height must put Send outside the visible area. The linking scenario checks full-page
profile setup at 375 × 667.
These checks use browser emulation. Test Safari focus zoom and the keyboard on a physical iPhone separately.

`e2e/onion.blood`, part of both runs, drives the onion in the system bar. Only the Tor client is a stand-in, so two tabs meet through
the page’s real connections. It checks each state, the elapsed time, the panel’s focus and Escape, and in Chrome the
layout at 1280 and 360 pixels. One copy never refreshes, one repeats unchanged words to a screen reader, one ignores a lost
volunteer and one sends Join before a peer has answered. Each must fail at its own step. Real key presses are tried only in Chrome. In Firefox a click stands in for them.

`e2e/apps.blood` writes Blood apps into the editor and runs them on the real evaluator, in both browsers. It has three
parts. In `apps` and `faults` the programs carry a mark made during the check, so no page can have been built with them.
Two lay themselves out differently, one of them with groups inside groups and helper functions that draw, and one has a type error.

- `apps` follows a model with 69 states. It says what the editor, the output, Stop, Reset and the worker must be after
  each step, and the page takes every transition: edits, runs, presses, a press that overflows, late answers, the time limit, Stop, Reset,
  minimize, close and open. The check keeps answers back and fires the limit by hand, so no step depends on how fast the
  computer is. The limit also ends one call in real time. Examples cover markup in an app and in a mistake, 64-bit states and events,
  a loop that never ends, a phone, Lock, and that the page requests nothing.
- `faults` runs eight broken copies. Each must fail at its own step: a worker that is not ended, no time limit, a
  forgotten state, unescaped text, rows drawn as columns, a request during a run, Close that only minimizes, and
  Lock that leaves the worker to the reload. The workers alive are counted once Lock has emptied the page and before it reloads,
  because leaving a page ends its workers too.
- `programs` runs every example as it ships, read from the editor, and the app that [Blood apps](blood-apps.md) shows. It
  compares the whole output after each press. An app of 150 loops must run, and one that overflows must go on afterwards. It also checks what the model leaves out:
  - 400 letters without a break fit inside a column in a row, 1000 and 360 pixels wide. With wrapping turned off the measurement must fail.
  - A pressed button below the fold stays in place and keeps the focus. A copy that scrolls back to the top must fail.
  - Run and Reset show the start of a tall app again, 1000 and 360 pixels wide. The check repeats the app's own first answer
    before the browser can draw the empty stage, because drawing it moves the place anyway. A copy
    that only measures the stage must fail at 360, where the editor scrolls along with the output.
  - In a window 330 pixels high, closed far down, Apps opens at the editor. Only Firefox keeps the old place, so the copy without
    this rule must fail there and pass in Chrome.
  - A paste above the limit stays whole and is refused in words, for one-byte and three-byte characters. A copy that cuts it must fail.
  - Close ends the idle worker of an app that failed to start and puts the focus on the launcher. A copy without each must fail.
  - Two communities in one tab keep their own text, app and state, and Lock drops both. A copy with one shared text must fail.

`e2e/guest.blood`, the part `guest`, follows the worker itself. Its model says which run is heard and when the worker ends.
The page takes 5,127 ways through the model with a stand-in worker and clock, and eleven broken copies must fail. Then real apps
run in a real worker. One that never comes back is ended by the 5-second limit, by Stop and by a newer run. A worker that
is really busy also ends when the page stops after an error or is left, and in two broken copies it lives on. The worker gives up its
network, storage and further scripts before it takes the evaluator, so it has none even in a page whose policy allows a
server. A control copy keeps those functions and does connect.

Not covered: the browser with its network switched off, a touch screen, and what an app may use of Blood beyond these
programs. [The evaluator's format](../runtime/ABI.md) lists its limits.

`web/check peers` also plants an inline script and an `onerror` handler in the finished page. Neither may run, because the
page's policy names one script by its hash. In a copy without that rule both run, so the rule is what stops them. The edited
copies above drop the rule too, since a changed script no longer matches the hash.

The passkeys part of `web/check peers` uses Chrome's simulated keys. It also runs a copy of the page that keeps the profile
key when a key is removed. There the removed key must get in again, so the new profile key is what keeps it out.

The devices check starts the three guest vaults independently and gathers
their WebRTC offers concurrently. Ada accepts one offer at a time through her
single pairing form. Both returning devices stay closed until the offline
messages have reached the active participants. The test then reopens both
profiles and checks each device’s delivery separately.

The community checks in `web/check peers` run two communities in one tab. They must fail for a copy that sends frames over the
link of whichever community is on screen, and for one that checks signatures with that community's keys. With `EARLIER`, the
profile starts in the earlier page, and that page opens it once more after the second community was added. Its Tor
communities use a stand-in for the network.

The last check in the table uses a stand-in for Tor and the other tabs' connections. The page code, the link and the core are the real ones.

## How the checks stay fast

Run `./check` to execute all Blood tests, Chrome and Firefox (when installed).
It sets `BLOOD_NO_VERDICT_CACHE=1` so Blood recomputes every verdict. Compiled
artifacts can still be reused. The build policy check builds one plain page
for both browsers. Rejected networks stop before the Wasm builds. Standalone
browser checks build their own page.

The mount test signals the wrapper immediately after writing the marker.
It requires exit status 130 and checks the mount and encrypted files. A
15-second watchdog fails the test if the wrapper hangs.

The queue and two-tab models in `web/homes_tests.blood` and `web/peers_tests.blood`
use `web/branch_tests.blood` to keep the previous path through each deterministic
fixture. Each new branch starts from a copy of the live machine at the fork.
The verifier observes the machine after each step. No snapshot survives the test.
The queue check also compares five paths against newly opened tabs, changing
which of four senders crosses the limit. The one-MiB packets still cross the real
framing and transport code. Disabling the limit, leaving duplicate connections
open, dropping both connections and missing dead lines must all cause drift.

The community and onion address checks save snapshots by the entire action history
within each test. Every new edge still runs against the implementation. The community
test also compares branching histories after crashes with independent, uncached replays.
The existing nine community mixups and three address faults still have to be caught.

- **The Blood tests run optimized**, as the page itself is built. Overflow, bounds, contracts and assertions are checked
  as before. Only Blood's interpreter can hand a test a `std.Tape`,
  so such a test carries the tag `tape` and runs in a second pass. The optimized pass refuses an untagged one, which
  fails the run.
- **Local runs use the same scenario list as CI.** Each part has its own directory and profiles.
  The launcher keeps seven Chrome or four Firefox scenarios going on four processors, twice that on eight or more,
  and starts the next one as soon as a place is free. A single browser command
  checks a control and clicks it, or focuses a field and inserts text in Firefox. Chrome retains
  its native input command. The driver retries only when the page confirms it took no action.
- **A browser may start late.** A fresh runner reads the browser from its disk when the first scenarios start it, and they
  all wait for the same 350 MB. Once Chrome answered only after about 41 seconds. So the first answer of a browser may take 90 seconds and every
  later one 30. Fewer browsers at once would not start sooner. `e2e/browser_tests.blood` runs the driver on a clock of its
  own, with a script in place of the browser. A late first answer must count, and one after the limit or a late second one must not.
- **A browser may draw late.** With little processor time it draws about once a second. A page hears of a new window height
  only then, and the canvas may show where the keyboard is only then. So after a new size, and before and after Tab, a check
  that looks once first waits for a whole drawn frame. The copy of Chat that forgets drafts also draws late, and so does the
  practice page of `hands` once. Neither may count as a fault.

### Measuring test execution

After `./setup`, run this twice to separate the first build from execution with
compiled artifacts present. Compare the same invocation on both revisions and
check the executed count. The real browser runs in `./check` are separate.

```sh
export BLOOD_NO_VERDICT_CACHE=1
blood=.toolchain/blood-0.0.28/blood
time "$blood" test --release --skip-tag tape --slowest 14
time "$blood" test --tag tape
```

On the eight-core Linux machine, a repeat build with all verdicts recomputed
took 51.16 seconds for the 372 optimized tests at `da6bcc4` and 21.50 seconds
for 374 after the changes. GNU time reported 1,148,960 and 1,149,532 KiB peak RSS.
The separate interpreter test took 1.41 seconds after the changes. These are
single observations with different background load. The two-tab queue and
connection tests still use the original packet sizes and state spaces.

The full local `./check` took 238.36 seconds and passed in Chrome and Firefox.
Firefox used disposable profiles with `media.peerconnection.ice.obfuscate_host_addresses`
disabled. The original run with default address masking timed out on local pairing,
so there is no comparable full-suite baseline. Public Tor was outside this run.

### GitHub

**Native preview** builds a desktop with a synthetic network, and the programs that drive it, once. Each piece of
[`check-pieces`](../web/native/check-pieces) then tests those same files on a runner of its own: scripts and
desktop releases, three sets of pictures, the shared fields in each browser, alone and at the gate, the gate, the examples of [`pkg/webrtc`](../pkg/webrtc/README.md), [`pkg/indexeddb`](../pkg/indexeddb/README.md), [`pkg/webcrypto`](../pkg/webcrypto/README.md) and [`pkg/passkey`](../pkg/passkey/README.md), Wasm migration and each
candidate of a signed update. Only the examples, migration and candidate pieces compile, and the others take their programs from [`prebuilt`](../web/native/prebuilt), which refuses a program
or flags that it did not build. Both browser gates require every piece, and require that the pieces tested the same
page as the [native browser scenarios](native-ui-parity.md), by SHA-256.
The model in `e2e/native_pieces_tests.blood` runs the real scripts beside stand-ins. It requires every check in
exactly one piece, the same checks in the full local run, and a failed run when any one check fails. It rejects a
report with a lost check, a hidden failure, a check in the wrong piece or a program handed out with other flags.
Those that compile an edited desktop do it in their own checkout, where Blood finds its earlier work. Elsewhere they
edit a copy, which is compiled from nothing. [`edited-tree`](../web/native/edited-tree) refuses a checkout with other
changes and puts the sources back. The model requires both, also when a build fails.
It also runs the real `check-signed-generation` and `paint-check`. Each candidate alone has to compile and try
exactly what it does when all five share one edited copy, as they do in `./check`, and the pictures of the three
pieces have to be together the pictures of the whole check. A page that is wrong in one picture fails.
`e2e/input_workers_tests.blood` does the same for the fields: every browser and target runs its steps and each of the
two shares of its broken copies once, the gate also its fingers, one browser or target alone runs none of the other's, and one that was asked for
by name and is missing fails. `e2e/share_tests.blood` shows that the shares take every case exactly once.

The organization runs 60 jobs at once, and one pull request takes most of them. After a merge, main therefore
runs only ten browser jobs and four native pieces at a time. It checks the same things and takes longer, and the
next pull request does not queue behind it.

The evaluator in every page is Blood's own compiler as one Wasm module. The jobs that build a page restore it from
a cache named after its sources, the pinned compiler and the runner image, and `runtime/build` compares the module
with its inputs again before using it. Before this cache, three jobs compiled it from nothing in every run.

The [generation check](../web/native/check-generation) builds two edited copies in a temporary directory. One changes visible behavior. The other renames a field in the live state. There it clears `BLOOD_DB` so the compiler reads the edited sources. With `IN_PLACE=1`, as in CI, it edits its own checkout instead. Identical outputs fail the check before activation. See [the update tests](updates.md#run-the-proof) for the signing and recovery cases.

Every run checks secrets, scripts and local README links. Only changes confined to
the two presentation READMEs and their three images listed in
[`ci-scope`](../.github/ci-scope) can skip the build and runtime tests.
The comparison includes both sides of renames. An empty diff, missing base,
unknown file, or edit to the executable example in `docs/blood-apps.md` runs
the full suite. New pushes supersede older runs on the same pull request.

The Browser adapters job runs the Node tests and their deliberately broken
copies alongside compilation. Both browser gates require this job to pass.

Full checks include types, lint, both Blood test modes and both browsers.
Blood verdict reuse is off. Main saves compiled artifacts, pull requests can
restore them, and version tags always run the full suite from scratch.

Replay, web and Tor tests compile in separate jobs. Each job selects exact test names so a native Tor test cannot also match the Tor package by substring. A fourth job lists every
non-tape test and runs all remaining packages, including new ones. The Tests
gate compares SHA-256 digests of sorted executed test names with the complete
inventory. It requires zero cached verdicts, skips and refusals in each optimized
job. The interpreter runs the tape tests separately.

**Build policy** runs `web/check-build` and `web/native/check-preview` while the browsers already test. It builds the
desktop and the preview again, and both browser gates require that its two pages are the tested ones, by SHA-256.
It checks the native modules, script, drawing policy and evaluator, including copies with the HTML view
selected or a module missing. The independent models in `web/native/drawing_tests.blood` and
`web/network_tests.blood` catch a stale second layer and a public network allowed in CI.
The build job packs this desktop and four drivers. **Fixtures** packs the `web/bundle legacy` page and the update fixtures beside it.
Each browser job verifies both archive digests and the extracted desktop digest, then runs in a separate
encrypted mount. Baseline scenarios use `build/legacy.html`, including on localhost.
The ordinary canvas page scenarios use the exact `build/arterial.html` whose digest goes to the draft job. Each line of
`.github/browser-plan` starts a job. Jobs that need the localhost origin start one
loopback server for their scenarios. The words `sight`, `hands`, `told`, `answers`, `camera` and `page…` are parts of
the native page, which `e2e/native-run` runs. `updates` and the parts `page-updates…` use one fixed port, so in a job
they run one after another beside everything else. More jobs can reduce
elapsed time at the cost of more runner minutes and possible queueing.

A long scenario is cut into shares: `windows.2of12` runs every twelfth case of `windows`, beginning with the second.
[`e2e/share.blood`](../e2e/share.blood) deals the cases and says how many each share ran. A share without a case fails,
so a plan cannot ask for more shares than there are cases. The tours of the evaluator, the keyboard and Files are one
walk each, so a share takes a stretch of the steps and first goes the shortest way to where that begins. Every share checks its own cases as the whole
scenario does, with the same broken copies. The scenarios that have shares are listed in `SHARED` of
`e2e/baseline.blood` and `e2e/native_self.blood`, and asking any other for a share fails.

`e2e/pipeline_tests.blood` checks all browser and scenario combinations
against the plan. Every case of every supported pair runs exactly once, however it is cut. Only Chrome runs
`passkeys`, `page-enter`, `page-enter-spoilt` and `page-follow`. The list of native parts comes from the harness itself.
Copies of the plan that miss or repeat a scenario or a share, take one share twice, mix two cuts of one scenario, or
name something unknown must fail. `e2e/share_tests.blood` checks the dealing itself, with a share that is
lost and shares that overlap. `e2e/native_parts_tests.blood` checks that every native part is in
exactly one group of `e2e/native/parts`, for running a group by hand. GitHub runs the generated matrix with fail-fast disabled. The
required Chrome and Firefox checks both wait for the entire matrix.

For a tag, the independent release build runs alongside verification. The draft
job requires both to succeed. It compares the release page with the SHA-256
of the browser-tested page and checks the attached checksum before creating
the draft. Only that job can write to the repository. It has no checkout.

## Not covered

- Two physical computers in one community.
- Delivery speed. The earlier measurements used the native node, which has been removed.
- A browser with a visible window, and any browser other than Chrome and Firefox. Safari is one.
- A phone's software keyboard, and Safari on a physical iPhone. The keyboard checks only change the visual viewport, and
  every finger is simulated.
- Simultaneous traffic in more than two Tor communities in one tab over a real network.
- In Firefox: passkeys, the list of communities on a 360-pixel page, and the `interop` check.
- macOS and Linux arm64. The launcher pins their compilers, but nobody has run them.
- Sustained load for hours, many members, and slow or lossy real networks.
- A real hardware security key, and Safari with Touch ID. All key checks use simulated ones.
- Failing disks, and a power loss while IndexedDB writes. A write that the browser refuses is covered.
- The screens for a removed member and for a workspace with no route, in Chrome.
- Screen readers.
- Real network egress outside the page. Chrome's log shows the page's requests, not the browser's own.

### Temporary Standard introductions

Use an isolated test network with a local MQTT WebSocket broker on 127.0.0.1:9100 at `/mqtt` and two browser profiles. Give Chrome a default route inside the lab for host candidates, with no outside access. The test refuses the public broker before dialing.

```sh
sed 's|wss://broker.emqx.io:8084/mqtt|ws://127.0.0.1:9100/mqtt|' web/bundle >web/local-bundle
sh web/local-bundle legacy online build/index.html
rm web/local-bundle
.toolchain/blood-0.0.28/blood build arterial.e2e.baseline.main -o build/baseline
# Serve build/index.html at http://127.0.0.1:8791/ in the lab.
build/baseline "$CHROME" "$PWD/build/index.html" "$(mktemp -d)" introductions
```
Run the same scenario with `short` instead of `introductions` to verify live delivery, size and exact recovery before pairing.

Use the browser driver scenario `build/baseline "$CHROME" "$PWD/build/legacy.html" "$(mktemp -d)" relay` to test two unpaired endpoints and a third volunteer browser. The test checks opt-in, delivery, forwarding counters and stopping. It does not emulate NAT.
