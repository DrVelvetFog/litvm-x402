// x402 client: hits the endpoint, receives 402, signs a Permit2 permitWitnessTransferFrom
// authorization (gasless — pure signature), retries with X-PAYMENT, prints the proof.
import { randomBytes } from "node:crypto";
import { bytesToBigInt } from "viem";
import { EXACT_PROXY, loadAccount } from "./common.mjs";
import { permit2Domain, permit2Types } from "./common.mjs";

const DIR = new URL(".", import.meta.url).pathname;
const payer = loadAccount(`${DIR}../.payer-wallet.json`);
const URL_ = "http://localhost:4021/litecoin-fact";

console.log(`[client] payer ${payer.address} requesting ${URL_}`);
const first = await fetch(URL_);
console.log(`[client] got HTTP ${first.status}`);
if (first.status !== 402) throw new Error("expected 402");
const { accepts } = await first.json();
const req = accepts[0];
console.log(`[client] server wants ${req.maxAmountRequired} of ${req.asset} on ${req.network} → ${req.payTo}`);

const permit = {
  permitted: { token: req.asset, amount: req.maxAmountRequired },
  nonce: bytesToBigInt(randomBytes(32)).toString(),
  deadline: (Math.floor(Date.now() / 1000) + 300).toString(),
};
const witness = { to: req.payTo, validAfter: "0" };

const signature = await payer.signTypedData({
  domain: permit2Domain,
  types: permit2Types,
  primaryType: "PermitWitnessTransferFrom",
  message: {
    permitted: { token: permit.permitted.token, amount: BigInt(permit.permitted.amount) },
    spender: req.extra.spender ?? EXACT_PROXY,
    nonce: BigInt(permit.nonce),
    deadline: BigInt(permit.deadline),
    witness: { to: witness.to, validAfter: 0n },
  },
});
console.log("[client] signed Permit2 authorization (no gas spent)");

const xPayment = Buffer.from(JSON.stringify({
  x402Version: 2,
  scheme: req.scheme,
  network: req.network,
  payload: { permit, owner: payer.address, witness, signature },
})).toString("base64");

const paid = await fetch(URL_, { headers: { "x-payment": xPayment } });
console.log(`[client] retried with X-PAYMENT → HTTP ${paid.status}`);
const body = await paid.json();
const settlement = paid.headers.get("x-payment-response");
if (settlement) console.log(`[client] X-PAYMENT-RESPONSE: ${Buffer.from(settlement, "base64").toString("utf8")}`);
console.log(`[client] body: ${JSON.stringify(body, null, 2)}`);
