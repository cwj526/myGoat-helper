import type { NextApiRequest, NextApiResponse } from 'next';
import { authorizeMerchantOrder } from '../../../lib/x402';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const paymentId = req.body?.paymentId;
    const signature = req.body?.signature;
    if (!paymentId || !signature) {
      return res.status(400).json({ error: 'paymentId and signature are required' });
    }
    return res.status(200).json(authorizeMerchantOrder(paymentId, signature));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
