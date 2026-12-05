# Changelog

`@zkas/sdk` follows [SemVer](https://semver.org). Before 1.0, a minor version (0.x → 0.y) may
change the API and a patch version does not; every change that can break a caller is listed
under **Breaking**.

## 0.3.0 (2026-11-27)

**Breaking**
- `send()` raises `SubmitOutcomeUnknownError` (carrying the txid and the parts already sent) when
  the service cannot tell whether a broadcast went out (504 `outcome_unknown`), the connection
  fails mid-submit, or a proxy answers instead of the service. Treat it as *possibly paid* and
  ask `requestStatus()`; never retry under a new request id.

**Added**
- `PaymentRequest.requestId` (sent as `request_id`; later parts of a split payment as
  `<id>.<n>`). A part the service reports as already sent is recorded and not paid again.
- `requestStatus(id)`: what became of a payment sent with that request id.
- `deposits()`: pages the deposit journal (sequence-numbered credit, memo and rebuild events).
- History rows: `credits[]` (`recipient`, `index`, `amountSompiExact`, `memo`),
  `amountSompiExact`, `feeSompiExact`, `feeKnown`, `amountKind`. Credit deposits from
  `credits[]`, never from the row's `amount` or `recipient`.

**Fixed**
- A standard transaction spends at most 38 notes, not 6.
- Tests are no longer shipped in the package.

## 0.2.0 (2026-09-28)

First version published to npm.
