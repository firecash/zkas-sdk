export type Network = "mainnet" | "testnet" | "devnet" | "simnet";

export interface DisclosureV1 {
  spendValue: string;
  outValue: string;
  outRecipient: string;
  outRseed: string;
  rcv: string;
}

export interface SpendAuthV1 {
  actionIndex: number;
  alpha: string;
}

/**
 * Versioned prepared-payment envelope (see `zkas-sdk`'s `PreparedPaymentEnvelope`).
 * Version 2 embeds the prover's CLAIMED intent — recipient, amount, fee — so a
 * detached signer can display the payment from the envelope alone. Claims are
 * display data: the signer cross-checks them against the user's approval and
 * against the bundle itself, and reads the real fee from the bundle's value
 * balance, never from these fields.
 */
export interface PreparedPaymentEnvelope {
  format: "zkas-prepared-payment";
  version: 2;
  networkDomain: string;
  recipient: string;
  amount: string;
  fee: string;
  txContext: string;
  bundle: string;
  disclosure: DisclosureV1[];
  spendAuth: SpendAuthV1[];
  checksum: string;
}

export interface LegacyDisclosure {
  spend_value: number;
  out_value: number;
  out_recipient: string;
  out_rseed: string;
  rcv: string;
}

export interface LegacySpendAuth {
  index: number;
  alpha: string;
}

export interface PrepareResponse {
  session: string;
  amount_sompi: number;
  fee_sompi: number;
  amount_sompi_exact: string;
  fee_sompi_exact: string;
  /** Sompi of the request this transaction does NOT cover; only non-zero when
   * `allow_partial` was sent. Older daemons omit the exact form. */
  remaining_sompi?: number;
  remaining_sompi_exact?: string;
  bundle_hex: string;
  disclosure: LegacyDisclosure[];
  spend_auth: LegacySpendAuth[];
  preparedPayment: PreparedPaymentEnvelope;
}

export interface DeviceSignature {
  index: number;
  sig: string;
}

export interface SubmitResponse {
  txid: string;
  amount_sompi: number;
  fee_sompi: number;
  amount_sompi_exact: string;
  fee_sompi_exact: string;
}

export interface PaymentRequest {
  to: string;
  /** Exact integer amount. Never pass a floating-point coin amount. */
  amountSompi: bigint;
  /** Fee FLOOR the daemon may raise to the byte-priced relay minimum. */
  feeSompi?: bigint;
  /**
   * Largest per-transaction fee the local signer will authorize, in sompi.
   * Defaults to {@link DEFAULT_MAX_FEE_SOMPI} (0.1 ZKAS — far above any honest
   * byte-priced fee, far below a wallet's change). The signer reads the fee the
   * bundle ACTUALLY pays and refuses anything above this bound, so a malicious
   * prover cannot burn change as fee.
   */
  maxFeeSompi?: bigint;
  memo?: string;
  /**
   * Idempotency key for this payment: 1–128 characters, unique per payment (a
   * withdrawal id, an invoice number). The wallet service records each broadcast
   * under it for 24 hours, so retrying the same payment with the same id — after a
   * timeout, a crash, or a {@link SubmitOutcomeUnknownError} — returns what was
   * already sent instead of paying again. Strongly recommended for any automated
   * payment; required to retry safely.
   */
  requestId?: string;
  /**
   * A standard transaction spends at most 38 notes, so a fragmented wallet may
   * need several transactions for one payment. `true` (the default) sends in
   * chunks until the amount is covered; `false` refuses a payment that does not
   * fit one transaction instead of partially paying it.
   */
  allowChunking?: boolean;
}

/** One transaction of a logical payment that spanned several. */
export interface SendPart {
  txid: string;
  amountSompi: bigint;
  feeSompi: bigint;
}

export interface SendResult {
  /** First transaction id — kept for single-tx callers. */
  txid: string;
  txids: string[];
  parts: SendPart[];
  amountSompi: bigint;
  feeSompi: bigint;
}

export interface SendProgress {
  /** 1-based index of the transaction being built. */
  part: number;
  /** Best estimate of the total number of transactions, once known. */
  parts: number;
  sentSompi: bigint;
  totalSompi: bigint;
}

export type SendStage = "preparing" | "verifying" | "signing" | "broadcasting" | "submitted";

