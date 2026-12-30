# Blood apps

**Apps** in the dock is a small editor that runs what you write in it. An app is a Blood function named `app`, with any other
functions and types that it needs beside it. It works offline, and it can do nothing but draw in its own window.

## Write one

```blood
fn app(state: u64, event: u64) -> u64 {
    let count = state
    if event == 1u64 { count += 1u64 }
    if event == 2u64 { count = 0u64 }

    ui.heading("Cups of water")
    ui.row()
    ui.number(count)
    ui.text("today")
    ui.end()
    ui.button("Add a cup", 1u64)
    ui.button("Clear", 2u64)
    count
}
```

`state` is what the app remembers, and starts at 0. `event` is 0 at startup and on a live edit. A button
press supplies the number of the button instead. The function draws the whole screen each time and returns the next state.

| Call | Draws |
| --- | --- |
| `ui.heading(text)`, `ui.text(text)` | A heading, or a paragraph |
| `ui.number(n)` | A `u64` |
| `ui.button(text, number)` | A button. The number is any `u64` but 0 |
| `ui.row()`, `ui.col()` | Opens a group: side by side, or below each other |
| `ui.end()` | Closes the last group |

Groups can stand inside groups, up to 16 deep. [The evaluator’s format](../runtime/ABI.md#limits) lists every limit.
To remember two things, put both into the one number, as the example **Score** does.

### How much of Blood runs here

The evaluator takes a small part of the language. These runs were tried on it on 29 December 2026:

| Runs | Does not run yet |
| --- | --- |
| Functions beside `app`, which may call themselves and each other, also from a closure, with or without type parameters | A function that calls itself with ever other types, and a stored closure that uses something around it |
| `if`, `match`, `for`, `while`, `loop`, `let ... else` and comprehensions | Traits of your own |
| Your own `struct`, `enum` and `const`, with `@derive(Copy)` | Other derives. Write the `impl` of `Eq`, `Ord`, `Show` or `Default` yourself |
| `Vec`, `Option` and `Result`, and closures for `map`, `filter`, `sort_by` and the like | `Map` and `Set`, and types that contain each other |
| Closures that fail, in `sort_by`, `retain` and your own functions, with `?` after the call | Closures that fail in `map`, `fold`, `filter`, `for_each` or `find_index` of a `Vec`, or in `unwrap_or_else` of an `Option` |
| Values in text, such as `"$count"`, and `std.text`: split, trim, find, replace, join and more | A fraction as text |
| Numbers from text, such as `std.text.parse_u64(text)`, and between their types, such as `n.to_u32()` | Files, network, time and everything else outside the app |

What is outside is refused with a message, and nothing is drawn. A number that gets too large or goes below 0 stops the
app, so test before you subtract.

## Run it

- **Run** starts the current text from state 0. Use it to start an example or deliberately start over.
- In the canvas editor, pause for half a second while editing a running app to reload it. The new code receives
  the current state and event 0. Return the state unchanged for that event to keep a counter at its current value.
- If the edit fails, the reason appears above the last working output. Its buttons still use the working code.
  Correct the text to try again. Choosing another example cancels a pending edit and keeps the current app running.
- **Reset** cancels pending edits and starts the last accepted program from state 0. After a manual **Run** it
  retries that program even if the initial evaluation failed.
- **Stop** ends the app and clears its output.
- If a start fails, there is no output. If a button fails, the app keeps the state and the screen it had.
- A press keeps the place you scrolled to. **Run** and **Reset** show the beginning of the output. In a narrow window the
  editor is above it.
- A source may have 65,536 bytes. The editor cuts nothing off, and **Run** says if it is too long.
- A shorter source can still need more memory than the evaluator has. It then stops without a line number, or runs out
  of time first. Make the source shorter or simpler, since running it again changes nothing.
- Minimizing keeps the app. Closing the window ends it and keeps the text.
- **My app** and each example keep their own text. Choosing another one does not touch the app that runs.

**Nothing here is saved.** Lock and reload drop the text and the app. Copy what you want to keep.

## What an app can reach

An app gets two numbers and gives back a number and a list of things to draw. It has no way to messages, files, keys,
the network, the clock or the page. Three layers hold that, each on its own:

1. The [evaluator](../runtime/ABI.md) is a Wasm module without imports. It runs in a worker, which the page ends after
   a time limit.
2. [`guest.blood`](../web/guest.blood) trusts neither of them. It checks the header, every length, limit, group and label of
   a frame again, and refuses the whole frame if one is wrong. In the words of an error message, broken UTF-8 is
   replaced with a mark instead, because a damaged reason is better than none.
3. An app sends no markup, only numbers, labels and groups. What is drawn from them is decided by Arterial: the tags and
   attributes of the page, where labels and error messages are escaped text, and the views of the native window. A
   button of an app sends its number back to that app, and only while it is on the screen.

An app can still show any words, for example a false request for a password. Read what you paste before you run it.

## For developers

[`workshop.blood`](../web/workshop.blood) holds the source, the state and the number of the call that is awaited.
Nothing else answers for a run: an answer with any other number is dropped, so one that comes after **Stop** or a newer
**Run** changes nothing. Closing always orders a stop, because a worker outlives a refused source.
Its orders go out through `host_guest_run` and `host_guest_stop`, and answers come back through
[`app_guest_done`](../web/wasm/apps.blood). The editor and the stage are separate, so a running app never replaces the text being typed.

The native pane uses the surface clock to schedule one evaluation after the last text change. Selections do not
schedule work. If a button press is pending, the pane waits for its result before trying the edited program.
The workshop keeps that source separate until the evaluator returns a valid frame. A later edit cancels the
candidate, and its call number can no longer change the program. [Editing](../web/reload_tests.blood) checks this
against an independent model and catches copies that reset state, discard the frame or retain a stale call.

[`apps_tests.blood`](../web/apps_tests.blood) replays two models against this code:

| Model | Says | Broken copies it catches |
| --- | --- | --- |
| `BenchRule` | What is on the stage after every button, answer, failure and late answer, for a counter up to 2 | A late answer that counts, a Stop that the worker never hears, a worker that is left behind when a failed app is closed, a state that is lost, a failed press that clears the screen, a Close that only minimizes |
| `Nesting` | In which groups every text stands, for all sequences of up to 5 calls | Groups closed too late, rows drawn as columns |

They do not run the evaluator or a browser. The worker is a stand-in that answers by the rules of the format.

### The native window

[`web/native/apps`](../web/native/apps) draws the same window with Blood's own `ui`, for the desktop on a canvas. The
canvas page that uses it is not on this branch yet. It shares the workshop, the checks of a frame and the evaluator with
the page above, and replaces the two panes: `pane.blood` is the window, and `frame.blood` breaks the rows of a frame into
lines and draws them, which `ui` does not do by itself.

`Pane.hear` takes what somebody did and returns the act that the page uses for the same thing, such as `apps-run`.
`Shell.handle` carries it out, so the worker gets its orders and the answers come back on the same way as on the page, and
the canvas needs nothing of its own from the browser. `Pane.follow` is called after every drawing and says where the focus
goes if its button is gone, off or moved. It needs no warning before a change, because an answer comes from the worker
at any time. A window with less than 300 for the output scrolls a failure and the output as one, and there the focus goes
to **Run** after a failed press.

A page of 320 × 240 leaves less than 90 for the inside of the window. Below 240 the editor and the output are one page
that scrolls, with room for a few lines in the editor. `Pane.reveal` is called after every drawing too, before
`follow`. There a start or a failure leads to the buttons with the output right below them, and a window that opens
begins at the editor. If it returns true, the page is drawn again. Every size has the same groups, because `ui` drops
the focus when a group becomes one of another kind. In a low window no group but the scrolling ones cuts anything off,
or Tab could not go there.

#### The window by itself

These tests run no program. The answers of the evaluator are written by hand, by the rules of its format.

The tests press and scroll a real `ui.web.Surface` without a browser, and replay these models against it:

| Model | Says | Broken copies it catches |
| --- | --- | --- |
| `Placing` | Where every text, heading, number and button stands and how large it is, for all sequences of up to 5 groups and texts, and of up to 3 with every kind | Rows drawn as columns, lines that never break, parts of a row that stand a point off, and a heading, a number or a button drawn as text |
| `Playing` | What the window shows and asks for after every button, example, edit and answer, and which reason it gives for each way a call can end | A Stop that nothing hears, a Run of the example instead of the draft, drafts that mix, an example too far, a window that is not drawn again, a late answer that counts, one reason for all |
| `Scrolling` | That each failure begins at its reason, a start at the top, and that the app is where it was after a failure, in a tall and a low window | Failures that share a place, a press that loses the place, a start that is taken for a press |
| `Focusing` | Which button has the focus after every press, answer, failure, stop and change of size, in a wide, a narrow and a low window and in one too low for both, and that nobody takes it back from the editor or from a press beside everything | A focus nobody moves, the wrong one of two buttons with the same number, no way on from a button that is gone, a button that a failure pushed out of view, a focus that is taken back, a low window that leads nowhere |

They do not show that a browser moves its focus, reads the window aloud or scrolls it by touch, or that any program runs.

On 29 December 2026 the window alone was opened in Chrome and Firefox, on a page made for that, again with answers from a
list. In both, the focus stayed on its button and went to **Run** as the model says, and the source kept its tabs. That page
lacked Arterial's fonts and was larger than the screen, so what it said about the direction of text and about a low window
does not count.

#### Programs in the window

[`e2e/native_apps.blood`](../e2e/native_apps.blood) runs the real evaluator
behind the canvas. It writes a new program with numbers that only this run knows: two columns in a row, one with a row
inside. Its model `Running` has every edit, run, press, reset, stop and reopening with the right and a wrong version,
up to two presses. After each step the check reads the picture for the numbers, for the places of the columns, and
after the wrong version for the reason and its line. Chrome is cut off from every network, and in both browsers
nothing may be requested.

It also requires, after every step, what a person needs for this: the words on every button of the window that works,
and a source field that fills its place. Both are HTML over the canvas, so styles of the page can cover or shorten
them.

Each part of `e2e/native-check` opens the page that `PAGE` names. `page-evaluator` changes only the policy for
scripts, so that the harness can run its own. The others also break something, and pass only when the check ends at
that mistake:

| Part | The copy |
| --- | --- |
| `page-evaluator-forgetful` | loses the state of the program |
| `page-evaluator-live` | changes the heading and button while preserving the count, breaks and repairs the source, then resets |
| `page-evaluator-cold` | resets the count on each edit |
| `page-evaluator-deaf` | keeps the first source |
| `page-evaluator-chatty` | asks an address on the network |
| `page-evaluator-covered` | paints over the words of the buttons |
| `page-evaluator-short` | keeps the source field low |

Only a pass on a page as built, without other changes, counts. On 29 December 2026 `page-evaluator` passed that way in
Chrome and Firefox, on the canvas page built from `ba286d9`, whose SHA-256 starts with `31c1f3c8`. All five broken
copies of that page were caught in both browsers. An earlier build, `974d28f`, stopped the check before Apps opened,
because the buttons of the gate could not be seen.

#### The keyboard, a low window and the direction of text

[`e2e/native_keyboard.blood`](../e2e/native_keyboard.blood) uses the mouse to open the editor and then drives it by keyboard. Its program pushes its own
buttons to another line, takes one away and fails on purpose. The model `Typing` says which control has the keyboard
after Tab, Shift+Tab and Enter. The walk covers Enter in every applicable state and both directions of Tab before
a failure. After each key the expected control must be in view and keep the keyboard. Tab leaves the editor like any other control and writes nothing, and the tabs in the source stay.
The texts of a second program are compared with the picture: their first letter decides on which side they begin, as
with `dir=auto`.

| Part | The page, or the copy |
| --- | --- |
| `page-keyboard` | as it is, in a wide window |
| `page-keyboard-low` | as it is, 320 × 240 |
| `page-direction` | as it is, with Hebrew, Arabic, Latin and mixed texts |
| `page-keyboard-trapped` | keeps Tab in the editor |
| `page-keyboard-lost` | never moves the keyboard by itself |
| `page-keyboard-low-tall` | does not know how low its window is |
| `page-direction-flat` | writes everything from the left |

At 320 × 240, an error can push the focused button out of view. Focus then moves to **Run**.
The pane remembers a restored button immediately, so a second error can return focus to **Run**
even if the evaluator answers before the next frame. The regression test also checks a copy that
forgets the restored button.

The direction check reads the pixels at both ends of each line. Firefox can report the bounds of only
part of a mixed Hebrew and Latin line. The test includes the full measured width before applying the
canvas clip, so it checks both ends of the visible text. Chrome and Firefox both passed this check
and rejected the copy that forces every line to start on the left.
