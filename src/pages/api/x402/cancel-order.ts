import type { NextApiRequest, NextApiResponse } from 'next';
import { cancelMerchantOrder } from '../../../lib/x402';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const paymentId = req.body?.paymentId;
    if (!paymentId) {
      return res.status(400).json({ error: 'paymentId is required' });
    }
    const order = cancelMerchantOrder(paymentId);
    return res.status(200).json({ paymentId: order.paymentId, status: 'cancelled' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
