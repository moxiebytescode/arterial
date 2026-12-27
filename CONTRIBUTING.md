# Contributing to Arterial

## Model verification is required

Every new protocol or subsystem must ship with an independent, executable
Blood model and tests against the implementation. When changing behavior,
update the model and tests in the same change, or identify the existing
tests that already cover it. For a bug fix, reproduce the failure before
applying the fix and keep the regression test.

1. **Specify the promise.** Define states, actions, invariants and assumptions
   independently of the production decision logic. Include failure and
   recovery paths. For example, a Tor-only send must stay queued while its
   route is down, even if a gateway is available.
2. **Check the model.** Explore the finite state space with Blood's
   `verify` library. Require a proved verdict for exhaustive claims.
   For progress guarantees, state the fairness and availability assumptions
   and check liveness. For concurrent operations, check relevant histories
   for linearizability when the contract requires atomic behavior.
3. **Exercise the implementation.** Replay transitions against real code
   with controlled effects or use conformance and refinement checks.
   Include the models in the default Blood test suite. Test browser,
   storage and network behavior on the affected hosts as well.
4. **Show that the check catches a mistake.** Deliberately break a key rule
   in a test fixture and require the expected violation. A timeout, unrelated
   failure or inconclusive verdict cannot satisfy this check.
5. **Report the evidence.** Run `./check` and any affected integration suites.
   Record commands, assumptions, coverage and remaining gaps. Distinguish
   exhaustive proofs from bounded searches and sampled runs. Preserve a
   failing seed, replay token or minimized trace when available.

For review, point to the model, the implementation test and the deliberately
broken case. If any required evidence is missing, describe the gap and leave
the change marked incomplete. Documentation and cosmetic edits that leave
behavior unchanged need no new model.

See [the testing guide](docs/testing.md) and the [delivery model](replay/model.blood)
for examples.

## Releases

Pushing a tag such as `v0.1.0` starts a release. The tag must point to a commit
on `main`. GitHub runs every check, builds `arterial.html` and attaches it to a
draft release with its SHA-256. Read the draft, then publish it by hand.
Pull requests run the same checks but publish nothing.