/** What `/api/status` reports about the signed chain files, when the daemon reads them. */
export interface ChainFilesStats {
  /** The file sources, comma-separated, in the order they are tried. */
  source: string;
  /** The files failed a check and are off for this process; the node serves every page. */
  disabled: boolean;
  /** Pages served from files (segments and tail pieces). */
  pages_served: number;
  segments_loaded: number;
  downloaded_mb: number;
  /** Segments fetched more than once this process. Older daemons omit it. */
  refetched_segments?: number;
  /** Tail pieces (15-minute signed pieces newer than the newest 12-hour segment) loaded, and the
   * pages they served (also counted in `pages_served`). rc34 daemons and later. */
  tail_pieces_loaded?: number;
  tail_pages?: number;
}

/**
 * Mirror of walletd's `/api/status`, the one call to poll. Optional fields come from newer
 * daemons. Amounts are decimal strings of sompi: use {@link balanceView} to read them.
 *
 * Balance fields (all from the wallet's own scan):
 * - `balance_sompi`: every note the wallet holds, settled on chain. `spendable_sompi` +
 *   `maturing_sompi` = `balance_sompi`.
 * - `spendable_sompi`: what a payment can use now (notes old enough to be in the spend anchor).
 * - `maturing_sompi`: received and settled, not yet spendable (about 10 minutes).
 * - `pending_in_sompi`: arriving. Value paid to this wallet in blocks not yet settled, in the
 *   mempool, and, while the wallet is behind the tip, in the newest blocks above its scan
 *   position (rc34 daemons). Never in `balance_sompi`, never spendable.
 * - `pending_out_sompi`: value leaving this wallet in transactions not yet settled. Informational.
 * - `pending_change_sompi`: change owed back by this wallet's own in-flight send; the whole input
 *   note left `balance_sompi` at submit. Not spendable until it settles.
 */
export interface WalletStatus {
  has_wallet: boolean;
  address: string | null;
  network: string;
  node_connected: boolean;
  daa_score: number;
  synced: boolean;
  /** Whether a payment can be started now: the same condition `/prepare` enforces. Gate Send on it. */
  spend_ready?: boolean;
  /** How far the wallet's scan trails the chain tip, in DAA units. */
  blocks_behind?: number;
  warming?: boolean;
  warming_pct?: number;
  warming_eta_secs?: number;
  /** The connected node has pruned part of this wallet's history: the balance
   * is a LOWER BOUND and a rescan through this node would lose sight of older
   * notes. Surface this; silence is how "my coins vanished" happens. */
  missing_history?: boolean;
  history_from_daa?: number;
  /** The wallet is not in the daemon's memory yet: the figures are its last known state, and
   * `synced` and `spend_ready` are false until it has loaded. */
  loading?: boolean;
  loading_reason?: string;
  watch_only?: boolean;
  private_sends?: boolean;
  birthday?: number;
  scanned_blocks: number;
  chain_len: number;
  balance_sompi: string;
  spendable_sompi?: string;
  maturing_sompi?: string;
  pending_in_sompi?: string;
  pending_out_sompi?: string;
  pending_change_sompi?: string;
  note_count: number;
  updated_unix: number;
  /** A note from the daemon. Text ending in "; retrying" or "; waiting" is a step it is already
   * taking; see the integration guide for when to show it as a problem. */
  error: string | null;
  /** Present when the daemon reads signed chain files. */
  chain_files?: ChainFilesStats;
  /** Single-wallet engines (phone, desktop): whether any wallet is still catching up. */
  engine_syncing?: boolean;
}

/**
 * `/api/wallet/balance`. It carries the total only; spendable, maturing and arriving figures
 * are on {@link WalletStatus}.
 */
export interface WalletBalance {
  balance_sompi: string;
  synced: boolean;
  missing_history?: boolean;
  scanned_blocks: number;
  chain_len: number;
  /** Only with `balance({ notes: true })`; current daemons omit it otherwise. */
  notes?: { position: number; value: number; recipient?: string }[];
  note_count?: number;
  updated_unix: number;
  error: string | null;
}

/** `POST /api/wallet/delete` answer. */
export interface DeleteResult {
  deleted: true;
  /** Files removed from the daemon's disk. */
  files: number;
}

/**
 * `GET /api/wallet/scan-receipt`: the wallet's notes and a witness for each, so another daemon
 * holding the same viewing key resumes the scan instead of rescanning from the birthday. No
 * keys, no nullifiers.
 */
