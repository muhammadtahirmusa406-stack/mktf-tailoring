'use client';

import { useEffect, useRef, useState } from 'react';
import { confirmFabricHandoverAction } from './actions';

type PendingHandoverOrder = {
  id: string;
  order_reference?: string | null;
  customer_name?: string | null;
  fabric_amount_ngn?: number | null;
  fabric_handover_status?: string | null;
};

export default function FabricHandoverPanel({
  pendingOrders,
}: {
  pendingOrders: PendingHandoverOrder[];
}) {
  const [orderId, setOrderId] = useState(pendingOrders[0]?.order_reference || pendingOrders[0]?.id || '');
  const [pinOrQr, setPinOrQr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [scanning, setScanning] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const submitHandover = async (targetOrderId: string, payload: string) => {
    setFeedback(null);
    if (!targetOrderId.trim() || !payload.trim()) {
      setFeedback({ type: 'err', text: 'Select or enter an Order ID and a 4-digit PIN (or scan QR).' });
      return;
    }

    setSubmitting(true);
    const res = await confirmFabricHandoverAction({
      orderId: targetOrderId.trim(),
      pinOrQrPayload: payload.trim(),
    });
    setSubmitting(false);

    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Could not confirm fabric handover.' });
      return;
    }

    setPinOrQr('');
    setFeedback({
      type: 'ok',
      text: res.message || 'Fabric handover confirmed! Order moved to CUTTING.',
    });
  };

  const handleStartCameraScan = async () => {
    setFeedback(null);
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setFeedback({
        type: 'err',
        text: 'Live camera QR scanning is not supported in this browser. Please enter the 4-digit PIN printed below the QR code.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const tick = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const raw = String(codes[0].rawValue);
            stopCamera();
            let detectedOrderId = orderId;
            if (raw.startsWith('{')) {
              try {
                const parsed = JSON.parse(raw);
                if (parsed.orderId) detectedOrderId = String(parsed.orderId);
              } catch {
                // Keep current orderId
              }
            }
            setOrderId(detectedOrderId);
            setPinOrQr(raw);
            await submitHandover(detectedOrderId, raw);
            return;
          }
        } catch {
          // Ignore single-frame detection errors
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err: any) {
      stopCamera();
      setFeedback({
        type: 'err',
        text: err?.message || 'Could not access camera. Use the 4-digit PIN instead.',
      });
    }
  };

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        padding: '18px',
        marginBottom: '20px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
            Confirm Fabric Handover (Scan QR / Enter PIN)
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Inspect the fabric first, then scan the dealer&apos;s QR tag or enter the 4-digit PIN to move the order to CUTTING and release dealer payout.
          </p>
        </div>

        <button
          type="button"
          onClick={scanning ? stopCamera : handleStartCameraScan}
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: scanning ? '1px solid #ef4444' : 'none',
            background: scanning ? '#fef2f2' : '#0f172a',
            color: scanning ? '#b91c1c' : '#ffffff',
            fontWeight: 800,
            fontSize: '0.82rem',
            cursor: 'pointer',
          }}
        >
          {scanning ? 'Stop Camera' : 'Scan QR Tag'}
        </button>
      </div>

      {scanning && (
        <div style={{ marginTop: '14px', borderRadius: '10px', overflow: 'hidden', background: '#0f172a', maxWidth: '360px' }}>
          <video ref={videoRef} playsInline muted style={{ width: '100%', display: 'block' }} />
          <div style={{ padding: '8px 12px', color: '#e2e8f0', fontSize: '0.78rem', textAlign: 'center' }}>
            Point camera at the MKTF Dispatch Tag QR code...
          </div>
        </div>
      )}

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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitHandover(orderId, pinOrQr);
        }}
        style={{
          marginTop: '14px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '12px',
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
            Order Reference / ID
          </label>
          {pendingOrders.length > 0 ? (
            <select
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            >
              {pendingOrders.map((ord) => {
                const ref = ord.order_reference || ord.id;
                return (
                  <option key={ord.id} value={ref}>
                    {ref} {ord.customer_name ? `— ${ord.customer_name}` : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <input
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="ORD-..."
              required
              style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            />
          )}
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
            4-Digit Handover PIN
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={pinOrQr}
            onChange={(e) => setPinOrQr(e.target.value)}
            placeholder="e.g. 4821"
            required
            style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontFamily: 'monospace', letterSpacing: '2px' }}
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: '10px 16px',
            borderRadius: '8px',
            border: 'none',
            background: '#059669',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          {submitting ? 'Confirming...' : 'Confirm Fabric Received'}
        </button>
      </form>
    </section>
  );
}