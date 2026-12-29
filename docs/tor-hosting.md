# Members' tabs host the community

In a Tor community every member has an onion address. The tabs call each other there, and no server passes packets between them. If no other member is online, messages wait.

A shared address would need every member to hold its private key, and tabs would have to agree on which one answers as people come and go. Each member has a meeting address. Devices that share a member key also get temporary addresses so callers can reach each one directly.

## How it works

1. **Address.** It comes from the member's signing key on the signed roster and from the community's secret. Every member can work out the others' addresses. Only the owner can host one.
2. **Hosting.** An open tab picks introduction relays, publishes its signed descriptor and renews both. It alternates uploads between the two descriptor periods so both get a turn within the first four slots. It publishes again after every new connection to Tor.
3. **Who gets in.** A caller proves its key while it calls. The tab takes calls from keys on its roster, and a few from other keys, because a newcomer may be on a roster this tab has not seen. Then both sides greet each other. The caller shows a card signed by the creator or already on the receiving tab’s signed board. Both prove their keys and the community’s secret. Until that is done the caller gets no answer, and the connection closes.
4. **Calling.** A call to the meeting address reaches one device. If two devices call each other, the lower member id keeps the connection it dialed and closes the other. For the same member the lower random number wins. A caller waits longer after each failure, up to 120 seconds, separately for each address.
5. **Sending.** Small packets go before pieces of files. About 256 KiB of file data is under way to all members together, and Tor leaves up to 24 KiB for each connection unreported. So a message does not wait behind a whole file. A file goes to one member after another, and does not wait for one who reads slower than 32 KB a second. A request whose connection ends goes out again on the next one, and the mailbox drops repeats.
6. **Questions in turn.** An idle tab asks every second for missed mail and every five seconds for the directory. Someone who just came online is asked at once. After that it asks one tab at a time, in turn, and one more after each 3 seconds without an answer.

## Finding the other devices

Each device chooses a fresh 128-bit number when it connects to Tor and proves it in the greeting. Each calls its own meeting address too. Two devices can publish there at the same time. Only one descriptor may be visible, so a device can reach itself. It hangs up and tries again.

When two devices of one member meet, each hosts one more address until it loses Tor. It derives the address factor with HMAC-SHA256 keyed by the meeting address factor over its own random number. It tells each connected peer the numbers of its own member’s other live devices in a sealed frame. It updates the list when one arrives or leaves. A peer calls each missing device directly and checks the number in the greeting. A hint alone gives nobody a place. Losing a line also removes its hints.

With two devices connected, the one with the lower number keeps checking the meeting address for a third. This finds a late arrival even if it publishes last and can reach only itself there. With three connected, neither these checks nor calls to empty places are needed. A single device uses the same one address and retry schedule as before. No device has to move to another address to settle a clash.

Someone with the community secret and roster can find the meeting address. A member who completes the greeting can now learn how many devices another member has connected and link their temporary addresses for that Tor session. Knowing just the secret and roster does not give the random numbers. Directory relays can see extra descriptors and when they appear. Temporary addresses can stay up after a sibling leaves, so counting descriptors alone does not give a current device count.

## Changes to the roster

A guest invited by an admin has no individual certificate. A member who knows the change, such as the admin, has to pass the signed board on before a tab accepts that guest’s call. Once two members know each other they can talk with both the creator and the admin away. A tab that knows neither the change nor anyone online who can tell it must wait.

The roster mark names a state. It has no ordering. When marks differ, Blood checks the signed updates and can ask the tab with more information to send its own. A board packet of up to 1,200,000 bytes travels in the file lane, so chat can pass it.

If competing invites give a place to another guest, tabs that learn the change cut the previous guest’s connections, drop their queue and call the new key. A cut-off guest may never see the change or its warning. The tab gives no roster or explanation to a key it no longer recognizes.

## Several communities in one tab

A profile can add Tor communities until it has eight. An older profile that already has more keeps them all. All of them stay connected, on screen or not, through one Tor client.

- **Apart.** Each has its own onion addresses, keys, roster, connections and random numbers. A call belongs to the community whose address it came in on. A member of one community who calls at another's address is a stranger there: they use up only the places for strangers and get no answer.
- **Shared.** The connection to Tor, its relay list, the clock, and the two limits for the whole tab below.
- **Can be linked.** One tab brings all its addresses online and offline together. Someone who knows two of them can notice that.
- **Locking** the profile ends all of them.

At eight or more, the page refuses another community and says to make a separate profile. Only the saved profile can raise the hosting limit.

