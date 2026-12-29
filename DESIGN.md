---
name: Arterial
description: A near-black browser desktop in one red ink, after the Blood language's site.
colors:
  accent: "#f23652"
  bright: "#ff5068"
  stamp: "#dc1f3a"
  on-accent: "#0a0a0a"
  page: "#0a0a0a"
  panel: "#131211"
  side: "#0e0d0d"
  hover: "#23211f"
  line: "#343230"
  ink: "#f2f0ec"
  soft: "#a6a39e"
  bad: "#ff9a9f"
  good: "#f2f0ec"
  mine: "#4d131f"
  theirs: "#211f1d"
typography:
  task:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "23px"
    fontWeight: 700
    lineHeight: 1.48
    letterSpacing: "-0.025em"
  body:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.48
  control:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.48
  dialog-title:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.3
  field-label:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.48
  purpose:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.48
  dock:
    fontFamily: '"OpenMono Kinky", ui-monospace, Menlo, Consolas, monospace'
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.48
  code:
    fontFamily: "ui-monospace, Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
spacing:
  tight: "4px"
  related: "8px"
  tools: "12px"
  group: "16px"
  thread: "20px"
  dialog: "24px"
components:
  button-primary:
    typography: "{typography.control}"
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    padding: "6px 12px"
  button-secondary:
    typography: "{typography.control}"
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    padding: "6px 12px"
  button-secondary-hover:
    backgroundColor: "{colors.hover}"
  gate-input:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    padding: "9px 11px"
  launcher:
    typography: "{typography.dock}"
    textColor: "{colors.ink}"
    padding: "5px 0"
  launcher-current:
    backgroundColor: "#ffffff19"
  conversation-current:
    backgroundColor: "{colors.mine}"
    textColor: "{colors.ink}"
    padding: "6px 12px"
  composer:
    typography: "{typography.body}"
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    padding: "9px 12px"
  listing:
    padding: "{spacing.group}"
---
# Design System: Arterial

## Overview

**Creative North Star: "Printed in one ink"**

