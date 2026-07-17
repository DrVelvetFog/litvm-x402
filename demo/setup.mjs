// One-time setup: create payer + merchant wallets, fund payer with gas dust,
// mint test tokens to payer, approve Permit2. Facilitator = the faucet-funded dev wallet.
import { existsSync, writeFileSync } from "node:fs";
import { formatEther, maxUint256, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { erc20Abi, loadAccount, PERMIT2, publicClient, TOKEN, walletFor } from "./common.mjs";

const DIR = new URL(".", import.meta.url).pathname;

function ensureWallet(file) {
  const path = `${DIR}../${file}`;
  if (!existsSync(path)) {
    const key = generatePrivateKey();
    const account = privateKeyToAccount(key);
    writeFileSync(path, JSON.stringify([{ address: account.address, private_key: key }]), { mode: 0o600 });
    console.log(`created ${file}: ${account.address}`);
  }
  return loadAccount(path);
}

const facilitator = loadAccount(`${DIR}../.dev-wallet.json`);
const payer = ensureWallet(".payer-wallet.json");
const merchant = ensureWallet(".merchant-wallet.json");
const facilitatorWallet = walletFor(facilitator);
const payerWallet = walletFor(payer);

console.log(`facilitator: ${facilitator.address}`);
console.log(`payer:       ${payer.address}`);
console.log(`merchant:    ${merchant.address}`);

// 1. gas dust for the payer's one-time Permit2 approval
const payerGas = await publicClient.getBalance({ address: payer.address });
if (payerGas < parseEther("0.002")) {
  const hash = await facilitatorWallet.sendTransaction({ to: payer.address, value: parseEther("0.005") });
  await publicClient.waitForTransactionReceipt({ hash });
  console.log(`funded payer with 0.005 zkLTC: ${hash}`);
}

// 2. mint 100 test tokens to the payer (mock token has open mint)
const bal = await publicClient.readContract({ address: TOKEN, abi: erc20Abi, functionName: "balanceOf", args: [payer.address] });
if (bal < parseEther("10")) {
  const hash = await facilitatorWallet.writeContract({
    address: TOKEN, abi: erc20Abi, functionName: "mint", args: [payer.address, parseEther("100")],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  console.log(`minted 100 TEST to payer: ${hash}`);
}

// 3. payer's one-time approve(Permit2, max) — the only gas the payer ever spends
const allowance = await publicClient.readContract({ address: TOKEN, abi: erc20Abi, functionName: "allowance", args: [payer.address, PERMIT2] });
if (allowance < maxUint256 / 2n) {
  const hash = await payerWallet.writeContract({
    address: TOKEN, abi: erc20Abi, functionName: "approve", args: [PERMIT2, maxUint256],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  console.log(`payer approved Permit2: ${hash}`);
}

const [gasNow, tokNow] = await Promise.all([
  publicClient.getBalance({ address: payer.address }),
  publicClient.readContract({ address: TOKEN, abi: erc20Abi, functionName: "balanceOf", args: [payer.address] }),
]);
console.log(`payer ready: ${formatEther(gasNow)} zkLTC gas, ${formatEther(tokNow)} TEST`);
