import { Contract, JsonRpcProvider, Wallet, formatUnits, isAddress, parseUnits } from 'ethers';
import { ActionProvider } from '@goatnetwork/agentkit/providers';
import { EvmWalletProvider, ExecutionRuntime, PolicyEngine } from '@goatnetwork/agentkit/core';
import {
  HttpFaucetAdapter,
  dexQuoteAction,
  erc8004GetAgentWalletAction,
  erc8004GetReputationAction,
  faucetRequestFundsAction,
  resolveTokenAction,
  walletBalanceAction,
} from '@goatnetwork/agentkit/plugins';

const MAINNET_RPC_URL = process.env.GOAT_MAINNET_RPC_URL || 'https://rpc.goat.network';
const TESTNET_RPC_URL = process.env.GOAT_TESTNET_RPC_URL || process.env.GOAT_RPC_URL || 'https://rpc.testnet3.goat.network';
const FAUCET_BASE_URL = process.env.GOAT_FAUCET_URL || 'https://bridge.testnet3.goat.network/api';
const EXPLORERS = {
  'goat-mainnet': 'https://explorer.goat.network',
  'goat-testnet': 'https://explorer.testnet3.goat.network',
} as const;
const AGENT_REGISTRATION_TOPIC = '0xca52e62c367d81bb2e328eb795f7c7ba24afb478408a26c0e201d155c449bc4a';

type SupportedNetwork = 'goat-mainnet' | 'goat-testnet';

type TokenConfig = {
  symbol: string;
  address?: string;
  decimals: number;
  name: string;
  isNative?: boolean;
};

const TOKEN_CATALOG: Record<string, TokenConfig> = {
  BTC: { symbol: 'BTC', decimals: 18, name: 'GOAT Native BTC', isNative: true },
  GOAT: { symbol: 'GOAT', address: '0xbC10000000000000000000000000000000000001', decimals: 18, name: 'Goat Token' },
  WGBTC: { symbol: 'WGBTC', address: '0xBC10000000000000000000000000000000000000', decimals: 18, name: 'Wrapped GOAT BTC' },
  BRIDGE: { symbol: 'BRIDGE', address: '0xBC10000000000000000000000000000000000003', decimals: 18, name: 'Bridge' },
  USDC: { symbol: 'USDC', address: '0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1', decimals: 6, name: 'USD Coin' },
  USDT: { symbol: 'USDT', address: '0xdce0af57e8f2ce957b3838cd2a2f3f3677965dd3', decimals: 6, name: 'Tether USD' },
};

const ERC20_METADATA_ABI = [
  'function symbol() view returns (string)',
  'function name() view returns (string)',
  'function decimals() view returns (uint8)',
];

class WalletReadBridge {
  constructor(private readonly wallet: EvmWalletProvider) {}

  async getBalance(input: { address: string; tokenAddress?: string }) {
    const balance = input.tokenAddress
      ? await this.wallet.getErc20Balance(input.tokenAddress, input.address)
      : await this.wallet.getBalance(input.address);
    return {
      address: input.address,
      tokenAddress: input.tokenAddress,
      balance,
    };
  }
}

function createSigner(provider: JsonRpcProvider) {
  const privateKey = process.env.PRIVATE_KEY;
  return privateKey ? new Wallet(privateKey, provider) : Wallet.createRandom().connect(provider);
}

function createAgent(network: SupportedNetwork) {
  const rpcUrl = network === 'goat-mainnet' ? MAINNET_RPC_URL : TESTNET_RPC_URL;
  const provider = new JsonRpcProvider(rpcUrl);
  const wallet = new EvmWalletProvider(createSigner(provider), provider, network);
  const readBridge = new WalletReadBridge(wallet);
  const registry = new ActionProvider();

  registry.register(walletBalanceAction(readBridge));
  registry.register(resolveTokenAction());
  registry.register(erc8004GetAgentWalletAction(wallet));
  registry.register(erc8004GetReputationAction(wallet));

  if (network === 'goat-mainnet') {
    registry.register(dexQuoteAction(wallet));
  }

  if (network === 'goat-testnet') {
    registry.register(faucetRequestFundsAction(new HttpFaucetAdapter(FAUCET_BASE_URL)));
  }

  const policy = new PolicyEngine({
    allowedNetworks: [network],
    maxRiskWithoutConfirm: 'low',
    writeEnabled: true,
  });

  const runtime = new ExecutionRuntime(policy, {
    maxRetries: 1,
    retryDelayMs: 300,
  });

  return { provider, wallet, registry, runtime };
}

const agents = {
  'goat-mainnet': createAgent('goat-mainnet'),
  'goat-testnet': createAgent('goat-testnet'),
};

