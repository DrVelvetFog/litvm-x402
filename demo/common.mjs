// Shared config for the LitVM x402 demo (LiteForge testnet, chain 4441)
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const liteforge = defineChain({
  id: 4441,
  name: "LitVM LiteForge Testnet",
  nativeCurrency: { name: "zkLTC", symbol: "zkLTC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.liteforge.zeeve.net/"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://explorer.testnet.liteforge.zeeve.net" } },
});

export const PERMIT2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
export const EXACT_PROXY = "0x402085c248EeA27D92E8b30b2C58ed07f9E20001"; // x402ExactPermit2Proxy (canonical)
export const TOKEN = "0x5366AFc92e84747132E88F2f88e9DfcD364117C0"; // MockGenericERC20
export const NETWORK = "eip155:4441";
export const EXPLORER = "https://explorer.testnet.liteforge.zeeve.net";

export const erc20Abi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
]);

export const proxyAbi = parseAbi([
  "struct TokenPermissions { address token; uint256 amount; }",
  "struct PermitTransferFrom { TokenPermissions permitted; uint256 nonce; uint256 deadline; }",
  "struct Witness { address to; uint256 validAfter; }",
  "function settle(PermitTransferFrom permit, address owner, Witness witness, bytes signature)",
]);

// EIP-712 payload for Permit2 permitWitnessTransferFrom with the proxy's Witness type.
// viem sorts referenced types alphabetically per EIP-712, matching Permit2's expected typestring.
export const permit2Domain = { name: "Permit2", chainId: liteforge.id, verifyingContract: PERMIT2 };
export const permit2Types = {
  PermitWitnessTransferFrom: [
    { name: "permitted", type: "TokenPermissions" },
    { name: "spender", type: "address" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "witness", type: "Witness" },
  ],
  TokenPermissions: [
    { name: "token", type: "address" },
    { name: "amount", type: "uint256" },
  ],
  Witness: [
    { name: "to", type: "address" },
    { name: "validAfter", type: "uint256" },
  ],
};

export function loadAccount(path) {
  const w = JSON.parse(readFileSync(path, "utf8"));
  const entry = Array.isArray(w) ? w[0] : w;
  const key = entry.private_key ?? entry.privateKey;
  return privateKeyToAccount(key.startsWith("0x") ? key : `0x${key}`);
}

export const publicClient = createPublicClient({ chain: liteforge, transport: http() });

export function walletFor(account) {
  return createWalletClient({ account, chain: liteforge, transport: http() });
}
