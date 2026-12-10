# ZKas SDK

Build on ZKas — the shielded-by-default Kaspa fork — without reimplementing any
cryptography. This repository is the developer-facing home of the SDK:

- **`@zkas/sdk`** (this package): typed TypeScript client for hosted
  non-custodial wallets — status, watch-only registration, balance (including
  arriving money), history, deletion, moving a scan between daemons, and the
  full verified send flow (prepare → verify on-device → sign → submit),
  with automatic multi-transaction chunking and progress events.
- **Rust crates** (`zkas-sdk`, `zkas-signer`, `zkas-wallet-engine`): the
  canonical implementation, developed inside the node workspace at
  [`zkas-rusty/sdk`](https://zkas.info/code/rusty/tree/main/sdk)
  so the wallet daemon and the SDK can never drift apart. Depend on them as git
  dependencies.
- **`docs/`**: architecture, integration/security guide, and honest status.

## Trust model, stated plainly

| Mode | Keys | Who scans/proves | What you get |
|---|---|---|---|
| Hosted hybrid (this package) | Seed on device; FVK at the service | Service | Non-custodial spending: the service can see wallet activity but can never move funds or trick the device into signing a payment it didn't intend |
| Local/native (Rust crates) | All local | Local | Fully private from the wallet service |
| Watch-only | FVK only | Either | View and reconcile; cannot spend |

Two properties are enforced by the signer, not by policy documents:

1. **No blind signing.** The device reconstructs the bundle, checks every note
   and value commitment against the prover's disclosure, confirms the payment
   pays exactly the approved recipient and amount (everything else change back
   to the wallet), and signs a sighash it recomputed itself.
2. **Fee ceiling.** The fee is read from the bundle's own public value balance —
   never from a figure the server reports — and the signer refuses anything
   above the user's approved maximum (`DEFAULT_MAX_FEE_SOMPI` = 0.1 ZKAS unless
   raised). A compromised daemon cannot burn your change as "fee".

## Install

```bash
npm install @zkas/sdk
```

