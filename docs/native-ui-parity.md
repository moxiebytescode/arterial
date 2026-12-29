# Parity of the native desktop

What the desktop that Blood draws on a canvas ([`web/native`](../web/native/README.md)) must keep from the HTML page, and how each part is checked.

**No surface is ported and checked yet.** On 29 December 2026 only the [harness](#the-harness) exists and has run, against a small page of its own. A row counts as done when its native check passes in Chrome and Firefox, and a broken copy fails it. The HTML page and [its checks](desktop-parity.md#the-gate) stay until every row is done.

The inventory comes from reading `web/`, `view/`, `polls/` and `e2e/` at `c805f98`, and the changes for Tor introductions that were not committed then.

## Seen by a person

| Date | Browser | Page (SHA-256) | Seen |
| --- | --- | --- | --- |
| 29 December 2026 | Safari | A preview that drew with WebGPU | As soon as a window opened, all words, the bar and many launchers were gone. Chrome showed them |
| 29 December 2026 | Safari | `b2c659f8…`, the preview that draws with Canvas 2D | Words, bar and launchers are back |

The second line speaks for that fault only, and for no other part of the page. No check here runs in Safari. The suspected cause is that `ui.web` copies its WebGPU canvas into the canvas of the words with `drawImage` when a window lies over earlier words. `web/native/js/paint-check` reproduces the loss in Chrome: with a working WebGPU all words are there, and when the first such copy is given again for the rest of the frame, the words, bar and dock are gone as in the person’s picture. That Safari does this is an inference. Pages from `1369476` on never draw with WebGPU, and nobody has seen one of those in Safari yet. `page-desk` counts such copies in any browser and allows none.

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

## Rules for every surface

1. **Seen.** Its words are drawn on the canvas and are in the picture that the browser takes. A name in the accessibility mirror alone proves nothing.
2. **No HTML in its place.** `only_canvas` finds none. The exceptions are the text of a field in the mirror, which the browser draws on a transparent ground, and the [portals](#what-stays-with-the-browser).
3. **Laid out.** No text is cut off at the side without an ellipsis, and no lines lie on each other. Long names, 320 pixels and large text are part of this.
4. **Used by hand.** A real mouse, a finger and the keyboard each do it. The control with the keyboard has a visible frame.
5. **Told to a screen reader.** Controls have names, and headings, messages, errors and status are there too.
6. **Same decisions.** The Blood models of today still hold. A rule that moves out of `host.js` or `style.css` takes its broken copy with it.

## Surfaces

Checks in the third column are parts of `web/check` with HTML selectors. The last column is what the native check must do beyond the rules above.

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

The platform keeps the gate as HTML for now. That is an **open part** of the request to move everything.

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

## Input and accessibility

Read in `ui.web` at `41b020d` (v0.0.24). “Open” means that no fix has passed a check.

| Gap in the adapter | Affects | Owner | State |
| --- | --- | --- | --- |
| A module with imports is refused | Everything | Platform | Open |
| Fonts are `system-ui`, and text is measured at a fixed width for each character | Every text | Platform, look | Open |
| Fields of several lines are left out of the mirror, and edits to them are refused | Composer, invites, codes, editor | Apps, input | Open |
| No password field | Gate, link key | Input | Open |
| Only buttons, one-line fields and switches reach a screen reader | Messages, headings, errors, dialogs | Input | Open |
| Nothing in Wasm reaches the announcer, so `status` in `look` is silent | Notices, new messages | Input, platform | Open |
| `aria-pressed` needs `SELECTABLE`, and `look` sent only `SELECTED` | Tabs, lists, choices | Look | Reported by review of `fd8942b` |
| A disabled button drawn as a plain box is not in the mirror | Every disabled button | Look | Reported by review of `fd8942b` |
| Lines were broken by code point, inside flags and families of emoji | Messages, names | Look | Reported by review of `fd8942b` |
| Arrows, Home, End and Delete, held keys, Ctrl, Alt and Meta are dropped | Windows, menus, editor | Input | Open |
| No scrolling by touch | Phones | Input | Open |
| A closed menu gets no `aria-expanded="false"` | Menus, disclosures | Look, input | `look` and `desktop.blood` send bit 64. The mirror of the bundled page must read it, which `page-menu` checks |
| No selecting or copying of drawn text | Messages, codes, fingerprints | None yet | Open |

## What stays with the browser

Blood cannot do these on a canvas. Each keeps its present check, and the native page adds the last column.

| Function | Checked today | Native check |
| --- | --- | --- |
| File chooser and saved files | `files`, `rooms` | `asked_directly("files")` |
| Passkeys and security keys | `passkeys` | `asked_directly("passkey")` |
| Clipboard | `tabs`, for the password and the invite | `asked_directly("copy")`, and what to do when it is refused |
| Camera for QR codes | `devices`, without a real camera | `asked_directly("camera")`. Its place on the canvas covers only its frame. [Off with its dialog](#late-answers) |
| Notifications | `alerts` with a stand-in | `asked_directly("notify")` |
| IndexedDB, WebCrypto, tab locks | `durability`, `signatures`, `isolation` | None of it changes |
| WebRTC, Tor, broker | `direct`, `relay`, `onion`, `web/check tor` | None of it changes |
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
| `lit`, `gpu_copies` | How many bright pixels each control has, and how often the page copied out of a WebGPU canvas |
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
| `hands` | Mouse, finger, keys, held keys and wheel arrive. Faults: no focus frame, and tabs that become spaces when pasted or at the next key |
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
| `page-desk` | The bar, every launcher and the titles, while five windows open, move, hide, lie on each other and close. No copy out of a WebGPU canvas. Fault: the canvas of the words is cut away |
| `page-size` | The bar and the dock follow the window without another touch |
| `page-side` | The member’s menu, Notifications, Help, Pulse and Settings open, are laid out and go away |

| `page-directory` | Two people in two tabs list themselves and take themselves off, the creator makes an admin and undoes it, thinks again at the question, and both come back after a reload. The walk takes every step of a model from every state. Faults: a canvas that does not hear of the other tab, and names that say the opposite |
| `page-files` | Files with a text and a picture: an empty folder in the middle in a wide window and a narrow one, a chooser with and without a choice, both previews in the picture, a readable copy only after a yes, and an encrypted copy that comes back. The walk takes every step of a model from every state. Faults: a title beside the middle, an import that is lost, a preview without its bytes, and a picture that is not drawn. Not looked at: an import that fails in another community |
| `page-updates`, `page-updates-away` | Signed releases, see [above](#signed-live-updates) |
| `page-enter`, `page-follow` | Enter sends once and Shift+Enter makes a line, and a full conversation follows new messages. Faults in `page-enter-spoilt`: keys that send nothing, twice, on Shift or while a word is composed. Only in Chrome |
| `page-evaluator` | [blood-apps.md](blood-apps.md) |

They run only when they are named, and never fall back to the small page. `page-text` still makes its invite through the old dialog behind the canvas. The editor of an app’s source needs `keeps_source` as soon as its pane is on the page.

[`e2e/native/parts`](../e2e/native/parts) puts every part in one group, and `e2e/native_parts_tests.blood` fails if one is missing, twice or unknown. `e2e/native-run` runs a part or a group in one browser.

**In `web/check` and CI:** not yet. The groups become words of `.github/browser-plan` once the changes for Tor introductions in it and in `web/check` are committed. The page is built there from the same commit. A missing page or browser fails the check. No present part is replaced.

**Before the old markup goes:** `web/native/look/icons_tests.blood` compares every icon with `web/host/index.html`. First keep the 44 drawings of that page as data for tests only, and let the test read that. Otherwise it has nothing to compare with.

**Limits**

- A word counts as seen if enough of its ink is in its box. Something else in the same colour could pass for it.
- For a control without text on it, only that something is drawn there is checked. Give `label` where there is text.
- Clips other than rectangles are ignored, so the picture decides alone there.
- Emoji have colours of their own, so for text with one any colour but the ground counts.
- `direct` still accepts an `await` of something that is ready already.
- The parts are not in `web/check` or `.github/browser-plan` yet, because those files are being changed for Tor. The probe has not run on a page drawn with WebGPU yet, only on the Canvas 2D that Chrome falls back to here.

## Order

1. Platform: a page that runs. Then the harness runs on it, with `only_canvas`, `laid_out`, offline and policy.
2. Input: every open row above that a pane depends on.
3. Desktop shell and drawers, then Files, Directory, Settings, Pulse and Apps.
4. Interface 2 for releases, then Chat.
5. Dialogs, then the gate.
6. The whole gate of [desktop-parity.md](desktop-parity.md#the-gate) on the native page. Only then the HTML goes.
