# Desktop parity

What a Blood desktop on `experimental/blood-desktop` must keep from `0d86f99`, which tests hold it, and what is still unchecked.

The coverage below comes from reading. [G3 and G4](#g3-and-g4-on-the-present-page) have since run against the present page. Nothing here has run against the new shell. The [full run](#the-gate) comes after the implementation.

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

## What decides what today

| Layer | Holds |
| --- | --- |
| [`page.blood`](../web/page.blood), [`desk.blood`](../web/desk.blood), [`shell.blood`](../web/shell.blood) | Which window is in front, maximized, the conversation, saved layout. One window shows at a time. There is no stacking |
| [`render.blood`](../web/render.blood), [`alerts.blood`](../web/alerts.blood), [`explorer.blood`](../web/explorer.blood), [`window.blood`](../web/window.blood) | HTML for 13 panes, and the list of communities |
| [`updates.blood`](../web/updates.blood), [`view/`](../view) | Choice, migration and rollback of releases. A release draws `thread` and `announce` only |
| [`host.js`](../web/host/host.js) | Dragging, focus, scroll, drafts, phone height, dialogs, notifications, IndexedDB, WebCrypto |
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
| Unlock keys | `keys_tests` | `passkeys`, Chrome only | A real key |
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

Write these against the present page first, so that they describe the baseline and not the new code. G3 and G4 are written and passed there. G1, G2 and G5 are open.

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
blood=.toolchain/blood-0.0.24/blood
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

- [ ] Every part of `browser-plan` says `ok`: 19 in Chrome, 18 in Firefox. `./check` only prints a warning when it finds no Firefox, so look for both `PASS peers` and `PASS firefox`
- [ ] At least 437 Blood tests, none skipped, and none of today’s removed
- [ ] G1 to G4 pass on the old page and on the new one, with R1 to R3 fixed and R4 answered
- [ ] A page from `0d86f99` and the new page exchange messages, and each opens the other’s profile
- [ ] Releases 2 and 3, as built from `0d86f99`, install in the new page
- [ ] Screenshots of each app at 1280 × 800, 844 × 390, 393 × 852 and 320 × 568 are compared by eye with the old page
- [ ] Size of `arterial.html` and the time to the first window are written down for both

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
- [ ] G1 and G2 on the present page, before the new shell replaces it
- [ ] R1 to R4
- [ ] G3 and G4 on the finished shell, in both browsers
- [ ] Back and a hidden message’s notification with real touch, and with the system’s own notification
- [ ] The gate on the finished branch, by someone who did not write it
- [ ] Not covered by any run here: Safari and iPhone keyboards, screen readers, real cameras and security keys
