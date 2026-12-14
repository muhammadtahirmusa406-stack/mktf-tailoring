'use client';

import { useEffect, useMemo, useState } from 'react';
import { getNigerianBanksAction, saveVendorBankAccountAction } from '../actions';

const CENTRAL_HUB_DESTINATION = {
  name: 'MKTF Central Admin Workshop (HQ)',
  city: 'Dutse, Jigawa State',
  note: 'Deliver cut fabric directly to MKTF Central Admin Hub in Dutse for intake verification & QR/PIN scan.',
};

type VendorBankInfo = {
  id: string;
  business_name: string;
  partner_type?: 'fabric_dealer' | 'design_creator' | string | null;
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
  workshop_status?: string | null;
  sewing_style_name_at_order?: string | null;
  yards_resolved?: number | null;
  recipient_resolved?: string | null;
  fabric_amount_ngn?: number | null;
  payment_status?: string | null;
  fabric_handover_pin?: string | null;
  fabric_handover_token?: string | null;
  fabric_handover_status?: string | null;
  dealer_payout_status?: string | null;
  created_at?: string | null;
  fabric_item?: {
    id: string;
    item_code: string;
    title: string;
    category: string;
    image_url: string | null;
    price_ngn: number | null;
  } | null;
};

function buildQrUrl(order: DispatchOrder, size = 180) {
  const payload = JSON.stringify({
    orderId: order.id,
    token: order.fabric_handover_token || '',
    pin: order.fabric_handover_pin || '',
  });
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=6&data=${encodeURIComponent(payload)}`;
}

function isPaymentCleared(status?: string | null) {
  return ['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(status || '');
}

export default function PayoutDispatchPanel({
  vendor,
  dispatchOrders,
  forcedTab,
}: {
  vendor: VendorBankInfo;
  dispatchOrders: DispatchOrder[];
  forcedTab?: 'dispatch' | 'payout';
}) {
  const isDesignCreator = vendor.partner_type === 'design_creator';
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

  const [dispatchTab, setDispatchTab] = useState<'pending' | 'completed' | 'all'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedPinId, setCopiedPinId] = useState<string | null>(null);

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

  const handleCopyPin = (order: DispatchOrder) => {
    if (!order.fabric_handover_pin) return;
    navigator.clipboard.writeText(order.fabric_handover_pin);
    setCopiedPinId(order.id);
    setTimeout(() => setCopiedPinId(null), 2000);
  };

  const handlePrintTag = (order: DispatchOrder) => {
    const code = order.order_reference || order.id.slice(0, 8).toUpperCase();
    const qrUrl = buildQrUrl(order, 200);
    const fabricTitle = order.fabric_item?.title || 'Selected Vendor Fabric';
    const fabricCode = order.fabric_item?.item_code || 'FAB';
    const yardsLine = order.yards_resolved
      ? `${order.yards_resolved} Yards${order.recipient_resolved ? ` (${order.recipient_resolved.toUpperCase()})` : ''}`
      : 'Standard Cut';

    const win = window.open('', '_blank', 'width=460,height=680');
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Fabric Dispatch Tag - ${code}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 20px; color: #0f172a; text-align: center; }
            .card { border: 2px dashed #0f172a; border-radius: 14px; padding: 20px; max-width: 380px; margin: 0 auto; }
            .code { font-size: 20px; font-weight: 900; letter-spacing: 1px; margin: 4px 0 10px; font-family: monospace; }
            .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; margin: 8px 0; text-align: left; font-size: 12.5px; }
            .box-title { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 3px; }
            .pin { font-size: 30px; font-weight: 900; letter-spacing: 8px; background: #0f172a; color: #fbbf24; padding: 8px 16px; border-radius: 10px; display: inline-block; margin: 8px 0; font-family: monospace; }
            .meta { font-size: 12px; color: #475569; margin: 4px 0; }
          </style>
        </head>
        <body>
          <div class="card">
            <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#64748b;">MKTF Fabric Dispatch Parcel Tag</div>
            <div class="code">${code}</div>

            <div class="box">
              <div class="box-title">Fabric &amp; Cut Specification</div>
              <div><strong>Fabric Code:</strong> ${fabricCode}</div>
              <div><strong>Fabric Name:</strong> ${fabricTitle}</div>
              <div><strong>Quantity to Cut:</strong> ${yardsLine}</div>
            </div>

            <div class="box">
              <div class="box-title">Deliver To</div>
              <div style="font-weight:800;font-size:14px;">${CENTRAL_HUB_DESTINATION.name}</div>
              <div>${CENTRAL_HUB_DESTINATION.city}</div>
            </div>

            <img src="${qrUrl}" alt="Handover QR" style="margin:12px auto 6px;display:block;width:190px;height:190px;" />
            <div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;">4-Digit Handover PIN</div>
            <div class="pin">${order.fabric_handover_pin || '----'}</div>
            <div class="meta"><strong>Expected Fabric Payout:</strong> ₦${Number(order.fabric_amount_ngn || 0).toLocaleString()}</div>
            <div class="meta">Central Hub scans QR or enters PIN upon delivery to release payout.</div>
          </div>
          <script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const pendingCount = useMemo(
    () => dispatchOrders.filter((o) => o.fabric_handover_status !== 'confirmed').length,
    [dispatchOrders]
  );
  const completedCount = useMemo(
    () => dispatchOrders.filter((o) => o.fabric_handover_status === 'confirmed').length,
    [dispatchOrders]
  );
  const totalExpectedEscrow = useMemo(
    () =>
      dispatchOrders
        .filter((o) => o.dealer_payout_status !== 'paid')
        .reduce((sum, o) => sum + Number(o.fabric_amount_ngn || 0), 0),
    [dispatchOrders]
  );

  const filteredOrders = useMemo(() => {
    return dispatchOrders.filter((ord) => {
      const isConfirmed = ord.fabric_handover_status === 'confirmed';
      if (dispatchTab === 'pending' && isConfirmed) return false;
      if (dispatchTab === 'completed' && !isConfirmed) return false;

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        (ord.order_reference || '').toLowerCase().includes(q) ||
        (ord.fabric_item?.item_code || '').toLowerCase().includes(q) ||
        (ord.fabric_item?.title || '').toLowerCase().includes(q)
      );
    });
  }, [dispatchOrders, dispatchTab, searchQuery]);
  const activePanelTab = forcedTab || 'dispatch';

  return (
    <div className="space-y-6 mb-6">
      {/* 1. Automated Payout Bank Setup */}
      {activePanelTab === 'payout' && (
      <section className="bg-[#181818] border border-neutral-800/80 rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">
              Automated Payout Account (Paystack)
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              {isDesignCreator
                ? 'Design royalties are held safely in escrow when a customer orders your DSN design and transferred automatically to your bank once workshop production completes.'
                : 'Fabric funds are held safely in escrow and transferred automatically when MKTF Central Admin (Dutse) scans your QR or enters your PIN.'}
            </p>
          </div>
          {!isEditingBank && (
            <button
              type="button"
              onClick={() => setIsEditingBank(true)}
              className="px-3.5 py-2 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700/80 text-xs font-bold text-neutral-200 transition"
            >
              Change Bank Details
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`mt-3 p-3 rounded-xl text-xs font-semibold border ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!isEditingBank ? (
          <div className="mt-4 p-3.5 rounded-xl bg-[#121212] border border-neutral-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-white text-sm">
                {verifiedName || vendor.account_name}
              </div>
              <div className="text-xs text-neutral-400">
                {vendor.bank_name} • {vendor.account_number}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
              Verified • {payoutMode === 'daily_batch' ? 'Daily Batch' : 'Instant Payout'}
            </span>
          </div>
        ) : (
          <form onSubmit={handleSaveBank} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                Nigerian Bank
              </label>
              <select
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                required
                disabled={loadingBanks}
                className="w-full px-3 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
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
              <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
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
                className="w-full px-3 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                Payout Schedule
              </label>
              <select
                value={payoutMode}
                onChange={(e) => setPayoutMode(e.target.value as 'instant' | 'daily_batch')}
                className="w-full px-3 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
              >
                <option value="instant">Instant (on hub scan)</option>
                <option value="daily_batch">Daily Batch (end of day)</option>
              </select>
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs transition disabled:opacity-50"
              >
                {saving ? 'Verifying...' : 'Verify & Save Bank'}
              </button>
              {vendor.paystack_recipient_code && (
                <button
                  type="button"
                  onClick={() => setIsEditingBank(false)}
                  className="py-2.5 px-3 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] text-neutral-300 font-bold text-xs transition"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </section>
      )}

      {/* 2. Incoming Fabric Cut Orders & Central Hub (Dutse) Dispatch Queue */}
      {activePanelTab === 'dispatch' && (
      <section className="bg-[#181818] border border-neutral-800/80 rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-bold text-white">
                {isDesignCreator ? 'Design Orders & Royalty Queue' : 'Incoming Fabric Orders & Dispatch Queue'}
              </h3>
              {pendingCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-neutral-950 text-xs font-extrabold">
                  {pendingCount} Active Order{pendingCount === 1 ? '' : 's'}
                </span>
              )}
              {totalExpectedEscrow > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                  Expected Payout: ₦{totalExpectedEscrow.toLocaleString()}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              {isDesignCreator ? (
                <>
                  Track every bespoke garment using your <span className="text-amber-300 font-mono font-semibold">DSN</span> embroidery designs in real time at{' '}
                  <span className="text-neutral-200 font-semibold">MKTF Central Admin Workshop (Dutse)</span>. No physical shipping is required.
                </>
              ) : (
                <>
                  Cut the exact number of yards for the fabric code shown below, attach the QR parcel tag (or give the 4-digit PIN to your rider), and deliver directly to{' '}
                  <span className="text-neutral-200 font-semibold">MKTF Central Admin Workshop (Dutse)</span>.
                </>
              )}
            </p>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order ref, FAB code, or fabric..."
            className="w-full md:w-72 px-3.5 py-2 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-xs focus:outline-none focus:border-neutral-500"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-neutral-800/80 pb-3">
          {[
            {
              id: 'pending',
              label: isDesignCreator ? `In Workshop Production (${pendingCount})` : `To Cut & Dispatch (${pendingCount})`,
            },
            {
              id: 'completed',
              label: isDesignCreator ? `Completed & Released (${completedCount})` : `Delivered & Verified (${completedCount})`,
            },
            {
              id: 'all',
              label: isDesignCreator ? `All Design Orders (${dispatchOrders.length})` : `All Fabric Orders (${dispatchOrders.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDispatchTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                dispatchTab === tab.id
                  ? 'bg-[#ededed] text-[#121212]'
                  : 'bg-[#121212] text-neutral-400 hover:text-white border border-neutral-800/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-10 px-4 text-center border border-dashed border-neutral-800 rounded-2xl text-neutral-400 text-sm">
            {dispatchOrders.length === 0
              ? isDesignCreator
                ? 'No bespoke orders have selected your designs yet.'
                : 'No orders have selected your fabrics yet.'
              : 'No orders match your current filter or search query.'}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredOrders.map((ord) => {
              const code = ord.order_reference || ord.id.slice(0, 8).toUpperCase();
              const isConfirmed = ord.fabric_handover_status === 'confirmed';
              const isPaidOut = ord.dealer_payout_status === 'paid';
              const paymentCleared = isPaymentCleared(ord.payment_status);
              const qrUrl = buildQrUrl(ord, 150);
              const ratePerYard = ord.fabric_item?.price_ngn;

              return (
                <div
                  key={ord.id}
                  className={`rounded-2xl border p-4 md:p-5 transition ${
                    isConfirmed
                      ? 'bg-[#121212]/70 border-neutral-800/80'
                      : paymentCleared
                      ? 'bg-[#121212] border-amber-500/40 shadow-lg'
                      : 'bg-[#121212] border-sky-500/30 shadow-lg'
                  }`}
                >
                  {/* Top Bar: Order Ref, Exact FAB Code, Expected Fabric Payout & Status */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-neutral-800/80">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-1 rounded-lg bg-[#181818] border border-neutral-700 font-mono text-xs font-extrabold text-amber-300">
                        {code}
                      </span>
                      {ord.fabric_item?.item_code && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 font-mono text-xs font-extrabold text-amber-400">
                          {ord.fabric_item.item_code}
                        </span>
                      )}
                      {ord.created_at && (
                        <span className="text-[11px] text-neutral-500">
                          {new Date(ord.created_at).toLocaleDateString('en-NG', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                        Expected Fabric Payout: ₦{Number(ord.fabric_amount_ngn || 0).toLocaleString()}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                          isPaidOut
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : isConfirmed
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                            : paymentCleared
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                        }`}
                      >
                        {isPaidOut
                          ? 'Paid Out ✓'
                          : isConfirmed
                          ? 'Received at Dutse HQ ✓'
                          : paymentCleared
                          ? 'Ready to Cut & Dispatch'
                          : 'Payment Verifying (Hold Dispatch)'}
                      </span>
                    </div>
                  </div>

{/* 3-Column Fulfillment Body (Zero Customer PII) */}
                  {isDesignCreator ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 items-stretch">
                      {/* Col 1: Selected Design Artwork & Code (6 cols) */}
                      <div className="lg:col-span-6 rounded-xl bg-[#181818] border border-neutral-800/80 p-3.5 flex gap-3.5 items-center">
                        {ord.fabric_item?.image_url ? (
                          <img
                            src={ord.fabric_item.image_url}
                            alt={ord.fabric_item.title}
                            className="w-24 h-24 rounded-xl object-cover border border-neutral-700 shrink-0"
                          />
                        ) : (
                          <div className="w-24 h-24 rounded-xl bg-[#222222] border border-neutral-700 flex items-center justify-center text-xs font-mono font-bold text-amber-400 shrink-0 text-center px-2">
                            {ord.fabric_item?.item_code || 'DESIGN'}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                            Licensed Design &amp; Garment Cut
                          </div>
                          <div className="font-bold text-sm text-white truncate">
                            {ord.fabric_item?.title || 'Selected Design'}
                          </div>
                          <div className="font-mono text-xs text-amber-400 font-extrabold">
                            Design Code: {ord.fabric_item?.item_code || 'N/A'}
                          </div>

                          <div className="pt-1 flex flex-wrap items-center gap-1.5">
                            {ord.sewing_style_name_at_order && (
                              <span className="px-2.5 py-1 rounded-md bg-amber-500 text-neutral-950 text-xs font-extrabold">
                                Style: {ord.sewing_style_name_at_order}
                              </span>
                            )}
                            {ord.recipient_resolved && (
                              <span className="px-2 py-0.5 rounded-md bg-[#222222] border border-neutral-700 text-[10px] font-bold uppercase text-neutral-300">
                                {ord.recipient_resolved}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Col 2: Workshop Embroidery Progress (6 cols) */}
                      <div className="lg:col-span-6 rounded-xl bg-[#181818] border border-neutral-800/80 p-3.5 flex flex-col justify-between">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-1">
                            Digital Embroidery &amp; Royalty Status
                          </div>
                          <div className="font-bold text-sm text-white">
                            MKTF Embroidery &amp; Tailoring Floor (Dutse HQ)
                          </div>
                          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
                            {isPaidOut
                              ? 'Your design royalty has been settled to your verified Paystack bank account.'
                              : isConfirmed
                              ? 'Workshop tailoring & embroidery completed. Your royalty payout is queued for release.'
                              : 'Our embroidery specialists are stitching your pattern onto the client garment. No physical dispatch needed.'}
                          </p>
                        </div>

                        <div className="pt-2.5 mt-2 border-t border-neutral-800/80 flex items-center justify-between text-[11px]">
                          <span className="text-neutral-400">Workshop Stage:</span>
                          <span className="font-mono font-bold text-amber-300">
                            {ord.workshop_status || 'IN PRODUCTION'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 items-stretch">
                      {/* Col 1: Selected Fabric Photo, Exact Code & Number of Yards (5 cols) */}
                      <div className="lg:col-span-5 rounded-xl bg-[#181818] border border-neutral-800/80 p-3.5 flex gap-3.5 items-center">
                        {ord.fabric_item?.image_url ? (
                          <img
                            src={ord.fabric_item.image_url}
                            alt={ord.fabric_item.title}
                            className="w-24 h-24 rounded-xl object-cover border border-neutral-700 shrink-0"
                          />
                        ) : (
                          <div className="w-24 h-24 rounded-xl bg-[#222222] border border-neutral-700 flex items-center justify-center text-xs font-mono font-bold text-amber-400 shrink-0 text-center px-2">
                            {ord.fabric_item?.item_code || 'FABRIC'}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                            Selected Fabric &amp; Yardage
                          </div>
                          <div className="font-bold text-sm text-white truncate">
                            {ord.fabric_item?.title || 'Selected Fabric'}
                          </div>
                          <div className="font-mono text-xs text-amber-400 font-extrabold">
                            Exact Code: {ord.fabric_item?.item_code || 'N/A'}
                          </div>

                          <div className="pt-1 flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-md bg-amber-500 text-neutral-950 font-mono text-xs font-extrabold">
                              Cut: {ord.yards_resolved ? `${ord.yards_resolved} Yards` : 'See Amount'}
                            </span>
                            {ord.recipient_resolved && (
                              <span className="px-2 py-0.5 rounded-md bg-[#222222] border border-neutral-700 text-[10px] font-bold uppercase text-neutral-300">
                                {ord.recipient_resolved}
                              </span>
                            )}
                          </div>

                          {ratePerYard && ord.yards_resolved && (
                            <div className="text-[11px] text-neutral-400 font-mono">
                              ₦{Number(ratePerYard).toLocaleString()}/yd × {ord.yards_resolved} yds ={' '}
                              <span className="text-emerald-300 font-bold">
                                ₦{Number(ord.fabric_amount_ngn || 0).toLocaleString()}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Col 2: Central Admin Delivery Destination • Dutse (4 cols) */}
                      <div className="lg:col-span-4 rounded-xl bg-[#181818] border border-neutral-800/80 p-3.5 flex flex-col justify-between">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-1">
                            Delivery Destination
                          </div>
                          <div className="font-bold text-sm text-white">
                            {CENTRAL_HUB_DESTINATION.name}
                          </div>
                          <div className="text-xs font-semibold text-amber-300 mt-0.5">
                            {CENTRAL_HUB_DESTINATION.city}
                          </div>
                          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
                            {paymentCleared
                              ? CENTRAL_HUB_DESTINATION.note
                              : 'Payment is currently being verified by MKTF Admin. Prepare the cut yards—once verified, send directly to Dutse Central Hub.'}
                          </p>
                        </div>

                        <div className="pt-2.5 mt-2 border-t border-neutral-800/80 flex items-center justify-between text-[11px]">
                          <span className="text-neutral-400">Dispatch Status:</span>
                          <span className={`font-bold ${paymentCleared ? 'text-emerald-300' : 'text-sky-300'}`}>
                            {paymentCleared ? 'Cleared for Dutse Delivery' : 'Hold Until Verified'}
                          </span>
                        </div>
                      </div>

                      {/* Col 3: Handover QR Code & 4-Digit PIN (3 cols) */}
                      <div className="lg:col-span-3 rounded-xl bg-[#181818] border border-neutral-800/80 p-3.5 flex flex-col items-center justify-between text-center">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Handover QR &amp; PIN
                        </div>

                        {isConfirmed ? (
                          <div className="my-auto py-3">
                            <div className="text-xs font-bold text-emerald-400">
                              ✓ Verified by Dutse HQ
                            </div>
                            <div className="text-[11px] text-neutral-400 mt-1">
                              Handover complete
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="my-2 p-1.5 bg-white rounded-xl">
                              <img
                                src={qrUrl}
                                alt={`QR for ${code}`}
                                className="w-24 h-24 block"
                              />
                            </div>

                            <div className="w-full space-y-2">
                              <div className="flex items-center justify-center gap-2 bg-[#121212] border border-neutral-700 rounded-lg py-1.5 px-2.5">
                                <span className="text-[10px] uppercase font-bold text-neutral-400">
                                  PIN:
                                </span>
                                <span className="font-mono text-base font-black tracking-[0.22em] text-amber-400">
                                  {ord.fabric_handover_pin || '----'}
                                </span>
                                {ord.fabric_handover_pin && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPin(ord)}
                                    className="ml-1 px-2 py-0.5 rounded bg-[#222222] hover:bg-[#2c2c2c] text-[10px] font-bold text-neutral-200"
                                  >
                                    {copiedPinId === ord.id ? 'Copied' : 'Copy'}
                                  </button>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handlePrintTag(ord)}
                                className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-extrabold text-xs transition"
                              >
                                Print Dispatch Tag
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
