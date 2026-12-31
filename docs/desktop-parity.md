# Desktop parity

> **Historical results.** This comparison covers the revisions named below. For the current desktop, see [native browser coverage](native-ui-parity.md) and [verification](testing.md).

The [full gate](#full-gate-on-5ff900e) **passed** on `5ff900e`. Nothing found in it blocks parity with `0d86f99` in headless Chrome and Firefox. **It does not cover later commits.** `980e3ac` adds small Blood apps and changes the page, so the gate has to run again there. [What it leaves open](#what-it-leaves-open) is listed below. The coverage tables come from reading, and the [first run](#first-run-of-the-gate) and the notes [after it](#after-the-first-run) are kept as history.

## Full gate on 5ff900e

29 December 2026, by an agent that wrote neither the shell nor the checks. Clean exports of the exact commits. The page, the drivers and the page of `0d86f99` were built from source. Chrome 159.0.8154.112 and Firefox 162.0.2, headless.

The tested page has 1,930,467 bytes and SHA-256 `8586dd873b7fcb5b4256d7daa71ca0418d0c30adebf9b014a9c6137945eb4bd8`. `49378ae`, `3776ff5` and `5ff900e` build the same bytes, and only tests and notes differ between them. Results from `3776ff5` therefore hold for this page.

| Check | Commit | Result |
| --- | --- | --- |
| `./check` | `5ff900e` | **Passed** in 1,240 s. 454 optimized Blood tests and 1 with `tape`, none skipped. All 20 parts in Chrome and 19 in Firefox, with the whole of `windows` in both |
| `web/check peers` with `EARLIER` | `3776ff5` | Passed, all 20 parts |
| `web/check firefox` with `EARLIER` | `3776ff5` | 18 of 19 parts passed, with every step that uses the page of `0d86f99`. `windows` **failed** by the race below |
| `alerts` and `onion` in full Chrome | `3776ff5` | Passed |
| `tabs`, `alerts` and `updates` in Firefox without the synthetic settings | `3776ff5` | Passed |
| `web/check tor "rooms tabs two admins"` | `3776ff5` | Passed in both browsers |
| `web/check files` | `3776ff5` | Passed. 256 MiB crossed between two Chrome profiles with reloads, byte for byte, and one byte more was refused. Import took 52 s and the transfer 50 s. The memory readings came out empty |
| `web/check interop`, Chrome | `3776ff5` | Passed |
| `web/check tor "mesh change hidden"` | `3776ff5` | `mesh` and `change` passed in both browsers, `hidden` in Firefox. `hidden` **failed** in the headless Chrome shell, which never hides a tab, not even with two blank pages. In full Chrome 159 it passed, and in Firefox again |
| `./check` | `49378ae` | **Failed** in Firefox `windows`, by the race below. Everything else passed |
| `./check` | `0093354` | Passed, with an earlier page |

**The race** was in the check, not in the page. `half_saved.blood` has a copy that skips a save. A late call from the opening of the profile sometimes saved everything anyway, so the copy was caught one step later than required. A trace showed it in 4 of 30 walks. `5ff900e` counts a save only for the change that made it.

**Compared with `0d86f99`**

- All 436 of its test names are still there.
- Desktop, Chat, Directory, Files, Pulse and Settings look the same at 1280 × 800, 844 × 390, 393 × 852 and 320 × 568, in Chrome with an empty community. Different are the focus frame around a title bar, the marks in the dock, and the frame of 8 pixels at 1280.
- The page is 35,259 bytes larger. It was ready in 0.44 s, and in 0.43 s before. The first window took 27 ms, and 20 ms before. These are single readings on a busy computer.
- With a simulated finger in Chrome, taps, **Back**, and moving and sizing a window on a tablet work, and nothing drags on a phone. With the mouse, windows stop at every edge and each community keeps its places.

### What it leaves open

| | State |
| --- | --- |
| An arrow key still held while the page is left | The move is lost, in 10 of 10 tries in Chrome. `334538a` lost none. A key that was released loses nothing |
| A drag that ended less than about 5 ms before the page is left | The move is lost, in 3 of 10 tries, and 4 of 10 on `334538a` |
| A long file name in an offer at 780 × 380 | By the author’s report, a name of 44 characters can cover words above the offer. **Accept** and **Decline** stay in view |
| Firefox `windows` together with `EARLIER` | Not repeated after the race was fixed. No step of `windows` uses the earlier page |
| Memory with large files | Not measured. The readings of `web/check files` came out empty |
| Not run | A visible browser window, Safari, a real phone or tablet, touch in Firefox, the system’s own notification, screen readers, a real camera or security key, public Tor. [G5](#gaps-to-close) is not written |

`0d86f99` did not save the place of a window at all, so the first two are not lost parity.

**Evidence**, on this computer only, in `~/.cache/arterial-full`: the page is `tested-5ff900e.html` and the old one `0d86f99.html`. Each log in `logs/` names its commit, page, load, time and exit code: `5ff900e-check.log`, `3776ff5-*.log`, `49378ae-check.log`, `0093354-check.log`, `5ff900e-probe-*.log`, `*-leave-*.log`, `hide-probe.log` and `diag-idle-*.log`. Pictures and probes are in `probe/`. Its `env.sh` sets `BLOOD_DB` to another workspace. Unset it first, or `blood check` passes without looking at Arterial.

## Evidence for the baseline

- GitHub’s checks passed for the pull request that became `0d86f99`.
- A local `./check` passed on 29 December 2026 in Chrome 159.0.8154.112 and Firefox 162.0.2, with every part of the [browser plan](../.github/browser-plan). That tree was the one just before the last resize fix, with 435 Blood tests.
- With the fix, 436 Blood tests and the updates scenario passed again in both browsers. The other parts were not repeated locally.

### G3 and G4 on the present page

[`narrow.blood`](../e2e/narrow.blood) from `f526134` adds both to the `updates` part. It changes no page code.

| Evidence, 29 December 2026 | State |
| --- | --- |
| `updates` and `alerts` in Chrome and Firefox | Passed, by the logs. They ran in isolated clones of `a9a686c` with the new e2e files copied in and another port, minutes before the commit. The clones are gone, so nobody can compare their files with `f526134` |
| 300 filtered Blood tests | Reported by the author. No log was found. `f526134` has 437 tests |
| Review of the check | By reading only. The tour takes all 30 steps between the 8 states of its model |
| The new shell | **Not run** |

The check does not show:

- **Touch.** It sets the size and calls `click()`. It never makes the pointer coarse, so the landscape half of the phone rule is not part of G3.
- **The system’s notification.** `Notification` and the focus of the window are stand-ins, and the test calls `onclick` itself.
- **The draft and the focus throughout.** The draft is not read after the notification. The focus is not read after Back.
- **A notification on a phone.** Only the broken copy gets there, by accident.

These must be settled before G3 and G4 count for the new shell:

| | Weakness | Fix |
| --- | --- | --- |
| R1 | The check accepts any `[data-app=Chat]`, and `checkVisibility()` ignores what lies on top. With several windows open, Chat could stay behind Settings and still pass. `alerts.blood` has the same condition | Require Chat in front, and find the message with `elementFromPoint` |
| R2 | The copy that ignores `Reveal` passes as caught when a wait of three seconds ends, whatever the reason. It also runs at 720 pixels, where the tour stopped, and the good page at 1280 | Set the same size for both. Require **Links** still pressed and the new message absent |
| R3 | The three broken layouts are compared with one reading each, and never go through the tour. “Both panes hidden” expects an empty answer, which any covered page gives | Read the good layout at the same size before and after each fault |
| R4 | `reveal_tests` checks the filter against real code, and `outside_tests` models notifications in one community. No model holds the filter, two communities and a notification together | Add that model, or state the gap when the work is called complete |

These notes describe `f526134`. `1a11f7c` settles R1 to R4, as [the run below](#first-run-of-the-gate) confirms.

## First run of the gate

29 December 2026, by an agent that wrote neither the shell nor the checks, on `334538a` against `0d86f99`. Isolated copies, with only the ports 17912 and 17913 changed. Other agents kept the computer busy, with a load of 5 to 54 on 8 cores.

| Check | Result |
| --- | --- |
| `blood check`, `blood lint` | Passed. Lint gives advice only |
| Blood tests | 442 optimized and 1 with `tape`, all passed. The 436 test names of `0d86f99` are all still there |
| `./check` | **Failed** at Chrome `windows`, “a place outlives a reload”. The other 19 Chrome parts passed. It stopped before Firefox |
| `windows` alone in Chrome, four at once | Passed four times, so the failure comes and goes |
| `web/check firefox --built` | Passed, all 19 parts, with the synthetic profile below |
| `updates` with `EARLIER`, Chrome | **Failed** at “waited for the open profile”: `chat_on_phones` left three more profiles with the same password. With the two steps swapped in a private copy it passed |
| `onion` and `alerts` in full Chrome 159 | `onion` passed. `alerts` **failed**, on the old page too |
| `web/check tor "rooms tabs two admins"` | `tabs` and `two` passed in both browsers. `rooms` and `admins` **failed** in both, see F4. With only that wait corrected, in a private copy, both passed in both browsers |
| Page size | 1,895,208 bytes before, 1,920,835 now |
| Click on Chat to its window, Chrome | 13 to 41 ms before, 13 to 62 ms now, on a busy computer |

`01ebc64` gives the profile that goes back and forth its own browser. Its page is the same, byte for byte, so the other results hold for it too. There `updates` with `EARLIER` passed in Chrome and Firefox.

`7af7b1d` changes the page, so **the results above do not hold for it**, and the gate has to run again. Only this ran there: the probe for F1, `windows` in Chrome and Firefox, and `alerts` as `f4bb925` has it. All passed. The author of the change also reports both `windows` runs as passed. A review of `7af7b1d` is still to come.

`f4bb925` changes only the check. All 7 lines of `alerts` passed on the page of `7af7b1d` in full Chrome 159, headless Chrome and Firefox, and on the page of `0d86f99` in full Chrome. That includes its broken copies. The author reports the same.

**Findings**

| | Finding | Kind |
| --- | --- | --- |
| F1 | A window taken hold of while it opens is saved too small, and shrinks each time: Files went from 1040 to 1009, 979 and 950 pixels. `boundsOf` measures with the `scale` of the opening animation. An arrow key at once does the same. The old page keeps its size | Regression, fixed in `7af7b1d`: 1040 three times |
| F2 | The last move can be lost if the page is left before it is saved. Seen once in 16 tries, with the processor slowed 8 times, and not in 16 tries on the old page. That write path is unchanged. It may explain the failure of `windows`, but this is not shown | Open. Since `7af7b1d` the check waits for the save. A page that is left still does not, see [below](#after-the-first-run) |
| F3 | In full Chrome the page of `alerts` is 780 × 380. The middle of a tall offer lies under the title bar, so `VISIBLE`, new in `1a11f7c`, fails. The older check passes there. `alerts` needs to set a size | Fault of the check, fixed in `f4bb925` |
| F4 | `rooms` over Tor waits until `#torState` is gone, but `7e0404b` made it a fixed part of the page. By reading, this fails on `0d86f99` too. `admins` stops at the same wait | Older fault of the check, fixed in `ab33ce2` |
| F5 | In Settings at 844 × 390 the text starts at the left edge. It used to stand in a column in the middle | Appearance, fixed in `51bb207` |
| F6 | On a desktop as short as 780 × 380 the messages and the answers to an offer are covered or out of reach. F3 came from this, and a larger page in the check does not mend it. The old page has it too | Fixed in `51bb207` |

**R1 to R4**

- **R1.** The check asks for Chat in front and finds the message with `elementFromPoint`. Settings over Chat, and a cover over everything, both fail it.
- **R2.** The copy that ignores `Reveal` is compared at 1280 and 360 pixels, like the good page. **Links** must still be pressed and the message absent, and **All** must then show it.
- **R3.** Four broken layouts take the tour. Each must stop at its own step with its own finding, and the same place must be right before and after the fault.
- **R4.** `notices_tests` holds two communities, the filter and the notification in one model, with four broken copies that must fail at the press itself.

**G1 and G2 on both pages.** `windows.blood` needs `data-window`, so it cannot run on the old page. A separate probe with a real pointer in Chrome did, without a broken copy.

| | `0d86f99` | `334538a` |
| --- | --- | --- |
| Edges | Stops 6 pixels from the left and right, and at the bar and dock | Stops at all four edges, and at the community list |
| Another app, a changed size | Back to the middle | Keeps its place, and fits a smaller desktop |
| Another community | Not run | Each keeps its own places, also if a window is held during the switch |
| Phone | Fills the page, does not drag, no offset afterwards | The same, and the place returns |
| Maximized | Does not drag. Double click maximizes | The same |
| Minimize and Close | Both show the desktop and focus the launcher. Close empties Files and Settings | The same, and Close empties Directory too. Other windows stay open |
| Reload | Saves only maximized | Saves the place too, see F2 |

**Touch.** In Chrome with a simulated finger, taps opened Chat, Directory, Files and Settings over the whole page at 393 × 852 and 844 × 390. A drag moved nothing there. A room opened, and **Back** returned to the list. At 1180 × 820 a finger moved and sized a window. This was a probe, not a check in the repository.

**By eye**, at the four sizes: apart from F5, the frame around a title bar that the probe opened from a script, and the marks in the dock, no app looked different.

**Not covered:** a real phone or tablet, touch in Firefox, the system’s own notification, G5, `web/check files`, `web/check tor hidden`, plain Firefox without the synthetic profile, and messages between a page of `0d86f99` and the new one.

Logs and the probe are on this computer only, in `~/.cache/arterial-verify`: `logs/check.log`, `firefox.log`, `tor.log`, `win-1.log` to `win-4.log`, `earlier-*-updates.log`, `head2-*-updates.log`, `head3-*-windows.log`, `f4-*-alerts.log`, `tor-fixed-*.log`, `full-alerts-*.log`, `probe-*.log`, and `probe.py`.

## After the first run

Up to `25cecf5`, 29 December 2026, before the [full gate](#full-gate-on-5ff900e). The runs below are reports of the authors, on the parts they changed. Some logs are still on this computer, but they do not name the commit they ran on.

| Commit | Change | Reported runs |
| --- | --- | --- |
| `ab33ce2`, `333ce6b` | Lock over Tor, for F4. Lock must leave a new page without names, messages or Tor state. Four broken copies | `rooms` with the page of `7af7b1d`, `admins` and `two` with that of `01ebc64`, passed in both browsers |
| `357ef8f`, `0927598`, `08d8983` | `alerts` lays its heading over the offer without moving it, and waits for the wheel to rest. A slow copy of the drawer fault is caught too | See `51bb207` |
| `51bb207` | For F5 and F6. Chat and Files follow their own window, down to 320 × 240. The edges lie in a frame of 8 pixels. Two models, and 11 broken style sheets caught | 449 Blood tests. `windows`, `alerts` and `focus` in both browsers |
| `5e55765` | Something saved during a drag keeps the place before it. A model, with the old save as a broken copy | See `25cecf5` |
| `25cecf5` | Selected text no longer takes the pointer from a window. A held arrow key is also saved at `blur`, `visibilitychange` and `pagehide`, which `5e55765` had dropped. A model of 8 states for the text | Before the commit, on a clean export: 449 Blood tests and the one with `tape`, `windows` and `focus` in Chrome, `windows` in Firefox without the steps that need the focus |

What these runs did not show, and what settled it:

- **Lock over Tor.** Since `e95ef67` the locked page stays open until both others count one member fewer, so the check tells Lock from leaving. It passed in both browsers. For the locked page it still reads HTTP requests only, which leaves out WebRTC and generally WebSockets.
- **Leaving the page.** Still open, see [what the gate leaves open](#what-it-leaves-open).
- **Tab in Firefox.** `d452df8` starts Firefox on a small page instead of `about:blank`. The tour of Tab and Shift+Tab and its broken copies now run there, and a page without the focus fails the check.
- **Small windows.** `e8e048e` adds two models and the checks at 780 × 380 and on a phone held sideways.
- **The crashes in Firefox.** `d452df8` explains the ones in `app_presence` and `app_settle`: Firefox ended the running script while the page was left, and the next event entered Blood in the middle of that call. The page now lets nothing in after such a call, and `49378ae` saves nothing by itself after one. Both have a model and broken copies. The single crash in `app_ask` was never traced. No run of the gate showed it.

## What decides what today

This describes `0d86f99`. On the branch, [`windows.blood`](../web/windows.blood) decides where windows are and how they lie over each other.


| Layer | Holds |
| --- | --- |
| [`page.blood`](../web/page.blood), [`desk.blood`](../web/desk.blood), [`shell.blood`](../web/shell.blood) | Which window is in front, maximized, the conversation, saved layout. One window shows at a time. There is no stacking |
| [`render.blood`](../web/render.blood), [`alerts.blood`](../web/alerts.blood), [`explorer.blood`](../web/explorer.blood), [`window.blood`](../web/window.blood) | HTML for 13 panes, and the list of communities |
| [`updates.blood`](../web/updates.blood), [`view/`](../view) | Choice, migration and rollback of releases. A release draws `thread` and `announce` only |
| [`host.js`](../web/host/host.js) | Dragging, focus, scroll, drafts, phone height, dialogs, notifications. IndexedDB is in [`storage.js`](../web/static/storage.js) and [`pkg/indexeddb`](../pkg/indexeddb/README.md). WebCrypto is in [`ciphers.js`](../web/static/ciphers.js), [`ciphers.blood`](../web/ciphers.blood) and [`pkg/webcrypto`](../pkg/webcrypto/README.md) |
| [`style.css`](../web/host/style.css) | Window sizes, and which pane shows, through `:has()` on `data-app`, `data-front` and `data-wide` |

## Coverage

**Model** is a Blood test with a broken copy. **Page** is a part of `web/check`, in both browsers unless noted.

| Surface | Model | Page | Gap |
| --- | --- | --- | --- |
| Gate: Create, Join, Unlock, generated password, several matches | `gate_tests`, `vault_tests`, `web_tests` | `tabs`, `focus`, `keyless` | |
| Dock, Show desktop, one window in front, Pulse from the heartbeat | `web_tests`: 6 states, 42 steps | `tabs`, `alerts`, `rooms` | Hover purpose, badge position |
| Maximize, saved over a reload | `web_tests`: 32 states | `direct` | Restore. Double click on the title bar |
| Title bar **Minimize** and **Close**, and where the focus lands | `web_tests`, Minimize for Pulse only | None | [G2](#gaps-to-close) |
| Dragging, its limits, recentering | None | None | [G1](#gaps-to-close) |
| Clock, wallpaper, loading screen | None | `tabs`, `onion` (loading) | Clock |
| Chat: rooms, direct messages, polls, notices | `web_tests`, `polls_tests`, `rooms_tests` | `rooms`, `direct`, `tabs` | Enter to send, Shift+Enter, input methods. The checks press Send |
| Drafts and failed attachments | `web_tests` | `drafts`, `switching` | |
| Files: folders, search, grid and list, preview, picker, export, Shared | `web_tests`, `files_tests`, `shelves_tests` | `tabs`, `rooms`, `direct`, `devices` | Preview on a phone |
| Directory and admins | `web_tests`, `admins_tests` | `admins`, `focus` | |
| Several communities | `communities_tests`, `window_tests` | `switching`, `isolation` | |
| Invites, friend links, QR, linked devices | `friend_tests`, `device_link_tests`, `live_invite_tests` | `devices`, `admins` | A real camera |
| Unlock keys | `keys_tests` | `passkeys` and `keys` of `gate-check`, Chrome only | A real key |
| Onion, its panel, Tor startup | `onion_tests`, `startup_tests` | `onion` | Real Tor: `web/check tor` |
| Connections and pairing | `link_tests`, `pair_tests` | `direct`, `relay`, `devices` | |
| Help and its topics | `web_tests` | `tabs`, `focus`, `switching` | The topic list on a phone |
| Pulse, pause, reduced motion | `web_tests` | `rooms` | The heart’s beat, and the setting of the device |
| Drawer, bell, notifications | `alerts_tests`, `outside_tests` | `alerts` | The system’s own notification |
| Focus, scroll, the newest message | None | `focus`, with four broken copies | |
| Durability, signatures, revision, script policy | `replay/` | `durability`, `signatures`, `revision`, `scripts` | |
| Live updates | `updates_tests`, `releases_tests`, `migration_tests` | `updates` | |

### Phone and size changes

The phone rule is `(max-width: 720px), (pointer: coarse) and (max-height: 500px)`. It is written in `style.css`, `host.js` and the tests, and must stay the same in all of them.

| Behavior | Held by |
| --- | --- |
| Panels stand at the right edge through keyboard and rotation | `panels.blood` in `switching`, **Chrome only** |
| Composer, Send and newest message at five sizes, and with a panned keyboard | `communities.blood` `phone`, **Chrome only** |
| Drawer at 320 × 740, and at 320 × 568 with large text, with six broken copies | `side.blood` in `alerts`, both |
| The bar of a Tor community from 320 to 600 pixels | `side.blood` `bar`, both |
| Filters stay in reach over all six changes between 1280 × 800, 320 × 568 and 640 × 330 | `filter_sizes.blood` in `updates`, both |
| `data-short` and the phone height are cleared on the way back to a wide window | `filter_sizes.blood`, for `data-short` |
| Chat shows the list or the conversation, and **Back** returns to the list | `narrow.blood` in `updates`, both, by size and without touch ([G3](#g3-and-g4-on-the-present-page)) |
| A dragged or maximized window becomes a phone page and returns | **None** ([G1](#gaps-to-close)) |

### Notifications and the filter

A row or a browser notification must show its message even if a saved filter would hide it. `alert-open` answers `Reveal(peer)`, which sets the filter to **All**. The `updates` part checks this with a drawer row, a room change and a draft. It must also:

- lead only to the place, and never accept, vote or send
- close the drawer, Connections, menus and dialogs, but keep a pairing that waits for approval
- show the newest message, and give the focus to the field or the item
- stay in its own community, and end every browser notification on lock

`narrow.blood` checks a browser notification with a filter set, across two communities, with a stand-in for the browser’s own ([G4](#g3-and-g4-on-the-present-page)).

### Signed live updates

Keep these while the shell changes:

- Interface 1 and forms 1 to 3. The release answers with HTML text for `thread` and `announce`. A desktop that no longer takes HTML there needs interface 2, and then **no release already signed fits**.
- The same text box element, its draft, the open room and the connection survive an update. The test marks the element, so a repaint that replaces it fails.
- A forged, older, damaged or unreadable list changes nothing. A release that traps goes back to the one before.
- A Tor profile and an ordinary page ask nobody. The page’s policy blocks the rest.
- `host_view_*` calls never enter the core again from an import.

## Gaps to close

Write these against the present page first, so that they describe the baseline and not the new code. G3 and G4 are written and passed there. G1 and G2 have [`windows.blood`](../e2e/windows.blood) and two models in [`windows_tests.blood`](../web/windows_tests.blood), for the new shell only. There a place is kept where G1 asks to recenter. G5 is open.

| | Check | Broken copy that must fail |
| --- | --- | --- |
| G1 | Drag to each edge: the window stays between the community list, bar, dock and right edge. A window resize, another app and a community switch recenter it. A maximized window and a phone do not drag. Wide to phone to wide leaves no offset. Both browsers, real pointer input | No limit. An offset kept on a phone |
| G2 | Minimize and Close from each app: both show the desktop. For Files and Settings, Close empties `#dock` and Minimize leaves its content there. A reload cannot tell them apart, because every unlock starts at the desktop. Focus returns to the launcher. Double click maximizes and restores | Close that acts as Minimize |
| G3 | In Chat, 1280 to 360 pixels with a room open, Back, choose a room, and wide again, with a draft and a filter set. Also at 720 and 721 pixels | Both panes hidden. The draft lost |
| G4 | A browser notification for a message that the filter **Links** hides, in a community that is not on screen | `Reveal` ignored |
| G5 | The `phone` and panel checks in Firefox, where the driver can set the size but not touch | The forced bottom sheet that the Chrome check already uses |

G1 and G2 need a Blood model of position and size with the shell replayed against it, as [CONTRIBUTING.md](../CONTRIBUTING.md#model-verification-is-required) asks. G5 would be new coverage, not parity.

**Edited copies.** Many page checks replace one exact line of `host.js` or `web/static/` and require a failure. `swap` stops if the line is gone. When a rule moves to Blood, move its broken copy too, into a model or a fault in the new code. Do not delete it. The lines are in `focus`, `alerts`, `drafts`, `rules`, `publication`, `onion`, `updates` and `communities`.

**Selectors.** The tests use ids, `data-act`, `data-arg`, `data-app`, `data-wide`, `data-link` and `data-state`. Keep them. A changed selector in the same commit as changed behavior hides a regression.

## Where Blood can replace host code

Blood 0.0.24 has no DOM library in `std`. A browser needs some JavaScript for DOM, IndexedDB, WebCrypto, WebRTC and WebAuthn.

| Candidate | Verdict |
| --- | --- |
| Rules now in `host.js` | **Do first.** Pure Blood, no new dependency: window position and limits, the phone and short rules, where focus goes after an action, which panels close before `reach`, and whether the conversation follows. The host measures, sends numbers, and applies the answer |
| `html` package | **Later, if it earns its size.** `Buffer`, `Attrs` and `Url` could replace [`Markup`](../view/markup.blood), and check attributes and URLs. It is already in `package.lock` through `http`, but not in the page. Port one pane, compare the HTML byte for byte, and measure the Wasm. Keep `<bdi>` around names. Leave signed releases alone |
| `ui.web` for the desktop | **No.** It draws quads and text itself and mirrors controls for screen readers. Its host is about 145 KB of JavaScript without the tests, more than `host.js` at 41 KB. By its source, plain buttons get no `aria-expanded="false"`. Native dialogs, popovers, selection, file inputs and the HTML releases would all need replacing, and every selector here would break |
| `ui.web` for one app | Only as a separate experiment, such as a canvas inside a window |
| `ui.tokens`, `motion` | Not needed. CSS holds both, and follows reduced motion |

Keep the split of [the Wasm exports](../web/wasm/exports.blood): Blood paints during a call, and the host never calls back in from an import.

## The gate

Run in this order. Do not run two of these at once: `web/check` uses fixed ports, and the updates site needs 127.0.0.1:17913.

```sh
blood=.toolchain/blood-0.0.28/blood
export BLOOD_NO_VERDICT_CACHE=1
./setup
$blood check && $blood lint                          # while working
$blood test --release --skip-tag tape -k arterial.   # while working

./check                                              # the gate
EARLIER=/path/to/0d86f99.html web/check peers        # profiles go there and back
EARLIER=/path/to/0d86f99.html web/check firefox
web/check tor "rooms tabs two admins"                # real onion, private network
web/check files                                      # if Files or storage changed
```

Pass means:

- [x] Every part of `browser-plan` says `ok`: 20 in Chrome, 19 in Firefox. `./check` only prints a warning when it finds no Firefox, so look for both `PASS peers` and `PASS firefox`
- [x] At least 450 Blood tests, one of them with `tape`, none skipped, and none of today’s removed
- [x] G1 to G4 pass on the old page and on the new one, with R1 to R3 fixed and R4 answered. G1 and G2 on the old page rest on a probe
- [x] A page from `0d86f99` and the new page exchange messages, and each opens the other’s profile
- [x] Releases 2 and 3, as built from `0d86f99`, install in the new page. Built there, they have the same bytes as the ones the gate installed
- [x] Screenshots of each app at 1280 × 800, 844 × 390, 393 × 852 and 320 × 568 are compared by eye with the old page
- [x] Size of `arterial.html` and the time to the first window are written down for both

Build the `0d86f99` page before the comparison and keep it outside `build/`, which the next build overwrites.

### This computer

| Need | State on 29 December 2026 |
| --- | --- |
| Space for temporary files | `/tmp` is a RAM disk and **was full**. Set `TMPDIR` to a folder on the main disk first |
| Blood 0.0.24 | Not in this worktree yet. `./setup` downloads it and checks its hash |
| Clang and LLD | 21 from apt. GitHub’s image has 18, and the Wasm differs between them. Both work for tests. Use 18 to compare bytes or to sign |
| gocryptfs | Not installed. Put the pinned 2.6.1 from [`checks.yml`](../.github/workflows/checks.yml) in `build/tools/`. The unpacked copy under `/tmp` is lost at a restart. FUSE 3 works |
| Chrome 159 | Not on `PATH`. Set `CHROME`. A headless shell is in `~/.t3/tools/chrome-headless-shell`. `onion` and `alerts` should also run in full Chrome, which needs `LD_LIBRARY_PATH` set to the libraries in `~/.cache/arterial-browsers/libs` |
| Firefox 162 | `~/.cache/arterial-browsers/firefox.sh`, which adds GTK libraries that this computer lacks. The bare program does not start |
| Tor and Snowflake | Not installed. `web/check tor` needs `SNOWFLAKE_TOOLS`, `TOR` and `TOR_GENCERT`, built as in [tor.md](tor.md#private-snowflake) |

**Firefox profile.** `direct`, `devices` and `relay` need WebRTC between profiles. Firefox hides local addresses behind `.local` names, and no multicast DNS runs here, so they time out with default settings. Point `FIREFOX` at a wrapper that writes two settings into the test’s own profile. Its file name must contain `firefox`, because the driver tells the browsers apart by name:

```sh
#!/bin/sh
# firefox-synthetic
set -eu
profile=
for arg do
  if [ "$profile" = next ]; then profile=$arg; break; fi
  if [ "$arg" = --profile ]; then profile=next; fi
done
# encrypted-run sets TMPDIR to its mount. Never touch another profile.
case "$profile" in "$TMPDIR"/*) ;; *) exit 29 ;; esac
printf '%s\n' 'user_pref("media.peerconnection.ice.loopback", true);' \
  'user_pref("media.peerconnection.ice.obfuscate_host_addresses", false);' >"$profile/user.js"
exec "$HOME/.cache/arterial-browsers/firefox.sh" "$@"
```

`loopback` with `force_interface` set to `lo` was tried, and `direct` and `relay` still failed. These settings are for tests only, so after `./check` also run `web/check firefox --prepared "tabs alerts updates"` with the plain `firefox.sh`.

## Pending

- [x] G3 and G4 on the present page, within the [limits above](#g3-and-g4-on-the-present-page)
- [x] G1 and G2 on the present page, by a probe
- [x] R1 to R4
- [x] F1 and F3 to F6 of the [first run](#first-run-of-the-gate)
- [ ] F2: a move is lost if the page is left at once, see [what the gate leaves open](#what-it-leaves-open)
- [x] The crashes in Firefox while a page is left
- [x] G1 to G4 on the finished shell, in both browsers
- [ ] A hidden message’s notification with touch, and with the system’s own notification. **Back** passed with simulated touch
- [x] The gate on the finished branch, by someone who did not write it
- [ ] The gate again on `980e3ac` or later, which changes the page
- [ ] Not covered by any run here: Safari and iPhone keyboards, screen readers, real cameras and security keys