export interface ScanReceipt {
  /** Hex; pass it to `importScanReceipt` on the other daemon. */
  receipt: string;
  bytes: number;
  notes: number;
  scannedDaa: number;
  anchorLeaves: number;
  /** The chain block the scan stopped at (newer daemons). */
  lowBlock?: string;
  genesis?: string;
}

/** `POST /api/wallet/scan-receipt` answer. */
export interface ScanReceiptAdopted {
  adopted: true;
  notes: number;
  balanceSompi?: string;
  scannedDaa: number;
  anchorLeaves?: number;
}

/** One output of a history row's transaction: for `received`, a payment to one of this wallet's addresses. */
export interface HistoryCredit {
  recipient: string;
  /** Diversifier index the address was issued at (`/address?index=`), as a decimal string: the customer id. Null on sent rows. */
  index?: string | null;
  amountSompi: number;
  /** Exact decimal string; `amountSompi` loses precision above 2^53. */
  amountSompiExact: string;
  amountZkas: number;
  memo?: string | null;
}

export interface HistoryRow {
  kind: "coinbase" | "received" | "sent";
  txid: string;
  daaScore: number;
  timestamp: number;
  /** For `received`: the SUM over `credits`. Never attribute a deposit from this. */
  amountSompi: number;
  /** Exact decimal string of `amountSompi`. */
  amountSompiExact?: string;
  amountZkas: number;
  amountKind?: "paid" | "netOutflow";
  feeSompi: number;
  feeSompiExact?: string;
  /** For `received`: false until the full transaction (memos) has been read. */
  feeKnown?: boolean;
  /**
   * For `received`: one address of the transaction, or null when it paid several. Never attribute
   * a deposit from this: credit each entry of `credits`, keyed on (txid, index).
   */
  recipient?: string | null;
  memo?: string | null;
  /**
   * One entry per output. Credit deposits from these, never from the row's own amount or
   * recipient; they must add up to `amountSompiExact`. Empty: no breakdown (coinbase, or a row
   * written by an older daemon) — hold such a received row for review.
   */
  credits?: HistoryCredit[];
}

/** One event of the deposit journal (`GET /api/wallet/deposits`). Key a ledger entry on `(txid, i)`. */
export interface DepositEvent {
  /** Sequence number: ask for `after: seq` next time. Never reused. */
  seq: number;
  kind: "credit" | "memo" | "rebuild";
  txid?: string;
  /** `credit`: the output's index among the transaction's credits to this wallet. */
  i?: number;
  recipient?: string;
  /** `credit`: the diversifier index of `recipient` as a decimal string (the customer id); null if not this wallet's. */
  index?: string | null;
  amountSompiExact?: string;
  memo?: string | null;
  /** `credit`: false until the full transaction was read; a `memo` event follows then. */
  memoKnown?: boolean;
  daaScore?: number;
  timestamp?: number;
  /** `memo`: the memos of each credit (`i`) of `txid`, once read. */
  credits?: { i: number; memo: string | null }[];
  /** `rebuild`: the wallet rescans from its birthday; every credit is written again as re-found. */
  restart?: "birthday";
  scannedDaa?: number;
}

export interface DepositPage {
  events: DepositEvent[];
  /** The newest event's sequence number in the journal; `after` equal to it returns nothing new. */
  last_seq: number;
  after: number;
}

/** What became of a payment sent with a `requestId` (`GET /api/wallet/requests/{id}`). */
export interface RequestStatus {
  request_id: string;
  /** `in_progress`: still being sent, retry later with the same id; `sent`: see `transactions`. */
  state: "in_progress" | "sent";
  amount_sompi_exact?: string;
  fee_sompi_exact?: string;
  tx_count?: number;
  transactions?: {
    txid: string;
    /** `landed`: accepted by a chain block (`depth` DAA below the tip); `pending`: not yet seen accepted; `returned_or_settled`: no longer pending (never landed and its coins came back, or settled by the scan). */
    state: "landed" | "pending" | "returned_or_settled" | "unknown";
    block?: string;
    daa_score?: number;
    depth?: number;
  }[];
  /** Other payments sent with the same id (the id was reused): their first txids. */
  other_payments_with_this_id?: string[];
}

export interface WalletHistory {
  recoverableHistory: boolean;
  total: number;
  rows: HistoryRow[];
  pendingOutgoing?: { txid: string; amountSompi: number; amountZkas: number; submittedDaa: number }[];
}
