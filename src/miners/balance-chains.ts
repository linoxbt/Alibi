import type { Address } from "viem";
/** PublicNode first, whose terms allow automated and production use; then the chain's own public node, rate-limited and meant for light use.
 *  dRPC (registration required by its terms), Cloudflare (gateway being retired) and polygon-rpc.com (now needs an account) are left out.
 *  Ethereum and Polygon have no second node, so if PublicNode fails they answer cannot_clear. wrapped = the chain's wrapped-coin contract, which holds the coin. */
export const CHAINS: Record<string, { id: number; symbol: string; decimals: number; rpc: string[]; history?: string[]; wrapped: Address; aliases: string[] }> = {
  ethereum: { id: 1, symbol: "ETH", decimals: 18, rpc: ["https://ethereum-rpc.publicnode.com"], history: ["https://eth.drpc.org", "https://ethereum-rpc.publicnode.com"], wrapped: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", aliases: ["eth", "mainnet", "ethereum mainnet", "1"] },
  base: { id: 8453, symbol: "ETH", decimals: 18, rpc: ["https://base-rpc.publicnode.com", "https://mainnet.base.org"], history: ["https://mainnet.base.org", "https://base-rpc.publicnode.com"], wrapped: "0x4200000000000000000000000000000000000006", aliases: ["base mainnet", "8453"] },
  arbitrum: { id: 42161, symbol: "ETH", decimals: 18, rpc: ["https://arbitrum-one-rpc.publicnode.com", "https://arb1.arbitrum.io/rpc"], history: ["https://arb1.arbitrum.io/rpc", "https://arbitrum.drpc.org", "https://arbitrum-one-rpc.publicnode.com"], wrapped: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", aliases: ["arbitrum one", "arb", "arb1", "42161"] },
  optimism: { id: 10, symbol: "ETH", decimals: 18, rpc: ["https://optimism-rpc.publicnode.com", "https://mainnet.optimism.io"], history: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com"], wrapped: "0x4200000000000000000000000000000000000006", aliases: ["op", "op mainnet", "10"] },
  polygon: { id: 137, symbol: "POL", decimals: 18, rpc: ["https://polygon-bor-rpc.publicnode.com"], history: ["https://polygon.drpc.org", "https://polygon-bor-rpc.publicnode.com"], wrapped: "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270", aliases: ["matic", "polygon pos", "pol", "137"] },
  bnb: { id: 56, symbol: "BNB", decimals: 18, rpc: ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.bnbchain.org"], history: ["https://bsc-dataseed.bnbchain.org", "https://bsc-rpc.publicnode.com", "https://bsc.drpc.org"], wrapped: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", aliases: ["bsc", "bnb chain", "bnb smart chain", "binance", "binance smart chain", "56"] },
};
/** Common tokens by symbol. The miner still reads symbol() and decimals() from the contract before it trusts a balance. */
export const TOKENS: Record<string, Record<string, { address: Address }>> = {
  ethereum: { USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" }, USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7" }, DAI: { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F" }, WETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2" }, WBTC: { address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599" } },
  base: { USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" }, WETH: { address: "0x4200000000000000000000000000000000000006" } },
  arbitrum: { USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" }, USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9" }, WETH: { address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1" }, WBTC: { address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f" } },
  optimism: { USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85" }, USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58" }, WETH: { address: "0x4200000000000000000000000000000000000006" } },
  polygon: { USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359" }, USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F" }, WETH: { address: "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619" }, DAI: { address: "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063" } },
  bnb: { USDT: { address: "0x55d398326f99059fF775485246999027B3197955" }, USDC: { address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d" }, ETH: { address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8" } },
};
