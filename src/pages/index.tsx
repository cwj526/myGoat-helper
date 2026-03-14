import React, { FormEvent, useState } from 'react';
import { BrowserProvider, Contract, parseUnits } from 'ethers';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';

type Network = 'goat-mainnet' | 'goat-testnet';

type ApiState<T> = {
  loading: boolean;
  error: string | null;
  data: T | null;
};

const initialState = { loading: false, error: null, data: null };
const ERC20_TRANSFER_ABI = ['function transfer(address to, uint256 value) returns (bool)'];

declare global {
  interface Window {
    ethereum?: any;
  }
}

async function callHelper<T>(intent: string, payload: Record<string, unknown>) {
  const response = await fetch('/api/helper', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ intent, payload }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data as T;
}

async function postJson<T>(url: string, payload: Record<string, unknown>) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data as T;
}

function ResultBlock({ state }: { state: ApiState<any> }) {
  if (state.loading) {
    return <p className="text-sm text-stone-400">正在查询...</p>;
  }

  if (state.error) {
    return <p className="text-sm text-rose-300">{state.error}</p>;
  }

  if (!state.data) {
    return <p className="text-sm text-stone-500">提交后这里会显示结果。</p>;
  }

  return (
    <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-black/30 p-4 text-xs text-stone-200">
      {JSON.stringify(state.data, null, 2)}
    </pre>
  );
}