Arterial borrows the look of [blood-lang.org](https://blood-lang.org): near-black paper, one red ink, halftone dots, square corners and one monospace face. A dotted drop with a heartbeat cut through it hangs at the right of the wallpaper. The desktop stays clear between the system bar and the dock.

Each app opens in its own opaque window. Several can stand open, and the last one used is in front. The app keeps its icon in the title bar and its place in the dock. Workspace identity and connection controls stay above the window.

**Key Characteristics:**

- Black, paper white and red. No other hue
- One illustrated icon, name and plain-language purpose per app
- A centered dock with a red rule under the app in front
- Solid reading surfaces and brief, optional motion

## Colors

**Red** marks main actions, focus, unread counts and the current place. **Bright red** is for links, which stay readable on every ground, and for a main action under the pointer. **Paper** is for text. **Mist** is for supporting copy. **Soot** holds window content, **Coal** its sidebars and title bar, and **Black** the fields. **Seam** divides sections. Outgoing messages and poll bars use **Dried red**. Incoming messages use a warm gray.

| App | Icon | Dock hint |
| --- | --- | --- |
| Chat | Overlapping bubbles | Rooms and direct messages |
| Directory | Address book | Find people and list your profile |
| Files | Folder | Organize and share files |
| Apps | Screen with a prompt | Write and run small Blood apps |
| Settings | Gear | Animation, browser notifications, file limit and community key |

Pulse has no dock icon. The heartbeat in the system bar opens it and hides it again.

In a Tor community the onion next to it is an outlined button with a few words, such as **Connecting** or **2 other members**. It opens a panel with the details. A narrow window shows the drawing and the number of connected members. The words stay for screen readers.

**Pale red** marks connection failures, rejected messages and destructive actions. Red is everywhere, so never rely on it alone: errors always have words, and states have their own shapes.

**The Stamp Rule.** A main action is a red stamp with a rough edge and dark capitals. Use one per view where possible. Everything else is a plain outline or red text.

## Typography

Use OpenMono Kinky for controls and reading, and OpenMono Cond in capitals for fixed headings. Names that people chose keep their own case and use the text face. The one-file pages embed both fonts. The native node's page falls back to the computer's monospace font. Use tabular figures for changing counts and time. The scale follows the space each label occupies. Pulse pairs tabular counts with a vector heart. White marks received messages and red marks sent messages. The `print` filter reduces the anatomy to black, dark red, red and white. Each direction also has a label and an arrow.

### Hierarchy

- **Task** names the work in a utility window. The title bar already names the app.
- **Purpose** explains an app above its dock icon on hover or keyboard focus.
- **Body** carries messages and explanatory text. **Control** adds weight to action labels.
- **Dock** keeps the app name visible below its icon. Keep conversation metadata similarly compact.

## Layout

Use four rows in a full-height viewport (100dvh). The system bar and dock size to their contents. The remaining row shows the wallpaper and the open windows. Scroll long lists and window contents inside that row.

Use small gaps for related controls, 16px around groups and 20px along the sides of a conversation. Utilities use 26px by 32px padding.

With two or more communities, a list of them takes a 184px column on the left. At 720px and below it is a row under the system bar that scrolls sideways.

| Window | Regular width | Interior |
| --- | --- | --- |
| Profile access | Up to 500px or 94% | Two name fields side by side when creating a community |
| Files | Up to 1040px or 96% | 186px locations sidebar, flexible grid or list and a 292px details pane |
| Pulse | Up to 860px or 96% | Counts flank the heart and move below it at 620px or less |
| Apps | Up to 1040px or 96% | The source on the left and the running app on the right, or one above the other up to 640px wide or 300px high |
| Settings | Up to 610px or 96% | One scrolling column |
| Directory | Up to 760px or 96% | Profile listing control above member rows |
| Chat | Up to 1080px or 96% | 248px conversation list beside a flexible thread |

These are the sizes a window opens at. It opens in the middle, a step lower and to the right for each window already there. Moved and resized windows stay whole inside the row between the bar and the dock, and no smaller than 320 by 240px. A phone, up to 720px wide or a touch screen up to 500px high, shows only the app in front, over the whole row.

At 950px wide and below, hide the clock and extra brand label. At 720px and below, keep the system bar on one row and give the app the available height. At 420px and below, the community name takes the place of the mark and may use two small lines, so that every button keeps its place and size. Show the conversation list or thread with a back control. A Chat window up to 506px wide does the same on any screen, and so does one up to 695px wide that is no more than 408px high. At 420px and below, stack the creation fields. Short screens compact the shelf at 790px high and again at 530px.

Community directories keep the signed listing separate from the import field. Place Copy and Show together below each community name and align Forget at the far end of the same row. Keep keys hidden until requested or manual copying is needed.

## Elevation & Depth

**Shadow Vocabulary**

- Windows, Connections and the dock share a 1px outline and one broad shadow (`0 0 0 1px var(--line), 0 20px 60px #000c`).
- A light status notice floats above the window (`0 6px 24px #0004`).
- Inside a window, separate regions with a change of tone or a 1px line.

When motion is welcome, a window opens from 97% scale over 200ms. Dock icons rise 4px and grow by 10% over 180ms on hover or keyboard focus. Both use `cubic-bezier(.16,1,.3,1)`. When both the workspace and the device allow motion, a mailbox reply triggers one 800ms sequence in Pulse. The incoming trace reaches the heart, the heart contracts and the outgoing trace lights up. A burst of replies can share a beat. Counts include every reply.

## Shapes

Corners are square everywhere. Draw icons for Arterial in its 64-unit SVG view box, in the ink-stamp style of [blood-lang.org](https://blood-lang.org): flat red and paper shapes, slightly rough edges, and halftone or stripes for shade. No gradients or glossy finishes. Window controls use simple strokes at 16px.

## Components

**Dock.** Render the app list in `web/render.blood`. Use the same SVG from `web/host/index.html` in the dock and title bar. A mark under the icon tells the state: a 34px red rule for the app in front, a 14px gray one for an open window behind it and a 5px gray dot for a minimized one. The accessible name says the same in words. Locked launchers dim to 64% opacity. Show desktop sits before the available apps.

**System bar and window.** The bar holds the community name, then icon buttons for connection, Tor, connections, lock, help, notifications and the member menu. Invitations live in Chat and Directory. The connection and Tor icons change shape with their state, and every icon button carries its state in its accessible name and tooltip. The member menu at the right edge shows the name and leads to the Directory listing, Settings, **Add a community**, profile help and, for a profile that opens with a passkey or security key, **Unlock keys**. The title bar puts minimize, resize and close after the app name. Resize shows two sheets while the window is maximized. A window behind the front one has dimmer title text, and its buttons name their app to screen readers. Drag the title bar to move a window and any edge or corner to resize it. Arrow keys on the title bar move it by 24px, and with Shift they resize it. Hide minimize and resize on phones. Close turns red on hover.

**Buttons and fields.** A stamp brightens on hover. A secondary action has a 1px border and fills with a warm gray on hover. Keyboard focus uses a 2px accent outline offset by 2px, flush against textareas. Profile access sets Create, Join and Unlock as tabs and underlines the pressed choice in red. Put labels above fields and errors beside the affected task. A refused form moves the focus to the first field still empty. When a control disappears, the focus goes to what replaced it or to what opened the dialog.

**Community access.** A fresh browser starts on Create. Saved profiles start on Unlock, and a guest tab opens Join once. Show the community and member name after a valid paste. Keep the password and key choices beside the same field label. Invite opens a separate dialog so the private invite stays apart from volunteer tickets.

**Notifications.** The bell carries a count of what is new. It opens a drawer at the right edge. On a phone the drawer is as high as the screen and leaves a strip of the page beside it. The heading, Close and **Mark all as read** stay in view while the list scrolls, and the page behind stays where it was. Each row names what happened, who and where, then what choosing it leads to in red. New rows have a warm gray fill and a red rule on the left, and say “New” to a screen reader. A row only opens the place. Accept, decline and vote stay there. The cross beside it hides the row. The drawer names the community, since each has its own.

**Drawers on phones.** Put lists, reading, anything that scrolls and work with several steps in a side drawer or on the full screen. A bottom drawer is for an occasional quick action that fits without scrolling. Use it rarely.

**Several communities.** The list appears with the second community. Each entry shows its name, the member’s name in it, and an unread count. Two communities with one name also show part of their keys. The system bar, the Connections panel, invitations and the room editor all name the community on screen. Add a community opens a dialog with Join and Create as tabs. A refusal sits under the invite and says what to do instead. Focus stays on the entry that was pressed.

**Help.** Keep Help available in the system bar before and after unlock. Each app has a question mark in its title bar that opens the relevant topic without changing the app. Pair the topic list with a scrollable article. On narrow screens, use a native topic selector above the article.

**Chat and Directory.** Mark the selected conversation with a red rule on its left. Keep the thread header visible while messages scroll. Limit each message to the smaller of 75% and 560px on wider screens, or 88% on narrow screens. In Directory, pair the profile visibility explanation with its button inside one outlined group. Separate members with rules. Show part of a key beside a name only where two people share that name.

**Files.** Show the current folder path above the file list. On narrow screens, place locations in one row, mark the current one underneath, and let the selected file fill the window. When opened from Chat, keep the destination and Cancel visible above the toolbar.

**Apps.** Run is the stamp, and Stop, Reset and the state stay beside it. This head and the reason for a failure stay in view while the app scrolls below. What an app draws uses the type, buttons and colors of Arterial, and long words break inside their group. A press keeps the scroll position.

**Polls.** The form replaces the composer in the open room and gives the half-written message back afterwards. In the thread a poll is one card. Each answer is a button with its count, its voters and a bar behind the words. An outline marks the member's own choice.

## Do's and Don'ts

### Do:

- **Do** keep each app name visible in the dock and show its purpose on hover or keyboard focus.
- **Do** give each status a different icon shape and an accessible name, not only a color.
- **Do** preserve the dock and system bar while the window content scrolls.

### Don't:

- **Don't** give an app its own color, round a corner or add a gradient.
- **Don't** put the wallpaper behind a message thread or form field.
- **Don't** move private invitations or mailbox controls into the app list.
