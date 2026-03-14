import { randomUUID } from 'crypto';
import { JsonRpcProvider, Wallet, formatUnits, parseUnits, verifyTypedData } from 'ethers';
import type { NextApiRequest } from 'next';
import { ActionProvider } from '@goatnetwork/agentkit/providers';
import { ExecutionRuntime, PolicyEngine } from '@goatnetwork/agentkit/core';
import {
  EvmPayerWalletAdapter,
  HttpMerchantGatewayAdapter,
  cancelPaymentAction,
  createPaymentAction,
  paymentStatusAction,
  submitSignatureAction,
  transferPaymentAction,
} from '@goatnetwork/agentkit/plugins';

export type X402Network = 'goat-mainnet' | 'goat-testnet';

type MerchantOrderStatus = 'created' | 'authorized' | 'settled' | 'failed' | 'expired' | 'cancelled';

export type MerchantOrder = {
  paymentId: string;
  network: X402Network;
  asset: string;
  amountAtomic: string;
  amountDisplay: string;
  tokenAddress: string;
  payerAddress: string;
  receiverAddress: string;
  serviceName: string;
  status: MerchantOrderStatus;
  signature?: string;
  txHash?: string;
  createdAt: string;
  updatedAt: string;
  calldataSignRequest: {
    domain: Record<string, unknown>;
    types: Record<string, Array<{ name: string; type: string }>>;
    primaryType: string;
    message: Record<string, unknown>;
  };
};

const orders = new Map<string, MerchantOrder>();

const NETWORK_CONFIG: Record<X402Network, { chainId: number; rpcUrl: string; explorer: string }> = {
  'goat-mainnet': {
    chainId: 2345,
    rpcUrl: process.env.GOAT_MAINNET_RPC_URL || 'https://rpc.goat.network',
    explorer: 'https://explorer.goat.network',
  },
  'goat-testnet': {
    chainId: 48816,
    rpcUrl: process.env.GOAT_TESTNET_RPC_URL || process.env.GOAT_RPC_URL || 'https://rpc.testnet3.goat.network',
    explorer: 'https://explorer.testnet3.goat.network',
  },
};

function getDefaultNetwork(): X402Network {
  return (process.env.X402_NETWORK as X402Network) || 'goat-testnet';
}

function getDefaultTokenAddress() {
  return process.env.X402_TOKEN_ADDRESS || '0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1';
}

function getDefaultTokenSymbol() {
  return process.env.X402_ASSET_SYMBOL || 'USDC';
}

function getTokenDecimals() {
  return Number(process.env.X402_TOKEN_DECIMALS || '6');
}

export function getReceiverAddress() {
  const address = process.env.X402_RECEIVER_ADDRESS;
  if (!address) {
    throw new Error('Missing X402_RECEIVER_ADDRESS env var.');
  }
  return address;
}

function getSigner(network: X402Network) {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    throw new Error('Missing PRIVATE_KEY env var for x402 payment.');
  }
  const provider = new JsonRpcProvider(NETWORK_CONFIG[network].rpcUrl);
  return new Wallet(privateKey, provider);
}

function getBaseUrl(req: NextApiRequest) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http');
  const host = String(req.headers.host);
  return `${proto}://${host}`;
}

export function createMerchantOrder(input: {
  network?: X402Network;
  amount?: string;
  fromAddress: string;
  serviceName?: string;
}) {
  const network = input.network || getDefaultNetwork();
  const tokenDecimals = getTokenDecimals();
  const receiverAddress = getReceiverAddress();
  const asset = getDefaultTokenSymbol();
  const amountDisplay = input.amount || '0.25';
  const amountAtomic = parseUnits(amountDisplay, tokenDecimals).toString();
  const paymentId = `order_${randomUUID()}`;
  const now = new Date().toISOString();

  const order: MerchantOrder = {
    paymentId,
    network,
    asset,
    amountAtomic,
    amountDisplay,
    tokenAddress: getDefaultTokenAddress(),
    payerAddress: input.fromAddress,
    receiverAddress,
    serviceName: input.serviceName || 'GOAT Daily Concierge Pro',
    status: 'created',
    createdAt: now,
    updatedAt: now,
    calldataSignRequest: {
      domain: {
        name: 'myGoat-helper x402',
        version: '1',
        chainId: NETWORK_CONFIG[network].chainId,
        verifyingContract: receiverAddress,
      },
      types: {
        X402Order: [
          { name: 'paymentId', type: 'string' },
          { name: 'payer', type: 'address' },
          { name: 'merchant', type: 'address' },
          { name: 'token', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'serviceName', type: 'string' },
        ],
      },
      primaryType: 'X402Order',
      message: {
        paymentId,
        payer: input.fromAddress,
        merchant: receiverAddress,
        token: getDefaultTokenAddress(),
        amount: amountAtomic,
        serviceName: input.serviceName || 'GOAT Daily Concierge Pro',
      },
    },
  };

  orders.set(paymentId, order);
  return order;
}

export function getMerchantOrder(paymentId: string) {
  return orders.get(paymentId);
}

export function authorizeMerchantOrder(paymentId: string, signature: string) {
  const order = orders.get(paymentId);
  if (!order) {
    throw new Error('Order not found.');
  }

  const recoveredAddress = verifyTypedData(
    order.calldataSignRequest.domain,
    order.calldataSignRequest.types,
    order.calldataSignRequest.message,
    signature,
  );

  if (recoveredAddress.toLowerCase() !== order.payerAddress.toLowerCase()) {
    order.status = 'failed';
    order.updatedAt = new Date().toISOString();
    orders.set(paymentId, order);
    return { paymentId, status: 'failed' as const };
  }

  order.signature = signature;
  order.status = 'authorized';
  order.updatedAt = new Date().toISOString();
  orders.set(paymentId, order);

  return { paymentId, status: 'authorized' as const };
}

