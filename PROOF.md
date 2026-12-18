# First x402 payment on Litecoin — proof artifact

**Date:** 2026-07-17
**Network:** LitVM LiteForge testnet (`eip155:4441`) — Litecoin's EVM L2 (testnet; mainnet not yet live)
**Claim:** first x402 protocol payment settled on any Litecoin-ecosystem chain. Basis: GitHub search of coinbase/x402 (issues, PRs, code) for litecoin/LTC/LitVM returned zero results on 2026-07-17.

## The settlement transaction

**`0x50a0a16d3d6cea1acac757a2e13e01eeab00c8d08aecf16659875c51843a5a9f`**
https://explorer.testnet.liteforge.zeeve.net/tx/0x50a0a16d3d6cea1acac757a2e13e01eeab00c8d08aecf16659875c51843a5a9f
Block 30,502,631 · status success · `x402ExactPermit2Proxy.settle()` · 1 TEST transferred payer→merchant

## What was deployed (all CREATE2, canonical cross-chain addresses)

| Contract | Address | Note |
|---|---|---|
| Permit2 (Uniswap canonical) | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | already present on LiteForge (Caldera pre-deploy) |
| x402ExactPermit2Proxy | `0x402085c248EeA27D92E8b30b2C58ed07f9E20001` | deployed 07-17 from x402 repo pre-built initcode |
| x402UptoPermit2Proxy | `0x402015c795ecb48A360bDC6e35a2EaEb313a0002` | deployed 07-17 |
| MockGenericERC20 (test asset) | `0x5366AFc92e84747132E88F2f88e9DfcD364117C0` | deployed 07-17 |

## Actors (throwaway testnet wallets)

- Payer: `0x6D3847Fc9489A43792e191b540bebE6495a9a768` — paid via pure EIP-712 signature (zero gas at payment time)
- Merchant: `0x281449Ce75c5928a499678de391b33944B208e02` — received 1 TEST
- Facilitator: `0x7017365625A1314c1268f78b08571Fee7bbAb585` — verified signature, broadcast settle, paid gas in zkLTC

Setup txs: fund payer `0xe8021c…ad21` · mint `0xe92eb5…76b5` · Permit2 approve `0xf653e0…567e`

## The flow proven (x402 exact scheme, Permit2 asset-transfer method)

1. Client `GET /litecoin-fact` → **HTTP 402** with `accepts: [{scheme: "exact", network: "eip155:4441", asset, payTo, spender: proxy}]`
2. Client signs Permit2 `PermitWitnessTransferFrom` (witness binds destination) — **no gas, no prior server relationship**
3. Client retries with `X-PAYMENT` header (base64 payload)
4. Server verifies typed-data signature + requirements, calls `proxy.settle()` on-chain
5. **HTTP 200** + `X-PAYMENT-RESPONSE: {success: true, transaction: 0x50a0…5a9f}` — merchant balance +1 TEST

## Honest scope

- Demo harness (`demo/`, ~250 lines, viem) speaks the x402 v2 wire shapes but is not the full x402 SDK/facilitator stack; production path = register `eip155:<litvm-mainnet>` in a standard EVM facilitator.
- Testnet only; LitVM mainnet has no date. Test asset is a mock ERC-20 (LiteForge has no stablecoins). Permit2 path works for **any** ERC-20 incl. future bridged USDC or wrapped zkLTC.
- LitVM testnet activity metrics are airdrop-farmed; this proof makes no traction claims about LitVM.

## Reproduce

```
node demo/setup.mjs    # wallets, gas dust, mint, one-time Permit2 approval
node demo/server.mjs   # 402 endpoint + facilitator (port 4021)
node demo/client.mjs   # pays 1 TEST via signature, prints tx hash
```