| Part | Decided in | Model and checks |
| --- | --- | --- |
| Address of a member | `core/policy.blood` | `core/policy_tests.blood` |
| Finding each device | `web/places.blood` | `web/places_tests.blood` |
| Whom to call, which connection stays, what goes first, limits | `web/peers.blood` | `web/peers_tests.blood`, `web/seats_tests.blood`, `web/cargo_tests.blood`, `web/storm_tests.blood` |
| Greeting, and packets cut into frames | `web/greeting.blood`, `web/frames.blood` | `web/greeting_tests.blood`, `web/frames_tests.blood` |
| Hosting in the Tor client | `tor/service.blood`, `tor/host.blood` | `tor/calls_tests.blood`, `tor/host_tests.blood`, `tor/admission_tests.blood` |
| Several addresses on one Tor client | `tor/service.blood` | `tor/addresses_tests.blood` |
| Which community a call or line belongs to, limits of the whole tab | `web/homes.blood` | `web/homes_tests.blood` |
| How many communities a profile takes | `mailbox/profile.blood` | `replay/communities_tests.blood` |
| Which questions go in turn | `mailbox/delivery.blood` | `replay/helpers_tests.blood` |
| The page | `web/static/peers.js`, `web/static/tor.js` | `web/check tor` |

## Limits for each member

A member who sends faster than the tab can take, or keeps many connections open, cannot fill its memory.

- Three devices at the same time. A fourth waits until one of them has been silent for 30 seconds.
- A page that closes cannot say so. Others keep its connection until a minute of silence. If somebody returns sooner
  and the only device online still holds their old connection, their messages can take about that minute.
- Three calls waiting to open in Tor and three connections still greeting for each listed key. Keys outside the roster share two at each stage. Both addresses count towards the same limits.
- 64 waiting requests or 5 MiB for each device. Four requests, one of them large, are worked on at once. Above that the tab stops reading from that connection, and Tor holds the sender back. A sender who ignores Tor's limit is cut off.
- 20 MiB of the tab's own files at once.
- An answer that comes in pieces keeps its question waiting only while at least 16 KiB arrive in each wait.

