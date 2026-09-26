/**
 * Цепи OpenSea — живой список + иконки.
 * API /chains иконок не отдаёт, поэтому используем публичные логотипы
 * (Trust Wallet assets) с фолбэком на цветной кружок.
 * Ключ не светим — клиент ходит через /api/chains.
 */
import "server-only";

import { osFetch } from "./opensea";
import { swr } from "./cache";

interface OsChain {
  chain: string;
  name: string;
}

export interface ChainInfo {
  id: string;
  name: string;
  iconUrl: string;
}

const LLAMA_MAP: Record<string, string> = {
  bnb: "bsc",
  avalanche: "avalanche",
  ape_chain: "apechain",
  b3: "base",
  berachain: "berachain",
  hyperliquid: "hyperliquid",
  apechain: "apechain",
};

function iconFor(chain: string): string {
  const normalized = chain.toLowerCase();
  const mapped = LLAMA_MAP[normalized] ?? normalized;
  // Llama icons покрывают почти все цепи, включая unichain/shape/soneium
  return `https://icons.llamao.fi/icons/chains/rsz_${mapped}.jpg`;
}

export async function listChainsServer(): Promise<ChainInfo[]> {
  return swr("chains", 60 * 60 * 1000, async () => {
    const data = (await osFetch("/chains")) as { chains?: OsChain[] };
    const list = Array.isArray(data.chains) ? data.chains : [];
    return list.map((c) => ({
      id: c.chain,
      name: c.name,
      iconUrl: iconFor(c.chain),
    }));
  });
}
