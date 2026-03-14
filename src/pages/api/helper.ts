import type { NextApiRequest, NextApiResponse } from 'next';
import {
  getGasSnapshot,
  lookupBalance,
  lookupTrustedAgents,
  quoteSwap,
  requestFaucet,
  trackTransaction,
} from '../../lib/goat';
import { getX402ClientConfig } from '../../lib/x402';

const demoResponses = {
  balance: {
    network: 'goat-mainnet',
    token: {
      symbol: 'USDC',
      address: '0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1',
      decimals: 6,
      name: 'USD Coin',
    },
    rawBalance: '248560000',
    displayBalance: '248.56',
    explorerUrl: 'https://explorer.goat.network/address/0xDemoWallet',
    demo: true,
  },
  quote: {
    tokenIn: { symbol: 'WGBTC', decimals: 18, name: 'Wrapped GOAT BTC', address: '0xBC10000000000000000000000000000000000000' },
    tokenOut: { symbol: 'GOAT', decimals: 18, name: 'Goat Token', address: '0xbC10000000000000000000000000000000000001' },
    amountIn: '0.1',
    best: { fee: 500, rawAmountOut: '1284500000000000000000', amountOut: '1284.5', gasEstimate: '173000' },
    alternatives: [
      { fee: 3000, rawAmountOut: '1269200000000000000000', amountOut: '1269.2', gasEstimate: '181000' },
      { fee: 10000, rawAmountOut: '1241100000000000000000', amountOut: '1241.1', gasEstimate: '188000' },
    ],
    slippage: {
      halfPercentMinOut: '1278.0775',
      onePercentMinOut: '1271.655',
    },
    demo: true,
  },
  gas: {
    network: 'goat-mainnet',
    gasPriceWei: '41000000',
    gasPriceGwei: '0.041000',
    maxFeePerGasWei: '52000000',
    maxPriorityFeePerGasWei: '1000000',
    baseFeePerGasWei: '39800000',
    blockNumber: 1938421,
    level: 'low',
    demo: true,
  },
  faucet: {
    success: true,
    txHash: '0xd3m0faucetfeedbeefcafebabefeed1234567890abcdef1234567890abcd',
    message: 'Demo faucet request accepted on GOAT Testnet3.',
    faucetUrl: 'https://bridge.testnet3.goat.network/faucet',
    explorerUrl: 'https://explorer.testnet3.goat.network/tx/0xd3m0faucetfeedbeefcafebabefeed1234567890abcdef1234567890abcd',
    demo: true,
  },
  track: {
    found: true,
    status: 'confirmed',
    confirmations: 12,
    blockNumber: 922334,
    from: '0x2c7B5fA1e06a1aE5000000000000000000000abc',
    to: '0x87C7000000000000000000000000000000000def',
    valueWei: '100000000000000000',
    explorerUrl: 'https://explorer.goat.network/tx/0xd3m0txfeedbeef',
    demo: true,
  },
  agents: [
    {
      network: 'goat-mainnet',
      agentId: '17',
      owner: '0x0A1700000000000000000000000000000000BEEF',
      metadataUri: 'https://example.com/agent-17.json',
      name: 'Yield Scout',
      description: '专门帮用户监控 GOAT 主网收益机会与风险变化。',
      services: ['yield alerts', 'portfolio scan', 'rebalance'],
      x402Support: true,
      reputationCount: '24',
      reputationScore: 4.8,
      explorerUrl: 'https://explorer.goat.network/address/0x0A1700000000000000000000000000000000BEEF',
    },
    {
      network: 'goat-testnet',
      agentId: '5',
      owner: '0x0A1700000000000000000000000000000000CAFE',
      metadataUri: 'https://example.com/agent-5.json',
      name: 'Swap Sentry',
      description: '提供报价、滑点预警与成交追踪。',
      services: ['quote', 'slippage alert', 'tx tracking'],
      x402Support: true,
      reputationCount: '11',
      reputationScore: 4.5,
      explorerUrl: 'https://explorer.testnet3.goat.network/address/0x0A1700000000000000000000000000000000CAFE',
    },
  ],
  x402: {
    orderId: 'order_goat_daily_001',
    merchant: 'GOAT Daily Concierge',
    item: '今日链上小管家 Pro 查询包',
    amount: '0.25 USDC',
    network: 'goat-mainnet',
    status: 'paid',
    paymentProtocol: 'x402',
    steps: [
      'Agent 请求服务报价',
      'Merchant 返回 x402 payment requirement',
      '用户或代理签名并提交支付',
      '服务端发放已授权结果',
    ],
    receiptUrl: 'https://example.com/x402/demo-receipt/order_goat_daily_001',
    demo: true,
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { intent, payload } = req.body as {
      intent?: string;
      payload?: Record<string, any>;
    };

    switch (intent) {
      case 'balance':
        try {
          return res.status(200).json(await lookupBalance(payload as any));
        } catch {
          return res.status(200).json(demoResponses.balance);
        }
      case 'quote':
        try {
          return res.status(200).json(await quoteSwap(payload as any));
        } catch {
          return res.status(200).json(demoResponses.quote);
        }
      case 'gas':
        try {
          return res.status(200).json(await getGasSnapshot(payload?.network || 'goat-mainnet'));
        } catch {
          return res.status(200).json(demoResponses.gas);
        }
      case 'faucet':
        try {
          return res.status(200).json(await requestFaucet(payload?.address));
        } catch {
          return res.status(200).json(demoResponses.faucet);
        }
      case 'track':
        try {
          return res.status(200).json(await trackTransaction(payload as any));
        } catch {
          return res.status(200).json(demoResponses.track);
        }
      case 'agents':
        try {
          return res.status(200).json(await lookupTrustedAgents(payload?.query));
        } catch {
          return res.status(200).json(demoResponses.agents);
        }
      case 'x402':
        return res.status(200).json({
          ...demoResponses.x402,
          mode: 'metamask-client-payment',
          config: getX402ClientConfig(payload?.network),
        });
      default:
        return res.status(400).json({ error: 'Unknown intent' });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
