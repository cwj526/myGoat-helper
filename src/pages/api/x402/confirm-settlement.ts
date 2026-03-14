import type { NextApiRequest, NextApiResponse } from 'next';
import { getMerchantOrder, getX402ClientConfig, settleMerchantOrder } from '../../../lib/x402';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const paymentId = req.body?.paymentId;
    const txHash = req.body?.txHash;
    if (!paymentId || !txHash) {
      return res.status(400).json({ error: 'paymentId and txHash are required' });
    }

    const settled = settleMerchantOrder(paymentId, txHash);
    const config = getX402ClientConfig(settled.network);
    const order = getMerchantOrder(paymentId);

    return res.status(200).json({
      paymentId,
      status: order?.status || 'settled',
      txHash,
      explorerUrl: `${config.explorer}/tx/${txHash}`,
      raw: order,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
