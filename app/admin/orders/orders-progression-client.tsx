'use client';

import React, { useState } from 'react';
import { useMobileBackOverlay, useMobileBackState } from '@/hooks/use-mobile-back-nav';
import Link from 'next/link';
import { updateOrderStatusAction, confirmFinalPaymentAction, assignOrderToShopAction, bulkAdvanceOrdersAction , sendCustomQuoteAction } from './actions';
import { confirmFabricHandoverAction } from '@/app/shop/dashboard/actions';
import ImageLightboxModal from '@/components/ui/image-lightbox-modal';

const STAGES = ['CUTTING', 'EMBROIDERY', 'SEWING', 'READY FOR PICKUP', 'COMPLETED'];

export default function OrdersProgressionClient({
  initialOrders,
  availableShops = [],
}: {
  initialOrders: any[];
  availableShops?: any[];
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [activeFilter, setActiveFilter] = useState('ACTIVE');
  const [historySearch, setHistorySearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; title: string } | null>(null);
  useMobileBackOverlay(Boolean(lightboxImg), () => setLightboxImg(null), 'admin-orders-lightbox');
  useMobileBackState(activeFilter, setActiveFilter, 'ACTIVE', 'admin-orders-filter');
  const [expandedChatIds, setExpandedChatIds] = useState<Record<string, boolean>>({});
  const [handoverPinInputs, setHandoverPinInputs] = useState<Record<string, string>>({});
  const [handoverBusyId, setHandoverBusyId] = useState<string | null>(null);
  const [scanningOrderId, setScanningOrderId] = useState<string | null>(null);
  const qrVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const qrStreamRef = React.useRef<MediaStream | null>(null);
  const qrRafRef = React.useRef<number | null>(null);

  const stopHandoverScanner = () => {
    if (qrRafRef.current) cancelAnimationFrame(qrRafRef.current);
    qrRafRef.current = null;
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
    }
    setScanningOrderId(null);
  };

  React.useEffect(() => {
    return () => stopHandoverScanner();
  }, []);

  const handleConfirmFabricHandover = async (ord: any, rawPayload: string) => {
    const cleanPayload = (rawPayload || '').trim();
    if (!cleanPayload) {
      alert('Enter the 4-digit handover PIN or scan the vendor QR tag.');
      return;
    }
    setHandoverBusyId(ord.id);
    const res = await confirmFabricHandoverAction({
      orderId: ord.id,
      pinOrQrPayload: cleanPayload,
    });
    setHandoverBusyId(null);

    if (!res.success) {
      alert(res.error || 'Invalid PIN or QR tag.');
      return;
    }

    setHandoverPinInputs((prev) => ({ ...prev, [ord.id]: '' }));
    setOrders((prev) =>
      prev.map((item) =>
        item.id === ord.id
          ? {
              ...item,
              fabric_handover_status: 'confirmed',
              status: item.status === 'NEW' || item.status === 'QUOTE_ACCEPTED' ? 'CUTTING' : item.status,
              dealer_payout_status: res.payoutTriggered ? 'processing' : item.dealer_payout_status,
            }
          : item
      )
    );
    alert(res.message || 'Fabric handover confirmed!');
  };

  const handleStartOrderQrScan = async (ord: any) => {
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      alert('Live camera QR scanning is not supported in this browser. Enter the 4-digit PIN printed on the vendor dispatch tag.');
      return;
    }
    stopHandoverScanner();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      qrStreamRef.current = stream;
      setScanningOrderId(ord.id);

      requestAnimationFrame(() => {
        if (qrVideoRef.current) {
          qrVideoRef.current.srcObject = stream;
          qrVideoRef.current.play().catch(() => {});
        }
      });

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const tick = async () => {
        if (!qrVideoRef.current || !qrStreamRef.current) return;
        try {
          const codes = await detector.detect(qrVideoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const raw = String(codes[0].rawValue);
            stopHandoverScanner();
            await handleConfirmFabricHandover(ord, raw);
            return;
          }
        } catch {
          // Ignore single-frame read error
        }
        qrRafRef.current = requestAnimationFrame(tick);
      };
      qrRafRef.current = requestAnimationFrame(tick);
    } catch (err: any) {
      stopHandoverScanner();
      alert(err?.message || 'Could not access camera. Use the 4-digit PIN instead.');
    }
  };

  // Multi-selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  const toggleSelectOrder = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkAdvance = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Advance all ${selectedIds.length} selected orders to their next respective stages?`)) return;

    setIsBulkLoading(true);
    const res = await bulkAdvanceOrdersAction(selectedIds);
    setIsBulkLoading(false);

    if (res.success) {
      if (res.errors && res.errors.length > 0) {
        alert(`Advanced ${res.advancedCount} orders.\n\nExceptions:\n` + res.errors.join('\n'));
      }
      setOrders((prev) =>
        prev.map((ord) => {
          if (!selectedIds.includes(ord.id)) return ord;
          const idx = STAGES.indexOf(ord.status);
          const next = STAGES[idx + 1];
          if (!next) return ord;
          const balance = Number(ord.total_price || 0) - Number(ord.amount_paid || 0);
          const isFullyPaid =
            ord.payment_status === '100%_FULLY_PAID' ||
            ord.payment_status === 'paid' ||
            balance <= 0;
          if ((next === 'READY FOR PICKUP' || next === 'COMPLETED') && !isFullyPaid) {
            return ord;
          }
          return { ...ord, status: next };
        })
      );
      setSelectedIds([]);
    } else {
      alert('Bulk advance failed: ' + (res.errors?.join(', ') || 'Server error'));
    }
  };

    const handleConfirmPayment = async (orderId: string, totalPrice: number) => {
    if (!confirm('Confirm receipt of full payment balance for this order?')) return;
    setUpdatingId(orderId);
    try {
      const res = await confirmFinalPaymentAction(orderId, totalPrice);
      if (res.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? { ...o, amount_paid: totalPrice, payment_status: '100%_FULLY_PAID' }
              : o
          )
        );
      } else {
        alert(res.error || 'Failed to update payment status');
      }
    } catch (e: any) {
      alert(e.message || 'An error occurred while confirming payment');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusChange = async (orderId: string, nextStatus: string) => {
    setUpdatingId(orderId);
    const res = await updateOrderStatusAction(orderId, nextStatus);
    setUpdatingId(null);

    if (res.success) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
    } else {
      alert(res.error || 'Failed to update order status');
    }
  };

  const handleAssignShop = async (orderId: string, shopId: string) => {
    setUpdatingId(orderId);
    const res = await assignOrderToShopAction(orderId, shopId || null);
    setUpdatingId(null);

    if (res.success) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, child_shop_id: shopId || null } : o))
      );
    } else {
      alert(res.error || 'Failed to assign child shop');
    }
  };

  // Separation: Active Pipeline vs Completed History
  const activeOrders = orders.filter((o) => o.status !== 'COMPLETED');
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');

  // Filtered list for active cards
  const displayedActiveOrders =
    activeFilter === 'ACTIVE'
      ? activeOrders
      : activeOrders.filter((o) => o.status === activeFilter);

  // Search filtered list for completed history table
  const filteredCompletedOrders = completedOrders.filter((o) => {
    const q = historySearch.toLowerCase();
    return (
      (o.order_reference || '').toLowerCase().includes(q) ||
      (o.customer_name || '').toLowerCase().includes(q) ||
      (o.customer_phone || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-10">
      
      {/* 1. ACTIVE PIPELINE SECTION */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-neutral-800/80">
          <div>
            <h2 className="text-xl font-medium tracking-tight text-[#ededed] flex items-center gap-2">
              <span></span> Active Workshop Floor ({activeOrders.length})
            </h2>
            <p className="text-xs text-neutral-400">Garments currently in active production and dispatch stages.</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveFilter('ACTIVE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                activeFilter === 'ACTIVE' ? 'bg-amber-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
              }`}
            >
              All Active ({activeOrders.length})
            </button>
            {STAGES.filter((st) => st !== 'COMPLETED').map((st) => {
              const count = activeOrders.filter((o) => o.status === st).length;
              return (
                <button
                  key={st}
                  onClick={() => setActiveFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                    activeFilter === st ? 'bg-amber-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
                  }`}
                >
                  {st} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedActiveOrders.map((ord) => {
            const balance = Number(ord.total_price || 0) - Number(ord.amount_paid || 0);
            const isPaid = ord.payment_status === '100%_FULLY_PAID' || balance <= 0;
            const currentStageIdx = STAGES.indexOf(ord.status);
            const nextStage = STAGES[currentStageIdx + 1];

            return (
              <div
                key={ord.id}
                className="p-5 rounded-2xl bg-[#181818] border border-neutral-800/80 hover:border-neutral-700/80 transition flex flex-col justify-between shadow-lg space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(ord.id)}
                        onChange={() => toggleSelectOrder(ord.id)}
                        className="w-4 h-4 rounded border-neutral-700/80 bg-[#121212] text-amber-500 focus:ring-amber-400 cursor-pointer"
                      />
                      <div>
                        <span className="text-[10px] uppercase font-medium text-slate-500">ORDER ID</span>
                        <p className="text-sm font-medium tracking-tight text-neutral-400 font-mono">{ord.order_reference}</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-neutral-400 border border-amber-500/20">
                      {ord.status || 'NEW'}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-100">{ord.customer_name || 'Walk-in Client'}</p>
                      <p className="text-xs text-neutral-400 font-mono mt-0.5">{ord.customer_phone || 'N/A'}</p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {ord.sewing_style_image_url && (
                        <div
                          onClick={() => setLightboxImg({ src: ord.sewing_style_image_url, title: `${ord.customer_name} - Style` })}
                          className="cursor-pointer w-10 h-10 rounded-lg overflow-hidden border border-neutral-700/80 bg-[#121212]"
                        >
                          <img src={ord.sewing_style_image_url} alt="Style" className="w-full h-full object-cover" />
                        </div>
                      )}
                      {ord.design_image_url && (
                        <div
                          onClick={() => setLightboxImg({ src: ord.design_image_url, title: `${ord.customer_name} - Artwork` })}
                          className="cursor-pointer w-10 h-10 rounded-lg overflow-hidden border border-amber-500/40 bg-[#121212]"
                        >
                          <img src={ord.design_image_url} alt="Artwork" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>
                  </div>
                  {/* Custom Design Quote & In-App Negotiation Panel */}
                  {ord.is_custom_design && (ord.status === 'PENDING_QUOTE' || ord.status === 'QUOTE_SENT' || ord.status === 'COUNTER_OFFER' || ord.status === 'QUOTE_ACCEPTED') && (() => {
                    const isAccepted = ord.status === 'QUOTE_ACCEPTED' || ord.quote_status === 'ACCEPTED';
                    const isChatOpen = !isAccepted || Boolean(expandedChatIds[ord.id]);
                    const threadItems = Array.isArray(ord.negotiation_thread) ? ord.negotiation_thread : [];
                    const sewingBase = Number(ord.sewing_charge_at_order ?? ord.sewing_fee ?? 0);
                    const fabricBase = Number(ord.fabric_amount_ngn ?? 0);
                    const designCharge = Number(ord.design_price_at_order ?? ord.embroidery_fee ?? 0);

                    return (
                      <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-neutral-700 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium tracking-tight text-amber-300 uppercase tracking-wider text-[10px]">
                            Custom Quote ({ord.quote_status || ord.status})
                          </span>
                          <div className="flex items-center gap-2">
                            {isAccepted && threadItems.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedChatIds((prev) => ({ ...prev, [ord.id]: !prev[ord.id] }))}
                                className="px-2 py-0.5 rounded bg-[#121212] border border-neutral-700 text-[10px] font-bold text-amber-300 cursor-pointer"
                              >
                                {isChatOpen ? 'Hide Chat ▲' : `Show Chat (${threadItems.length}) ▼`}
                              </button>
                            )}
                            {ord.design_image_url && (
                              <button
                                type="button"
                                onClick={() => setLightboxImg({ src: ord.design_image_url, title: `${ord.customer_name} - Custom Design` })}
                                className="text-[10px] font-medium text-neutral-200 underline cursor-pointer"
                              >
                                Inspect Sample
                              </button>
                            )}
                          </div>
                        </div>

                        {(sewingBase > 0 || fabricBase > 0 || designCharge > 0) && (
                          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-neutral-300 bg-[#121212]/70 px-2 py-1.5 rounded-lg border border-neutral-800">
                            <span>Sewing: ₦{sewingBase.toLocaleString()}</span>
                            <span>• Fabric: ₦{fabricBase.toLocaleString()}</span>
                            {designCharge > 0 && <span className="text-emerald-300">• Design: ₦{designCharge.toLocaleString()}</span>}
                          </div>
                        )}

                        {isChatOpen && ord.custom_design_notes && (
                          <p className="text-[11px] text-neutral-300 italic">&ldquo;{ord.custom_design_notes}&rdquo;</p>
                        )}

                        {isChatOpen && threadItems.length > 0 && (
                          <div className="max-h-28 overflow-y-auto space-y-1.5 bg-[#121212]/70 p-2 rounded-lg border border-neutral-800/80">
                            {threadItems.map((msg: any, idx: number) => (
                              <div key={msg.id || idx} className="text-[10px] leading-snug">
                                <span className={`font-medium uppercase ${msg.sender === 'admin' ? 'text-emerald-400' : 'text-neutral-200'}`}>
                                  {msg.sender === 'admin' ? 'Atelier' : 'Client'}
                                </span>
                                {msg.amount ? <span className="font-mono font-medium text-[#ededed]"> (₦{Number(msg.amount).toLocaleString()})</span> : null}
                                {msg.message ? <span className="text-neutral-300">: {msg.message}</span> : null}
                              </div>
                            ))}
                          </div>
                        )}

                        {!isAccepted && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              const designPriceVal = Number(fd.get('quotedPrice'));
                              const noteVal = String(fd.get('quoteNote') || '');
                              if (!designPriceVal || designPriceVal <= 0) {
                                alert('Enter a valid custom design quote amount.');
                                return;
                              }
                              setUpdatingId(ord.id);
                              const res = await sendCustomQuoteAction(ord.id, designPriceVal, noteVal);
                              setUpdatingId(null);
                              if (!res.success) {
                                alert(res.error || 'Failed to send quote.');
                              } else {
                                const newTotal = res.combinedTotal ?? (sewingBase + fabricBase + designPriceVal);
                                setOrders((prev) =>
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
                              }
                            }}
                            className="space-y-1.5 pt-1"
                          >
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                name="quotedPrice"
                                min={0}
                                step={500}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                defaultValue={designCharge > 0 ? Math.round(designCharge) : ''}
                                onKeyDown={(e) => {
                                  if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                                }}
                                onInput={(e) => {
                                  const el = e.currentTarget;
                                  const digitsOnly = el.value.replace(/\D/g, '');
                                  if (el.value !== digitsOnly) el.value = digitsOnly;
                                }}
                                placeholder="Design Quote (₦)"
                                className="w-1/2 px-2.5 py-1.5 rounded-lg bg-[#121212] border border-neutral-700/80 text-xs text-[#ededed] font-mono"
                              />
                              <input
                                type="text"
                                name="quoteNote"
                                placeholder="Note to client..."
                                className="w-1/2 px-2.5 py-1.5 rounded-lg bg-[#121212] border border-neutral-700/80 text-xs text-[#ededed]"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={updatingId === ord.id}
                              className="w-full py-1.5 rounded-lg bg-[#ededed] hover:bg-white text-[#121212] font-medium tracking-tight text-[11px] uppercase tracking-wider transition cursor-pointer"
                            >
                              {updatingId === ord.id ? 'Sending Quote...' : 'Send Design Quote (+ Sewing & Fabric)'}
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })()}

                  {/* Vendor Fabric Handover (4-Digit PIN & Live QR Scanner) */}
                  {(ord.vendor_id || Number(ord.fabric_amount_ngn || 0) > 0 || ord.fabric_handover_pin) && (
                    <div className="mt-3 p-3 rounded-xl bg-[#121212] border border-neutral-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Vendor Fabric Handover
                        </span>
                        {ord.fabric_handover_status === 'confirmed' ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                            ✓ Received at Hub
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                            Awaiting Delivery
                          </span>
                        )}
                      </div>

                      {ord.fabric_handover_status === 'confirmed' ? (
                        <div className="text-[11px] text-neutral-400 flex items-center justify-between">
                          <span>Fabric verified in workshop.</span>
                          {ord.dealer_payout_status && (
                            <span className="font-mono text-[10px] uppercase text-emerald-400">
                              Payout: {ord.dealer_payout_status}
                            </span>
                          )}
                        </div>
                      ) : !['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(ord.payment_status || '') ? (
                        <p className="text-[11px] text-neutral-400">
                          PIN/QR handover unlocks once customer deposit is verified.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {scanningOrderId === ord.id && (
                            <div className="rounded-lg overflow-hidden border border-amber-500/40 bg-black">
                              <video ref={qrVideoRef} playsInline muted className="w-full h-36 object-cover" />
                              <div className="px-2 py-1 text-[10px] text-center text-amber-300 bg-neutral-950">
                                Point camera at vendor dispatch tag QR code...
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={handoverPinInputs[ord.id] || ''}
                              onChange={(e) =>
                                setHandoverPinInputs((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value.replace(/\D/g, ''),
                                }))
                              }
                              placeholder="4-Digit PIN"
                              className="w-28 px-2.5 py-1.5 rounded-lg bg-[#181818] border border-neutral-700 text-xs text-white font-mono tracking-widest focus:border-amber-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={handoverBusyId === ord.id}
                              onClick={() => handleConfirmFabricHandover(ord, handoverPinInputs[ord.id] || '')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-extrabold text-[11px] transition cursor-pointer disabled:opacity-50"
                            >
                              {handoverBusyId === ord.id ? '...' : 'Verify PIN'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                scanningOrderId === ord.id ? stopHandoverScanner() : handleStartOrderQrScan(ord)
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700 text-[11px] font-bold text-amber-300 transition cursor-pointer ml-auto"
                            >
                              {scanningOrderId === ord.id ? 'Stop Cam' : 'Scan QR'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Branch Assignment Selector */}
                  <div className="mt-3">
                    <label className="text-[10px] font-medium uppercase text-slate-500 block mb-1">
                      Assigned Workshop Branch
                    </label>
                    <select
                      value={ord.child_shop_id || ''}
                      disabled={updatingId === ord.id}
                      onChange={(e) => handleAssignShop(ord.id, e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#121212] border border-neutral-800/80 text-xs font-medium text-slate-200 focus:outline-none focus:border-neutral-500"
                    >
                      <option value="">-- Unassigned (Central Queue) --</option>
                      {availableShops.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.location || 'Branch'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Price, Balance & Delivery Request */}
                <div className="pt-2 border-t border-neutral-800/80 space-y-2 text-xs">
                  {(ord.yards ?? ord.customer_measurements?.yards_ordered) && (
                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                      <span className="text-[11px] font-medium text-amber-300">Fabric Cut Yardage</span>
                      <span className="text-[11px] font-bold text-amber-200 font-mono">
                        {ord.yards ?? ord.customer_measurements?.yards_ordered} yds
                        {(ord.recipient_category ?? ord.customer_measurements?.recipient_category)
                          ? ` (${String(ord.recipient_category ?? ord.customer_measurements?.recipient_category).toUpperCase()})`
                          : ''}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-medium text-slate-500 block">Total Price</span>
                      <span className="font-medium text-slate-200 font-mono">₦{Number(ord.total_price || 0).toLocaleString()}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-medium text-slate-500 block">Balance Due</span>
                      <span className={`font-medium ${isPaid ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isPaid ? '✓ 100% Settled' : `₦${balance.toLocaleString()} Due`}
                      </span>
                    </div>
                  </div>

                  {(ord.status === 'READY FOR PICKUP' || ord.status === 'COMPLETED') && (
                    ord.delivery_method === 'delivery' ? (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-neutral-700 text-amber-100 space-y-1">
                      <div className="font-medium tracking-tight text-neutral-400 text-[11px] uppercase tracking-wider">
                        Delivery Requested by Customer
                      </div>
                      {(ord.delivery_state || ord.delivery_lga) && (
                        <p className="text-[11px] font-medium text-amber-200">
                          {[ord.delivery_lga ? `${ord.delivery_lga} LGA` : null, ord.delivery_state ? `${ord.delivery_state} State` : null].filter(Boolean).join(', ')}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-200">{ord.delivery_address}</p>
                      {ord.delivery_phone && (
                        <p className="text-[11px] text-neutral-200 font-mono">
                          Primary Tel: <a href={`tel:${ord.delivery_phone}`} className="underline">{ord.delivery_phone}</a>
                        </p>
                      )}
                      {ord.delivery_alt_phone && (
                        <p className="text-[11px] text-emerald-300 font-mono">
                          In-Case Tel: <a href={`tel:${ord.delivery_alt_phone}`} className="underline">{ord.delivery_alt_phone}</a>
                        </p>
                      )}
                      {ord.delivery_notes && (
                        <p className="text-[10px] text-neutral-400">Note: {ord.delivery_notes}</p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span>Handover Mode:</span>
                      <span className="font-medium text-neutral-300">In-Shop Pickup</span>
                    </div>
                  )
                  )}
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center gap-2">
                      <Link
                    href={`/admin/orders/${ord.id}/print`}
                    target="_blank"
                    className="px-3 py-2 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] text-slate-200 text-xs font-medium text-center border border-neutral-700/80 transition"
                  >
                    Job Slip
                  </Link>

                    </div>

                  {nextStage ? (
                    <button
                      disabled={updatingId === ord.id}
                      onClick={() => handleStatusChange(ord.id, nextStage)}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-neutral-950 text-xs font-medium tracking-tight text-center transition"
                    >
                      {updatingId === ord.id ? 'Saving...' : `Advance → ${nextStage}`}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}

          {displayedActiveOrders.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-500 text-sm bg-[#181818]/40 rounded-2xl border border-neutral-800/80">
              No active orders currently pending on the workshop floor.
            </div>
          )}
        </div>
      </section>

      {/* 2. COMPLETED ORDERS HISTORY SECTION */}
      <section className="space-y-4 pt-6 border-t border-neutral-800/80">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-medium tracking-tight text-emerald-400 flex items-center gap-2">
              <span></span> Workshop Orders History ({completedOrders.length})
            </h2>
            <p className="text-xs text-neutral-400">Archived archive of garments finished, delivered, and finalized.</p>
          </div>

          <div className="w-full sm:w-72">
            <input
              type="text"
              placeholder="Search history by ref or client..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#181818] border border-neutral-800/80 text-xs text-[#ededed] placeholder-slate-500 focus:outline-none focus:border-neutral-500"
            />
          </div>
        </div>

        {/* History Table */}
        <div className="overflow-x-auto rounded-2xl border border-neutral-800/80 bg-[#181818]/60 shadow-lg">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-[#121212]/80 text-[10px] uppercase font-medium text-neutral-400 border-b border-neutral-800/80">
              <tr>
                <th className="p-4">Reference</th>
                <th className="p-4">Client Name</th>
                <th className="p-4">Workshop Branch</th>
                <th className="p-4">Total Amount</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Completed Date</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredCompletedOrders.map((ord) => {
                const assignedShop = availableShops.find((s) => s.id === ord.child_shop_id);
                const formattedDate = ord.created_at
                  ? new Date(ord.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                  : 'N/A';

                return (
                  <tr key={ord.id} className="hover:bg-[#222222]/40 transition">
                    <td className="p-4 font-mono font-medium text-neutral-400">
                      {ord.order_reference}
                    </td>
                    <td className="p-4 font-semibold text-[#ededed]">
                      {ord.customer_name || 'Walk-in Client'}
                      {ord.customer_phone && <span className="block text-[10px] text-slate-500 font-mono">{ord.customer_phone}</span>}
                    </td>
                    <td className="p-4 text-neutral-400">
                      {assignedShop ? assignedShop.name : 'Central Queue'}
                    </td>
                    <td className="p-4 font-mono font-medium text-slate-200">
                      ₦{Number(ord.total_price || 0).toLocaleString()}
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        ✓ Settled
                      </span>
                    </td>
                    <td className="p-4 text-neutral-400 text-[11px]">
                      {formattedDate}
                    </td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/admin/orders/${ord.id}/print`}
                        target="_blank"
                        className="px-2.5 py-1.5 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] text-slate-200 text-[10px] font-medium border border-neutral-700/80 transition"
                      >
                        Slip
                      </Link>
                    </td>
                  </tr>
                );
              })}

              {filteredCompletedOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    No completed order history records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Lightbox Modal */}
      {lightboxImg && (
        <ImageLightboxModal src={lightboxImg.src} alt={lightboxImg.title} onClose={() => setLightboxImg(null)} />
      )}

    </div>
  );
}