async function runAction<T>(network: SupportedNetwork, actionName: string, params: Record<string, unknown>): Promise<T> {
  const agent = agents[network];
  const action = agent.registry.get(actionName);
  if (!action) {
    throw new Error(`Unsupported action: ${actionName}`);
  }

  const result = await agent.runtime.run(
    action,
    {
      traceId: `${network}-${actionName}-${Date.now()}`,
      network,
      now: Date.now(),
    },
    params,
  );

  if (!result.ok) {
    const errorMessage =
      typeof result.error === 'string'
        ? result.error
        : String(result.error ?? `Action failed: ${actionName}`);
    throw new Error(errorMessage);
  }

  return result.output as T;
}

async function fetchTokenMetadata(address: string, network: SupportedNetwork): Promise<TokenConfig> {
  const provider = agents[network].provider;
  const contract = new Contract(address, ERC20_METADATA_ABI, provider);
  const [symbol, name, decimals] = await Promise.all([
    contract.symbol(),
    contract.name(),
    contract.decimals(),
  ]);

  return {
    symbol: String(symbol).toUpperCase(),
    address,
    name: String(name),
    decimals: Number(decimals),
  };
}

async function resolveToken(symbolOrAddress: string, network: SupportedNetwork): Promise<TokenConfig> {
  const normalized = symbolOrAddress.trim();
  if (!normalized) {
    throw new Error('Token symbol or address is required.');
  }

  if (isAddress(normalized)) {
    return fetchTokenMetadata(normalized, network);
  }

  const symbolKey = String(normalized).toUpperCase();
  const local = TOKEN_CATALOG[symbolKey];
  if (local) {
    return local;
  }

  const resolved = await runAction<{ symbol: string; address: string }>(network, 'wallet.resolve_token', {
    symbol: normalized,
  });

  return fetchTokenMetadata(resolved.address, network);
}

function decodeAgentUri(logData: string) {
  try {
    const hex = logData.startsWith('0x') ? logData.slice(2) : logData;
    const length = Number.parseInt(hex.slice(64, 128), 16);
    const raw = hex.slice(128, 128 + length * 2);
    return decodeURIComponent((raw.match(/.{2}/g) || []).map((byte) => `%${byte}`).join(''));
  } catch {
    return '';
  }
}

async function fetchAgentMetadata(uri: string) {
  if (!uri) {
    return null;
  }

  try {
    const response = await fetch(uri);
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  } catch {
    return null;
  }
}

export async function lookupBalance(input: { address: string; symbolOrAddress: string; network: SupportedNetwork }) {
  const token = await resolveToken(input.symbolOrAddress, input.network);
  const result = await runAction<{ balance: string }>(input.network, 'wallet.balance', {
    address: input.address,
    tokenAddress: token.isNative ? undefined : token.address,
  });

  return {
    network: input.network,
    token,
    rawBalance: result.balance,
    displayBalance: formatUnits(result.balance, token.decimals),
    explorerUrl: `${EXPLORERS[input.network]}/address/${input.address}`,
  };
}

export async function quoteSwap(input: { tokenIn: string; tokenOut: string; amount: string }) {
  const tokenIn = await resolveToken(input.tokenIn, 'goat-mainnet');
  const tokenOut = await resolveToken(input.tokenOut, 'goat-mainnet');

  if (tokenIn.isNative || tokenOut.isNative || !tokenIn.address || !tokenOut.address) {
    throw new Error('DEX quote currently supports ERC-20 tokens only. Try WGBTC instead of native BTC.');
  }

  const amountIn = parseUnits(input.amount, tokenIn.decimals).toString();
  const feeTiers = [100, 500, 3000, 10000];
  const quotes = await Promise.allSettled(
    feeTiers.map(async (fee) => {
      const quote = await runAction<{ amountOut: string; gasEstimate: string }>('goat-mainnet', 'dex.quote', {
        tokenIn: tokenIn.address,
        tokenOut: tokenOut.address,
        fee,
        amountIn,
      });

      return {
        fee,
        rawAmountOut: quote.amountOut,
        amountOut: formatUnits(quote.amountOut, tokenOut.decimals),
        gasEstimate: quote.gasEstimate,
      };
    }),
  );

  const availableQuotes = quotes
    .filter((item): item is PromiseFulfilledResult<{ fee: number; rawAmountOut: string; amountOut: string; gasEstimate: string }> => item.status === 'fulfilled')
    .map((item) => item.value)
    .sort((left, right) => Number(right.amountOut) - Number(left.amountOut));

  if (!availableQuotes.length) {
    throw new Error('No quote path was found for this token pair on GOAT mainnet.');
  }

  const best = availableQuotes[0];
  const slippage = {
    halfPercentMinOut: formatUnits((BigInt(best.rawAmountOut) * 995n) / 1000n, tokenOut.decimals),
    onePercentMinOut: formatUnits((BigInt(best.rawAmountOut) * 99n) / 100n, tokenOut.decimals),
  };

  return {
    tokenIn,
    tokenOut,
    amountIn: input.amount,
    best,
    alternatives: availableQuotes.slice(1),
    slippage,
  };
}

