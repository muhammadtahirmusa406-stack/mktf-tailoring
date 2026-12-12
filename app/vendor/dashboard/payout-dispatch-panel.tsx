'use client';

import { useEffect, useState } from 'react';
import { getNigerianBanksAction, saveVendorBankAccountAction } from '../actions';

type VendorBankInfo = {
  id: string;
  business_name: string;
  bank_name?: string | null;
  bank_code?: string | null;
  account_number?: string | null;
  account_name?: string | null;
  paystack_recipient_code?: string | null;
  payout_mode?: 'instant' | 'daily_batch' | string | null;
};

type DispatchOrder = {
  id: string;
  order_reference?: string | null;
  order_code?: string | null;
  customer_name?: string | null;
  fabric_amount_ngn?: number | null;
  payment_status?: string | null;
  fabric_handover_pin?: string | null;
  fabric_handover_token?: string | null;
  fabric_handover_status?: string | null;
  dealer_payout_status?: string | null;
  design_notes?: string | null;
  created_at?: string | null;
};

export default function PayoutDispatchPanel({
  vendor,
  dispatchOrders,
}: {
  vendor: VendorBankInfo;
  dispatchOrders: DispatchOrder[];
}) {
  const [banks, setBanks] = useState<Array<{ name: string; code: string }>>([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [bankCode, setBankCode] = useState(vendor.bank_code || '');
  const [accountNumber, setAccountNumber] = useState(vendor.account_number || '');
  const [payoutMode, setPayoutMode] = useState<'instant' | 'daily_batch'>(
    vendor.payout_mode === 'daily_batch' ? 'daily_batch' : 'instant'
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [verifiedName, setVerifiedName] = useState(vendor.account_name || '');
  const [isEditingBank, setIsEditingBank] = useState(!vendor.paystack_recipient_code);

  useEffect(() => {
    if (!isEditingBank || banks.length > 0) return;
    setLoadingBanks(true);
    getNigerianBanksAction()
      .then((res) => {
        if (res.success && res.banks) setBanks(res.banks);
      })
      .finally(() => setLoadingBanks(false));
  }, [isEditingBank, banks.length]);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const selectedBank = banks.find((b) => b.code === bankCode);
    if (!selectedBank) {
      setFeedback({ type: 'err', text: 'Please select a bank from the list.' });
      return;
    }

    setSaving(true);
    const res = await saveVendorBankAccountAction({
      bankCode: selectedBank.code,
      bankName: selectedBank.name,
      accountNumber,
      payoutMode,
    });
    setSaving(false);

    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Failed to verify bank account.' });
      return;
    }

    setVerifiedName(res.accountName || '');
    setIsEditingBank(false);
    setFeedback({
      type: 'ok',
      text: `Verified & saved: ${res.accountName} (${selectedBank.name}). Auto-payouts are now active.`,
    });
  };

  const handlePrintTag = (order: DispatchOrder) => {
    const code = order.order_reference || order.order_code || order.id.slice(0, 8).toUpperCase();
    const qrPayload = encodeURIComponent(
      JSON.stringify({ orderId: order.id, token: order.fabric_handover_token, pin: order.fabric_handover_pin })
    );
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${qrPayload}`;

    const win = window.open('', '_blank', 'width=420,height=560');
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Dispatch Tag - ${code}</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 20px; color: #0f172a; text-align: center; }
            .card { border: 2px dashed #0f172a; border-radius: 12px; padding: 18px; max-width: 340px; margin: 0 auto; }
            .code { font-size: 20px; font-weight: 900; letter-spacing: 1px; margin: 4px 0; }
            .pin { font-size: 28px; font-weight: 900; letter-spacing: 6px; background: #f1f5f9; padding: 8px 14px; border-radius: 8px; display: inline-block; margin: 10px 0; }
            .meta { font-size: 13px; color: #475569; margin: 4px 0; }
          </style>
        </head>
        <body>
          <div class="card">
            <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#64748b;">MKTF Fabric Dispatch Tag</div>
            <div class="code">${code}</div>
            <div class="meta"><strong>Dealer:</strong> ${vendor.business_name}</div>
            <div class="meta"><strong>Fabric Payout:</strong> ₦${Number(order.fabric_amount_ngn || 0).toLocaleString()}</div>
            <img src="${qrUrl}" alt="Handover QR" style="margin:12px auto;display:block;width:180px;height:180px;" />
            <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Handover PIN (Backup)</div>
            <div class="pin">${order.fabric_handover_pin || '----'}</div>
            <div class="meta">Sewing shop scans QR or enters PIN upon receipt to release instant payout.</div>
          </div>
          <script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
      {/* 1. Automated Payout Bank Setup */}
      <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
              Automated Payout Account (Paystack)
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Funds are held safely in escrow and transferred automatically when the workshop confirms fabric handover.
            </p>
          </div>
          {!isEditingBank && (
            <button
              type="button"
              onClick={() => setIsEditingBank(true)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#0f172a',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              Change Bank Details
            </button>
          )}
        </div>

        {feedback && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 600,
              background: feedback.type === 'ok' ? '#ecfdf5' : '#fef2f2',
              color: feedback.type === 'ok' ? '#065f46' : '#991b1b',
              border: `1px solid ${feedback.type === 'ok' ? '#a7f3d0' : '#fecaca'}`,
            }}
          >
            {feedback.text}
          </div>
        )}

        {!isEditingBank ? (
          <div
            style={{
              marginTop: '14px',
              padding: '12px 14px',
              borderRadius: '10px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>
                {verifiedName || vendor.account_name}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                {vendor.bank_name} • {vendor.account_number}
              </div>
            </div>
            <span
              style={{
                padding: '4px 10px',
                borderRadius: '9999px',
                background: '#dcfce7',
                color: '#166534',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              Verified • {payoutMode === 'daily_batch' ? 'Daily Batch' : 'Instant Payout'}
            </span>
          </div>
        ) : (
          <form onSubmit={handleSaveBank} style={{ marginTop: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Nigerian Bank
              </label>
              <select
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                required
                disabled={loadingBanks}
                style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              >
                <option value="">{loadingBanks ? 'Loading banks...' : 'Select bank'}</option>
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                10-Digit Account Number (NUBAN)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="0123456789"
                required
                style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Payout Schedule
              </label>
              <select
                value={payoutMode}
                onChange={(e) => setPayoutMode(e.target.value as 'instant' | 'daily_batch')}
                style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              >
                <option value="instant">Instant (on workshop scan)</option>
                <option value="daily_batch">Daily Batch (end of day)</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: '9px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                }}
              >
                {saving ? 'Verifying...' : 'Verify & Save Bank'}
              </button>
              {vendor.paystack_recipient_code && (
                <button
                  type="button"
                  onClick={() => setIsEditingBank(false)}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#475569',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      {/* 2. Paid Orders & Dispatch Tags (QR + PIN) */}
      <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '18px' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
          Fabric Dispatch Queue ({dispatchOrders.length})
        </h3>
        <p style={{ margin: '4px 0 14px', fontSize: '0.82rem', color: '#64748b' }}>
          Print the QR dispatch tag or share the 4-digit PIN with the runner. Payout triggers automatically once the sewing shop confirms receipt.
        </p>

        {dispatchOrders.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', border: '1px dashed #cbd5e1', borderRadius: '10px', color: '#64748b', fontSize: '0.85rem' }}>
            No paid fabric orders awaiting dispatch yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {dispatchOrders.map((ord) => {
              const code = ord.order_reference || ord.order_code || ord.id.slice(0, 8).toUpperCase();
              const isConfirmed = ord.fabric_handover_status === 'confirmed';
              const isPaidOut = ord.dealer_payout_status === 'paid';
              return (
                <div
                  key={ord.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: 900, color: '#0f172a', fontFamily: 'monospace' }}>{code}</span>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          background: isPaidOut ? '#dcfce7' : isConfirmed ? '#dbeafe' : '#fef3c7',
                          color: isPaidOut ? '#166534' : isConfirmed ? '#1e40af' : '#92400e',
                        }}
                      >
                        {isPaidOut ? 'Paid Out' : isConfirmed ? 'Handover Confirmed' : 'Pending Handover'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#059669', marginTop: '3px' }}>
                      ₦{Number(ord.fabric_amount_ngn || 0).toLocaleString()} in Escrow
                    </div>
                    {ord.fabric_handover_pin && !isConfirmed && (
                      <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '2px' }}>
                        Handover PIN: <strong style={{ fontFamily: 'monospace', letterSpacing: '2px' }}>{ord.fabric_handover_pin}</strong>
                      </div>
                    )}
                  </div>

                  {!isConfirmed && (
                    <button
                      type="button"
                      onClick={() => handlePrintTag(ord)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#0f172a',
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      Print QR Tag
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}