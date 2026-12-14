'use client';

import React, { useState } from 'react';
import { useMobileBackOverlay, useMobileBackState } from '@/hooks/use-mobile-back-nav';
import { replyToSupportInquiryAction } from './actions';
import { sendCustomQuoteAction, acceptCustomerCounterOfferAction } from '../orders/actions';

export default function SupportInboxClient({
  initialInquiries,
  initialNegotiations = [],
}: {
  initialInquiries: any[];
  initialNegotiations?: any[];
}) {
  const [activeSection, setActiveSection] = useState<'negotiations' | 'support'>(
    initialNegotiations.length > 0 ? 'negotiations' : 'support'
  );

  // Support Tickets State
  const [inquiries, setInquiries] = useState<any[]>(initialInquiries || []);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'REPLIED' | 'RESOLVED'>('ALL');

  // Custom Design Negotiations State
  const [negotiations, setNegotiations] = useState<any[]>(initialNegotiations || []);
  const [negFilter, setNegFilter] = useState<'ALL' | 'PENDING_QUOTE' | 'COUNTER_OFFER' | 'QUOTE_SENT' | 'QUOTE_ACCEPTED'>('ALL');
  const [quoteInputs, setQuoteInputs] = useState<Record<string, string>>({});
  const [quoteNotes, setQuoteNotes] = useState<Record<string, string>>({});
  const [sendingQuoteId, setSendingQuoteId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; title: string } | null>(null);
  useMobileBackOverlay(Boolean(lightboxImg), () => setLightboxImg(null), 'admin-support-lightbox');
  useMobileBackState(activeSection, setActiveSection, 'negotiations', 'admin-support-section');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});

  const openSupportCount = inquiries.filter((i) => i.status === 'OPEN').length;
  const actionNeededNegCount = negotiations.filter((n) =>
    ['PENDING_QUOTE', 'COUNTER_OFFER'].includes(n.status)
  ).length;

  const filteredSupport = inquiries.filter((i) => filter === 'ALL' || i.status === filter);
  const filteredNegs = negotiations.filter((n) => negFilter === 'ALL' || n.status === negFilter);

  const handleReply = async (item: any, status: 'REPLIED' | 'RESOLVED') => {
    const text = (replyDrafts[item.id] ?? item.admin_reply ?? '').trim();
    if (!text) {
      alert('Please write a response before sending.');
      return;
    }
    setSavingId(item.id);
    const res = await replyToSupportInquiryAction(item.id, text, status);
    setSavingId(null);
    if (!res.success) {
      alert(res.error || 'Failed to save reply.');
      return;
    }
    setInquiries((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, admin_reply: text, status, replied_at: new Date().toISOString() } : row
      )
    );
  };

  const handleAcceptCustomerOffer = async (ord: any, customerOfferAmt: number) => {
    const noteVal = (quoteNotes[ord.id] || '').trim();
    setSendingQuoteId(ord.id);
    const res = await acceptCustomerCounterOfferAction(ord.id, customerOfferAmt, noteVal);
    setSendingQuoteId(null);

    if (!res.success) {
      alert(res.error || 'Failed to accept customer offer.');
      return;
    }

    const sewingBase = Number(ord.sewing_charge_at_order ?? ord.sewing_fee ?? 0);
    const fabricBase = Number(ord.fabric_amount_ngn ?? 0);
    const newTotal = res.combinedTotal ?? (sewingBase + fabricBase + customerOfferAmt);

    setNegotiations((prev) =>
      prev.map((item) =>
        item.id === ord.id
          ? {
              ...item,
              design_price_at_order: customerOfferAmt,
              embroidery_fee: customerOfferAmt,
              total_price: newTotal,
              status: 'QUOTE_ACCEPTED',
              quote_status: 'ACCEPTED',
              negotiation_thread: [
                ...(Array.isArray(item.negotiation_thread) ? item.negotiation_thread : []),
                {
                  sender: 'admin',
                  action: 'quote_accepted',
                  amount: customerOfferAmt,
                  message:
                    noteVal ||
                    `Accepted customer's design offer of ₦${customerOfferAmt.toLocaleString()} (Combined Total: ₦${newTotal.toLocaleString()}).`,
                },
              ],
            }
          : item
      )
    );
    setQuoteNotes((prev) => ({ ...prev, [ord.id]: '' }));
  };

  const handleSendQuote = async (ord: any) => {
    const rawPrice = quoteInputs[ord.id] ?? (ord.design_price_at_order ? String(Math.round(Number(ord.design_price_at_order))) : '');
    const designPriceVal = Number(rawPrice);
    const noteVal = (quoteNotes[ord.id] || '').trim();

    if (!designPriceVal || designPriceVal <= 0) {
      alert('Please enter a valid custom design quote amount in Naira.');
      return;
    }

    setSendingQuoteId(ord.id);
    const res = await sendCustomQuoteAction(ord.id, designPriceVal, noteVal);
    setSendingQuoteId(null);

    if (!res.success) {
      alert(res.error || 'Failed to send quote.');
      return;
    }

    const sewingBase = Number(ord.sewing_charge_at_order ?? ord.sewing_fee ?? 0);
    const fabricBase = Number(ord.fabric_amount_ngn ?? 0);
    const newTotal = res.combinedTotal ?? (sewingBase + fabricBase + designPriceVal);

    setNegotiations((prev) =>
      prev.map((item) =>
        item.id === ord.id
          ? {
              ...item,
              design_price_at_order: designPriceVal,
              embroidery_fee: designPriceVal,
              total_price: newTotal,
              status: 'QUOTE_SENT',
              quote_status: 'QUOTE_SENT',
              negotiation_thread: [
                ...(Array.isArray(item.negotiation_thread) ? item.negotiation_thread : []),
                {
                  sender: 'admin',
                  amount: designPriceVal,
                  message: noteVal || `Design quote: ₦${designPriceVal.toLocaleString()} → Total: ₦${newTotal.toLocaleString()}`,
                },
              ],
            }
          : item
      )
    );
    setQuoteNotes((prev) => ({ ...prev, [ord.id]: '' }));
  };

  return (
    <div className="min-h-screen bg-[#121212] text-slate-100 py-8 px-4 sm:px-6 sm:pl-20 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Unified Header + Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-800/80 pb-5">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-widest text-amber-400">
              Master Atelier Desk
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#ededed] mt-0.5">
              Design Negotiations &amp; Support Inbox
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Negotiate custom design quotes before deposit payment, or respond to customer &amp; branch inquiries.
            </p>
          </div>

          {/* Primary Switcher Pill Bar */}
          <div className="inline-flex p-1 rounded-xl bg-[#181818] border border-neutral-800 self-start">
            <button
              type="button"
              onClick={() => setActiveSection('negotiations')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                activeSection === 'negotiations'
                  ? 'bg-amber-500 text-neutral-950 shadow'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              <span>Design Negotiations</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  activeSection === 'negotiations'
                    ? 'bg-neutral-950 text-amber-400'
                    : actionNeededNegCount > 0
                    ? 'bg-amber-500 text-neutral-950'
                    : 'bg-[#222222] text-neutral-400'
                }`}
              >
                {negotiations.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('support')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                activeSection === 'support'
                  ? 'bg-[#ededed] text-neutral-950 shadow'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              <span>Support Tickets</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  activeSection === 'support'
                    ? 'bg-neutral-950 text-white'
                    : openSupportCount > 0
                    ? 'bg-emerald-500 text-neutral-950'
                    : 'bg-[#222222] text-neutral-400'
                }`}
              >
                {inquiries.length}
              </span>
            </button>
          </div>
        </div>

        {/* ============================================================
            SECTION A: CUSTOM DESIGN NEGOTIATIONS (PRE-DEPOSIT INQUIRIES)
           ============================================================ */}
        {activeSection === 'negotiations' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-neutral-400">
                Once a client accepts your quote and pays their <strong className="text-neutral-200">80% deposit</strong>, the inquiry automatically moves into <strong className="text-amber-300">Workshop Orders</strong> and notifies the fabric vendor.
              </p>

              <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
                {[
                  { id: 'ALL', label: `All (${negotiations.length})` },
                  { id: 'PENDING_QUOTE', label: 'Awaiting Quote' },
                  { id: 'COUNTER_OFFER', label: 'Counter-Offer' },
                  { id: 'QUOTE_SENT', label: 'Quote Sent' },
                  { id: 'QUOTE_ACCEPTED', label: 'Awaiting 80% Deposit' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNegFilter(tab.id as any)}
                    className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                      negFilter === tab.id
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                        : 'bg-[#181818] text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredNegs.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#181818] border border-neutral-800/80 text-center text-neutral-400 text-sm">
                No custom design negotiations in this filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredNegs.map((ord) => {
                  const sewingBase = Number(ord.sewing_charge_at_order ?? ord.sewing_fee ?? 0);
                  const fabricBase = Number(ord.fabric_amount_ngn ?? 0);
                  const designCharge = Number(ord.design_price_at_order ?? ord.embroidery_fee ?? 0);
                  const combinedTotal = Number(ord.total_price ?? 0);
                  const threadItems = Array.isArray(ord.negotiation_thread) ? ord.negotiation_thread : [];
                  const isAccepted = ord.status === 'QUOTE_ACCEPTED' || ord.quote_status === 'ACCEPTED';
                  const lastCustomerOfferMsg = [...threadItems]
                    .reverse()
                    .find((m: any) => m.sender === 'customer' && Number(m.amount) > 0);
                  const latestCustomerOffer = lastCustomerOfferMsg ? Number(lastCustomerOfferMsg.amount) : 0;
                  const canAcceptCustomerOffer =
                    !isAccepted && ord.status === 'COUNTER_OFFER' && latestCustomerOffer > 0;
                  const offerCombinedTotal = sewingBase + fabricBase + latestCustomerOffer;

                  return (
                    <div
                      key={ord.id}
                      className="p-5 rounded-2xl bg-[#181818] border border-neutral-800/90 space-y-4 shadow-lg"
                    >
                      {/* Top Metadata Row */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5">
                          {ord.design_image_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImg({
                                  src: ord.design_image_url,
                                  title: `${ord.customer_name} (${ord.order_reference})`,
                                })
                              }
                              className="relative group shrink-0 cursor-pointer"
                              title="Click to inspect uploaded design"
                            >
                              <img
                                src={ord.design_image_url}
                                alt="Uploaded custom design"
                                className="w-16 h-16 rounded-xl object-cover border border-amber-500/40 group-hover:border-amber-400 transition"
                              />
                              <span className="block text-[9px] text-amber-300 font-bold mt-1 text-center">
                                Zoom
                              </span>
                            </button>
                          )}

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-extrabold text-amber-300 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/30">
                                {ord.order_reference}
                              </span>
                              <span className="font-bold text-white text-sm">{ord.customer_name}</span>
                              {ord.customer_phone && (
                                <a
                                  href={`tel:${ord.customer_phone}`}
                                  className="text-xs font-mono text-sky-400 underline"
                                >
                                  {ord.customer_phone}
                                </a>
                              )}
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-neutral-300">
                              {ord.sewing_style_name_at_order && (
                                <span className="px-2 py-0.5 rounded bg-[#121212] border border-neutral-800">
                                  Style: <strong>{ord.sewing_style_name_at_order}</strong>
                                </span>
                              )}
                              {ord.customer_measurements?.yards_ordered && (
                                <span className="px-2 py-0.5 rounded bg-[#121212] border border-neutral-800">
                                  Fabric: <strong>{ord.customer_measurements.yards_ordered} yds</strong>
                                  {ord.customer_measurements?.fabric_title
                                    ? ` (${ord.customer_measurements.fabric_title})`
                                    : ''}
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] font-mono text-neutral-400">
                              <span>Sewing Base: ₦{sewingBase.toLocaleString()}</span>
                              <span>• Fabric Base: ₦{fabricBase.toLocaleString()}</span>
                              {designCharge > 0 && (
                                <span className="text-emerald-300">
                                  • Quoted Design: ₦{designCharge.toLocaleString()}
                                </span>
                              )}
                              {combinedTotal > 0 && (
                                <span className="text-white font-bold">
                                  • Combined Total: ₦{combinedTotal.toLocaleString()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-extrabold uppercase px-3 py-1 rounded-full border ${
                            isAccepted
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : ord.status === 'COUNTER_OFFER'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : ord.status === 'QUOTE_SENT'
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {isAccepted ? 'Accepted • Awaiting 80% Deposit' : ord.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      {/* Negotiation Thread Toggle + Collapsible History */}
                      {threadItems.length > 0 && (() => {
                        const isChatVisible = expandedThreads[ord.id] ?? !isAccepted;
                        return (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#121212] border border-neutral-800/90">
                              <span className="text-[11px] font-bold text-neutral-300">
                                Negotiation Chat ({threadItems.length} message{threadItems.length === 1 ? '' : 's'})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedThreads((prev) => ({
                                    ...prev,
                                    [ord.id]: !isChatVisible,
                                  }))
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700/80 text-[11px] font-bold text-amber-300 transition cursor-pointer"
                              >
                                {isChatVisible ? 'Hide Chat ▲' : 'Show Chat History ▼'}
                              </button>
                            </div>

                            {isChatVisible && (
                              <div className="space-y-2 max-h-44 overflow-y-auto p-3 rounded-xl bg-[#121212] border border-neutral-800/90">
                                {threadItems.map((msg: any, idx: number) => (
                                  <div
                                    key={msg.id || idx}
                                    className={`text-xs p-2.5 rounded-lg ${
                                      msg.sender === 'admin'
                                        ? 'bg-emerald-950/40 border border-emerald-500/20 text-emerald-100'
                                        : 'bg-[#1a1a1a] border border-neutral-800 text-neutral-200'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between text-[10px] font-bold uppercase mb-0.5">
                                      <span className={msg.sender === 'admin' ? 'text-emerald-400' : 'text-amber-400'}>
                                        {msg.sender === 'admin' ? 'Master Tailor (You)' : ord.customer_name}
                                      </span>
                                      {msg.amount ? (
                                        <span className="font-mono text-white">
                                          ₦{Number(msg.amount).toLocaleString()}
                                        </span>
                                      ) : null}
                                    </div>
                                    {msg.message && <p className="m-0 leading-relaxed">{msg.message}</p>}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Quote Action Bar */}
                      {canAcceptCustomerOffer && (
                        <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-emerald-200">
                            Customer proposed <strong className="font-mono text-white">₦{latestCustomerOffer.toLocaleString()}</strong> for the custom design
                            {sewingBase + fabricBase > 0 ? (
                              <span> (Combined Total: <strong className="font-mono text-emerald-300">₦{offerCombinedTotal.toLocaleString()}</strong>)</span>
                            ) : null}
                            .
                          </div>
                          <button
                            type="button"
                            disabled={sendingQuoteId === ord.id}
                            onClick={() => handleAcceptCustomerOffer(ord, latestCustomerOffer)}
                            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-black text-xs transition cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {sendingQuoteId === ord.id
                              ? 'Accepting...'
                              : `✓ Accept Customer Offer (₦${latestCustomerOffer.toLocaleString()})`}
                          </button>
                        </div>
                      )}

                      {isAccepted ? (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            ✓ Client accepted <strong>₦{combinedTotal.toLocaleString()}</strong>. Waiting for client to upload their <strong>80% deposit (₦{Math.round(combinedTotal * 0.8).toLocaleString()})</strong> on /track before moving to Workshop Orders.
                          </span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                          <div className="sm:col-span-3">
                            <input
                              type="number"
                              min={0}
                              step={500}
                              inputMode="numeric"
                              value={
                                quoteInputs[ord.id] ??
                                (designCharge > 0 ? String(Math.round(designCharge)) : '')
                              }
                              onKeyDown={(e) => {
                                if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                              }}
                              onChange={(e) =>
                                setQuoteInputs((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value.replace(/\D/g, ''),
                                }))
                              }
                              placeholder="Design Price (₦)"
                              className="w-full rounded-xl bg-[#121212] border border-neutral-700 px-3 py-2 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-6">
                            <input
                              type="text"
                              value={quoteNotes[ord.id] || ''}
                              onChange={(e) =>
                                setQuoteNotes((prev) => ({ ...prev, [ord.id]: e.target.value }))
                              }
                              placeholder="Add message or embroidery breakdown note..."
                              className="w-full rounded-xl bg-[#121212] border border-neutral-700 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <button
                              type="button"
                              disabled={sendingQuoteId === ord.id}
                              onClick={() => handleSendQuote(ord)}
                              className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-extrabold text-xs transition cursor-pointer disabled:opacity-50"
                            >
                              {sendingQuoteId === ord.id ? 'Sending...' : 'Send Quote →'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            SECTION B: CUSTOMER & BRANCH SUPPORT TICKETS
           ============================================================ */}
        {activeSection === 'support' && (
          <div className="space-y-4">
            <div className="flex justify-end gap-2 text-xs font-medium">
              {(['ALL', 'OPEN', 'REPLIED', 'RESOLVED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                    filter === tab
                      ? 'bg-amber-500 text-neutral-950 border-amber-400 font-bold'
                      : 'bg-[#181818] text-neutral-300 border-neutral-800/80 hover:text-[#ededed]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {filteredSupport.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#181818] border border-neutral-800/80 text-center text-neutral-400 text-sm">
                No support inquiries in this queue.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSupport.map((item) => (
                  <div key={item.id} className="p-5 rounded-2xl bg-[#181818] border border-neutral-800/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-medium text-neutral-400 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-neutral-700">
                          {item.ticket_reference}
                        </span>
                        <span className="font-medium text-[#ededed] text-sm">{item.sender_name}</span>
                        <a href={`tel:${item.sender_phone}`} className="text-xs font-mono text-sky-400 underline">
                          {item.sender_phone}
                        </a>
                      </div>
                      <span
                        className={`text-[10px] font-medium uppercase px-2.5 py-0.5 rounded-full ${
                          item.status === 'OPEN'
                            ? 'bg-amber-500/20 text-neutral-200'
                            : item.status === 'REPLIED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-[#222222] text-neutral-400'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="text-xs font-medium text-neutral-300">{item.topic}</div>
                    <p className="text-sm text-slate-200 bg-[#121212]/80 p-3.5 rounded-xl border border-neutral-800/80 m-0">
                      {item.message}
                    </p>

                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        value={replyDrafts[item.id] ?? item.admin_reply ?? ''}
                        onChange={(e) => setReplyDrafts({ ...replyDrafts, [item.id]: e.target.value })}
                        placeholder="Write official atelier response..."
                        className="w-full rounded-xl bg-[#121212] border border-neutral-700/80 px-3.5 py-2 text-xs text-[#ededed] focus:border-emerald-500 focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => handleReply(item, 'REPLIED')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-[#ededed] font-medium text-xs cursor-pointer"
                        >
                          {savingId === item.id ? 'Saving...' : 'Send In-App Reply'}
                        </button>
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => handleReply(item, 'RESOLVED')}
                          className="px-4 py-2 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] text-slate-200 font-medium text-xs cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Design Lightbox Modal */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-xl w-full bg-[#181818] border border-neutral-700 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">{lightboxImg.title}</span>
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                className="px-2.5 py-1 rounded-lg bg-neutral-800 text-xs text-neutral-300 hover:text-white cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <img
              src={lightboxImg.src}
              alt={lightboxImg.title}
              className="w-full max-h-[75vh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