export default function Home() {
  const [balanceNetwork, setBalanceNetwork] = useState<Network>('goat-mainnet');
  const [balanceAddress, setBalanceAddress] = useState('');
  const [balanceToken, setBalanceToken] = useState('USDC');
  const [balanceState, setBalanceState] = useState<ApiState<any>>(initialState);

  const [quoteTokenIn, setQuoteTokenIn] = useState('WGBTC');
  const [quoteTokenOut, setQuoteTokenOut] = useState('GOAT');
  const [quoteAmount, setQuoteAmount] = useState('0.1');
  const [quoteState, setQuoteState] = useState<ApiState<any>>(initialState);

  const [gasNetwork, setGasNetwork] = useState<Network>('goat-mainnet');
  const [gasState, setGasState] = useState<ApiState<any>>(initialState);

  const [faucetAddress, setFaucetAddress] = useState('');
  const [faucetState, setFaucetState] = useState<ApiState<any>>(initialState);

  const [trackHash, setTrackHash] = useState('');
  const [trackNetwork, setTrackNetwork] = useState<Network>('goat-mainnet');
  const [trackState, setTrackState] = useState<ApiState<any>>(initialState);

  const [agentQuery, setAgentQuery] = useState('');
  const [agentState, setAgentState] = useState<ApiState<any>>(initialState);
  const [x402State, setX402State] = useState<ApiState<any>>(initialState);
  const [x402Wallet, setX402Wallet] = useState<string>('');
  const [x402Amount, setX402Amount] = useState('0.25');
  const [x402Network, setX402Network] = useState<Network>('goat-testnet');

  const onBalance = async (event: FormEvent) => {
    event.preventDefault();
    setBalanceState({ loading: true, error: null, data: null });
    try {
      const data = await callHelper('balance', {
        network: balanceNetwork,
        address: balanceAddress,
        symbolOrAddress: balanceToken,
      });
      setBalanceState({ loading: false, error: null, data });
    } catch (error) {
      setBalanceState({ loading: false, error: (error as Error).message, data: null });
    }
  };

  const onQuote = async (event: FormEvent) => {
    event.preventDefault();
    setQuoteState({ loading: true, error: null, data: null });
    try {
      const data = await callHelper('quote', {
        tokenIn: quoteTokenIn,
        tokenOut: quoteTokenOut,
        amount: quoteAmount,
      });
      setQuoteState({ loading: false, error: null, data });
    } catch (error) {
      setQuoteState({ loading: false, error: (error as Error).message, data: null });
    }
  };

  const onGas = async () => {
    setGasState({ loading: true, error: null, data: null });
    try {
      const data = await callHelper('gas', { network: gasNetwork });
      setGasState({ loading: false, error: null, data });
    } catch (error) {
      setGasState({ loading: false, error: (error as Error).message, data: null });
    }
  };

  const onFaucet = async (event: FormEvent) => {
    event.preventDefault();
    setFaucetState({ loading: true, error: null, data: null });
    try {
      const data = await callHelper('faucet', { address: faucetAddress });
      setFaucetState({ loading: false, error: null, data });
    } catch (error) {
      setFaucetState({ loading: false, error: (error as Error).message, data: null });
    }
  };

  const onTrack = async (event: FormEvent) => {
    event.preventDefault();
    setTrackState({ loading: true, error: null, data: null });
    try {
      const data = await callHelper('track', { txHash: trackHash, network: trackNetwork });
      setTrackState({ loading: false, error: null, data });
    } catch (error) {
      setTrackState({ loading: false, error: (error as Error).message, data: null });
    }
  };

  const onAgents = async (event: FormEvent) => {
    event.preventDefault();
    setAgentState({ loading: true, error: null, data: null });
    try {
      const data = await callHelper('agents', { query: agentQuery });
      setAgentState({ loading: false, error: null, data });
    } catch (error) {
      setAgentState({ loading: false, error: (error as Error).message, data: null });
    }
  };

  const onX402Demo = async () => {
    setX402State({ loading: true, error: null, data: null });
    try {
      if (!window.ethereum) {
        throw new Error('MetaMask not found.');
      }

      const chainConfig = x402Network === 'goat-mainnet'
        ? {
            chainId: '0x929',
            chainName: 'GOAT Network',
            rpcUrls: ['https://rpc.goat.network'],
            blockExplorerUrls: ['https://explorer.goat.network'],
            nativeCurrency: { name: 'BTC', symbol: 'BTC', decimals: 18 },
          }
        : {
            chainId: '0xBEB0',
            chainName: 'GOAT Testnet3',
            rpcUrls: ['https://rpc.testnet3.goat.network'],
            blockExplorerUrls: ['https://explorer.testnet3.goat.network'],
            nativeCurrency: { name: 'BTC', symbol: 'BTC', decimals: 18 },
          };

      const provider = new BrowserProvider(window.ethereum);
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: chainConfig.chainId }],
        });
      } catch (error: any) {
        if (error?.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [chainConfig],
          });
        } else {
          throw error;
        }
      }

      const signer = await provider.getSigner();
      const payerAddress = await signer.getAddress();
      setX402Wallet(payerAddress);

      const created = await postJson<{
        paymentId: string;
        payToAddress: string;
        tokenAddress: string;
        calldataSignRequest: {
          domain: Record<string, unknown>;
          types: Record<string, Array<{ name: string; type: string }>>;
          message: Record<string, unknown>;
        };
        raw: { amountDisplay: string; amountAtomic: string; serviceName: string; network: Network };
      }>('/api/x402/create-order', {
        fromAddress: payerAddress,
        amount: x402Amount,
        network: x402Network,
        callbackCalldata: 'GOAT Daily Concierge Pro',
      });

      const signature = await signer.signTypedData(
        created.calldataSignRequest.domain,
        created.calldataSignRequest.types as any,
        created.calldataSignRequest.message,
      );

      const authorized = await postJson<{ paymentId: string; status: string }>('/api/x402/submit-signature', {
        paymentId: created.paymentId,
        signature,
      });

      if (authorized.status !== 'authorized') {
        throw new Error('Payment authorization failed.');
      }

      const token = new Contract(created.tokenAddress, ERC20_TRANSFER_ABI, signer);
      const tx = await token.transfer(created.payToAddress, BigInt(created.raw.amountAtomic));
      const receipt = await tx.wait();

      const settled = await postJson<{
        paymentId: string;
        status: string;
        txHash: string;
        explorerUrl: string;
      }>('/api/x402/confirm-settlement', {
        paymentId: created.paymentId,
        txHash: receipt?.hash ?? tx.hash,
      });

      const data = {
        paymentId: created.paymentId,
        status: settled.status,
        wallet: payerAddress,
        amount: created.raw.amountDisplay,
        asset: 'USDC',
        network: created.raw.network,
        receiver: created.payToAddress,
        txHash: settled.txHash,
        explorerUrl: settled.explorerUrl,
        signaturePreview: `${signature.slice(0, 12)}...${signature.slice(-8)}`,
        serviceName: created.raw.serviceName,
      };
      setX402State({ loading: false, error: null, data });
    } catch (error) {
      setX402State({ loading: false, error: (error as Error).message, data: null });
    }
  };

  return (
    <main className="min-h-screen bg-[#120f0b] text-stone-100">
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(163,230,53,0.14),transparent_28%),radial-gradient(circle_at_top_right,rgba(251,146,60,0.16),transparent_24%),linear-gradient(180deg,#120f0b_0%,#17130d_48%,#0d0b09_100%)]" />
      <div className="relative mx-auto max-w-7xl px-6 py-10">
        <section className="mb-10 rounded-[2rem] border border-lime-200/10 bg-black/25 p-8 shadow-2xl shadow-lime-950/20 backdrop-blur">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <Badge className="mb-4 border border-lime-300/20 bg-lime-300/10 text-lime-200 hover:bg-lime-300/10">
                GOAT Hackathon 2026
              </Badge>
              <h1 className="text-4xl font-semibold tracking-tight text-stone-50 md:text-6xl">
                myGoat-helper
                <span className="block text-lime-200">GOAT 链日常小管家</span>
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-stone-300 md:text-lg">
                基于 GOAT AgentKit 的实用型链上助手，专门解决余额查询、代币报价、Gas 判断、测试币领取、交易跟踪和可信 Agent 查找这 6 个高频小问题。
              </p>
            </div>
            <div className="grid gap-3 text-sm text-stone-300 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-stone-500">Agent 标准</p>
                <p className="mt-2 font-medium text-stone-100">ERC-8004</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-stone-500">SDK</p>
                <p className="mt-2 font-medium text-stone-100">@goatnetwork/agentkit</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-stone-500">支持网络</p>
                <p className="mt-2 font-medium text-stone-100">GOAT Mainnet / Testnet3</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-8 grid gap-4 md:grid-cols-3">
          {[
            '记不住合约地址时，直接输代币符号即可查余额',
            '自动在多个 fee tier 里比价，减少滑点踩坑',
            '把 ERC-8004 注册与信誉查询接进同一产品流',
          ].map((item) => (
            <div key={item} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-stone-300">
              {item}
            </div>
          ))}
        </section>

        <section className="mb-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[2rem] border border-cyan-300/15 bg-[linear-gradient(135deg,rgba(8,145,178,0.18),rgba(15,23,42,0.22),rgba(163,230,53,0.12))] p-8 shadow-2xl shadow-cyan-950/20">
            <Badge className="border border-cyan-200/20 bg-cyan-300/10 text-cyan-100 hover:bg-cyan-300/10">
              x402 Payment Demo
            </Badge>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white">把“付费 Agent 服务”做成一键可演示</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-cyan-50/85 md:text-base">
              黑客松现场最适合展示的不是复杂后端，而是清晰的支付故事线。这里用硬编码 Merchant 流把 x402 的
              报价、支付要求、支付完成和收据回传串起来，方便你顺畅演示“用户为什么愿意为 Agent 服务付费”。
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-4">
              {[
                ['01', 'Quote', '请求一个付费服务'],
                ['02', 'Challenge', 'Merchant 返回 x402 支付要求'],
                ['03', 'Pay', '钱包或代理完成授权支付'],
                ['04', 'Unlock', '返回完整结果与收据'],
              ].map(([step, title, description]) => (
                <div key={step} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-cyan-200/70">{step}</p>
                  <p className="mt-3 text-lg font-medium text-white">{title}</p>
                  <p className="mt-2 text-sm text-stone-300">{description}</p>
                </div>
              ))}
            </div>
          </div>

          <Card className="border-cyan-200/10 bg-black/30 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>x402 付费服务卡片</CardTitle>
              <CardDescription>现在改成前端 MetaMask 真签名、真钱包发起 ERC20 支付。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-stone-500">Merchant</p>
                <p className="mt-2 text-lg font-medium text-white">GOAT Daily Concierge</p>
                <p className="mt-2 text-sm text-stone-300">解锁专业版路径报价、滑点建议和交易后跟踪。</p>
                <div className="mt-4 grid gap-3">
                  <Input value={x402Amount} onChange={(e) => setX402Amount(e.target.value)} placeholder="支付金额，默认 0.25" />
                  <div className="flex gap-3">
                    <Button type="button" variant={x402Network === 'goat-mainnet' ? 'default' : 'outline'} onClick={() => setX402Network('goat-mainnet')}>
                      Mainnet
                    </Button>
                    <Button type="button" variant={x402Network === 'goat-testnet' ? 'default' : 'outline'} onClick={() => setX402Network('goat-testnet')}>
                      Testnet
                    </Button>
                  </div>
                  <div className="flex items-center justify-between text-sm text-stone-300">
                    <span>Wallet</span>
                    <span className="font-medium text-lime-200">{x402Wallet ? `${x402Wallet.slice(0, 6)}...${x402Wallet.slice(-4)}` : 'MetaMask 未连接'}</span>
                  </div>
                </div>
              </div>
              <Button onClick={onX402Demo} className="w-full bg-cyan-400 text-slate-950 hover:bg-cyan-300">
                用 MetaMask 发起 x402 支付
              </Button>
              <ResultBlock state={x402State} />
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card className="border-white/10 bg-white/5 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>1. 查余额</CardTitle>
              <CardDescription>支持 GOAT / WGBTC / USDC / USDT，也支持直接输入代币合约地址。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={onBalance}>
                <Input value={balanceAddress} onChange={(e) => setBalanceAddress(e.target.value)} placeholder="钱包地址" />
                <Input value={balanceToken} onChange={(e) => setBalanceToken(e.target.value)} placeholder="USDC 或代币地址" />
                <div className="flex gap-3">
                  <Button type="button" variant={balanceNetwork === 'goat-mainnet' ? 'default' : 'outline'} onClick={() => setBalanceNetwork('goat-mainnet')}>Mainnet</Button>
                  <Button type="button" variant={balanceNetwork === 'goat-testnet' ? 'default' : 'outline'} onClick={() => setBalanceNetwork('goat-testnet')}>Testnet</Button>
                  <Button type="submit">查询</Button>
                </div>
              </form>
              <div className="mt-4">
                <ResultBlock state={balanceState} />
              </div>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>2. 兑换报价</CardTitle>
              <CardDescription>用 AgentKit 的 DEX quote 动作在 GOAT 主网多费率池里选最优单跳报价。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={onQuote}>
                <div className="grid gap-3 md:grid-cols-2">
                  <Input value={quoteTokenIn} onChange={(e) => setQuoteTokenIn(e.target.value)} placeholder="卖出代币，如 WGBTC" />
                  <Input value={quoteTokenOut} onChange={(e) => setQuoteTokenOut(e.target.value)} placeholder="买入代币，如 GOAT" />
                </div>
                <Input value={quoteAmount} onChange={(e) => setQuoteAmount(e.target.value)} placeholder="数量，如 0.1" />
                <Button type="submit">获取最优报价</Button>
              </form>
              <div className="mt-4">
                <ResultBlock state={quoteState} />
              </div>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>3. Gas 助手</CardTitle>
              <CardDescription>直接看当前 gas、base fee 和高低档判断，转账前先看一眼。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-3">
                <Button type="button" variant={gasNetwork === 'goat-mainnet' ? 'default' : 'outline'} onClick={() => setGasNetwork('goat-mainnet')}>Mainnet</Button>
                <Button type="button" variant={gasNetwork === 'goat-testnet' ? 'default' : 'outline'} onClick={() => setGasNetwork('goat-testnet')}>Testnet</Button>
                <Button type="button" onClick={onGas}>刷新 Gas</Button>
              </div>
              <ResultBlock state={gasState} />
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>4. 测试币助手</CardTitle>
              <CardDescription>对接 GOAT Testnet3 Faucet，请求结果会返回 txHash 和官方链接。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={onFaucet}>
                <Input value={faucetAddress} onChange={(e) => setFaucetAddress(e.target.value)} placeholder="测试网钱包地址" />
                <Button type="submit">领取测试币</Button>
              </form>
              <div className="mt-4">
                <ResultBlock state={faucetState} />
              </div>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>5. 交易跟踪</CardTitle>
              <CardDescription>输入交易哈希后，查看 pending / confirmed / failed 和确认数。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={onTrack}>
                <Input value={trackHash} onChange={(e) => setTrackHash(e.target.value)} placeholder="0x..." />
                <div className="flex gap-3">
                  <Button type="button" variant={trackNetwork === 'goat-mainnet' ? 'default' : 'outline'} onClick={() => setTrackNetwork('goat-mainnet')}>Mainnet</Button>
                  <Button type="button" variant={trackNetwork === 'goat-testnet' ? 'default' : 'outline'} onClick={() => setTrackNetwork('goat-testnet')}>Testnet</Button>
                  <Button type="submit">开始跟踪</Button>
                </div>
              </form>
              <div className="mt-4">
                <ResultBlock state={trackState} />
              </div>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 shadow-xl shadow-black/20">
            <CardHeader>
              <CardTitle>6. 可信 Agent 查询</CardTitle>
              <CardDescription>读取 ERC-8004 注册记录、metadata、x402 标记和信誉摘要，帮用户找更可信的服务。</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={onAgents}>
                <Input value={agentQuery} onChange={(e) => setAgentQuery(e.target.value)} placeholder="输入 Agent 名称、地址、服务关键词" />
                <Button type="submit">搜索 Agent</Button>
              </form>
              <div className="mt-4">
                <ResultBlock state={agentState} />
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mt-8 rounded-[2rem] border border-white/10 bg-white/5 p-6 text-sm leading-7 text-stone-300">
          <p>
            黑客松对齐点：这个项目已经围绕 GOAT Network 官方页面强调的 <span className="text-lime-200">ERC-8004 身份</span> 和
            <span className="text-lime-200"> Agent 经济 / 支付场景</span> 做了产品定位；当前版本优先把用户最频繁的“查、比、看、领、追、验”闭环做好，
            后面可以继续接自然语言对话、交易执行确认流和 ERC-8004 注册入口。
          </p>
        </section>
      </div>
    </main>
  );
}
