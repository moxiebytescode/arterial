# Evaluator ABI, version 1

`build/blood-evaluator.wasm` takes Blood source text and runs one frame of it. It is built from Blood's own compiler.
`runtime/build` makes it after `./setup`, and does nothing if nothing changed. `runtime/check` tests it, also in Chrome.

## Imports

None: `WebAssembly.instantiate(bytes, {})`. The source therefore reaches no clock, network, storage or page.
The page's policy must allow `'wasm-unsafe-eval'`.

## Exports

| Export | Meaning |
| --- | --- |
| `memory` | Can grow in any call. Make new views after each one. |
| `blood_alloc(size, align) -> ptr` | Use `16` for `align`, `>>> 0` on the result, and never a size of 0. |
| `blood_free(ptr, size)` | Frees such a buffer. |
| `evaluator_run(src, src_len, state, event, out, out_len) -> u32` | One frame. Returns the bytes written, at least 24, or 0 if `out_len` is less than 65536. |

`state` and `event` are `u64`, so BigInt in JavaScript. All other parameters are 32-bit numbers. Ignore other exports.

## The source

```blood
fn app(state: u64, event: u64) -> u64 { ... }
```

The entry is `app`. Other definitions may stand beside it, in any order. The result is the next state.

| Runs | Notes |
| --- | --- |
| Numbers, `bool`, `str`, tuples, arrays, `if`, `match`, `for`, `while`, `loop` | |
| Functions, also with type parameters, and closures | They may call themselves and each other, also from a closure. A stored closure takes nothing from around it. |
| `struct`, `enum`, `const` | A type can contain itself in a `Vec`. Two types can't contain each other. |
| `impl` of `Eq`, `Ord`, `Show` or `Default` for a type of the app | Of the derives only `@derive(Copy)` runs. |
| `"$n of ${v.len()}"` | For everything with an impl of `Show`. |
| `Option`, `Result`, `Vec`, and functions of `std` for numbers and text | `evaluator/library.blood` and `evaluator/plain.blood` hold all of them. |

The library is a part of Blood's own source, word for word, or in `plain.blood` with the same signatures and simpler bodies.
Its private functions, and everything else in `std`, are refused. So are tests, traits and services of the app, namespaces,
intrinsics, `extern`, and the names `std`, `ui`, `blood` and `compiler` for a definition. `Map`, `Set` and text for fractions
do not run yet. Where Blood itself has a limit, it holds here too: a closure stored in a struct is taken out with `let`
before it is called, a function can't call itself with ever other types, and arrays nested more than 64 deep are refused with a message
about linear values.

One difference remains. Blood puts the bodies of some functions in place of a call, so a closure literal that fails there leaves
the function around it by itself. Here they are ordinary calls. `Vec.map`, `Vec.fold`, `Vec.filter`, `Vec.for_each`,
`Vec.find_index` and `Option.unwrap_or_else` take no closure that fails. `Vec.retain`, and `map`, `map_err`, `and_then` and
`unwrap_or_else` of `Result`, do: `v.retain({ x => keep(x)? })?` needs the second `?`, which Blood itself refuses.
`sort_by` and functions of the app work as they do in Blood. `sort_by` gives the same order as Blood's, but can compare other
pairs on the way.

| Call | Kind | Value | Label |
| --- | --- | --- | --- |
| `ui.col()` | 1 | 0 | empty |
| `ui.row()` | 2 | 0 | empty |
| `ui.end()` | 3 | 0 | empty |
| `ui.heading(label: str)` | 4 | 0 | the text |
| `ui.text(label: str)` | 5 | 0 | the text |
| `ui.number(value: u64)` | 6 | the number | empty |
| `ui.button(label: str, action: u64)` | 7 | the action, never 0 | the text |

`col` and `row` open a group and `end` closes the last one. The outermost level is a column.

## The answer

All integers are little-endian and nothing is padded or aligned.

| Offset | Type | Meaning |
| --- | --- | --- |
| 0 | `u32` | Version, `1` |
| 4 | `u32` | Status |
| 8 | `u64` | Next state. With any status but 0, the state that was passed in. |
| 16 | `u32` | Number of records |
| 20 | `u32` | Bytes of all records. The answer is `24 +` this long. |

With status 0 each record is a node, in the order of the calls:
`u8` kind, `u8` 0, `u16` label length in bytes, `u64` value, then the label in UTF-8.
Groups are always balanced.

With any other status each record is a message, and there is at least one:
`u32` line, `u32` column, `u32` text length in bytes, then the text in UTF-8.
Line and column count from 1, the column in bytes. Both are 0 if the place is unknown or in the library.
A trap names the place where the program was. So does the step limit, or the beginning of the function if the last step
was a jump. Labels and messages contain what the author wrote. Show them as text, never as HTML.

| Status | Meaning |
| --- | --- |
| 0 | A frame |
| 1 | Blood refuses the source: syntax, names, types or ownership |
| 2 | Valid Blood, but outside of what this evaluator runs |
| 3 | The program trapped, for example by an overflow |
| 4 | The program took too many steps |
| 5 | A limit below was passed |
| 6 | `ui.end()` without a group, a group left open, or a button with action 0 |

## Limits

| What | At most |
| --- | --- |
| Source | 65,536 bytes |
| Functions, types, constants and impls | 64 |
| Words and signs in one function | 8,192 |
| Loops and branches in one function | 256 |
| Loops and branches in the source | 1,024 |
| Compiled bodies that the app reaches | 256 |
| Operations in all compiled bodies together | 32,768 |
| Parts of a type written out in full | 4,096 |
| Parts of all types in one definition together | 65,536 |
| Steps in one frame | 100,000 |
| Memory of the running program | 16 MiB |
| Nodes, `ui.end()` included | 256 |
| Open groups | 16 |
| One label | 1,024 bytes |
| All labels | 32,768 bytes |
| Messages | 8, of 1,024 bytes each |

Loops and branches are `if`, `match`, `for`, `while`, `loop`, `is`, `&&`, `||`, `?`, `??` and the `else` of a `let`. Words and
signs are the tokens of Blood's lexer, so `+=` is two. The compiler's work on a function grows with the square of these.
A body is a function, a closure, a constant or a `ui` call, also of the library. It counts once, however often it is used, but a
generic function counts for each type that it is used with. What nothing uses does not count.
A type is one part and those of the types in it, so `(u64, u64)` has 3. In a definition the types that its text spells out count,
and those that the compiler adds where the text has none: one for each `let` with one part more, and those of closures, `for` and
type arguments. The next definition starts again.
An operation is one step of the compiler's own form of a function: `n += f(x)` makes six. A function can lower its own number of steps with `@budget`, not raise it.

## State

The evaluator keeps nothing between calls. The caller holds the source and the state.

1. Open with state 0 and event 0.
2. After a press, call with the current state and the button's action as the event. The answer has the next state and the frame.
3. With status 0 keep the new state and draw the frame. Otherwise keep the old state and the old frame, and show the messages.
4. To draw again without a press, use event 0. The caller decides if edited source starts at state 0 or keeps the state.

The step limit covers only the running program, not the compiler. The largest sources in `runtime/check` take up to about
1.3 seconds and 110 MiB in Chrome, longer on a busy machine, and there may be slower ones. Run the module in a Worker, and
end the Worker if an answer takes too long.

The stack has 16 MiB below all other memory, so a call that needs more throws and overwrites nothing. The memory ends at
256 MiB: `blood_alloc` then answers 0, and a call that needs more throws. If a call throws, drop the instance and make a
new one. Neither loses the source or the state.
