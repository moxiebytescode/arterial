# Members' tabs host the community

In a Tor community every open tab has its own onion address. The tabs call each other there, and no server passes packets between them. If no other member is online, messages wait.

A shared address would need every member to hold its private key, and tabs would have to agree on which one answers as people come and go. With one address for each member, a tab that closes takes only its own address away.

## How it works

1. **Address.** It comes from the member's signing key on the signed roster and from the community's secret. Every member can work out the others' addresses. Only the owner can host one.
2. **Hosting.** An open tab picks introduction relays, publishes its signed descriptor and renews both. It does so again after every new connection to Tor.
3. **Who gets in.** A caller proves its key while it calls. The tab takes calls from keys on its roster, and a few from other keys, because a newcomer may be on a roster this tab has not seen. Then both sides greet each other. The caller shows a card signed by the creator or already on the receiving tab’s signed board. Both prove their keys and the community’s secret. Until that is done the caller gets no answer, and the connection closes.
4. **One connection for each pair.** Everyone calls everyone. If two tabs call each other, the connection dialed by the lower member id stays, and that side closes the other one. A tab that cannot reach somebody waits longer each time, from about 2 seconds to at most 120, separately for each member.
5. **Sending.** Small packets go before pieces of files. About 256 KiB of file data is under way to all members together, and Tor leaves up to 24 KiB for each connection unreported. So a message does not wait behind a whole file. A file goes to one member after another, and does not wait for one who reads slower than 32 KB a second. A request whose connection ends goes out again on the next one, and the mailbox drops repeats.
6. **Questions in turn.** An idle tab asks every second for missed mail and every five seconds for the directory. Someone who just came online is asked at once. After that it asks one tab at a time, in turn, and one more after each 3 seconds without an answer.

## Changes to the roster

A guest invited by an admin has no individual certificate. A member who knows the change, such as the admin, has to pass the signed board on before a tab accepts that guest’s call. Once two members know each other they can talk with both the creator and the admin away. A tab that knows neither the change nor anyone online who can tell it must wait.

The roster mark names a state. It has no ordering. When marks differ, Blood checks the signed updates and can ask the tab with more information to send its own. A board packet of up to 1,200,000 bytes travels in the file lane, so chat can pass it.

If competing invites give a place to another guest, tabs that learn the change cut the previous guest’s connections, drop their queue and call the new key. A cut-off guest may never see the change or its warning. The tab gives no roster or explanation to a key it no longer recognizes.

## Several communities in one tab

A profile can add Tor communities until it has eight. An older profile that already has more keeps them all. All of them stay connected, on screen or not, through one Tor client.

- **Apart.** Each has its own onion address, keys, roster, connections and random numbers. A call belongs to the community whose address it came in on. A member of one community who calls at another's address is a stranger there: they use up only the places for strangers and get no answer.
- **Shared.** The connection to Tor, its relay list, the clock, and the two limits for the whole tab below.
- **Can be linked.** One tab brings all its addresses online and offline together. Someone who knows two of them can notice that.
- **Locking** the profile ends all of them.

At eight or more, the page refuses another community and says to make a separate profile. Only the saved profile can raise the hosting limit.

| Part | Decided in | Model and checks |
| --- | --- | --- |
| Address of a member | `core/policy.blood` | `core/policy_tests.blood` |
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

- Two browsers at the same time. A third waits until one of them has been silent for 30 seconds.
- Two connections that are still greeting, for each key. Keys that are not on the roster share two together.
- 64 waiting requests or 5 MiB for each browser. Four requests, one of them large, are worked on at once. Above that the tab stops reading from that connection, and Tor holds the sender back. A sender who ignores Tor's limit is cut off.
- 20 MiB of the tab's own files at once.
- An answer that comes in pieces keeps its question waiting only while at least 16 KiB arrive in each wait.

One confirmation counts for the whole member. If a member has two browsers open, a message can show in only one of them.

## Limits for the whole tab

| | One community | Two | Eight |
| --- | --- | --- | --- |
| Received data that the page is not done with | 128 MiB | 128 MiB | 128 MiB |
| File data on its way out | 256 KiB | 256 KiB | 256 KiB |
| Browsers of others that can be connected | 15 | 30 | 120 |
| The tab's own files waiting to leave | 20 MiB | 40 MiB | 160 MiB |

- Above 128 MiB the tab hangs up on the browser that has sent most of what waits, in whichever community. It calls again and sends the rest again. Nobody else is cut off.
- Communities that send files at the same time divide the 256 KiB evenly. The last piece can cross the limit by about 16 KiB. A new transfer counts data already handed to Tor in the other communities, including answers. One that sends alone has all of it.
- The last two rows grow with each community, including any saved above eight. The 15 are seven other members with two browsers each, and this member's second browser. Two browsers of people who are not on the roster yet can come on top. Answers to the others also take memory. Up to four requests per member can be in progress, and each browser can have up to four large answers waiting to leave.

## Measured

`tor/check-crowd` ran eight members with the real client in one program, on a private network on one computer, on 28 December 2026.

| What | Result |
| --- | --- |
| Connections | 28, one for each pair, 2.9 s after opening. 19 s on a network that had just started |
| Memory of the Tor client and the connections | About 1.0 MiB a tab, and 3.1 MiB after a file to everyone |
| Idle traffic of one tab in an hour, both ways | 17 to 18 MB with no questions, 54 MB asking one tab in turn, 324 to 326 MB asking every tab |
| A message to everyone, without a file | 48 ms in the middle, 93 ms at most |
| The same during a 4 MiB file to everyone | 49 ms in the middle, 126 ms at most |
| The same when the sender has 1 Mbit/s | 2.4 s in the middle, 3.2 s at most. The first copy of the file took 41 s |
| A frozen tab | The others got the file in 12 s. They gave the frozen tab up after 61 s |

These are estimates from 15 seconds per idle setting. The 17 MB without questions are mostly relay lists. The test network makes a new one every 20 seconds, and the public network every hour. The table is why an idle tab asks one other tab in turn.

## Not checked

- The public Tor network, real distances, phones and battery savers. Chrome's Energy Saver may freeze a hidden tab, which then stops hosting until it is opened.
- Eight members in browsers. The numbers above come from native programs.
- Traffic and memory with several Tor communities, and simultaneous delivery in more than two. The limits above are checked in Blood tests.
- General member removal. Competing guest invites can change who holds a place.
- Reaching a member who just left can take a while, because their old descriptor remains for up to three hours. Nobody else waits for that.

## Moving over

Communities made before keep their records, invites and secret, and need nothing new. An earlier page knows only the old exchange, and this page never calls it. The two cannot meet, so every member has to reload. Messages that waited go out afterwards. `EARLIER=DIR web/check tor` checks this with the page that `DIR/web/bundle` builds.

The network file still has an `onion` line from the time of the exchange. Every community pins that file, so it must not change.
