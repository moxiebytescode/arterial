# Parity of the native desktop

What the desktop that Blood draws on a canvas ([`web/native`](../web/native/README.md)) must keep from the HTML page, and how each part is checked.

**Drawn, but only partly checked in a browser.** On 29 December 2026 the page that `web/native/bundle` makes draws the gate, the desktop, the apps and the dialogs on its canvas, as [its README](../web/native/README.md) says. Nobody has compared it with the lists below row by row. Which of the older checks have a native one is in [From the older checks to native ones](#from-the-older-checks-to-native-ones). `web/bundle` now builds the native desktop by default. The older HTML interface remains available through `web/bundle legacy` for [compatibility checks](desktop-parity.md#the-gate).

The inventory comes from reading `web/`, `view/`, `polls/` and `e2e/` at `c805f98`, and the changes for Tor introductions that were not committed then.

## Seen by a person

| Date | Browser | Page (SHA-256) | Seen |
| --- | --- | --- | --- |
| 29 December 2026 | Safari | A preview that drew with WebGPU | As soon as a window opened, all words, the bar and many launchers were gone. Chrome showed them |
| 29 December 2026 | Safari | `b2c659f8…`, the preview that draws with Canvas 2D | Words, bar and launchers are back |

The second line speaks for that fault only, and for no other part of the page. No check here runs in Safari. The suspected cause is that `ui.web` copies its WebGPU canvas into the canvas of the words with `drawImage` when a window lies over earlier words. `web/native/js/paint-check` reproduces the loss in Chrome: with a working WebGPU all words are there, and when the first such copy is given again for the rest of the frame, the words, bar and dock are gone as in the person’s picture. That Safari does this is an inference. Commit `1369476` disabled WebGPU. The adaptive renderer now tries two copies on a scratch canvas and uses Canvas 2D if the second repeats the first. The adaptive path still needs a Safari run.

## Seen by the harness

The first pages failed: `974d28f` hid every button label, showed the old wallpaper, kept the size of the bar and cut text, and `a1cc979` opened no dialog after the gate. The platform fixed these faults, and the parts that found them stay.

29 December 2026, pages as built, Chrome 159 and Firefox 162:

| Page | Passed |
| --- | --- |
| `fc09884` (SHA-256 `aa9526a6…`) | `canvas`, `canvasdesk`, `canvasframe` and `canvaspeople` of [`e2e/native/parts`](../e2e/native/parts), and `canvaskeys` in Chrome |
| `a16ca12` (SHA-256 `06f632e6…`), in Chrome only | `canvasdesk`, `canvasframe`, `canvaskeys`, `canvasapps` and `canvasfaults`. `page-directory` failed once and passed three times: Invite did nothing just after the community opened, which `c371c43` fixes |
| `1369476`, in Chrome only, run by the platform | `page-desk` |
| `c008a3b` (SHA-256 `67342cf6…`), run by the platform | `page-enter` and `page-directory` in Chrome, and `page-desk` in Firefox. One pass says little about the dead Invite. `web/native/js/entrance-check` shows that fault every time on an older page |
| `dbe57c4`, built to take updates | `page-updates` in Chrome and Firefox. `page-updates-away` and both broken copies in Chrome only |
| `a6c25cd` (SHA-256 `66f6fd1b…`) | All five `canvasdialogs` parts in Chrome and Firefox, including touch at 390 × 844 in both desktop browsers |

## Rules for every surface

1. **Seen.** Its words are drawn on the canvas and are in the picture that the browser takes. A name in the accessibility mirror alone proves nothing.
2. **No HTML in its place.** `only_canvas` finds none. The exceptions are the text of a field in the mirror, which the browser draws on a transparent ground, and the [portals](#what-stays-with-the-browser).
3. **Laid out.** No text is cut off at the side without an ellipsis, and no lines lie on each other. Long names, 320 pixels and large text are part of this.
4. **Used by hand.** A real mouse, a finger and the keyboard each do it. The control with the keyboard has a visible frame.
5. **Told to a screen reader.** Controls have names, and headings, messages, errors and status are there too.
6. **Same decisions.** The Blood models of today still hold. A rule that moves out of `host.js` or `style.css` takes its broken copy with it.

## Surfaces

Checks in the third column are parts of `web/check` with HTML selectors. The last column is what a native check has to do beyond the rules above. It is the aim, and does not say that such a check exists.

### Desktop

| Surface | Contents | Checked today | Native check |
| --- | --- | --- | --- |
| Loading | Mark, stage, Tor progress and time, **Retry Tor**, **Continue while connecting** | `tabs`, `onion` | It is there before Wasm is. Once the canvas draws, nothing of it is left |
| Stopped page | Why the page stopped | `durability`, `keyless`, `relay` | It shows even when Wasm has trapped, so it cannot depend on the canvas |
| Wallpaper, clock | | None for the clock | Both are drawn. The clock moves on |
| Bar | Community, connection with queued messages, Tor chip and panel, Help, bell, profile menu, lock | `rooms`, `onion`, `alerts`, `focus` | 320 to 600 pixels with every chip. **Escape** and a press outside close a panel, and the focus returns |
| Profile menu | Listing, Settings, **Add a community**, **Unlock keys**, Help | `focus`, `switching` | The same, and nothing under the menu gets the press |
| Dock | Five apps with open, minimized, current and unread marks, **Show desktop** | `rooms`, `windows` | Each mark is seen, not only told |
| Communities | One button each, unread counts, **Add** | `switching`, `isolation` | Drafts, windows and answers stay in their community |
| Window frames | Title, Help, Minimize, Maximize, Close, eight edges, double click | `windows` with its models and copies | The same tours, by pointer and by arrow keys, held ones too. A covered window takes no press |
| Phone | One app at a time, Back, short screens, the height above a phone’s keyboard | `switching`, `updates`, `alerts`, some in Chrome only | Touch scrolls. The composer stays in view with the keyboard up. Both browsers |
| Notices | Notice, file notice, the message for screen readers | `web_tests`, `rooms` | Seen over any window, and announced once |

### Gate

| Surface | Contents | Checked today | Native check |
| --- | --- | --- | --- |
| Create, Join, Unlock | Names, connection choice, invite, password with **Show**, generate and copy, saved mark, errors | `tabs`, `keyless`, and `focus` for the errors | A password never appears in the canvas text, the mirror or what is announced, unless **Show** is on |
| Join | Retrieve, scan, link key, preview of the invite, **Change** | `tabs`, `devices`, `admins` | Camera refused, late and stopped |
| Several profiles | Choice by name | `tabs` | |
| Keys | Passkey or security key to create and unlock | `passkeys`, Chrome only | Asked in the press itself |
| Host a mailbox | The page of a volunteer | `direct`, `tabs`, `relay` | |

The whole gate is drawn on the canvas. `e2e/gate_canvas.blood`, `e2e/gate_links.blood` and `e2e/input_gate.blood` check it, see [below](#from-the-older-checks-to-native-ones). The HTML gate is still in the page behind it until the canvas is ready.

### Apps

| Surface | Contents | Checked today | Native check |
| --- | --- | --- | --- |
| Chat list | Rooms, people, unread, **Create room**, **Invite** | `rooms`, `admins` | |
| Conversation | Messages by author and day, state, links, files with progress, offers, polls, filters, catch-up, newest message | `rooms`, `alerts`, `updates`, `focus` | Long, right-to-left and joined scripts, emoji. A name that turns the writing direction cannot disturb the text beside it. Text can be selected and copied |
| Composer | Several lines, Enter, Shift+Enter, input methods, attachment, **Offer to everyone**, draft | `drafts`, `switching` | A composition is not sent halfway. Paste of 1 MB. The draft outlives a repaint and an update |
| Poll form | Question, up to the most answers, Cancel, Escape | `rooms`, `direct`, `alerts` | |
| Directory | People, admins, own listing, **Admin** | `admins`, `focus` | |
| Files | Places, path, grid and list, search, editor, details, preview, picker for Chat, Shared | `rooms`, `direct`, `devices`, `windows` | Pictures are drawn on the canvas. Text files are never read as markup |
| Pulse | Counts, history, heart, pause | `rooms` | Reduced motion of the device and the pause both stop it |
| Settings | Pulse, notifications, updates, file limit, public codes | `updates`, `alerts`, `direct` | |
| Apps | Samples, editor, Run, Stop, Reset, status, compiler messages, the running app | `apps`, `programs`, `faults`, `guest` | Line breaks, Tab and undo in the editor. The app’s own words cannot pass for the desktop’s |

### Dialogs and drawers

| Surface | Checked today | Native check |
| --- | --- | --- |
| Notifications drawer | `alerts`, with `side` | The same model. Only the list scrolls |
| Help, with topics and links between them | `tabs`, `focus`, `switching` | |
| Invite: name, saved invites, link, code, moving QR, 15-minute link | `tabs`, `admins`, `devices` | A second program reads the QR code from the picture |
| Friend invite with three words, approval | `devices` | A late answer never approves |
| Tor introduction for Standard communities | `introduction`, being built | Consent is read before it is given |
| Link a device, phone and desktop side, **Pairing · Show QR** | `devices` | Digits agree on both. Hidden is not cancelled |
| Unlock keys | `passkeys` | |
| Add a community | `switching` | |
| Create room, room members, make an admin | `rooms`, `admins`, `focus` | |
| Connections: pairing codes, directories, backup mailbox, helper | `direct`, `relay`, `switching` | Reached from the canvas, with nothing left in HTML |
| “Save without encryption?” | `files`, by a stand-in for `confirm` | The browser’s own question today. Drawn by Blood later, it must still stop the save |

Every dialog: the focus goes in, stays in, and returns to what opened it. **Escape** cancels unless it is saving. Nothing behind it can be pressed. That last one fails easily in `ui`, where a plain container lets presses through.

## From the older checks to native ones

Each row is one part of `web/check` on the HTML page. The Blood models and the code that decides are the same for both pages, so the rows are about what a person does in a browser. “Native check” names what runs on a finished native page today. Whatever is not named there has no native check.

| Part | Native check | Open on the native page |
| --- | --- | --- |
| `tabs` | `page` (create), `page-directory` (invite by code, join, unlock again after a reload), `gate_canvas` `password` and `camera` | Two tabs that want one profile, the choice among several profiles, a moving QR code read from the picture |
| `keyless` | None. `gate_canvas` `startup` has a native page that cannot start | A page that loses its post-quantum key has to stop, and to say so over the canvas |
| `passkeys` | |
| Add a community | `switching` | |
| Create room, room members, make an admin | `rooms`, `admins`, `focus` | |
| Connections: pairing codes, directories, backup mailbox, helper | `direct`, `relay`, `switching` | Reached from the canvas, with nothing left in HTML |
| “Save without encryption?” | `files`, by a stand-in for `confirm` | The browser’s own question today. Drawn by Blood later, it must still stop the save |

Every dialog: the focus goes in, stays in, and returns to what opened it. **Escape** cancels unless it is saving. Nothing behind it can be pressed. That last one fails easily in `ui`, where a plain container lets presses through.

## From the older checks to native ones

Each row is one part of `web/check` on the HTML page. The Blood models and the code that decides are the same for both pages, so the rows are about what a person does in a browser. “Native check” names what runs on a finished native page today. Whatever is not named there has no native check.

| Part | Native check | Open on the native page |
| --- | --- | --- |
| `tabs` | `page` (create), `page-directory` (invite by code, join, unlock again after a reload), `gate_canvas` `password` and `camera` | Two tabs that want one profile, the choice among several profiles, a moving QR code read from the picture |
| `keyless` | `gate_canvas` `startup`, for a page that cannot start | A page that stops later, and an expired session |
| `passkeys` | `gate_canvas` `key`, and `entrance-check`, which opens a profile with a passkey. Chrome only, with a virtual key. `gate_canvas` `leave-…` cancels each request and tries again, with made-up answers. `gate_canvas` `keys` adds a backup in **Unlock keys**, unlocks with it and removes the other one | |
| `rooms` | `page-chat` (a refused room), `page-text`, `page-enter`, `page-follow`, `page-side` | A room that is really made, private rooms and their members, offers, polls and votes, links, catch-up, the history in Pulse |
| `admins` | `page-directory`: listing, making and undoing an admin, thinking again | An admin who invites, removal and what the removed person sees, an admin in three tabs |
| `drafts` | `page-updates` keeps a draft in each of two rooms over an update | Drafts over a reload, and across communities |
| `alerts` | `page-side` opens Notifications | Unread counts, a browser notification and what it opens, the drawer with two communities |
| `switching`, `isolation` | `page-add` creates a second community and checks its name in **Connections** | Switching back and keeping drafts, windows, files and late answers in their own community. `native-files-check` has this for the script of Files only |
| `windows` | `page-desk` (open, move, minimize, bring back, close), `page-size` | Sizing at the eight edges, by keys, saved places, half-saved and cut-off calls on this page, low and narrow windows |
| `focus` | `input`: Tab, Shift+Tab, arrows, dialogs. `input_gate` at the real gate. `sound` after every Tab | The way of the focus through each window and back out of each dialog. Low windows and text direction in Apps are being written |
| `updates` | `page-updates`, `page-updates-away` | A Tor profile that must not ask, a list for another page, the end of support |
| `apps`, `programs` | `page-evaluator` with five broken copies | The other examples, and a program sent to somebody else |
| `faults`, `guest` | None. The worker is the same file as in the HTML page | A program that loops or fails, seen on the canvas |
| `devices` | `gate_links` `friend`, `phone`, `live`: the new person’s and the phone’s side, at the native gate. `page-device` shows the offline code and key on the desktop. `page-phone` checks touch controls | Pairing two native devices end to end, friend approval and three devices |
| `direct` | `page-links` checks address consent, creates an offer and disconnects | Codes exchanged by hand, a direct connection, a file over it |
| `relay` | `page-invite` finds a volunteer ticket immediately after an invite | Connecting a backup mailbox and helper |
| `onion` | `gate_canvas` `tor` and `gate_links` `tor`, with a stand-in for the Tor client | Everything after the gate: the Tor chip’s panel is only opened |
| `introduction`, `web/check tor` | **None**, see [Tor](#tor-on-the-native-page) | A Standard introduction and a full Tor community, with the stand-in and over the private Tor network |
| `files` | `page-files` with four broken copies: a small text and a picture taken in, shown, saved both ways and deleted | 256 MB, one byte more, and a file that crosses to somebody else |
| `scripts` | `web/native/check-build` and `check-preview` compare the page’s policy and parts | Text that reaches the page as HTML must not run, tried in a browser |
| `signatures`, `durability`, `revision` | None. Signing and storing are the same code in both pages | A run on this page |

### Tor on the native page

- **By hand, on the public Tor network:** the owner of the Tor checks reports one run on `b625387` in Chrome. A full Tor community chatted both ways and came back after a reload, and a new Standard community contacted nobody by itself. It had no Standard introduction.
- **Automated, on a private Tor network:** `web/check tor "canvasmeet canvastor"` runs two native profiles in Chrome and again in Firefox. It covers Standard introductions and full Tor communities, including refusal, cancellation and chat in both directions.
- **In CI:** no job runs `web/check tor`, for either page.

All of this has run in Chrome’s headless shell and in headless Firefox on Linux. Nothing here has run in Safari, on a phone or with a screen reader.

## Input and accessibility

Read in `ui.web` at `41b020d` (v0.0.24). “Done” means that the named check passes, and “Open” that no fix has passed one.

| Gap in the adapter | Affects | Owner | State |
| --- | --- | --- | --- |
| A module with imports is refused | Everything | Platform | Done. The page runs, and `check-build` compares the imports |
| Fonts are `system-ui`, and text is measured at a fixed width for each character | Every text | Platform, look | Done. The page has its own fonts, and `paint-check` has a page with damaged ones |
| Fields of several lines are left out of the mirror, and edits to them are refused | Composer, invites, codes, editor | Apps, input | Done. `input`, `page-enter` and `page-evaluator` type into them |
| No password field | Gate, link key | Input | Done. `input_gate` also looks for the password in the picture, storage and what is announced |
| Only buttons, one-line fields and switches reach a screen reader | Messages, headings, errors, dialogs | Input | Lists, choices and dialogs are checked in `input`. Headings and messages on the page are not |
| Nothing in Wasm reaches the announcer, so `status` in `look` is silent | Notices, new messages | Input, platform | Done for notices, which `input_gate` and `page-chat` hear once. New messages are not checked |
| `aria-pressed` needs `SELECTABLE`, and `look` sent only `SELECTED` | Tabs, lists, choices | Look | Done. `page-chat` reads it |
| A disabled button drawn as a plain box is not in the mirror | Every disabled button | Look | The platform saw **Stop** and **Reset** in the mirror while they are off. No check on the page asserts it |
| Lines were broken by code point, inside flags and families of emoji | Messages, names | Look | No check on the page has emoji |
| Arrows, Home, End and Delete, held keys, Ctrl, Alt and Meta are dropped | Windows, menus, editor | Input | `input` has them for fields and rows. Not checked for windows |
| No scrolling by touch | Phones | Input | Done with a simulated finger, in `input` and at the gate in `input_gate`, also from fields. Not checked on an iPhone |
| A closed menu gets no `aria-expanded="false"` | Menus, disclosures | Look, input | `look` and `desktop.blood` send bit 64. Done. `page-menu` reads it on the page |
| No selecting or copying of drawn text | Messages, codes, fingerprints | None yet | Open |

## What stays with the browser

Blood cannot do these on a canvas. Each keeps its present check, and the native page adds the last column.

| Function | Checked today | Native check |
| --- | --- | --- |
| File chooser and saved files | `files`, `rooms` | `asked_directly("files")` |
| Passkeys and security keys | `passkeys`, and [`pkg/passkey/example/check`](../pkg/passkey/README.md) | `asked_directly("passkey")`. Both desktops use [`pkg/passkey`](../pkg/passkey/README.md) through `web/passkeys.blood` |
| Clipboard | `tabs`, for the password and the invite | `asked_directly("copy")`, and what to do when it is refused |
| Camera for QR codes | `devices`, without a real camera | `asked_directly("camera")`. Its place on the canvas covers only its frame. [Off with its dialog](#late-answers) |
| Notifications | `alerts` with a stand-in | `asked_directly("notify")` |
| IndexedDB | `durability`, `drafts`, `page-storage`, and [`pkg/indexeddb/example/check`](../pkg/indexeddb/README.md) | Both desktops use [`pkg/indexeddb`](../pkg/indexeddb/README.md) through `web/storage.blood` |
| WebCrypto | `durability`, `signatures`, `isolation`, and [`pkg/webcrypto/example/check`](../pkg/webcrypto/README.md) | Both desktops use [`pkg/webcrypto`](../pkg/webcrypto/README.md) through `web/ciphers.blood` |
| Tab locks | `isolation` | None of it changes |
| WebRTC | `direct`, `relay`, `web/check tor`, and [`pkg/webrtc/example/check`](../pkg/webrtc/README.md) | Both desktops use [`pkg/webrtc`](../pkg/webrtc/README.md) through `web/direct.blood` and `web/volunteer.blood` |
| Tor, broker | `onion`, `web/check tor` | None of it changes |
| Worker for people’s own apps | `guest`, `faults` | None of it changes |
| Policy of the page | `scripts` | The single file works offline and asks nobody. The adapter’s style element is allowed without opening the policy to others |

### Late answers

A chooser, key, clipboard or camera may answer late, or twice. The rule is that of [`errands.blood`](../web/native/errands.blood):

| Meanwhile | The answer to community A |
| --- | --- |
| Another community came on screen, and A stays open | Still counts, for A alone. The one on screen shows nothing of it, and A shows it on return |
| A was closed, locked or opened again, or the question was cancelled or replaced | Goes nowhere |
| It was answered already | Goes nowhere |

`heard` in [`native_self.blood`](../e2e/native_self.blood) is a model of this from the person’s side, with 12 states and 37 steps. `replies` takes them all. `Switch` and `Leave` are separate steps in it. Four broken copies must fail, each at its own step: an answer from before a lock is accepted, a second answer counts again, the answer goes to the community on screen, and a valid answer is dropped because another community is on screen. The model covers one question and has no step for cancelling or replacing it. `errands_tests.blood` holds those rules, and the native page needs a check of them.

**The camera** is checked apart from this. It must be off as soon as its dialog is dismissed, and at once if the person allows it only afterwards. Two broken copies leave it on.

## Signed live updates

Releases for the canvas answer with a *scene*, which Blood draws ([updates.md](updates.md)). They have a signed list of their own, `scenes.txt`, with its own revision and floor. HTML pages keep `releases.txt` and their releases as they are.

`e2e/native_updates.blood` checks them on the native page. `e2e/updates-fixture` makes the site and the releases, among them a real release 11. Two people are in the community, and a model says after every step which release must draw. The walk `page-updates` and the walk `page-updates-away` together reach all seven states of the model: the message that 11 cannot draw comes before the update, after it, and in a room that is not open. What must hold is read from the picture:

| Step | What must hold |
| --- | --- |
| Release 11 is offered while a filter is chosen and a draft is written | **All** becomes **Everything** without loading the page. The filter, the draft and the open room stay |
| Check again | Settings says that this is the newest release |
| A message that 11 cannot draw is in the open room during the update | 11 does not take over. **All** stays, with the filter and the draft |
| That message comes after the update, or its room is opened then | **All** comes back with the filter and the draft, and a notice says so once |
| The HTML list `html-high.txt`, with revision 90 and floor 9, in place of `scenes.txt` | Refused. The release, revision and floor stay |
| Requests to the site | The native page never asks for `releases.txt`, and an HTML page never for `scenes.txt` |
| Forged, older or damaged list or release | Nothing changes |

The list for HTML is on the site as `releases.txt` all the time. Damaged means one byte short, and forged means one changed text under the old signature.

Two broken copies must fail it: one that loads the page again after an update, and one that asks for the list of the other kind. **Not covered by a broken copy:** a page that draws a bad scene, and one that loses the filter or the draft on the way back. The check looks for both, but nothing has proven here that it would notice. `web/scene_updates_tests.blood` has the broken cases for those decisions. `updates` keeps checking the HTML page, also with one of an earlier version. That an HTML page never asks for `scenes.txt` is not looked at in a browser.

## The harness

[`e2e/native.blood`](../e2e/native.blood) drives the same `Browser` as every other check. Before the page loads it adds [`probe.js`](../e2e/native/probe.js), which watches the calls to the canvas. The page has no code for tests.

| Call | Does |
| --- | --- |
| `open` | Opens a page with the probe in it |
| `click`, `tap`, `drag`, `swipe`, `wheel` | Real mouse, finger and wheel events. The first two find a control by name and first make sure that a person could press it |
| `press`, `keys`, `fill` | Real keys, with Shift and Control, and held down |
| `check`, `usable` | Whether a control has its name, is enabled, on the screen, free of HTML over it, and in the picture |
| `read`, `shows`, `reads`, `wait_text`, `labelled` | Words in the picture, also over several lines, or on one control |
| `lit`, `gpu_copies` | How many bright pixels each control has, and how often the page copied WebGPU layers before a successful trial |
| `resize`, `hover`, `holds` | Another window size or pixel density, the mouse without a press, and what a field holds |
| `laid_out` | No text cut at the side, none on another, and no line that ends inside an emoji |
| `only_canvas`, `foreign` | Visible HTML in place of the canvas, also in shadow trees and style sheets |
| `sound` | All of the rules that hold for any page: only the canvas, laid out, every enabled control inside the window usable, and a frame after Tab |
| `tab` | Moves on, and says whether a frame appeared |
| `chosen`, `press_disabled`, `said_once` | What a screen reader is told: a choice either way, a control that is off and stays off, and each change once |
| `opened`, `menu` | A menu says `true` or `false` for open, through open, closed and open again. An ordinary button says nothing |
| `paste`, `keeps_source` | A real Control+V. Pasted tabs stay tabs through typing, arrows and Backspace |
| `hold`, `asked_directly`, `answer_file`, `answer_text`, `answer_camera`, `refuse`, `cameras_on` | What the page asks of the browser, answers that come late or twice, and whether a camera is still on |

[`e2e/native_people.blood`](../e2e/native_people.blood) has what one person does on the canvas in a tab of their own: `create`, `invite`, `join`, `leave`, `back`, and `reach` for a button further down.

`e2e/native-check [PART...]` proves the harness in Chrome and Firefox at the same time. Each part has a browser of its own, and each fault below is a copy that must be caught:

| Part | Shows |
| --- | --- |
| `sight` | `sound` accepts the whole page and refuses five faults. A control is usable exactly when none of four rules is broken, in all 16 combinations of the model. Faults: text cut to a sliver, in the colour of its ground, under a shape, or on a canvas that is hidden or cut away, nine kinds of HTML, a copy out of a WebGPU canvas where the browser has one, and lines that are cut, on each other or broken inside a flag |
| `hands` | Mouse, finger, keys, held keys and wheel arrive. A focus frame that the browser draws late counts. Faults: no focus frame, and tabs that become spaces when pasted or at the next key |
| `told` | Faults: no word about the choice, a disabled button that is gone or still works, a change that is silent, said twice or said again when the mouse moves, a closed menu that is silent or still open, an ordinary button that says it is closed |
| `answers` | The tour above with its four faults, and a chooser that opens after the press |
| `camera` | The two faults above |

These parts open the page that `web/native/bundle` made, as in `PAGE=build/native.html e2e/native-check page`, and create a community at the gate on its canvas:

| Part | Checks |
| --- | --- |
| `page` | `sound` at the gate with a typed password, and on the bare desktop |
| `page-menu` | The member’s own menu says whether it is open, through open, closed and open again |
| `page-chat` | What is chosen in Chat and Files, and that a refused room is said once |
| `page-text` | The title of Chat, a room and a message, after redraws and at several sizes with one and two pixels to one. Fault: the canvas of the words is hidden or cut away while the controls are still there |
| `page-desk` | The bar, every launcher and the titles, while five windows open, move, hide, lie on each other and close. No WebGPU copies on the desktop before a successful trial. Fault: the canvas of the words is cut away |
| `page-size` | The gate scrolls to the password controls at the initial browser size. After creation, the bar and dock follow the window without another touch |
| `page-side` | The member’s menu, Notifications, Help, Pulse and Settings open, are laid out and go away |

| `page-directory` | Two people in two tabs list themselves and take themselves off, the creator makes an admin and undoes it, thinks again at the question, and both come back after a reload. The walk takes every step of a model from every state. Faults: a canvas that does not hear of the other tab, and names that say the opposite |
| `page-files` | Files with a text and a picture: an empty folder in the middle in a wide window and a narrow one, a chooser with and without a choice, both previews in the picture, a readable copy only after a yes, and an encrypted copy that comes back. The walk takes every step of a model from every state. Faults: a title beside the middle, an import that is lost, a preview without its bytes, and a picture that is not drawn. Not looked at: an import that fails in another community |
| `page-storage` | What the browser’s database does to a profile on this desktop: a full disk while a community is created, a full disk and an end without a reason while a room is created, a tab that leaves before a save is committed, and a full disk for a file. Each time the page says so or is gone, and after the next unlock everything saved is there and nothing refused is. The walk takes every step of a model from every state. Faults: a page that goes on after a refused save, a save in two transactions, and a full disk that passes for a saved file. The faults are made in the page’s IndexedDB. No disk was really full |
| `page-updates`, `page-updates-away` | Signed releases, see [above](#signed-live-updates) |
| `page-enter`, `page-follow` | Enter sends once and Shift+Enter makes a line, and a full conversation follows new messages. Faults in `page-enter-spoilt`: keys that send nothing, twice, on Shift or while a word is composed. Only in Chrome |
| `page-links` | Reject a bad listing and an offer without consent, then allow direct connections, read the offer and check that Disconnect clears it |
| `page-device` | Read an encrypted offline device code, show the key and check that focus moves to Close |
| `page-invite` | Reject a blank name, invite by Enter, read the private code, pause the QR display, press Next and find a volunteer ticket |
| `page-add` | Open Add a community, type an invalid invite, create a second community and check its name |
| `page-phone` | At 390 × 844, check six button heights of at least 44 points and tap to open and close device linking. This uses a desktop browser |
| `page-steady`, `page-steady-bare` | At 390 × 844 with a smaller and shifted visual viewport: the invite dialog, the first and second message, a pan, a pinch, the keyboard down, the phone on its side, the long Create form and refused passwords. After 200 ms the field is inside the visible part, and for 2 seconds it does not move, lose the keyboard or leave the page. `-bare` runs the same page without `moveBefore`. Faults: `-tall`, a surface as high as the page, `-late`, a bar and dock that only a timer refreshes, and `-torn`, controls that are inserted again. See [testing](testing.md) |
| `page-steady-walk` | Every action in every state of the keyboard model, with the surface, the bar, the focus and the place of the composer compared after each. Then 2,401 changes of the controls around the focused one, on real elements without `moveBefore`. Fault: a count of the elements that are there |
| `page-evaluator` | [blood-apps.md](blood-apps.md) |

The five dialog checks, the group `canvasdialogs`, and the keyboard checks, the group `canvassteady`, run in Chrome and Firefox. No software keyboard and no iPhone was used. The page checks never fall back to the small page. `page-text` still makes its invite through the old dialog behind the canvas. The editor of an app’s source needs `keeps_source` as soon as its pane is on the page.

[`e2e/native/parts`](../e2e/native/parts) puts every part in one group, and `e2e/native_parts_tests.blood` fails if one is missing, twice or unknown. `e2e/native-run` runs a part or a group in one browser.

**In `web/check` and CI:** every part is a word of [`.github/browser-plan`](../.github/browser-plan), some in shares, so `./check` and the browser jobs run each one in both browsers. Those of `canvaskeys` are only for Chrome. The build job makes the native page and the one that takes updates from the same commit and checks both. `web/native/check-pieces` runs what has a script of its own: the file bridge of Chat, the script of Files, the shared fields, and with `e2e/gate-check` every part of `gate_canvas` and `gate_links` in Chrome. It is in `./check` and in the job “Native preview”, with `surface-check`, `paint-check`, `fault-check`, `voice-check` and `entrance-check`. The Node tests run independently in “Browser adapters”. A missing page or browser fails. No older part was taken out or replaced.

**Before the old markup goes:** `web/native/look/icons_tests.blood` compares every icon with `web/host/index.html`. First keep the 44 drawings of that page as data for tests only, and let the test read that. Otherwise it has nothing to compare with.

**Limits**

- A word counts as seen if enough of its ink is in its box. Something else in the same colour could pass for it.
- For a control without text on it, only that something is drawn there is checked. Give `label` where there is text.
- Clips other than rectangles are ignored, so the picture decides alone there.
- Emoji have colours of their own, so for text with one any colour but the ground counts.
- `direct` still accepts an `await` of something that is ready already.
- The older desktop results above cover Canvas 2D. The separate `paint-check` exercises WebGPU, device loss and repeated layers in Chrome at one device pixel per CSS pixel. It also checks text at 6016 × 3384 with Canvas 2D.

## What comes next

1. The open entries of [the table](#from-the-older-checks-to-native-ones). These include exchanging codes between two native devices and switching back after creating a second community.
2. A person’s look in Safari and on a phone.
3. The whole gate of [desktop-parity.md](desktop-parity.md#the-gate) on the native page. Only then the HTML goes.
