import type { NextApiRequest, NextApiResponse } from 'next';
import { getMerchantOrder, getX402StatusResponse } from '../../../../lib/x402';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const paymentId = String(req.query.paymentId);
    const order = getMerchantOrder(paymentId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    return res.status(200).json(getX402StatusResponse(order));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
