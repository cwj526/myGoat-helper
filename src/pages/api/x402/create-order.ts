import type { NextApiRequest, NextApiResponse } from 'next';
import { createMerchantOrder, getX402CreateResponse } from '../../../lib/x402';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const fromAddress = req.body?.fromAddress;
    if (!fromAddress) {
      return res.status(400).json({ error: 'fromAddress is required' });
    }

    const order = createMerchantOrder({
      fromAddress,
      amount: req.body?.amount,
      serviceName: req.body?.callbackCalldata,
      network: req.body?.network,
    });

    return res.status(200).json(getX402CreateResponse(order));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ error: message });
  }
}
