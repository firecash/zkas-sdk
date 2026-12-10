# Changelog

`@zkas/sdk` follows [SemVer](https://semver.org). Before 1.0, a minor version (0.x → 0.y) may
change the API and a patch version does not; every change that can break a caller is listed
under **Breaking**.

## 0.4.0 (2026-12-10)

For ZKas wallet daemons of rc34 (zkas-rusty `rc34-fixes`) and earlier; every new field is
optional, so this version also reads older daemons.

**Breaking** (types only; no call changed shape)
- `WalletBalance.notes` is optional. Current daemons, the hosted one included, send the note list only when
  asked (`balance({ notes: true })`); the type said it was always there.

**Added**
- `deleteWallet(fvkHex, { seedBackedUp? })`: `POST /api/wallet/delete`. Removes the wallet and
  everything derived from it from that daemon; the viewing key proves ownership. Needs the
  client's `walletToken`.
- `exportScanReceipt()` / `importScanReceipt(receipt)`: `GET`/`POST /api/wallet/scan-receipt`, to
  move a wallet between daemons without rescanning.
- `balanceView(status)`: the status amounts as bigints: `total`, `spendable`, `maturing`,
  `arriving` (`pending_in_sompi`), `leaving` (`pending_out_sompi`), `change`
  (`pending_change_sompi`) and `shown`, the headline the reference wallet shows.
- `WalletStatus`: `pending_in_sompi`, `pending_out_sompi`, `pending_change_sompi`, `spend_ready`,
  `blocks_behind`, `loading`, `loading_reason`, `history_from_daa`, `watch_only`,
  `private_sends`, `birthday`, `warming_pct`, `warming_eta_secs`, `engine_syncing`, and
  `chain_files` (`ChainFilesStats`, with rc34's `tail_pieces_loaded` and `tail_pages`).
- `WalletBalance`: `missing_history`, `note_count`; `balance({ notes: true })`.
- `send()` hands the signer the payment's memo (`PaymentSigner.verifyAndSign({ memo })`, exactly
  what `prepare` sent; "" for none), and `wasmPaymentSigner` passes it on as the wrapper's ninth
  argument. A signer built on zkas-signer's `verify_and_sign_payment_with_memo` then refuses a
  bundle whose recipient note the recipient would never decrypt, or that carries another memo.
  Signers that ignore it behave as before.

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
