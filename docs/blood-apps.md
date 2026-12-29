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

`state` is what the app remembers, and starts at 0. `event` is 0 when the app starts, and after that the number of the
button that was pressed. The function draws the whole screen each time and returns the next state.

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

- **Run** starts the text in the editor from state 0. Later changes to the text wait for the next **Run**.
- **Reset** starts the app that ran last from state 0, also if the text has changed since.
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
3. Every tag and attribute that is drawn comes from Arterial. Labels and error messages are escaped text. A button of
   an app sends its number back to that app, and only while it is on the screen.

An app can still show any words, for example a false request for a password. Read what you paste before you run it.

## For developers

[`workshop.blood`](../web/workshop.blood) holds the source, the state and the number of the call that is awaited.
Nothing else answers for a run: an answer with any other number is dropped, so one that comes after **Stop** or a newer
**Run** changes nothing. Closing always orders a stop, because a worker outlives a refused source.
Its orders go out through `host_guest_run` and `host_guest_stop`, and answers come back through
[`app_guest_done`](../web/wasm/apps.blood). The editor and the stage are two panes, so a running app never repaints the
text that is being typed.

[`apps_tests.blood`](../web/apps_tests.blood) replays two models against this code:

| Model | Says | Broken copies it catches |
| --- | --- | --- |
| `BenchRule` | What is on the stage after every button, answer, failure and late answer, for a counter up to 2 | A late answer that counts, a Stop that the worker never hears, a worker that is left behind when a failed app is closed, a state that is lost, a failed press that clears the screen, a Close that only minimizes |
| `Nesting` | In which groups every text stands, for all sequences of up to 5 calls | Groups closed too late, rows drawn as columns |

They do not run the evaluator or a browser. The worker is a stand-in that answers by the rules of the format.