Source: [zkas.info/code/sdk](https://zkas.info/code/sdk) (Radicle, canonical). The GitHub and
GitLab copies are mirrors and can lag behind it; the npm package's `gitHead` names the Radicle
commit it was built from.

## Versions and support

- **SemVer.** Before 1.0, a minor version (0.x → 0.y) may change the API and a patch version
  does not. Every change that can break a caller is listed under **Breaking** in
  [CHANGELOG.md](./CHANGELOG.md).
- **Bug reports** from any build are welcome: name the SDK version, the signer commit you
  pinned and the daemon you talked to. If a problem does not reproduce on released versions,
  we will ask you to try one.
- **The hosted daemon** (`https://wallet.zkas.info/daemon/`) is best effort, with no SLA. What
  it stores and logs, its limits, and how to delete a wallet from it are in the wallet repo's
  [docs/INTEGRATION.md](https://zkas.info/code/wallet) (*The hosted daemon*).

## Send a payment (hosted, non-custodial)

```ts
import { ZKasClient, wasmPaymentSigner, DEFAULT_MAX_FEE_SOMPI } from "@zkas/sdk";
// The WASM signer ships with the wallet; build it from
// https://zkas.info/code/signer (wasm-bindgen, no proving circuit).
import { fvkHex, verifyAndSignPayment } from "./firecash-signer";

const client = new ZKasClient({
  baseUrl: "https://wallet.zkas.info/daemon",
  walletToken: myToken,          // capability token selecting the wallet
  network: "mainnet",
});

const signer = wasmPaymentSigner({ seedHex, fvkHex, verifyAndSignPayment });

const result = await client.send(signer, {
  to: "zkas:…",
  amountSompi: 150_000_000_000n,       // exact integers only — never floats
  maxFeeSompi: DEFAULT_MAX_FEE_SOMPI,  // per-transaction ceiling the device enforces
}, (stage, p) => console.log(stage, p));

console.log(result.txids, result.feeSompi);
```

`send()` calls your `verifyAndSignPayment` with the payment's memo as a ninth argument (""
for none). If your signer build has `verify_and_sign_payment_with_memo`, hand the memo to it: it
also checks the recipient's note, and refuses one the recipient could not decrypt or one with
another memo. A wrapper that drops the argument signs without that check.

A fragmented wallet (many small notes) is paid across several standard
transactions automatically; each chunk is independently verified and signed,
and the loop holds the daemon to the exact requested total.

## Watch-only & state

```ts
await client.watch(fvkHex, birthdayDaa);  // register: viewing key only, never a seed
const status = await client.status();
if (status.missing_history) {
  // The node serving this wallet has pruned part of its history: the balance
  // is a LOWER BOUND. Show it. Do not rescan through this node.
}
```

## Show arriving money

`/api/status` carries every amount; `balanceView()` reads them as exact bigints. Money paid to
the wallet shows as `arriving` seconds after it is mined, also while the wallet is still
catching up (rc34 daemons look at the newest blocks above where the scan is). It is never
spendable and never part of `total` until the scan settles it.

```ts
import { balanceView } from "@zkas/sdk";

const status = await client.status();
const v = balanceView(status);
showHeadline(v.shown);                       // total + arriving + change, as the reference wallet does
showSpendable(v.spendable);                  // the most a payment can use now
if (v.arriving > 0n) showLine(`${zkas(v.arriving)} ZKAS arriving`);
if (v.maturing > 0n) showLine(`${zkas(v.maturing)} ZKAS spendable in about 10 minutes`);
enableSend(status.spend_ready === true);     // not `synced`
```

## Delete on removal

When the user removes a wallet from your app, delete it from every daemon it was registered
with. The viewing key proves ownership; the token alone cannot delete.

```ts
try {
  await client.deleteWallet(fvkHex);         // { deleted: true, files: N }
} catch (e) {
  if (e instanceof ZKasSdkError && e.status === 404) { /* already gone */ }
  else if (e instanceof ZKasSdkError && e.status === 409) { /* a payment is being prepared: retry shortly */ }
  else throw e;                              // say so to the user; remove locally anyway if they insist
}
```

## Move a wallet between daemons without a rescan

```ts
const receipt = await from.exportScanReceipt();   // notes and witnesses; no keys, no nullifiers
await to.watch(fvkHex, birthdayDaa);
await to.importScanReceipt(receipt);              // checked against the node's tree; 409 if `to` already scanned further
```

A receipt is about 2.4 KB per note. A daemon or proxy with a smaller request-body limit refuses a
large one with 413; the wallet still works there, it just scans from its birthday instead.

## Crediting deposits and settling withdrawals (exchanges)

```ts
// Deposits: page the journal by sequence number; store the last seq you processed.
// Key your ledger on (txid, i); `index` is the customer id the address was issued at.
let after = loadLastSeq();
for (;;) {
  const page = await client.deposits(after, 1000);
  for (const e of page.events) {
    if (e.kind === "credit") creditCustomer(e.index, e.amountSompiExact, e.txid, e.i);
    if (e.kind === "rebuild") reviewUnconfirmedCredits(); // every credit is written again as re-found
    after = e.seq;
  }
  saveLastSeq(after);
  if (page.events.length === 0) break;
}

// Withdrawals: send with a requestId; if the answer was lost, ask what became of it
// instead of paying again.
const fate = await client.requestStatus("withdrawal-88213");
// fate.state: "in_progress" | "sent"; each transaction: "landed" (with depth) | "pending" | "returned_or_settled"
```

## Development

```bash
npm install
npm test        # tsc + node --test against a scripted fake daemon
```

The wire format (`PreparedPaymentEnvelope`, version 2) is pinned by a golden
vector test on the Rust side; the TypeScript types in `src/types.ts` mirror it
field for field.

## License

ISC