Members, admins and creators can [use three devices](decisions.md#several-devices) and catch up for a week. Keep community management on the original device.

## Limits for the whole tab

| | One community | Two | Eight |
| --- | --- | --- | --- |
| Received data that the page is not done with | 128 MiB | 128 MiB | 128 MiB |
| File data on its way out | 256 KiB | 256 KiB | 256 KiB |
| Other devices that can be connected | 23 | 46 | 184 |
| The tab's own files waiting to leave | 20 MiB | 40 MiB | 160 MiB |

- Above 128 MiB the tab hangs up on the device that has sent most of what waits, in whichever community. It calls again and sends the rest again. Nobody else is cut off.
- Communities that send files at the same time divide the 256 KiB evenly. The last piece can cross the limit by about 16 KiB. A new transfer counts data already handed to Tor in the other communities, including answers. One that sends alone has all of it.
- The last two rows grow with each community, including any saved above eight. The 23 are seven other members with three devices each, and this member’s two other devices. Two devices of people who are not on the roster yet can come on top. Answers to the others also take memory. Up to four requests per member can be in progress, and each device can have up to four large answers waiting to leave.

## Measured

`tor/check-crowd` ran eight members with the real Tor client in one program, on a private network on one computer on 28 December 2026.
The 24-device run uses three devices for every key to measure the upper limit. A real creator still uses just one.

| Eight members | One device each | Three devices each |
| --- | --- | --- |
| Direct connections | 28 of 28 after 23.4 s | 276 of 276 after 23.5 s |
| Connections per device | 7 | 23 |
| Memory per device before and after a file | 1,033 and 2,562 KiB | 1,920 and 2,746 KiB |
| Idle MB per hour per device, no questions | 15 | 1 |
| Asking one device in turn | 50 | 48 |
| Asking every connected device | 331 | 1,049 |
| Chat without a file, median and longest | 45 and 88 ms | 51 and 107 ms |
| Chat during a 4 MiB file, median, 95th percentile and longest | 48, 89 and 98 ms | 53, 90 and 97 ms |
| Direct chat deliveries during the file | 84 of 84 | 276 of 276 |
| Direct file deliveries and time to last arrival | 7 of 7 in 3.7 s | 23 of 23 in 10.7 s |
| Calls to temporary addresses while idle, whole room | 0 | 0 |

After one device left, its replacement and the other 23 had all 276 connections again in 1.51 s.
These are single runs. With one device per member before this change, the same check took 25.7 s to connect,
used 1,025 KiB per device before the file and moved 54 MB per hour asking one device in turn.
No extra address or call is needed to look for an empty place. With two devices one keeps calling the meeting address
at most once per 20 seconds once connected. The direct check has no mailbox to relay messages.

A separate replay uses the real clients and mailboxes. Three groups of eight devices can reach only one common
mailbox between groups. Each sends a post and sees all 24 exactly once. The last arrived on poll nine in this run.

Idle traffic counts both ways over 15 seconds per setting. The test network makes a new relay list every 20 seconds,
so short samples vary. The public network makes one every hour. Memory is the change in resident memory divided by the number of devices.
At 1 Mbit/s with one device each, chat during a file took 2.4 s in the middle and 3.2 s at most. The first copy took 41 s.

## Not checked

- The public Tor network, real distances, phones and battery savers. Chrome's Energy Saver may freeze a hidden tab, which then stops hosting until it is opened.
- Eight members in browsers. The numbers above come from native programs.
- Traffic and memory with several Tor communities, and simultaneous delivery in more than two. The limits above are checked in Blood tests.
- General member removal. Competing guest invites can change who holds a place.
- Reaching a member who just left can take a while, because their old descriptor remains for up to three hours. Nobody else waits for that.

## Live invites and device linking

The inviter publishes one short-lived address with a fresh key on the open profile’s Tor client. Only the designated caller key is admitted. The address occupies the last slot and has no saved revision stamp. Closing removes its introduction, publication and answer circuits. If another community needs to start hosting, the invitation ends first.

After the recipient agrees, the tab starts Tor while the browser prepares the local key. The recipient calls only when both are ready and never publishes a temporary service. Once the ticket passes preview, the tab queues the receipt and ends the stream in order. Immediately destroying the circuit could discard the last message at a relay, leaving the inviter looking at “Invite interrupted” even though the recipient saw the correct preview. The tab discards its pairing state immediately. It keeps the old circuit number and a deadline so it can send a single cleanup cell after 15 s if the other side has not closed the circuit.

The tab may keep the Tor entry connection and its verified directory for up to two minutes while saving that exact ticket. Profile storage completes before any community address starts. The profile uses fresh community circuits on the same entry connection, so these phases are linkable at the entry. The browser discards the held client on preview change, page exit or link loss. Mismatched tickets, elapsed time, clock rollback before handoff or an expired directory require a new Tor connection. Standard never takes over a Tor transfer.

The creator can answer the first mailbox request locally. A guest waits for an authenticated greeting in that community before releasing the first queued request. Previously, sending Join as soon as the guest had its own address could start a retry delay while the other end was still connecting. A Tor restart resets the wait. Ordinary delivery retries continue after that first greeting.

### Private measurements

In three Chrome runs per version on the same local eight-relay test network with one Snowflake volunteer, median time from starting a live friend invite to first received chat fell from 33.53 s to 13.42 s. Median Save to first delivery fell from 12.41 s to 2.89 s. The guest went from two Tor starts to one. The baseline was `f297401`. The new runs used the same test harness and file-based pages. Automation entered the name, compared the words and approved the request. There was no human think time.

The new runs took 4.40, 13.42 and 14.36 s overall. The latter two needed an extra volunteer offer. These figures describe the local fixture only. A saved code pasted directly into Join already starts Tor just once.

### Startup timing

On 29 December 2026, the `handoff` driver ran five fresh Chrome profile pairs per version on the same eight-relay private network. Each guest saw an explicitly empty pool on the first request and found the volunteer on the second. The comparison used the same driver and alternated the two pages. The clock for the full invite starts with an already connected inviter opening the invite controls. The driver enters the name, compares words, approves, saves and sends a message. The guest's Tor clock starts when they click Request and stops at the verified directory event. The host must receive the first message exactly once.

| Median, milliseconds | `8a000e8` | Startup changes | Including relay index and path changes |
| --- | ---: | ---: | ---: |
| Request to Tor ready | 10,616 | 2,167 | 2,248 |
| Save to online | 2,161 | 560 | 672 |
| Save to first delivery | 2,367 | 1,200 | 1,418 |
| Open invite to first delivery | 13,446 | 3,433 | 4,317 |

The last column comes from a separate five-run pass while other tests were running. It includes the same initial empty pool in all five cases. The eight-relay fixture is too small to estimate the effect of indexing a full directory. See [the placement benchmark](tor.md#looking-up-onion-services) for that cost in isolation.

In a separate alternating run with two additional volunteers, median Request to Tor ready fell from 772 to 327 ms and median Open invite to first delivery from 4,479 to 2,432 ms. All five baseline guests and four of the five updated guests matched on their first offer. The other updated guest got a broker error, reached Tor in 10,315 ms and received the first message in 12,193 ms overall. The medians include that run. These samples do not measure starting the inviter, human approval time, a mobile network or public Tor.
