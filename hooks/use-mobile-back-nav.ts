'use client';

import { useEffect, useRef } from 'react';

/**
 * Intercepts mobile Gesture Navigation (edge-swipe back) and 3-Button Navigation
 * (bottom Back button) while a modal, lightbox, or slide-over drawer is open.
 * Pressing/swiping Back closes the overlay instead of exiting the current page.
 */
export function useMobileBackOverlay(
  isOpen: boolean,
  onClose: () => void,
  overlayKey = 'overlay'
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pushedRef = useRef(false);
  const closedByPopRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !isOpen) return;

    closedByPopRef.current = false;
    const stateId = `mktf-overlay-${overlayKey}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

    window.history.pushState({ ...(window.history.state || {}), mktfOverlayId: stateId }, '');
    pushedRef.current = true;

    const handlePopState = () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;
      closedByPopRef.current = true;
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pushedRef.current && !closedByPopRef.current) {
        pushedRef.current = false;
        window.history.back();
      }
    };
  }, [isOpen, overlayKey]);
}

/**
 * Syncs a view state (such as active tab, filter pill, or selected record) with
 * browser history so mobile Back swipes/buttons unwind through previous views
 * before leaving the screen.
 */
export function useMobileBackState<T extends string | number | null>(
  value: T,
  onChange: (next: T) => void,
  rootValue: T,
  stateKey = 'view'
) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const isPoppingRef = useRef(false);
  const lastValueRef = useRef<T>(value);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastValueRef.current = value;

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (state && state.mktfStateKey === stateKey) {
        isPoppingRef.current = true;
        const target = state.mktfStateVal as T;
        lastValueRef.current = target;
        onChangeRef.current(target);
      } else if (lastValueRef.current !== rootValue) {
        isPoppingRef.current = true;
        lastValueRef.current = rootValue;
        onChangeRef.current(rootValue);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [rootValue, stateKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isPoppingRef.current) {
      isPoppingRef.current = false;
      return;
    }
    if (value === lastValueRef.current) return;
    lastValueRef.current = value;

    window.history.pushState(
      { ...(window.history.state || {}), mktfStateKey: stateKey, mktfStateVal: value },
      ''
    );
  }, [value, stateKey]);
}
