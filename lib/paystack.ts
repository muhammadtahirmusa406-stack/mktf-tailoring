import crypto from 'crypto';

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

function getSecretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new Error('Missing PAYSTACK_SECRET_KEY in environment variables.');
  }
  return key;
}

async function paystackRequest<T = any>(
  endpoint: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, any> } = {}
): Promise<T> {
  const res = await fetch(`${PAYSTACK_BASE_URL}${endpoint}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      'Content-Type': 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const json = await res.json();
  if (!res.ok || !json.status) {
    throw new Error(json.message || `Paystack API error (${res.status})`);
  }
  return json.data as T;
}

export function verifyPaystackWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const hash = crypto
    .createHmac('sha512', getSecretKey())
    .update(rawBody)
    .digest('hex');

  const hashBuf = Buffer.from(hash, 'utf8');
  const sigBuf = Buffer.from(signature, 'utf8');
  if (hashBuf.length !== sigBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(hashBuf, sigBuf);
}

export function generateHandoverCredentials(): { pin: string; token: string } {
  const pin = String(crypto.randomInt(1000, 10000));
  const token = crypto.randomBytes(16).toString('hex');
  return { pin, token };
}

export async function initializePaystackPayment(params: {
  email: string;
  amountNgn: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, any>;
}) {
  return paystackRequest<{ authorization_url: string; access_code: string; reference: string }>(
    '/transaction/initialize',
    {
      method: 'POST',
      body: {
        email: params.email,
        amount: Math.round(params.amountNgn * 100), // kobo
        reference: params.reference,
        callback_url: params.callbackUrl,
        metadata: params.metadata || {},
      },
    }
  );
}

export async function initializeFoundationDonation(params: {
  email: string;
  amount: number;
  currency: 'NGN' | 'USD';
  reference: string;
  callbackUrl: string;
}) {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Donation amount must be a positive number.');
  }

  return paystackRequest<{ authorization_url: string; access_code: string; reference: string }>(
    '/transaction/initialize',
    {
      method: 'POST',
      body: {
        email: params.email,
        amount: Math.round(params.amount * 100),
        currency: params.currency,
        reference: params.reference,
        callback_url: params.callbackUrl,
        metadata: { purpose: 'foundation_donation' },
      },
    }
  );
}

export async function verifyPaystackPayment(reference: string) {
  return paystackRequest<{
    status: string;
    reference: string;
    amount: number;
    currency: string;
    metadata?: Record<string, any>;
  }>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export async function listNigerianBanks() {
  return paystackRequest<Array<{ name: string; code: string; active: boolean }>>(
    '/bank?country=nigeria&perPage=100'
  );
}

export async function resolveNigerianBankAccount(accountNumber: string, bankCode: string) {
  return paystackRequest<{ account_number: string; account_name: string }>(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`
  );
}

export async function createTransferRecipient(params: {
  name: string;
  accountNumber: string;
  bankCode: string;
}) {
  return paystackRequest<{ recipient_code: string }>('/transferrecipient', {
    method: 'POST',
    body: {
      type: 'nuban',
      name: params.name,
      account_number: params.accountNumber,
      bank_code: params.bankCode,
      currency: 'NGN',
    },
  });
}

export async function initiateDealerTransfer(params: {
  amountNgn: number;
  recipientCode: string;
  reference: string;
  reason: string;
}) {
  return paystackRequest<{ transfer_code: string; status: string; reference: string }>('/transfer', {
    method: 'POST',
    body: {
      source: 'balance',
      amount: Math.round(params.amountNgn * 100), // kobo
      recipient: params.recipientCode,
      reference: params.reference,
      reason: params.reason,
    },
  });
}