export async function getGasSnapshot(network: SupportedNetwork) {
  const provider = agents[network].provider;
  const [feeData, latestBlock] = await Promise.all([
    provider.getFeeData(),
    provider.getBlock('latest'),
  ]);

  const gasPrice = feeData.gasPrice ?? 0n;
  const gasGwei = Number(formatUnits(gasPrice, 'gwei'));
  let level = 'normal';
  if (gasGwei < 0.05) level = 'low';
  if (gasGwei > 0.5) level = 'high';

  return {
    network,
    gasPriceWei: gasPrice.toString(),
    gasPriceGwei: gasGwei.toFixed(6),
    maxFeePerGasWei: feeData.maxFeePerGas?.toString() ?? null,
    maxPriorityFeePerGasWei: feeData.maxPriorityFeePerGas?.toString() ?? null,
    baseFeePerGasWei: latestBlock?.baseFeePerGas?.toString() ?? null,
    blockNumber: latestBlock?.number ?? null,
    level,
  };
}

export async function requestFaucet(address: string) {
  const result = await runAction<{ success: boolean; txHash?: string; message?: string; raw?: unknown }>('goat-testnet', 'faucet.request_funds', {
    chain: 'goat-testnet',
    address,
  });

  return {
    ...result,
    faucetUrl: 'https://bridge.testnet3.goat.network/faucet',
    explorerUrl: result.txHash ? `${EXPLORERS['goat-testnet']}/tx/${result.txHash}` : null,
  };
}

export async function trackTransaction(input: { txHash: string; network: SupportedNetwork }) {
  const provider = agents[input.network].provider;
  const [receipt, transaction, currentBlock] = await Promise.all([
    provider.getTransactionReceipt(input.txHash),
    provider.getTransaction(input.txHash),
    provider.getBlockNumber(),
  ]);

  if (!transaction) {
    return {
      found: false,
      status: 'not_found',
      explorerUrl: `${EXPLORERS[input.network]}/tx/${input.txHash}`,
    };
  }

  const confirmations = receipt?.blockNumber ? Math.max(currentBlock - receipt.blockNumber + 1, 0) : 0;

  return {
    found: true,
    status: receipt ? (receipt.status === 1 ? 'confirmed' : 'failed') : 'pending',
    confirmations,
    blockNumber: receipt?.blockNumber ?? null,
    from: transaction.from,
    to: transaction.to,
    valueWei: transaction.value.toString(),
    explorerUrl: `${EXPLORERS[input.network]}/tx/${input.txHash}`,
  };
}

export async function lookupTrustedAgents(query?: string) {
  const results = await Promise.all(
    (Object.keys(agents) as SupportedNetwork[]).map(async (network) => {
      const provider = agents[network].provider;
      const logs = await provider.getLogs({
        address: network === 'goat-mainnet' ? '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' : '0x556089008Fc0a60cD09390Eca93477ca254A5522',
        fromBlock: 0,
        toBlock: 'latest',
        topics: [AGENT_REGISTRATION_TOPIC],
      });

      return Promise.all(
        logs.slice(-20).reverse().map(async (log) => {
          const agentId = BigInt(log.topics[1]).toString();
          const owner = `0x${log.topics[2].slice(26)}`;
          const metadataUri = decodeAgentUri(log.data);
          const metadata = await fetchAgentMetadata(metadataUri);
          const reputation = await runAction<{ count: string; summaryValue: string; summaryValueDecimals: number }>(
            network,
            'erc8004.get_reputation',
            {
              agentId,
              clientAddresses: [],
              tag1: '',
              tag2: '',
            },
          ).catch(() => null);

          return {
            network,
            agentId,
            owner,
            metadataUri,
            name: metadata?.name || `Agent #${agentId}`,
            description: metadata?.description || '',
            services: Array.isArray(metadata?.services) ? metadata.services : [],
            x402Support: Boolean(metadata?.x402Support),
            reputationCount: reputation?.count ?? '0',
            reputationScore: reputation
              ? Number(reputation.summaryValue) / 10 ** reputation.summaryValueDecimals
              : null,
            explorerUrl: `${EXPLORERS[network]}/address/${owner}`,
          };
        }),
      );
    }),
  );

  const flattened = results.flat();
  const keyword = query?.trim().toLowerCase();

  return flattened.filter((agent) => {
    if (!keyword) {
      return true;
    }

    return [
      agent.agentId,
      agent.owner,
      agent.name,
      agent.description,
      ...agent.services,
    ].some((value) => String(value).toLowerCase().includes(keyword));
  });
}