export function cancelMerchantOrder(paymentId: string) {
  const order = orders.get(paymentId);
  if (!order) {
    throw new Error('Order not found.');
  }
  order.status = 'cancelled';
  order.updatedAt = new Date().toISOString();
  orders.set(paymentId, order);
  return order;
}

export function settleMerchantOrder(paymentId: string, txHash: string) {
  const order = orders.get(paymentId);
  if (!order) {
    throw new Error('Order not found.');
  }
  order.txHash = txHash;
  order.status = 'settled';
  order.updatedAt = new Date().toISOString();
  orders.set(paymentId, order);
  return order;
}

function createRuntime(baseUrl: string, network: X402Network) {
  const merchant = new HttpMerchantGatewayAdapter(baseUrl);
  const payer = new EvmPayerWalletAdapter(getSigner(network));
  const provider = new ActionProvider();

  provider.register(createPaymentAction(merchant));
  provider.register(submitSignatureAction(merchant, payer));
  provider.register(paymentStatusAction(merchant));
  provider.register(transferPaymentAction(payer));
  provider.register(cancelPaymentAction(merchant));

  const runtime = new ExecutionRuntime(
    new PolicyEngine({
      allowedNetworks: [network],
      maxRiskWithoutConfirm: 'high',
      writeEnabled: true,
    }),
    {
      maxRetries: 1,
      retryDelayMs: 200,
    },
  );

  return { provider, runtime };
}

async function runX402Action<T>(baseUrl: string, network: X402Network, actionName: string, input: Record<string, unknown>) {
  const { provider, runtime } = createRuntime(baseUrl, network);
  const action = provider.get(actionName);

  const result = await runtime.run(
    action,
    {
      traceId: `${actionName}-${Date.now()}`,
      network,
      now: Date.now(),
      caller: 'myGoat-helper',
    },
    input,
    { confirmed: true },
  );

  if (!result.ok) {
    throw new Error(typeof result.error === 'string' ? result.error : String(result.error));
  }

  return result.output as T;
}

export async function executeRealX402Payment(req: NextApiRequest, payload?: { amount?: string; serviceName?: string; network?: X402Network }) {
  const network = payload?.network || getDefaultNetwork();
  const signer = getSigner(network);
  const payerAddress = await signer.getAddress();
  const baseUrl = getBaseUrl(req);

  const created = await runX402Action<{ paymentId: string; status: 'created'; calldataSignRequest: MerchantOrder['calldataSignRequest'] }>(
    baseUrl,
    network,
    'goat.x402.payment.create',
    {
      to: getReceiverAddress(),
      asset: getDefaultTokenSymbol(),
      amount: payload?.amount || '0.25',
      fromAddress: payerAddress,
      callbackCalldata: payload?.serviceName || 'GOAT Daily Concierge Pro',
    },
  );

  const authorized = await runX402Action<{ paymentId: string; status: 'authorized' | 'failed' }>(
    baseUrl,
    network,
    'goat.x402.payment.submitSignature',
    {
      paymentId: created.paymentId,
      calldataSignRequest: created.calldataSignRequest,
    },
  );

  if (authorized.status !== 'authorized') {
    throw new Error('x402 authorization failed.');
  }

  const order = getMerchantOrder(created.paymentId);
  if (!order) {
    throw new Error('Created order disappeared.');
  }

  const transfer = await runX402Action<{ txHash: string }>(
    baseUrl,
    network,
    'goat.x402.payment.transfer',
    {
      tokenAddress: order.tokenAddress,
      to: order.receiverAddress,
      amount: order.amountAtomic,
    },
  );

  const settled = settleMerchantOrder(created.paymentId, transfer.txHash);
  const status = await runX402Action<{ paymentId: string; status: string }>(
    baseUrl,
    network,
    'goat.x402.payment.status',
    { paymentId: created.paymentId },
  );

  return {
    paymentId: created.paymentId,
    status: status.status,
    network,
    payerAddress,
    receiverAddress: settled.receiverAddress,
    asset: settled.asset,
    amount: settled.amountDisplay,
    amountAtomic: settled.amountAtomic,
    txHash: transfer.txHash,
    explorerUrl: `${NETWORK_CONFIG[network].explorer}/tx/${transfer.txHash}`,
    signaturePreview: settled.signature ? `${settled.signature.slice(0, 12)}...${settled.signature.slice(-8)}` : null,
    serviceName: settled.serviceName,
    paidAt: settled.updatedAt,
    rawOrder: settled,
  };
}

export function getX402Status(paymentId: string) {
  const order = getMerchantOrder(paymentId);
  if (!order) {
    throw new Error('Order not found.');
  }

  return {
    paymentId: order.paymentId,
    status: order.status === 'cancelled' ? 'failed' : order.status,
    txHash: order.txHash || null,
    updatedAt: order.updatedAt,
    raw: order,
  };
}

export function getX402CreateResponse(order: MerchantOrder) {
  return {
    paymentId: order.paymentId,
    status: 'created' as const,
    payToAddress: order.receiverAddress,
    tokenAddress: order.tokenAddress,
    calldataSignRequest: order.calldataSignRequest,
    raw: order,
  };
}

export function getX402StatusResponse(order: MerchantOrder) {
  return {
    paymentId: order.paymentId,
    status: order.status === 'cancelled' ? 'failed' : order.status,
    raw: order,
  };
}

export function getX402AmountHint(amount?: string) {
  const parsed = parseUnits(amount || '0.25', getTokenDecimals());
  return {
    raw: parsed.toString(),
    display: formatUnits(parsed, getTokenDecimals()),
  };
}
