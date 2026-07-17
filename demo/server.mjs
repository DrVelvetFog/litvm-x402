// x402-gated resource server for LitVM LiteForge. Minimal harness, not the full SDK:
// speaks HTTP 402 + X-PAYMENT / X-PAYMENT-RESPONSE and settles on-chain via
// x402ExactPermit2Proxy.settle() (exact scheme, Permit2 asset transfer method).
// The server also plays facilitator: it verifies the typed-data signature and
// broadcasts the settlement, paying gas in zkLTC.
import { createServer } from "node:http";
import { formatEther, verifyTypedData } from "viem";
import {
  erc20Abi, EXACT_PROXY, EXPLORER, loadAccount, NETWORK, permit2Domain, permit2Types,
  proxyAbi, publicClient, TOKEN, walletFor,
} from "./common.mjs";

const DIR = new URL(".", import.meta.url).pathname;
const facilitator = loadAccount(`${DIR}../.dev-wallet.json`);
const merchant = loadAccount(`${DIR}../.merchant-wallet.json`).address;
const facilitatorWallet = walletFor(facilitator);

const PRICE = 10n ** 18n; // 1 TEST
const RESOURCE = "http://localhost:4021/litecoin-fact";

const requirements = {
  scheme: "exact",
  network: NETWORK,
  maxAmountRequired: PRICE.toString(),
  resource: RESOURCE,
  description: "One verified Litecoin fact",
  mimeType: "application/json",
  payTo: merchant,
  maxTimeoutSeconds: 60,
  asset: TOKEN,
  extra: { assetTransferMethod: "permit2", spender: EXACT_PROXY },
};

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64");
const unb64 = (str) => JSON.parse(Buffer.from(str, "base64").toString("utf8"));

createServer(async (req, res) => {
  if (req.method !== "GET" || new URL(req.url, "http://localhost").pathname !== "/litecoin-fact") {
    res.writeHead(404).end();
    return;
  }
  const header = req.headers["x-payment"];
  if (!header) {
    console.log("[server] no X-PAYMENT → 402");
    res.writeHead(402, { "content-type": "application/json" });
    res.end(JSON.stringify({ x402Version: 2, error: "X-PAYMENT header is required", accepts: [requirements] }));
    return;
  }
  try {
    const payment = unb64(header);
    const { permit, owner, witness, signature } = payment.payload;
    const permitTyped = {
      permitted: { token: permit.permitted.token, amount: BigInt(permit.permitted.amount) },
      nonce: BigInt(permit.nonce),
      deadline: BigInt(permit.deadline),
    };
    const witnessTyped = { to: witness.to, validAfter: BigInt(witness.validAfter) };

    // verify: right rail, right asset, right price, right destination, live deadline
    if (payment.scheme !== "exact" || payment.network !== NETWORK) throw new Error("wrong scheme/network");
    if (permitTyped.permitted.token.toLowerCase() !== TOKEN.toLowerCase()) throw new Error("wrong asset");
    if (permitTyped.permitted.amount !== PRICE) throw new Error("wrong amount");
    if (witnessTyped.to.toLowerCase() !== merchant.toLowerCase()) throw new Error("wrong payTo");
    if (permitTyped.deadline <= BigInt(Math.floor(Date.now() / 1000))) throw new Error("expired");

    const valid = await verifyTypedData({
      address: owner,
      domain: permit2Domain,
      types: permit2Types,
      primaryType: "PermitWitnessTransferFrom",
      message: { permitted: permitTyped.permitted, spender: EXACT_PROXY, nonce: permitTyped.nonce, deadline: permitTyped.deadline, witness: witnessTyped },
      signature,
    });
    if (!valid) throw new Error("bad signature");
    console.log(`[server] payment verified from ${owner}, settling on-chain…`);

    const txHash = await facilitatorWallet.writeContract({
      address: EXACT_PROXY,
      abi: proxyAbi,
      functionName: "settle",
      args: [permitTyped, owner, witnessTyped, signature],
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
    if (receipt.status !== "success") throw new Error(`settle reverted: ${txHash}`);
    const merchantBal = await publicClient.readContract({ address: TOKEN, abi: erc20Abi, functionName: "balanceOf", args: [merchant] });
    console.log(`[server] settled: ${EXPLORER}/tx/${txHash} (merchant now holds ${formatEther(merchantBal)} TEST)`);

    res.writeHead(200, {
      "content-type": "application/json",
      "x-payment-response": b64({ success: true, transaction: txHash, network: NETWORK, payer: owner }),
    });
    res.end(JSON.stringify({
      fact: "Litecoin was BitPay's #1 currency by transaction count in 2025 — 201,165 payments, ahead of Bitcoin itself.",
      payment: { txHash, explorer: `${EXPLORER}/tx/${txHash}` },
    }));
  } catch (err) {
    console.log(`[server] rejected: ${err.message}`);
    res.writeHead(402, { "content-type": "application/json" });
    res.end(JSON.stringify({ x402Version: 2, error: err.message, accepts: [requirements] }));
  }
}).listen(4021, () => console.log(`[server] x402 endpoint live: ${RESOURCE} (price 1 TEST, payTo ${merchant})`));
