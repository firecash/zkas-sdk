import type { DeviceSignature, Network, PaymentRequest, PrepareResponse } from "./types.js";

/** Security boundary implemented by the ZKas Rust/WASM signer. */
export interface PaymentSigner {
  fullViewingKeyHex(): Promise<string>;
  verifyAndSign(input: {
    network: Network;
    recipient: string;
    amountSompi: bigint;
    /**
     * Fee CEILING, not the fee. The signer reads the fee the bundle actually
     * pays (its public value balance) and refuses anything above this bound —
     * never trust a fee figure reported by the prover.
     */
    maxFeeSompi: bigint;
    /**
     * The memo the payment was prepared with, exactly as sent to `prepare` ("" for none). A
     * signer that takes it rebuilds the recipient's encrypted note and refuses a bundle whose
     * ciphertext the recipient would never decrypt, or that carries another memo.
     */
    memo?: string;
    prepared: PrepareResponse;
  }): Promise<DeviceSignature[]>;
}

/** Adapter for the production firecash-signer WASM wrapper. */
export function wasmPaymentSigner(input: {
  seedHex: string;
  fvkHex(seedHex: string): Promise<string>;
  verifyAndSignPayment(
    seedHex: string,
    network: Network,
    recipient: string,
    amountSompi: bigint,
    maxFeeSompi: bigint,
    bundleHex: string,
    disclosureJson: string,
    alphasJson: string,
    /** The wallet app's wrapper checks the recipient's note against it (signer `verify_and_sign_payment_with_memo`). */
    memo?: string,
  ): Promise<DeviceSignature[]>;
}): PaymentSigner {
  return {
    fullViewingKeyHex: () => input.fvkHex(input.seedHex),
    verifyAndSign: ({ network, recipient, amountSompi, maxFeeSompi, memo, prepared }) =>
      input.verifyAndSignPayment(
        input.seedHex,
        network,
        recipient,
        amountSompi,
        maxFeeSompi,
        prepared.bundle_hex,
        JSON.stringify(prepared.disclosure),
        JSON.stringify(prepared.spend_auth),
        memo,
      ),
  };
}

export function assertPaymentRequest(request: PaymentRequest): void {
  if (request.amountSompi <= 0n) throw new RangeError("amountSompi must be positive");
  if (request.feeSompi !== undefined && request.feeSompi < 0n) throw new RangeError("feeSompi cannot be negative");
  if (request.maxFeeSompi !== undefined && request.maxFeeSompi <= 0n) throw new RangeError("maxFeeSompi must be positive");
  if (!request.to.trim()) throw new TypeError("recipient is required");
  if (request.requestId !== undefined && (request.requestId.trim().length === 0 || request.requestId.trim().length > 120)) {
    // 120, not the service's 128: later parts of a split payment append ".<n>".
    throw new RangeError("requestId must be 1–120 characters");
  }
}
