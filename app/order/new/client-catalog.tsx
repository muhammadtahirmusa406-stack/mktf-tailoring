'use client';
import { getMinYards, getDesignStep, SizeType } from '@/constants/designMinYards';
import { verifyBankReceipt, VerificationResult } from '@/lib/verify-receipt';
import Image from 'next/image';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useMobileBackOverlay } from '@/hooks/use-mobile-back-nav';
import { getGridDensity } from '@/lib/ui/grid-density';
import { createNewOrderAction, checkReturningCustomerAction, getAtelierSettingsAction, submitOrderWithReceiptAction, submitCustomDesignQuoteAction, createPendingPaystackOrderAction } from './actions';

async function compressImageForUpload(file: File, maxDim = 1400, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 450 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          resolve(new File([blob], cleanName, { type: 'image/jpeg', lastModified: Date.now() }));
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

interface OrderCatalogClientProps {
  initialStyles?: any[] | null;
  initialDesigns?: any[] | null;
  initialStyleMeasurements?: any[] | null;
  initialFabrics?: any[] | null;
  preselectedFabricCode?: string | null;
  preselectedDesignCode?: string | null;
}
export default function OrderCatalogClient({
  initialStyles = [],
  initialDesigns = [],
  initialStyleMeasurements = [],
  initialFabrics = [],
  preselectedFabricCode = null,
  preselectedDesignCode = null,
}: OrderCatalogClientProps) {
  const router = useRouter();
  const styles = Array.isArray(initialStyles) ? initialStyles : [];
  const designs = Array.isArray(initialDesigns) ? initialDesigns : [];
  const allStyleMeasurements = Array.isArray(initialStyleMeasurements) ? initialStyleMeasurements : [];

  const vendorFabrics = Array.isArray(initialFabrics) ? initialFabrics : [];
  const matchedFabric = preselectedFabricCode
    ? vendorFabrics.find((f: any) => (f.item_code || '').toLowerCase() === preselectedFabricCode.toLowerCase()) || null
    : null;

  const [currentStep, setCurrentStep] = useState<0 | 1 | 2 | 3 | 4>(matchedFabric ? 1 : 0);
  const [selectedFabric, setSelectedFabric] = useState<any>(matchedFabric);
  const [fabricSearch, setFabricSearch] = useState('');
  const [fabricCategory, setFabricCategory] = useState<string>('All');
  const [bloomSeed, setBloomSeed] = useState<number>(0);

  // Sync wizard step & expanded fabric category with browser history so mobile
  // Gesture Navigation (edge-swipe back) and 3-Button Navigation (Back button)
  // step backward cleanly instead of leaving the page.
  const isPoppingHistoryRef = useRef(false);
  const lastPushedNavKeyRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initialKey = `${currentStep}:${fabricCategory}`;
    lastPushedNavKeyRef.current = initialKey;
    window.history.replaceState(
      { mktfOrderNav: true, step: currentStep, category: fabricCategory },
      ''
    );

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (state && state.mktfOrderNav) {
        isPoppingHistoryRef.current = true;
        const targetStep = (state.step ?? 0) as 0 | 1 | 2 | 3 | 4;
        const targetCategory = typeof state.category === 'string' ? state.category : 'All';
        lastPushedNavKeyRef.current = `${targetStep}:${targetCategory}`;
        setCurrentStep(targetStep);
        setFabricCategory(targetCategory);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
      return;
    }
    const navKey = `${currentStep}:${fabricCategory}`;
    if (navKey === lastPushedNavKeyRef.current) return;
    lastPushedNavKeyRef.current = navKey;
    window.history.pushState(
      { mktfOrderNav: true, step: currentStep, category: fabricCategory },
      ''
    );
  }, [currentStep, fabricCategory]);

  const matchedDesign = preselectedDesignCode
    ? designs.find((d: any) =>
        [d.code, d.design_code, d.item_code]
          .filter(Boolean)
          .some((c) => String(c).toLowerCase() === preselectedDesignCode.toLowerCase())
      ) || null
    : null;

  const [selectedStyle, setSelectedStyle] = useState<any>(null);
  const [yardsOrdered, setYardsOrdered] = useState<number>(6);
  const [yardsInputDraft, setYardsInputDraft] = useState<string>('6');
  const [yardageSizeType, setYardageSizeType] = useState<SizeType>('adult');
  const [selectedDesign, setSelectedDesign] = useState<any>(matchedDesign);
  const [isCustomDesign, setIsCustomDesign] = useState(false);
  const [customDesignFile, setCustomDesignFile] = useState<File | null>(null);
  const [customDesignPreview, setCustomDesignPreview] = useState<string | null>(null);
  const [customDesignNotes, setCustomDesignNotes] = useState('');
  const [paymentPlan, setPaymentPlan] = useState<'80_PERCENT' | '100_PERCENT'>('80_PERCENT');
  const [payingWithPaystack, setPayingWithPaystack] = useState(false);

  const handlePayOrderWithPaystack = async () => {
    setPayingWithPaystack(true);
    try {
      const pendingRes = await createPendingPaystackOrderAction({
        customerName,
        customerPhone,
        sewingStyleId: selectedStyle?.id,
        sewingStyleName: selectedStyle?.name,
        embroideryDesignId: selectedDesign?.id,
        designCode: selectedDesign?.code,
        designName: selectedDesign?.name,
        fabricId: selectedFabric?.id,
        fabricCode: selectedFabric?.item_code,
        fabricTitle: selectedFabric?.title,
        vendorId: selectedFabric?.vendor_id,
        recipientCategory,
        yardsOrdered,
        measurements: measurementValues,
        totalAmount: totalPrice,
        paymentPlan,
      });

      if (!pendingRes?.success || !pendingRes.orderId) {
        alert(pendingRes?.error || 'Could not prepare order for Paystack checkout.');
        return;
      }

      const initRes = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: pendingRes.orderId,
          orderReference: pendingRes.orderReference,
          paymentType: paymentPlan === '80_PERCENT' ? 'deposit_80' : 'full_100',
          email: `${String(customerPhone || 'guest').replace(/\D/g, '')}@mktftailoring.com`,
        }),
      });
      const initData = await initRes.json();
      if (!initRes.ok || !initData?.authorizationUrl) {
        alert(initData?.error || 'Could not start Paystack checkout.');
        return;
      }

      window.location.href = initData.authorizationUrl;
    } catch (err: any) {
      alert(err?.message || 'Network error starting Paystack checkout.');
    } finally {
      setPayingWithPaystack(false);
    }
  };

  // Measurements Map: { [measurement_definition_id]: integerString }
  const [measurements, setMeasurements] = useState<Record<string, string>>({});

  // Customer Contact (Step 3 - Optional)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [previewItem, setPreviewItem] = useState<{ url: string; title: string; price?: number } | null>(null);

  // 4. Custom Finishing Preferences (Optional)
  const [neckStyle, setNeckStyle] = useState("Tailor's Best Choice (Default)");
  const [pocketStyle, setPocketStyle] = useState("Tailor's Best Choice (Default)");
  const [sleevePreference, setSleevePreference] = useState<string>("Tailor's Best Choice / Zabin Tela");
  const [cuffStyle, setCuffStyle] = useState("Tailor's Best Choice (Default)");

  const [submitting, setSubmitting] = useState(false);
  const [checkingCustomer, setCheckingCustomer] = useState(false);

  React.useEffect(() => {
    async function loadSettings() {
      try {
        const res = await getAtelierSettingsAction();
        if (res) setBankDetails(res);
      } catch (e) {
        console.error('Failed to load atelier bank settings:', e);
      }
    }
    loadSettings();
  }, []);

  const [returningPromptOpen, setReturningPromptOpen] = useState(false);

  // Bank Transfer & Receipt Verification States
  const [bankModalOpen, setBankModalOpen] = useState(false);

  useMobileBackOverlay(Boolean(previewItem), () => setPreviewItem(null), 'order-preview-lightbox');
  useMobileBackOverlay(bankModalOpen, () => setBankModalOpen(false), 'order-bank-modal');
  useMobileBackOverlay(returningPromptOpen, () => setReturningPromptOpen(false), 'order-returning-prompt');
  const [bankDetails, setBankDetails] = useState({
    bankName: 'OPay',
    accountNumber: '8030635560',
    accountName: 'Abdulrahman Aliyu',
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [verifyingReceipt, setVerifyingReceipt] = useState(false);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [returningData, setReturningData] = useState<any>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [highlightContact, setHighlightContact] = useState(false);

  React.useEffect(() => {
    const onStepKeys = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' && currentStep === 1) {
        e.preventDefault();
        handleProceedToStep2();
      } else if (e.key === 'ArrowLeft' && currentStep > 1) {
        e.preventDefault();
        setCurrentStep((s) => (s === 4 ? 3 : s === 3 ? 2 : s === 2 ? 1 : 0));
      }
    };
    window.addEventListener('keydown', onStepKeys);
    return () => window.removeEventListener('keydown', onStepKeys);
  }, [currentStep]);
  const customerInfoRef = React.useRef<HTMLDivElement | null>(null);
  const nameInputRef = React.useRef<HTMLInputElement | null>(null);
  const phoneInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleProceedToStep2 = async () => {
    if (!customerName.trim() || !customerPhone.trim()) {
      const missingBoth = !customerName.trim() && !customerPhone.trim();
      const missingField = !customerName.trim() ? 'Full Name' : 'WhatsApp / Phone Number';
      setHighlightContact(true);
      setErrorMessage(
        missingBoth
          ? 'Hold on! Please enter your Full Name and WhatsApp / Phone Number first so we can link your design and generate your tracking code.'
          : `Almost there! Please enter your ${missingField} before continuing to measurements.`
      );
      if (customerInfoRef.current) {
        customerInfoRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => {
        if (!customerName.trim()) {
          nameInputRef.current?.focus();
        } else {
          phoneInputRef.current?.focus();
        }
      }, 320);
      return;
    }
    setHighlightContact(false);

    if (!selectedStyle) {
      setErrorMessage('Please choose a Tailoring Garment (cutting style) before continuing.');
      return;
    }
    if (!isYardageValid) {
      setErrorMessage(yardageError || `Minimum ${minRequiredYards} yards required for ${selectedStyle.name}.`);
      return;
    }
    if (!isCustomDesign && !selectedDesign) {
      setErrorMessage('Please select an Embroidery / Artwork design—or upload your own design photo—before continuing.');
      return;
    }
    if (isCustomDesign && !customDesignFile) {
      setErrorMessage('Please upload your custom design reference picture before continuing.');
      return;
    }
    setErrorMessage('');
    
    // Check if customer has prior history
    setCheckingCustomer(true);
    try {
      const res = await checkReturningCustomerAction(customerPhone);
      if (res && res.found && res.profile && res.profile.measurements) {
        setReturningData(res.profile);
        setReturningPromptOpen(true);
        setCheckingCustomer(false);
        return;
      }
    } catch (err) {
      console.error('Customer lookup error:', err);
    }
    setCheckingCustomer(false);
    setCurrentStep(2);
  };

  const handleApplySavedMeasurements = () => {
    if (returningData && returningData.measurements) {
      setMeasurements((prev) => ({
        ...prev,
        ...returningData.measurements,
      }));
    }
    setReturningPromptOpen(false);
    setCurrentStep(2);
  };

  
  const handleCopyAccount = () => {
    navigator.clipboard.writeText(bankDetails.accountNumber);
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2500);
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setReceiptFile(file);
    const objectUrl = URL.createObjectURL(file);
    setReceiptPreview(objectUrl);
    setVerificationResult(null);

    // Auto-verify with OCR
    setVerifyingReceipt(true);
    try {
      const amountDue = paymentPlan === '80_PERCENT' ? Math.round(totalPrice * 0.8) : totalPrice;
      const res = await verifyBankReceipt(
        file,
        bankDetails.accountNumber,
        bankDetails.accountName,
        amountDue
      );
      setVerificationResult(res);
    } catch (err) {
      console.error('Verification error:', err);
    } finally {
      setVerifyingReceipt(false);
    }
  };

  const handleCompleteOrderWithReceipt = async () => {
    if (!receiptFile) {
      alert('Please upload your transfer receipt to proceed.');
      return;
    }
    if (!verificationResult || !verificationResult.isValid) {
      const errorMsg = verificationResult?.errors?.length
        ? verificationResult.errors.map((e) => "- " + e).join("\n")
        : "Receipt verification failed. Please upload a clear official transfer receipt.";
      alert("Cannot proceed: The uploaded receipt failed verification.\n\nErrors:\n" + errorMsg);
      return;
    }
    setSubmitting(true);
    try {
      const amountDue = paymentPlan === '80_PERCENT' ? Math.round(totalPrice * 0.8) : totalPrice;
      const formData = new FormData();
      formData.append(
        'orderData',
        JSON.stringify({
          customerName,
          customerPhone,
          sewingStyleId: selectedStyle?.id,
          sewingStyleName: selectedStyle?.name || '',
          embroideryDesignId: selectedDesign?.id,
          designCode: selectedDesign?.code || selectedDesign?.design_code || '',
          designName: selectedDesign?.name || '',
          fabricId: selectedFabric?.id || null,
          fabricCode: selectedFabric?.item_code || null,
          fabricTitle: selectedFabric?.title || null,
          fabricPriceNgn: selectedFabric ? Number(selectedFabric.price_ngn || 0) : 0,
          vendorId: selectedFabric?.vendor_id || null,
          yardsOrdered: Number(yardsOrdered) || minRequiredYards,
          recipientCategory: yardageSizeType,
          measurements: {
            ...measurements,
            sleeve_preference: sleevePreference,
            neck_style: neckStyle,
            pocket_style: pocketStyle,
            cuff_style: cuffStyle,
            recipient_category: yardageSizeType,
            ...(selectedFabric ? { fabric_code: selectedFabric.item_code, fabric_title: selectedFabric.title } : {}),
            ...(yardsOrdered ? { yards_ordered: Number(yardsOrdered) } : {}),
          },
          paymentPlan,
          totalAmount: totalPrice,
          amountToPay: amountDue,
        })
      );
      const optimizedReceiptFile = await compressImageForUpload(receiptFile);
      formData.append('receiptFile', optimizedReceiptFile);
      if (verificationResult) {
        formData.append('verificationData', JSON.stringify(verificationResult.extractedData));
      }

      const res = await submitOrderWithReceiptAction(formData);
      if (res && res.success && res.orderReference) {
        setBankModalOpen(false);
        router.push(`/track?ref=${res.orderReference}`);
      } else {
        alert(res?.error || 'Failed to finalize order. Please try again.');
        setSubmitting(false);
      }
    } catch (err: any) {
      alert(err.message || 'Submission error');
      setSubmitting(false);
    }
  };

  const handleSkipSavedMeasurements = () => {
    setReturningPromptOpen(false);
    setCurrentStep(2);
  };


  // Active measurements for selected style in exact display_order
  // Categorized and ordered measurements with parent/sub hierarchy and optional flags
  const categorizedMeasurements = useMemo(() => {
    if (!selectedStyle) return [];

    const currentStyleItems = allStyleMeasurements
      .filter((sm: any) => sm.sewing_style_id === selectedStyle.id && sm.measurement_definitions)
      .map((sm: any) => ({
        id: sm.measurement_definitions.id,
        name: sm.measurement_definitions.name,
        hausaName: sm.measurement_definitions.hausa_name,
        label: `${sm.measurement_definitions.name} / ${sm.measurement_definitions.hausa_name}`,
        rawSm: sm,
      }));

    // Exact finder helpers matching your database strings
    const findItem = (pattern: RegExp) => {
      return currentStyleItems.find((it: any) => pattern.test(it.name) || pattern.test(it.hausaName) || pattern.test(it.label));
    };

        const shoulderItem = findItem(new RegExp('shoulder|kafada', 'i'));
    const sleeveItem = findItem(new RegExp('^sleeve|sleeve\\s*\\/|sleeve\\b', 'i')) || currentStyleItems.find((it: any) => /sleeve/i.test(it.name) && !/hand/i.test(it.name));
    const handOpeningItem = findItem(new RegExp('hand\\s*opening|fadin\\s*hannun', 'i'));
    const shirtLengthItem = findItem(new RegExp('shirt\\s*length|tsayin\\s*riga', 'i'));
    const shirtWidthItem = findItem(new RegExp('shirt\\s*width|fadin\\s*riga', 'i'));
    const neckItem = findItem(new RegExp('neck|wiya', 'i'));
    const trouserLengthItem = findItem(new RegExp('trouser\\s*length|tsayin\\s*wando', 'i'));
    const waistItem = findItem(new RegExp('waist|kwankwas', 'i'));
    const legOpeningItem = findItem(new RegExp('leg\\s*opening|fadin\\s*kafar', 'i'));

    const orderedList: any[] = [];
    const usedIds = new Set<string>();

    const pushItem = (item: any, isRequired: boolean, isSub: boolean, parentGroup: string) => {
      if (!item || usedIds.has(item.id)) return;
      usedIds.add(item.id);
      orderedList.push({
        ...item,
        isRequired,
        isSub,
        parentGroup,
      });
    };

    // 1. Shoulder / Kafada (Required)
    pushItem(shoulderItem, true, false, 'Shoulder');

    // 2. Sleeve / Hannu (Required) + Sub: Hand opening (Optional)
    pushItem(sleeveItem, true, false, 'Sleeve');
    pushItem(handOpeningItem, false, true, 'Sleeve');

    // 3. Shirt Length / Tsayin Riga (Required) + Sub: Shirt width (Optional)
    pushItem(shirtLengthItem, true, false, 'Shirt');
    pushItem(shirtWidthItem, false, true, 'Shirt');

    // 4. Neck / Wiya (Required)
    pushItem(neckItem, true, false, 'Neck');

    // 5. Trouser Length / Tsayin Wando (Required) + Sub: Waist (Optional) + Sub: Leg Opening (Optional)
    pushItem(trouserLengthItem, true, false, 'Trouser');
    pushItem(waistItem, false, true, 'Trouser');
    pushItem(legOpeningItem, false, true, 'Trouser');

    // Any remaining items fallback
    currentStyleItems.forEach((it: any) => {
      if (!usedIds.has(it.id)) {
        pushItem(it, it.rawSm ? it.rawSm.is_required : true, false, 'Other');
      }
    });

    // If style has no linked DB records, provide the 5 standard foundation cards + optional sub-dimensions
    if (orderedList.length === 0) {
      return [
        // 1. Shoulder
        { id: 'shoulder', name: 'Shoulder', hausaName: 'Kafada', label: 'Shoulder / Kafada', isRequired: true, isSub: false, parentGroup: 'Shoulder' },
        // 2. Sleeve + Optional Hand Opening
        { id: 'sleeve', name: 'Sleeve Length', hausaName: 'Hannu', label: 'Sleeve / Hannu', isRequired: true, isSub: false, parentGroup: 'Sleeve' },
        { id: 'hand_opening', name: 'Hand Opening', hausaName: 'Fadin Hannun', label: 'Hand Opening / Fadin Hannu', isRequired: false, isSub: true, parentGroup: 'Sleeve' },
        // 3. Shirt Length + Optional Shirt Width / Chest
        { id: 'shirt_length', name: 'Shirt Length', hausaName: 'Tsayin Riga', label: 'Shirt Length / Tsayin Riga', isRequired: true, isSub: false, parentGroup: 'Shirt' },
        { id: 'shirt_width', name: 'Shirt Width', hausaName: 'Fadin Riga', label: 'Shirt Width / Fadin Riga', isRequired: false, isSub: true, parentGroup: 'Shirt' },
        // 4. Neck
        { id: 'neck', name: 'Neck', hausaName: 'Wiya', label: 'Neck / Wiya', isRequired: true, isSub: false, parentGroup: 'Neck' },
        // 5. Trouser Length + Optional Waist & Leg Opening
        { id: 'trouser_length', name: 'Trouser Length', hausaName: 'Tsayin Wando', label: 'Trouser Length / Tsayin Wando', isRequired: true, isSub: false, parentGroup: 'Trouser' },
        { id: 'waist', name: 'Waist', hausaName: 'Kwankwaso', label: 'Waist / Kwankwaso', isRequired: false, isSub: true, parentGroup: 'Trouser' },
        { id: 'leg_opening', name: 'Leg Opening', hausaName: 'Fadin Kafar', label: 'Leg Opening / Fadin Kafar', isRequired: false, isSub: true, parentGroup: 'Trouser' }
      ];
    }

    return orderedList;
  }, [selectedStyle, allStyleMeasurements]);

  const activeMeasurements = categorizedMeasurements;

  // Validation: only isRequired fields block continuing; optional fields validated only if filled
  const isMeasurementsComplete = useMemo(() => {
    if (!categorizedMeasurements || categorizedMeasurements.length === 0) return true;
    
    // The 5 fundamental bespoke measurements required for Kaftan / Babban Riga
    const requiredItems = categorizedMeasurements.filter((m: any) => m.isRequired && m.parentGroup !== 'Other');
    
    
    const isBabbanRiga = selectedStyle?.name?.toLowerCase().includes('babban') || selectedStyle?.name?.toLowerCase().includes('baban');
    if (isBabbanRiga) {
      const babbanWidthId = '4e643bd4-85d3-475a-a0f7-28e9983a2b56';
      const babbanLengthId = 'ad35f082-95c9-47c2-ac86-37da805d4902';
      const wVal = Number(measurements[babbanWidthId]);
      const lVal = Number(measurements[babbanLengthId]);
      if (!wVal || wVal < 1 || !lVal || lVal < 1) return false;
    }

    return requiredItems.every((item: any) => {
      const val = measurements[item.id];
      if (val === undefined || val === null || val === '') return false;
      const num = Number(val);
      return !isNaN(num) && num >= 1 && num <= 120;
    });
  }, [categorizedMeasurements, measurements]);

  const minRequiredYards = selectedStyle ? getMinYards(selectedStyle.name || '', yardageSizeType) : 0;
  const yardageStep = selectedStyle ? getDesignStep(selectedStyle.name || '') : 0.5;
  const parsedYardsDraft = parseFloat(yardsInputDraft);
  const isYardageValid =
    !selectedStyle || (Number.isFinite(parsedYardsDraft) && parsedYardsDraft >= minRequiredYards);
  const yardageError =
    selectedStyle && !isYardageValid
      ? `Minimum ${minRequiredYards} yards required for ${selectedStyle.name} (${yardageSizeType === 'adult' ? 'Adult' : 'Child'}).`
      : null;

  const handleSelectStyle = (st: any) => {
    setSelectedStyle(st);
    const nextMin = getMinYards(st?.name || '', yardageSizeType);
    const currentVal = Number.isFinite(parsedYardsDraft) ? parsedYardsDraft : yardsOrdered;
    if (currentVal < nextMin) {
      setYardsOrdered(nextMin);
      setYardsInputDraft(String(nextMin));
    }
  };

  const handleSelectYardageSizeType = (nextSize: SizeType) => {
    setYardageSizeType(nextSize);
    if (!selectedStyle) return;
    const nextMin = getMinYards(selectedStyle.name || '', nextSize);
    const currentVal = Number.isFinite(parsedYardsDraft) ? parsedYardsDraft : yardsOrdered;
    if (currentVal < nextMin) {
      setYardsOrdered(nextMin);
      setYardsInputDraft(String(nextMin));
    }
  };

  const handleYardsInputChange = (raw: string) => {
    setYardsInputDraft(raw);
    const num = parseFloat(raw);
    if (Number.isFinite(num) && num >= minRequiredYards) {
      setYardsOrdered(Math.round(num * 100) / 100);
    }
  };

  const handleAdjustYards = (delta: number) => {
    const base = Number.isFinite(parsedYardsDraft) ? parsedYardsDraft : minRequiredYards;
    const next = Math.max(minRequiredYards, Math.round((base + delta) * 100) / 100);
    setYardsOrdered(next);
    setYardsInputDraft(String(next));
  };

  const stylePrice = Number(selectedStyle?.sewing_charge ?? selectedStyle?.base_price ?? 0);
  const designPrice = isCustomDesign ? 0 : Number(selectedDesign?.price ?? selectedDesign?.base_price ?? 0);
  const fabricPricePerYard = selectedFabric ? Number(selectedFabric.price_ngn || 0) : 0;
  const fabricCost = selectedFabric && isYardageValid ? Math.round(fabricPricePerYard * yardsOrdered) : 0;
  const totalPrice = isCustomDesign ? 0 : stylePrice + designPrice + fabricCost;
  const payableToday = isCustomDesign ? 0 : (paymentPlan === '80_PERCENT' ? Math.round(totalPrice * 0.8) : totalPrice);

  async function handleSubmitOrder() {
    if (!isYardageValid) {
      setErrorMessage(yardageError || 'Please enter a valid fabric yardage.');
      return;
    }
    if (!isMeasurementsComplete) {
      setErrorMessage('Please select a valid measurement value for every required field.');
      return;
    }
    setErrorMessage('');

    if (isCustomDesign) {
      if (!customDesignFile) {
        setErrorMessage('Please upload a photo or sketch of your custom design before submitting.');
        return;
      }
      setSubmitting(true);
      try {
        const fd = new FormData();
        fd.append(
          'orderData',
          JSON.stringify({
            customerName,
            customerPhone,
            sewingStyleId: selectedStyle?.id,
            sewingStyleName: selectedStyle?.name || '',
            customDesignNotes,
            paymentPlan,
            fabricId: selectedFabric?.id || null,
            fabricCode: selectedFabric?.item_code || null,
            fabricTitle: selectedFabric?.title || null,
            fabricPriceNgn: selectedFabric ? Number(selectedFabric.price_ngn || 0) : 0,
            vendorId: selectedFabric?.vendor_id || null,
            yardsOrdered: Number(yardsOrdered) || minRequiredYards,
            recipientCategory: yardageSizeType,
            measurements: {
              ...measurements,
              sleeve_preference: sleevePreference,
              neck_style: neckStyle,
              pocket_style: pocketStyle,
              cuff_style: cuffStyle,
              recipient_category: yardageSizeType,
              ...(selectedFabric ? { fabric_code: selectedFabric.item_code, fabric_title: selectedFabric.title } : {}),
              ...(yardsOrdered ? { yards_ordered: Number(yardsOrdered) } : {}),
            },
          })
        );
        const optimizedDesignFile = await compressImageForUpload(customDesignFile);
        fd.append('customDesignFile', optimizedDesignFile);
        const res = await submitCustomDesignQuoteAction(fd);
        if (res && res.success && res.orderReference) {
          router.push(`/track?ref=${res.orderReference}`);
        } else {
          setErrorMessage(res?.error || 'Could not submit custom design request.');
          setSubmitting(false);
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Submission error');
        setSubmitting(false);
      }
      return;
    }

    // Open in-app settlement modal for bank transfer & OCR receipt verification
    setBankModalOpen(true);
  }

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '24px 16px' }}>
      {/* Header & Steps Nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.08em', color: '#b45309', textTransform: 'uppercase' }}>
            Bespoke Intake • Step {currentStep} of 4
          </span>
          <h1 style={{ margin: '4px 0 0', fontSize: '1.6rem', fontWeight: 900, color: '#0f172a' }}>
            {currentStep === 0 && 'Choose Your Fabric'}
            {currentStep === 1 && 'Select Style & Artwork'}
            {currentStep === 2 && 'Your Measurements'}
            {currentStep === 3 && 'Finishing Preferences'}
            {currentStep === 4 && 'Review Your Order'}
          </h1>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {[1, 2, 3, 4].map((step) => (
            <div
              key={step}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '0.85rem',
                background: currentStep === step ? '#0f172a' : currentStep > step ? '#10b981' : '#e2e8f0',
                color: currentStep >= step ? '#ffffff' : '#64748b',
                transition: 'all 0.2s',
              }}
            >
              {currentStep > step ? '✓' : step}
            </div>
          ))}
        </div>
      </div>

      {/* ==================== STEP 0: CHOOSE VENDOR FABRIC ==================== */}
      {currentStep === 0 && (() => {
        const categoryCounts: Record<string, number> = {};
        vendorFabrics.forEach((f: any) => {
          const cat = (f.category || 'Other Fabric').trim();
          categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        });
        const fabricCategories = ['All', ...Object.keys(categoryCounts).sort((a, b) => a.localeCompare(b))];

        const filteredFabrics = vendorFabrics
          .filter((f: any) => {
            const cat = (f.category || 'Other Fabric').trim();
            const q = fabricSearch.trim().toLowerCase();
            if (!q && fabricCategory !== 'All' && cat !== fabricCategory) return false;
            if (!q) return true;
            return (
              (f.title || '').toLowerCase().includes(q) ||
              (f.item_code || '').toLowerCase().includes(q) ||
              cat.toLowerCase().includes(q) ||
              (f.vendor_partners?.business_name || '').toLowerCase().includes(q)
            );
          })
          .sort((a: any, b: any) => {
            const catCmp = (a.category || '').localeCompare(b.category || '');
            if (catCmp !== 0) return catCmp;
            return (a.item_code || '').localeCompare(b.item_code || '');
          });

        // Shared bounded auto-compact sizing (never shrinks below readable floor)
        const density = getGridDensity(filteredFabrics.length);
        const isDense = density.isDense;
        const gridMinWidth = density.minCardWidth;
        const imgHeight = density.imageHeight;
        const cardPadding = density.cardPadding;

        return (
          <section style={{ padding: '24px', border: '1px solid #e2e8f0', borderRadius: '16px', background: '#ffffff', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  STEP 1 OF 5 • MKTF FABRIC MARKETPLACE
                </span>
                <h2 style={{ margin: '4px 0 0', fontSize: '1.3rem', fontWeight: 900, color: '#0f172a' }}>
                  Select a Fabric from Our Verified Dealers
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                  Pick a material below to attach its unique code to your order, or continue if you are bringing your own fabric.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  value={fabricSearch}
                  onChange={(e) => setFabricSearch(e.target.value)}
                  placeholder="Search fabric, code (FAB-0001), or dealer..."
                  enterKeyHint="search"
                  suppressHydrationWarning
                  style={{ padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.86rem', minWidth: '240px' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFabric(null);
                    setCurrentStep(1);
                  }}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    border: '1px solid #0f172a',
                    background: '#0f172a',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  I&apos;ll Bring My Own Fabric →
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            {fabricCategories.length > 2 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9' }}>
                {fabricCategories.map((cat) => {
                  const active = fabricCategory === cat;
                  const count = cat === 'All' ? vendorFabrics.length : categoryCounts[cat] || 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFabricCategory(cat)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '9999px',
                        border: active ? '1px solid #0f172a' : '1px solid #cbd5e1',
                        background: active ? '#0f172a' : '#f8fafc',
                        color: active ? '#ffffff' : '#334155',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                      }}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {vendorFabrics.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', border: '1px dashed #cbd5e1', borderRadius: '12px', color: '#64748b' }}>
                <p style={{ margin: '0 0 14px', fontSize: '0.92rem' }}>No vendor fabrics are listed yet. You can proceed straight to selecting your sewing style and design.</p>
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  style={{ padding: '11px 22px', borderRadius: '10px', border: 'none', background: '#0f172a', color: '#ffffff', fontWeight: 800, cursor: 'pointer' }}
                >
                  Continue to Style &amp; Design →
                </button>
              </div>
            ) : filteredFabrics.length === 0 ? (
              <div style={{ padding: '28px 20px', textAlign: 'center', border: '1px dashed #cbd5e1', borderRadius: '12px', color: '#64748b', fontSize: '0.9rem' }}>
                No fabrics match your search or category filter.
              </div>
            ) : (
              (() => {
                const renderFabricCard = (fab: any) => {
                  const isPicked = selectedFabric?.id === fab.id;
                  return (
                    <div
                      key={fab.id}
                      style={{
                        border: isPicked ? '2px solid #0f172a' : '1px solid #e2e8f0',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        background: '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: isPicked ? '0 6px 16px rgba(15,23,42,0.14)' : '0 1px 4px rgba(0,0,0,0.03)',
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        title="Click for full screen view"
                        onClick={() =>
                          setPreviewItem({
                            url: fab.image_url,
                            title: `${fab.title} (${fab.item_code})`,
                            price: Number(fab.price_ngn || 0),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPreviewItem({
                              url: fab.image_url,
                              title: `${fab.title} (${fab.item_code})`,
                              price: Number(fab.price_ngn || 0),
                            });
                          }
                        }}
                        style={{ position: 'relative', height: imgHeight, background: '#0f172a', cursor: 'zoom-in' }}
                      >
                        <img src={fab.image_url} alt={fab.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <span style={{ position: 'absolute', top: '8px', left: '8px', padding: '3px 7px', borderRadius: '6px', background: 'rgba(15,23,42,0.9)', color: '#fcd34d', fontFamily: 'monospace', fontSize: isDense ? '0.68rem' : '0.74rem', fontWeight: 800 }}>
                          {fab.item_code}
                        </span>
                      </div>
                      <div style={{ padding: cardPadding, display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                        <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>{fab.category}</div>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: isDense ? '0.82rem' : '0.92rem', lineHeight: 1.25 }}>{fab.title}</div>
                        <div style={{ fontSize: isDense ? '0.86rem' : '0.96rem', fontWeight: 900, color: '#059669' }}>
                          ₦{Number(fab.price_ngn || 0).toLocaleString()}{' '}
                          <span style={{ fontSize: '0.7rem', fontWeight: 500, color: '#64748b' }}>/ {(fab.unit_label || 'yard').replace('per ', '')}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', color: '#475569', marginTop: '2px' }}>
                          {fab.vendor_partners?.logo_url && (
                            <img
                              src={fab.vendor_partners.logo_url}
                              alt={fab.vendor_partners.business_name}
                              style={{ width: '18px', height: '18px', borderRadius: '9999px', objectFit: 'cover', border: '1px solid #cbd5e1', flexShrink: 0 }}
                            />
                          )}
                          <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {fab.vendor_partners?.business_name || 'MKTF Partner'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFabric(fab);
                            setCustomDesignNotes((prev) =>
                              prev.includes(fab.item_code)
                                ? prev
                                : `Selected Fabric: ${fab.title} (${fab.item_code}) - ₦${Number(fab.price_ngn || 0).toLocaleString()}/yard${prev ? `\n${prev}` : ''}`
                            );
                            setCurrentStep(1);
                          }}
                          style={{
                            marginTop: 'auto',
                            padding: isDense ? '7px' : '9px',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#0f172a',
                            color: '#ffffff',
                            fontWeight: 800,
                            fontSize: isDense ? '0.74rem' : '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          Select &amp; Continue →
                        </button>
                      </div>
                    </div>
                  );
                };

                if (fabricCategory === 'All' && !fabricSearch.trim()) {
                  const pureCategories = fabricCategories.filter((c) => c !== 'All');
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
                      <style>{`
                        .mktf-swatch-stack:hover .mktf-stack-back-1 {
                          transform: rotate(-8deg) translate(-7px, -4px);
                        }
                        .mktf-swatch-stack:hover .mktf-stack-back-2 {
                          transform: rotate(8deg) translate(7px, -4px);
                        }
                        .mktf-swatch-stack:hover .mktf-stack-front {
                          transform: translateY(-4px) scale(1.02);
                        }
                      `}</style>
                      {pureCategories.map((cat) => {
                        const groupItems = filteredFabrics.filter(
                          (f: any) => (f.category || 'Other Fabric').trim() === cat
                        );
                        if (groupItems.length === 0) return null;

                        const hasMore = groupItems.length > 3;
                        const previewCards = groupItems.slice(0, 3);
                        const remainingItems = groupItems.slice(3);
                        const stackPreview = remainingItems.slice(0, 3);

                        return (
                          <section key={cat}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '12px',
                                paddingBottom: '8px',
                                borderBottom: '1px solid #e2e8f0',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                                  {cat}
                                </h3>
                                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>
                                  ({groupItems.length})
                                </span>
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: `repeat(auto-fill, minmax(${gridMinWidth}, 1fr))`,
                                gap: isDense ? '10px' : '14px',
                                alignItems: 'stretch',
                              }}
                            >
                              {previewCards.map((fab: any) => (
                                <div key={fab.id}>{renderFabricCard(fab)}</div>
                              ))}

                              {/* 4th Slot: Layered Swatch Deck Card next to the 3rd fabric */}
                              {hasMore && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBloomSeed((s) => s + 1);
                                    setFabricCategory(cat);
                                  }}
                                  className="mktf-swatch-stack"
                                  style={{
                                    position: 'relative',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '14px 12px',
                                    borderRadius: '14px',
                                    border: '1.5px dashed #cbd5e1',
                                    background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
                                    cursor: 'pointer',
                                    minHeight: '100%',
                                    textAlign: 'center',
                                    transition: 'border-color 200ms ease, box-shadow 200ms ease',
                                  }}
                                >
                                  {/* Fanned / Layered Photo Stack Preview */}
                                  <div
                                    style={{
                                      position: 'relative',
                                      width: '100%',
                                      height: isDense ? '125px' : '150px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      marginTop: '4px',
                                    }}
                                  >
                                    {stackPreview[2]?.image_url && (
                                      <img
                                        src={stackPreview[2].image_url}
                                        alt=""
                                        aria-hidden="true"
                                        className="mktf-stack-back-2"
                                        style={{
                                          position: 'absolute',
                                          width: '68%',
                                          height: '82%',
                                          objectFit: 'cover',
                                          borderRadius: '10px',
                                          border: '2px solid #ffffff',
                                          boxShadow: '0 4px 10px rgba(15,23,42,0.12)',
                                          transform: 'rotate(5deg) translate(8px, 2px)',
                                          transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                                          opacity: 0.85,
                                        }}
                                      />
                                    )}
                                    {stackPreview[1]?.image_url && (
                                      <img
                                        src={stackPreview[1].image_url}
                                        alt=""
                                        aria-hidden="true"
                                        className="mktf-stack-back-1"
                                        style={{
                                          position: 'absolute',
                                          width: '68%',
                                          height: '82%',
                                          objectFit: 'cover',
                                          borderRadius: '10px',
                                          border: '2px solid #ffffff',
                                          boxShadow: '0 4px 10px rgba(15,23,42,0.14)',
                                          transform: 'rotate(-5deg) translate(-8px, 2px)',
                                          transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                                          opacity: 0.92,
                                        }}
                                      />
                                    )}
                                    {stackPreview[0]?.image_url ? (
                                      <img
                                        src={stackPreview[0].image_url}
                                        alt={`More ${cat} fabrics`}
                                        className="mktf-stack-front"
                                        style={{
                                          position: 'relative',
                                          zIndex: 2,
                                          width: '72%',
                                          height: '86%',
                                          objectFit: 'cover',
                                          borderRadius: '11px',
                                          border: '2.5px solid #ffffff',
                                          boxShadow: '0 8px 18px rgba(15,23,42,0.18)',
                                          transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                                        }}
                                      />
                                    ) : null}

                                    {/* Stacked Gallery Icon + Counter Pill */}
                                    <span
                                      style={{
                                        position: 'absolute',
                                        bottom: '4px',
                                        zIndex: 3,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        padding: '4px 10px',
                                        borderRadius: '9999px',
                                        background: 'rgba(15, 23, 42, 0.92)',
                                        color: '#fcd34d',
                                        fontSize: '0.72rem',
                                        fontWeight: 800,
                                        boxShadow: '0 4px 12px rgba(15,23,42,0.25)',
                                      }}
                                    >
                                      <svg
                                        width="13"
                                        height="13"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      >
                                        <rect x="7" y="7" width="14" height="14" rx="2.5" />
                                        <path d="M3 15V5a2 2 0 0 1 2-2h10" />
                                      </svg>
                                      +{remainingItems.length} More
                                    </span>
                                  </div>

                                  <div style={{ marginTop: '10px', width: '100%' }}>
                                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a' }}>
                                      See All {groupItems.length}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', marginTop: '2px' }}>
                                      {cat} Swatches &rarr;
                                    </div>
                                  </div>
                                </button>
                              )}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  );
                }

                return (
                  <div
                    key={`${fabricCategory}-${bloomSeed}`}
                    style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
                  >
                    <style>{`
                      @keyframes mktfPetalUnfurlLeft {
                        0% {
                          opacity: 0;
                          transform: translateY(20px) scale(0.76) rotate(-4deg);
                        }
                        65% {
                          opacity: 1;
                          transform: translateY(-3px) scale(1.025) rotate(0.6deg);
                        }
                        100% {
                          opacity: 1;
                          transform: translateY(0) scale(1) rotate(0deg);
                        }
                      }
                      @keyframes mktfPetalUnfurlRight {
                        0% {
                          opacity: 0;
                          transform: translateY(20px) scale(0.76) rotate(4deg);
                        }
                        65% {
                          opacity: 1;
                          transform: translateY(-3px) scale(1.025) rotate(-0.6deg);
                        }
                        100% {
                          opacity: 1;
                          transform: translateY(0) scale(1) rotate(0deg);
                        }
                      }
                    `}</style>

                    {fabricCategory !== 'All' && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '10px',
                          paddingBottom: '10px',
                          borderBottom: '1px solid #e2e8f0',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                            {fabricCategory}
                          </h3>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>
                            ({filteredFabrics.length} fabrics)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFabricCategory('All')}
                          style={{
                            padding: '7px 15px',
                            borderRadius: '9999px',
                            border: '1px solid #cbd5e1',
                            background: '#0f172a',
                            color: '#ffffff',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            boxShadow: '0 2px 6px rgba(15,23,42,0.14)',
                          }}
                        >
                          &larr; Back to All Categories
                        </button>
                      </div>
                    )}

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(auto-fill, minmax(${gridMinWidth}, 1fr))`,
                        gap: isDense ? '10px' : '14px',
                      }}
                    >
                      {filteredFabrics.map((fab: any, idx: number) => {
                        const animName = idx % 2 === 0 ? 'mktfPetalUnfurlLeft' : 'mktfPetalUnfurlRight';
                        const delayMs = Math.min(idx * 55, 550);
                        return (
                          <div
                            key={fab.id}
                            style={{
                              transformOrigin: '50% 85%',
                              animation: `${animName} 520ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms both`,
                            }}
                          >
                            {renderFabricCard(fab)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            )}
          </section>
        );
      })()}
      {/* Selected Fabric Banner on Step 1+ */}
      {currentStep >= 1 && (
        <div style={{ marginBottom: '18px', padding: '12px 16px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {selectedFabric?.image_url && (
              <img src={selectedFabric.image_url} alt={selectedFabric.title} style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }} />
            )}
            <div style={{ fontSize: '0.86rem', color: '#0f172a' }}>
              {selectedFabric ? (
                <>
                  <strong>Selected Fabric:</strong> {selectedFabric.title}{' '}
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#b45309' }}>({selectedFabric.item_code})</span> • ₦{Number(selectedFabric.price_ngn || 0).toLocaleString()}/yard
                </>
              ) : (
                <span><strong>Fabric:</strong> Bringing My Own Fabric</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCurrentStep(0)}
            style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #f59e0b', background: '#ffffff', color: '#92400e', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
          >
            ← Change Fabric
          </button>
        </div>
      )}

      {/* ==================== STEP 1: CATALOG & STICKY SUMMARY ==================== */}
      {currentStep === 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '28px', alignItems: 'start' }}>
          {/* Main Selectors Column */}
          <div style={{ display: 'grid', gap: '32px' }}>
            
              {/* 1. High-Visibility Customer Identification Card */}
              <div
                ref={customerInfoRef}
                style={{
                  background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 55%, #f8fafc 100%)',
                  padding: '22px',
                  borderRadius: '16px',
                  border: highlightContact ? '2.5px solid #dc2626' : '2px solid #f59e0b',
                  boxShadow: highlightContact
                    ? '0 10px 28px rgba(220, 38, 38, 0.16)'
                    : '0 8px 24px rgba(245, 158, 11, 0.12)',
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#0f172a', color: '#fbbf24', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '0.85rem' }}>
                      1
                    </span>
                    <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                      Customer Information
                    </h2>
                  </div>

                  {customerName.trim() && customerPhone.trim() ? (
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#15803d', background: '#dcfce7', border: '1px solid #86efac', padding: '4px 10px', borderRadius: '9999px' }}>
                      ✓ Contact Details Ready
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', padding: '4px 10px', borderRadius: '9999px' }}>
                      ★ Required First Step
                    </span>
                  )}
                </div>

                <p style={{ margin: '0 0 14px', fontSize: '0.83rem', color: '#475569' }}>
                  Enter your name and active phone number so we can save your measurements and generate your order tracking receipt.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  <label style={{ display: 'grid', gap: '6px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a' }}>
                      Full Name <span style={{ color: '#dc2626' }}>*</span>
                    </span>
                    <input
                      ref={nameInputRef} enterKeyHint="next" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); phoneInputRef.current?.focus(); } }}
                      type="text"
                      placeholder="e.g. Sani Musa"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (errorMessage) setErrorMessage('');
                        if (highlightContact && e.target.value.trim() && customerPhone.trim()) setHighlightContact(false);
                      }}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: highlightContact && !customerName.trim() ? '2px solid #dc2626' : '1.5px solid #cbd5e1',
                        background: '#ffffff',
                        fontSize: '0.96rem',
                        fontWeight: 600,
                        color: '#0f172a',
                      }}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: '6px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a' }}>
                      WhatsApp / Phone Number <span style={{ color: '#dc2626' }}>*</span>
                    </span>
                    <input
                      ref={phoneInputRef} inputMode="tel" enterKeyHint="go" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleProceedToStep2(); } }}
                      type="tel"
                      placeholder="e.g. 08012345678"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        if (errorMessage) setErrorMessage('');
                        if (highlightContact && customerName.trim() && e.target.value.trim()) setHighlightContact(false);
                      }}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: highlightContact && !customerPhone.trim() ? '2px solid #dc2626' : '1.5px solid #cbd5e1',
                        background: '#ffffff',
                        fontSize: '0.96rem',
                        fontWeight: 600,
                        color: '#0f172a',
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* 1. Style Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
                  2. Select Tailoring Garment
                </h2>
                {selectedStyle && (
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#16a34a', background: '#dcfce7', padding: '3px 10px', borderRadius: '20px' }}>
                    ✓ {selectedStyle.name} Selected
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
                {styles.map((st: any) => {
                  const isSelected = selectedStyle?.id === st.id;
                  const price = Number(st.sewing_charge ?? st.base_price ?? 0);
                  return (
                    <div
                      key={st.id}
                      onClick={() => handleSelectStyle(st)}
                      style={{
                        border: isSelected ? '2.5px solid #0f172a' : '1px solid #e2e8f0',
                        borderRadius: '14px',
                        padding: '12px',
                        cursor: 'pointer',
                        background: isSelected ? '#f8fafc' : '#ffffff',
                        boxShadow: isSelected ? '0 6px 16px rgba(15,23,42,0.1)' : '0 1px 3px rgba(0,0,0,0.02)',
                        transition: 'all 0.15s ease-in-out',
                        position: 'relative',
                      }}
                    >
                      {st.image_url ? (
                        <div
                          style={{ position: 'relative', width: '100%', height: '170px', borderRadius: '10px', overflow: 'hidden', marginBottom: '10px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewItem({ url: st.image_url, title: st.name, price });
                          }}
                        >
                          <Image src={st.image_url} alt={st.name} fill style={{ objectFit: 'cover' }} />
                          <span style={{ position: 'absolute', bottom: '6px', right: '6px', background: 'rgba(15,23,42,0.75)', color: '#fff', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                            🔍 Zoom
                          </span>
                        </div>
                      ) : (
                        <div style={{ width: '100%', height: '170px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px', color: '#94a3b8', fontSize: '0.85rem' }}>
                          No Preview
                        </div>
                      )}
                      <h3 style={{ fontSize: '0.98rem', fontWeight: 800, margin: '2px 0', color: '#0f172a' }}>{st.name}</h3>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569', fontWeight: 700 }}>
                        ₦{price.toLocaleString()}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Dynamic Fabric Yardage Selection Card (Revealed immediately after selecting a sewing style) */}
              {selectedStyle && (
                <div
                  style={{
                    marginTop: '20px',
                    padding: '20px',
                    borderRadius: '16px',
                    border: yardageError ? '2px solid #dc2626' : '2px solid #0f172a',
                    background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
                    boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                    <div>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#b45309' }}>
                        Fabric Yardage Requirement
                      </span>
                      <h3 style={{ margin: '2px 0 0', fontSize: '1.05rem', fontWeight: 900, color: '#0f172a' }}>
                        How many yards for {selectedStyle.name}?
                      </h3>
                    </div>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a', background: '#fef3c7', border: '1px solid #fcd34d', padding: '4px 10px', borderRadius: '9999px' }}>
                      Min: {minRequiredYards} yards ({yardageSizeType === 'adult' ? 'Adult' : 'Child'})
                    </span>
                  </div>

                  {/* Adult / Child Recipient Toggle */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    {(['adult', 'child'] as SizeType[]).map((cat) => {
                      const active = yardageSizeType === cat;
                      const catMin = getMinYards(selectedStyle.name || '', cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleSelectYardageSizeType(cat)}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: active ? '2px solid #0f172a' : '1px solid #cbd5e1',
                            background: active ? '#0f172a' : '#ffffff',
                            color: active ? '#ffffff' : '#334155',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            textAlign: 'center',
                          }}
                        >
                          {cat === 'adult' ? 'Adult' : 'Child'} • Min {catMin} yd
                        </button>
                      );
                    })}
                  </div>

                  {/* Stepper +/- and Direct Yardage Input */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleAdjustYards(-yardageStep)}
                      disabled={isYardageValid && yardsOrdered <= minRequiredYards}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontWeight: 900,
                        fontSize: '0.95rem',
                        cursor: isYardageValid && yardsOrdered <= minRequiredYards ? 'not-allowed' : 'pointer',
                        opacity: isYardageValid && yardsOrdered <= minRequiredYards ? 0.5 : 1,
                      }}
                    >
                      −{yardageStep}
                    </button>

                    <div style={{ flex: 1, minWidth: '140px', position: 'relative' }}>
                      <input
                        type="number"
                        min={minRequiredYards}
                        step={yardageStep}
                        value={yardsInputDraft}
                        onChange={(e) => handleYardsInputChange(e.target.value)}
                        aria-label="Fabric yards"
                        style={{
                          width: '100%',
                          padding: '10px 56px 10px 14px',
                          borderRadius: '10px',
                          border: yardageError ? '2px solid #dc2626' : '1.5px solid #cbd5e1',
                          background: '#ffffff',
                          color: '#0f172a',
                          fontSize: '1rem',
                          fontWeight: 800,
                          textAlign: 'center',
                          boxSizing: 'border-box',
                        }}
                      />
                      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.8rem', fontWeight: 700, color: '#64748b', pointerEvents: 'none' }}>
                        yards
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAdjustYards(yardageStep)}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontWeight: 900,
                        fontSize: '0.95rem',
                        cursor: 'pointer',
                      }}
                    >
                      +{yardageStep}
                    </button>
                  </div>

                  {yardageError ? (
                    <p role="alert" style={{ margin: '10px 0 0', fontSize: '0.82rem', fontWeight: 700, color: '#dc2626' }}>
                      ⚠️ {yardageError}
                    </p>
                  ) : selectedFabric ? (
                    <p style={{ margin: '10px 0 0', fontSize: '0.82rem', fontWeight: 700, color: '#059669' }}>
                      Fabric Subtotal: {yardsOrdered} yards × ₦{fabricPricePerYard.toLocaleString()}/yd = ₦{fabricCost.toLocaleString()}
                    </p>
                  ) : (
                    <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Bringing your own fabric — please ensure at least <strong>{minRequiredYards} yards</strong> for {selectedStyle.name} ({yardageSizeType}).
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* 2. Embroidery / Artwork Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
                  3. Select Embroidery / Artwork
                </h2>
                {isCustomDesign ? (
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#b45309', background: '#fef3c7', padding: '3px 10px', borderRadius: '20px' }}>
                    ✨ Custom Design Quote Selected
                  </span>
                ) : selectedDesign ? (
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#16a34a', background: '#dcfce7', padding: '3px 10px', borderRadius: '20px' }}>
                    ✓ {selectedDesign.name || selectedDesign.code} Selected
                  </span>
                ) : null}
              </div>

              {/* Custom Design Option Banner (High-Visibility Bespoke Upload) */}
              <div
                onClick={() => {
                  setIsCustomDesign(true);
                  setSelectedDesign(null);
                }}
                style={{
                  border: isCustomDesign ? '3px solid #f59e0b' : '2px solid #f59e0b',
                  borderRadius: '16px',
                  padding: '20px',
                  marginBottom: '20px',
                  cursor: 'pointer',
                  background: isCustomDesign
                    ? 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)'
                    : 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                  boxShadow: isCustomDesign
                    ? '0 10px 25px rgba(245, 158, 11, 0.22)'
                    : '0 10px 24px rgba(15, 23, 42, 0.18)',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '230px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: '0.68rem',
                        fontWeight: 900,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: isCustomDesign ? '#92400e' : '#0f172a',
                        background: '#fbbf24',
                        padding: '3px 10px',
                        borderRadius: '9999px',
                        marginBottom: '8px',
                      }}
                    >
                      ✨ Bespoke Photo Upload • Custom Quote
                    </span>
                    <div style={{ fontSize: '1.08rem', fontWeight: 900, color: isCustomDesign ? '#0f172a' : '#ffffff' }}>
                      Have Your Own Design? Upload Photo for Custom Quote
                    </div>
                    <p style={{ margin: '5px 0 0', fontSize: '0.85rem', lineHeight: 1.5, color: isCustomDesign ? '#475569' : '#cbd5e1' }}>
                      Didn&apos;t see your preferred embroidery in our catalogue? Upload your own sample picture and negotiate the price directly in-app before paying any deposit.
                    </p>
                  </div>
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 900,
                      color: isCustomDesign ? '#ffffff' : '#0f172a',
                      background: isCustomDesign ? '#b45309' : '#f59e0b',
                      padding: '10px 18px',
                      borderRadius: '12px',
                      boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isCustomDesign ? '✓ Custom Design Active' : '📸 Upload Own Design →'}
                  </span>
                </div>

                {isCustomDesign && (
                  <div onClick={(e) => e.stopPropagation()} style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #fde68a', display: 'grid', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                        Upload Design Reference Picture / Sketch <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          setCustomDesignFile(f);
                          setCustomDesignPreview(f ? URL.createObjectURL(f) : null);
                        }}
                        style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #fcd34d', background: '#ffffff', fontSize: '0.85rem' }}
                      />
                      {customDesignPreview && (
                        <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <img src={customDesignPreview} alt="Custom design preview" style={{ width: '76px', height: '76px', objectFit: 'cover', borderRadius: '10px', border: '1px solid #cbd5e1' }} />
                          <span style={{ fontSize: '0.78rem', color: '#15803d', fontWeight: 700 }}>✓ Design image attached</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                        Design Description &amp; Thread Preferences
                      </label>
                      <textarea
                        rows={2}
                        value={customDesignNotes}
                        onChange={(e) => setCustomDesignNotes(e.target.value)}
                        placeholder="e.g. Heavy gold thread embroidery on chest, collar, and cuffs..."
                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '0.88rem' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
                {designs.map((ds: any) => {
                  const isSelected = !isCustomDesign && selectedDesign?.id === ds.id;
                  const price = Number(ds.price ?? ds.base_price ?? 0);
                  return (
                    <div
                      key={ds.id}
                      onClick={() => {
                        setIsCustomDesign(false);
                        setSelectedDesign(ds);
                      }}
                      style={{
                        border: isSelected ? '2.5px solid #0f172a' : '1px solid #e2e8f0',
                        borderRadius: '14px',
                        padding: '12px',
                        cursor: 'pointer',
                        background: isSelected ? '#f8fafc' : '#ffffff',
                        boxShadow: isSelected ? '0 6px 16px rgba(15,23,42,0.1)' : '0 1px 3px rgba(0,0,0,0.02)',
                        transition: 'all 0.15s ease-in-out',
                        position: 'relative',
                      }}
                    >
                      {ds.image_url ? (
                        <div
                          style={{ position: 'relative', width: '100%', height: '170px', borderRadius: '10px', overflow: 'hidden', marginBottom: '10px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewItem({ url: ds.image_url, title: ds.name || ds.code, price });
                          }}
                        >
                          <Image src={ds.image_url} alt={ds.name || 'Artwork'} fill style={{ objectFit: 'cover' }} />
                          <span style={{ position: 'absolute', bottom: '6px', right: '6px', background: 'rgba(15,23,42,0.75)', color: '#fff', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                            🔍 Zoom
                          </span>
                        </div>
                      ) : (
                        <div style={{ width: '100%', height: '170px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px', color: '#94a3b8', fontSize: '0.85rem' }}>
                          Standard Artwork
                        </div>
                      )}
                      <h3 style={{ fontSize: '0.98rem', fontWeight: 800, margin: '2px 0', color: '#0f172a' }}>{ds.name || ds.code}</h3>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569', fontWeight: 700 }}>
                        ₦{price.toLocaleString()}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Persistent Side Calculator / Order Breakdown Sidebar */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '24px',
              position: 'sticky',
              top: '24px',
              boxShadow: '0 8px 24px rgba(15,23,42,0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>Order Breakdown</h3>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', background: '#e0f2fe', padding: '2px 8px', borderRadius: '6px' }}>
                LIVE CALCULATOR
              </span>
            </div>

            <div style={{ display: 'grid', gap: '12px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Garment Cut:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedStyle?.name || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Sewing Cost:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>₦{stylePrice.toLocaleString()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Fabric Yardage:</span>
                <span style={{ fontWeight: 700, color: isYardageValid ? '#0f172a' : '#dc2626' }}>
                  {selectedStyle
                    ? `${isYardageValid ? yardsOrdered : yardsInputDraft || 0} yd (${yardageSizeType === 'adult' ? 'Adult' : 'Child'})`
                    : '—'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Fabric Cost:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>
                  {selectedFabric ? `₦${fabricCost.toLocaleString()}` : 'Own Fabric'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Embroidery Art:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>
                  {isCustomDesign ? '✨ Custom Upload' : (selectedDesign?.code || selectedDesign?.name || '—')}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Embroidery Cost:</span>
                <span style={{ fontWeight: 700, color: isCustomDesign ? '#b45309' : '#0f172a' }}>
                  {isCustomDesign ? 'To Be Quoted' : `₦${designPrice.toLocaleString()}`}
                </span>
              </div>
            </div>

            <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '16px', marginBottom: '20px' }}>
              {isCustomDesign ? (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '12px', fontSize: '0.82rem', color: '#92400e', lineHeight: 1.45 }}>
                  <strong>Custom Quote Flow:</strong> Submit your measurements &amp; design free now. You will receive our price quote in-app, negotiate if needed, and pay your 80% or 100% deposit once agreed.
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#334155' }}>Total Atelier Fee:</span>
                    <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#059669' }}>₦{totalPrice.toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Payable (100% / 80%):</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0284c7' }}>
                      ₦{payableToday.toLocaleString()}
                    </span>
                  </div>
                </>
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                style={{
                  background: '#fef2f2',
                  border: '1.5px solid #fca5a5',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                  color: '#991b1b',
                  fontSize: '0.83rem',
                  fontWeight: 700,
                  lineHeight: 1.45,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <span style={{ fontSize: '1rem', lineHeight: 1.2 }}>⚠️</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleProceedToStep2}
              disabled={(() => {
                const hasContact = Boolean(customerName.trim() && customerPhone.trim());
                const hasStyle = Boolean(selectedStyle);
                const hasArtwork = isCustomDesign ? Boolean(customDesignFile) : Boolean(selectedDesign);
                return checkingCustomer || !(hasContact && hasStyle && isYardageValid && hasArtwork);
              })()}
              style={(() => {
                const hasContact = Boolean(customerName.trim() && customerPhone.trim());
                const hasStyle = Boolean(selectedStyle);
                const hasArtwork = isCustomDesign ? Boolean(customDesignFile) : Boolean(selectedDesign);
                const isReady = hasContact && hasStyle && isYardageValid && hasArtwork;
                return {
                  width: '100%',
                  padding: '14px 20px',
                  borderRadius: '12px',
                  border: 'none',
                  background: isReady ? '#0f172a' : '#94a3b8',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '1rem',
                  cursor: checkingCustomer ? 'wait' : (isReady ? 'pointer' : 'not-allowed'),
                  opacity: isReady ? 1 : 0.75,
                  transition: 'all 0.2s',
                };
              })()}
            >
              {checkingCustomer ? 'Checking Profile...' : 'Continue to Measurements →'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== STEP 2: STRUCTURED HIERARCHICAL MEASUREMENTS ==================== */}
      {currentStep === 2 && (
        <section aria-labelledby="measurements-heading" style={{ padding: '28px', border: '1px solid #dfe7e2', borderRadius: '16px', background: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ marginBottom: '22px' }}>
            <h2 id="measurements-heading" style={{ margin: '4px 0 6px', fontSize: '1.4rem', fontWeight: 800 }}>
              Your Measurements ({selectedStyle?.name})
            </h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: '0.92rem' }}>
              Select whole-number values (1–120) for each tailoring dimension. Sub-measurements marked Optional are flexible.
            </p>
          </div>

          <div style={{ display: 'grid', gap: '20px', marginBottom: '28px' }}>
            {/* Group 1: Shoulder */}
            {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Shoulder').length > 0 && (
              <div style={{ padding: '16px 20px', background: '#fafbfa', border: '1px solid #e2e8f0', borderRadius: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.05em', color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '10px' }}>
                  1. Shoulder Dimension
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Shoulder').map((item: any) => (
                    <label key={item.id} style={{ display: 'grid', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>{item.label}</span>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>Required</span>
                      </div>
                      <select
                        value={measurements[item.id] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, [item.id]: e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">Select a value</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Group 2: Sleeve & Hand Opening */}
            {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Sleeve').length > 0 && (
              <div style={{ padding: '16px 20px', background: '#fafbfa', border: '1px solid #e2e8f0', borderRadius: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.05em', color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '10px' }}>
                  2. Sleeve & Arm Measurements
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Sleeve').map((item: any) => (
                    <label
                      key={item.id}
                      style={{
                        display: 'grid',
                        gap: '6px',
                        padding: item.isSub ? '12px 14px' : '0',
                        background: item.isSub ? '#f1f5f9' : 'transparent',
                        borderRadius: item.isSub ? '10px' : '0',
                        borderLeft: item.isSub ? '3px solid #64748b' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: item.isSub ? 700 : 800, fontSize: '0.88rem', color: '#0f172a' }}>
                          {item.isSub ? '↳ ' : ''}{item.label}
                        </span>
                        {item.isRequired ? (
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>Required</span>
                        ) : (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', background: '#e2e8f0', padding: '2px 7px', borderRadius: '4px' }}>Optional</span>
                        )}
                      </div>
                      <select
                        value={measurements[item.id] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, [item.id]: e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">{item.isRequired ? 'Select a value' : 'Select a value (Optional)'}</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Group 3: Shirt Length & Shirt Width */}
            {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Shirt').length > 0 && (
              <div style={{ padding: '16px 20px', background: '#fafbfa', border: '1px solid #e2e8f0', borderRadius: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.05em', color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '10px' }}>
                  3. Shirt Body (Riga)
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Shirt').map((item: any) => (
                    <label
                      key={item.id}
                      style={{
                        display: 'grid',
                        gap: '6px',
                        padding: item.isSub ? '12px 14px' : '0',
                        background: item.isSub ? '#f1f5f9' : 'transparent',
                        borderRadius: item.isSub ? '10px' : '0',
                        borderLeft: item.isSub ? '3px solid #64748b' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: item.isSub ? 700 : 800, fontSize: '0.88rem', color: '#0f172a' }}>
                          {item.isSub ? '↳ ' : ''}{item.label}
                        </span>
                        {item.isRequired ? (
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>Required</span>
                        ) : (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', background: '#e2e8f0', padding: '2px 7px', borderRadius: '4px' }}>Optional</span>
                        )}
                      </div>
                      <select
                        value={measurements[item.id] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, [item.id]: e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">{item.isRequired ? 'Select a value' : 'Select a value (Optional)'}</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Group 4: Neck / Wiya */}
            {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Neck').length > 0 && (
              <div style={{ padding: '16px 20px', background: '#fafbfa', border: '1px solid #e2e8f0', borderRadius: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.05em', color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '10px' }}>
                  4. Neck Dimension (Wiya)
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Neck').map((item: any) => (
                    <label key={item.id} style={{ display: 'grid', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>{item.label}</span>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>Required</span>
                      </div>
                      <select
                        value={measurements[item.id] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, [item.id]: e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">Select a value</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}

            
              {/* Group 4.5: Babban Riga Specific Dimensions (Conditional) */}
              {(selectedStyle?.name?.toLowerCase().includes('babban') || selectedStyle?.name?.toLowerCase().includes('baban')) && (
                <div style={{ padding: '16px 20px', background: '#f8fafc', border: '1.5px solid #0f172a', borderRadius: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.05em', color: '#0f172a', textTransform: 'uppercase' }}>
                      Babban Riga Dimensions
                    </span>
                    <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>
                      Required
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                    {/* Width of Babban riga / Fadin babban riga */}
                    <label style={{ display: 'grid', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>
                          Width of Babban riga / Fadin babban riga
                        </span>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>
                          Required
                        </span>
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#475569', fontStyle: 'italic', marginBottom: '2px' }}>
                        (from spine to sleeve.)
                      </span>
                      <select
                        value={measurements['4e643bd4-85d3-475a-a0f7-28e9983a2b56'] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, '4e643bd4-85d3-475a-a0f7-28e9983a2b56': e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">Select a value</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>

                    {/* Length of Babban riga / Tsayin Babban riga */}
                    <label style={{ display: 'grid', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>
                          Length of Babban riga / Tsayin Babban riga
                        </span>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>
                          Required
                        </span>
                      </div>
                      <div style={{ height: '18px' }} />
                      <select
                        value={measurements['ad35f082-95c9-47c2-ac86-37da805d4902'] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, 'ad35f082-95c9-47c2-ac86-37da805d4902': e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">Select a value</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* Group 5: Trouser Length, Waist, Leg Opening */}
            {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Trouser').length > 0 && (
              <div style={{ padding: '16px 20px', background: '#fafbfa', border: '1px solid #e2e8f0', borderRadius: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.05em', color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '10px' }}>
                  5. Trouser Dimensions (Wando)
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  {categorizedMeasurements.filter((m: any) => m.parentGroup === 'Trouser').map((item: any) => (
                    <label
                      key={item.id}
                      style={{
                        display: 'grid',
                        gap: '6px',
                        padding: item.isSub ? '12px 14px' : '0',
                        background: item.isSub ? '#f1f5f9' : 'transparent',
                        borderRadius: item.isSub ? '10px' : '0',
                        borderLeft: item.isSub ? '3px solid #64748b' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: item.isSub ? 700 : 800, fontSize: '0.88rem', color: '#0f172a' }}>
                          {item.isSub ? '↳ ' : ''}{item.label}
                        </span>
                        {item.isRequired ? (
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '4px' }}>Required</span>
                        ) : (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', background: '#e2e8f0', padding: '2px 7px', borderRadius: '4px' }}>Optional</span>
                        )}
                      </div>
                      <select
                        value={measurements[item.id] || ''}
                        onChange={(e) => setMeasurements({ ...measurements, [item.id]: e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', fontSize: '0.95rem', cursor: 'pointer' }}
                      >
                        <option value="">{item.isRequired ? 'Select a value' : 'Select a value (Optional)'}</option>
                        {Array.from({ length: 120 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              {!isMeasurementsComplete && (
                <span style={{ color: '#dc2626', fontSize: '0.85rem', fontWeight: 600 }}>
                  * Please select a value for every required measurement to continue.
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                style={{ padding: '12px 20px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}
              >
                Back to Catalog
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                disabled={!isMeasurementsComplete}
                style={{
                  padding: '12px 24px',
                  borderRadius: '8px',
                  border: 'none',
                  background: isMeasurementsComplete ? '#0f172a' : '#cbd5e1',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: isMeasurementsComplete ? 'pointer' : 'not-allowed',
                }}
              >
                Continue to Preferences →
              </button>
            </div>
          </div>
        </section>
      )}

      

      {/* ==================== STEP 3: FINISHING PREFERENCES ==================== */}
      {currentStep === 3 && (
        <section
          aria-labelledby="preferences-heading"
          style={{
            padding: '28px',
            border: '1px solid #dfe7e2',
            borderRadius: '16px',
            background: '#ffffff',
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ marginBottom: '24px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.05em', color: '#b45309', textTransform: 'uppercase' }}>
              Tailoring Finishing / Zabin Dinki
            </span>
            <h2 id="preferences-heading" style={{ margin: '4px 0 6px', fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
              Select Your Sleeve & Finishing Preference
            </h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: '0.92rem' }}>
              Choose your preferred sleeve style cut for this garment.
            </p>
          </div>

          {/* Options Grid */}
          <div style={{ display: 'grid', gap: '14px', marginBottom: '28px' }}>
            {[
              {
                id: 'zabin-tela',
                title: "1. Tailor's Best Choice / Zabin Tela",
                desc: 'Our master tailor determines the best matching finish based on your garment and measurements.',
              },
              {
                id: 'flat-hand',
                title: '2. Flat Hand Opening',
                desc: 'Clean, open sleeve finish without buttons or cuffs. Traditional and comfortable.',
              },
              {
                id: 'cuff-sleeve',
                title: '3. A Sleeve with a Cuff / Hannun Mai Ling',
                desc: 'Structured cuff finishing with cufflinks/button slot for a formal bespoke presentation.',
              },
            ].map((option) => {
              const isSelected = sleevePreference === option.title;
              return (
                <div
                  key={option.id}
                  onClick={() => setSleevePreference(option.title)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '14px',
                    padding: '18px 20px',
                    borderRadius: '12px',
                    border: isSelected ? '2px solid #0f172a' : '1px solid #e2e8f0',
                    background: isSelected ? '#f8fafc' : '#ffffff',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 4px 12px rgba(15,23,42,0.06)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <input
                    type="radio"
                    name="sleevePreference"
                    value={option.title}
                    checked={isSelected}
                    onChange={() => setSleevePreference(option.title)}
                    style={{ marginTop: '3px', cursor: 'pointer', width: '18px', height: '18px' }}
                  />
                  <div>
                    <h3 style={{ margin: '0 0 4px 0', fontSize: '1rem', fontWeight: 800, color: isSelected ? '#0f172a' : '#1e293b' }}>
                      {option.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                      {option.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Friendly Note Banner */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '16px 20px',
              borderRadius: '12px',
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              marginBottom: '28px',
            }}
          >
            <span style={{ fontSize: '1.4rem' }}>💬</span>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#166534', lineHeight: 1.5, fontWeight: 500 }}>
              <strong>Need a special customization?</strong> Add your notes with your order and message the Master Tailor directly inside your in-app tracking &amp; negotiation portal—no external apps required!
            </p>
          </div>

          {/* Navigation Buttons */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              style={{
                padding: '12px 20px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Back to Measurements
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(4)}
              style={{
                padding: '12px 24px',
                borderRadius: '8px',
                border: 'none',
                background: '#0f172a',
                color: '#ffffff',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Review Your Order →
            </button>
          </div>
        </section>
      )}

      {/* ==================== STEP 4: REVIEW ORDER ==================== */}
      {currentStep === 4 && (
        <section aria-labelledby="review-heading" style={{ padding: '28px', border: '1px solid #dfe7e2', borderRadius: '16px', background: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <h2 id="review-heading" style={{ margin: '0 0 20px', fontSize: '1.4rem', fontWeight: 800 }}>Review Your Bespoke Order</h2>

          <div style={{ display: 'grid', gap: '20px', marginBottom: '28px' }}>
            {/* Customer Inputs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px', background: '#f8fafc', padding: '18px', borderRadius: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>Customer Name</label>
                <input
                  type="text"
                  placeholder="e.g. Ibrahim Lawal"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>WhatsApp Phone Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 08031234567"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}
                />
              </div>
            </div>

            {/* Payment Options */}
            <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '12px' }}>
              <div style={{ marginBottom: '16px', padding: '12px 14px', background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Selected Sleeve Finish:</span>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{sleevePreference}</strong>
              </div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '10px' }}>Settlement Plan</label>
              <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem' }}>
                  <input
                    type="radio"
                    name="paymentPlan"
                    value="100_PERCENT"
                    checked={paymentPlan === '100_PERCENT'}
                    onChange={() => setPaymentPlan('100_PERCENT')}
                  />
                  100% Full Payment (₦{totalPrice.toLocaleString()})
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem' }}>
                  <input
                    type="radio"
                    name="paymentPlan"
                    value="50_PERCENT"
                    checked={paymentPlan === '80_PERCENT'}
                    onChange={() => setPaymentPlan('80_PERCENT')}
                  />
                  80% Initial Commitment Deposit (₦{Math.round(totalPrice * 0.8).toLocaleString()})
                </label>
              </div>
            </div>

            {/* Recorded Measurements Summary */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: 0, color: '#1e293b' }}>
                  Recorded Measurements
                </h3>
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  style={{ background: 'transparent', border: 'none', color: '#4f46e5', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  Edit Measurements
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', background: '#f8fafc', padding: '14px', borderRadius: '10px' }}>
                {categorizedMeasurements.map((m: any) => {
                  const val = measurements[m.id];
                  return (
                    <div key={m.id} style={{ fontSize: '0.82rem' }}>
                      <span style={{ color: '#64748b' }}>{m.label}:</span>{' '}
                      <strong style={{ color: val ? '#0f172a' : '#94a3b8' }}>
                        {val ? `${val}"` : '(Not set)'}
                      </strong>
                    </div>
                  );
                })}
              </div>

              {/* Dynamic Fabric Yardage Selection Card (Revealed immediately after selecting a sewing style) */}
              {selectedStyle && (
                <div
                  style={{
                    marginTop: '20px',
                    padding: '20px',
                    borderRadius: '16px',
                    border: yardageError ? '2px solid #dc2626' : '2px solid #0f172a',
                    background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
                    boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                    <div>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#b45309' }}>
                        Fabric Yardage Requirement
                      </span>
                      <h3 style={{ margin: '2px 0 0', fontSize: '1.05rem', fontWeight: 900, color: '#0f172a' }}>
                        How many yards for {selectedStyle.name}?
                      </h3>
                    </div>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a', background: '#fef3c7', border: '1px solid #fcd34d', padding: '4px 10px', borderRadius: '9999px' }}>
                      Min: {minRequiredYards} yards ({yardageSizeType === 'adult' ? 'Adult' : 'Child'})
                    </span>
                  </div>

                  {/* Adult / Child Recipient Toggle */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    {(['adult', 'child'] as SizeType[]).map((cat) => {
                      const active = yardageSizeType === cat;
                      const catMin = getMinYards(selectedStyle.name || '', cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleSelectYardageSizeType(cat)}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: active ? '2px solid #0f172a' : '1px solid #cbd5e1',
                            background: active ? '#0f172a' : '#ffffff',
                            color: active ? '#ffffff' : '#334155',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            textAlign: 'center',
                          }}
                        >
                          {cat === 'adult' ? 'Adult' : 'Child'} • Min {catMin} yd
                        </button>
                      );
                    })}
                  </div>

                  {/* Stepper +/- and Direct Yardage Input */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleAdjustYards(-yardageStep)}
                      disabled={isYardageValid && yardsOrdered <= minRequiredYards}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontWeight: 900,
                        fontSize: '0.95rem',
                        cursor: isYardageValid && yardsOrdered <= minRequiredYards ? 'not-allowed' : 'pointer',
                        opacity: isYardageValid && yardsOrdered <= minRequiredYards ? 0.5 : 1,
                      }}
                    >
                      −{yardageStep}
                    </button>

                    <div style={{ flex: 1, minWidth: '140px', position: 'relative' }}>
                      <input
                        type="number"
                        min={minRequiredYards}
                        step={yardageStep}
                        value={yardsInputDraft}
                        onChange={(e) => handleYardsInputChange(e.target.value)}
                        aria-label="Fabric yards"
                        style={{
                          width: '100%',
                          padding: '10px 56px 10px 14px',
                          borderRadius: '10px',
                          border: yardageError ? '2px solid #dc2626' : '1.5px solid #cbd5e1',
                          background: '#ffffff',
                          color: '#0f172a',
                          fontSize: '1rem',
                          fontWeight: 800,
                          textAlign: 'center',
                          boxSizing: 'border-box',
                        }}
                      />
                      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.8rem', fontWeight: 700, color: '#64748b', pointerEvents: 'none' }}>
                        yards
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAdjustYards(yardageStep)}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontWeight: 900,
                        fontSize: '0.95rem',
                        cursor: 'pointer',
                      }}
                    >
                      +{yardageStep}
                    </button>
                  </div>

                  {yardageError ? (
                    <p role="alert" style={{ margin: '10px 0 0', fontSize: '0.82rem', fontWeight: 700, color: '#dc2626' }}>
                      ⚠️ {yardageError}
                    </p>
                  ) : selectedFabric ? (
                    <p style={{ margin: '10px 0 0', fontSize: '0.82rem', fontWeight: 700, color: '#059669' }}>
                      Fabric Subtotal: {yardsOrdered} yards × ₦{fabricPricePerYard.toLocaleString()}/yd = ₦{fabricCost.toLocaleString()}
                    </p>
                  ) : (
                    <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Bringing your own fabric — please ensure at least <strong>{minRequiredYards} yards</strong> for {selectedStyle.name} ({yardageSizeType}).
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {errorMessage && (
            <p style={{ color: '#dc2626', fontSize: '0.88rem', fontWeight: 700, marginBottom: '16px' }}>
              {errorMessage}
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              style={{ padding: '12px 20px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              Back to Preferences
            </button>
            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={submitting || !isYardageValid}
              style={{
                background: submitting || !isYardageValid ? '#64748b' : isCustomDesign ? '#d97706' : '#16a34a',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.98rem',
                padding: '14px 28px',
                borderRadius: '10px',
                border: 'none',
                cursor: submitting ? 'wait' : !isYardageValid ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: isCustomDesign ? '0 4px 12px rgba(217, 119, 6, 0.25)' : '0 4px 12px rgba(22, 163, 74, 0.25)',
              }}
            >
              {submitting
                ? isCustomDesign
                  ? 'Submitting Design for Quote...'
                  : 'Preparing Settlement...'
                : isCustomDesign
                ? 'Submit Design for Price Quote →'
                : `💳 Book & Settle ₦${payableToday.toLocaleString()} →`}
            </button>
          </div>
        </section>
      )}

      {/* Fullscreen Preview Lightbox Modal */}
      {previewItem && (
        <div
          onClick={() => setPreviewItem(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(2, 6, 23, 0.88)',
            backdropFilter: 'blur(8px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '90vh',
              background: '#0f172a',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              border: '1px solid #334155',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #1e293b' }}>
              <div>
                <h3 style={{ color: '#fff', fontWeight: 800, fontSize: '1rem', margin: 0 }}>{previewItem.title}</h3>
                {previewItem.price !== undefined && (
                  <span style={{ color: '#38bdf8', fontSize: '0.85rem', fontWeight: 700 }}>₦{previewItem.price.toLocaleString()}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                style={{
                  background: '#1e293b',
                  color: '#94a3b8',
                  border: '1px solid #334155',
                  borderRadius: '10px',
                  padding: '6px 12px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ✕ Close
              </button>
            </div>
            <div style={{ padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <img
                src={previewItem.url}
                alt={previewItem.title}
                style={{
                  maxWidth: '82vw',
                  maxHeight: '72vh',
                  objectFit: 'contain',
                  borderRadius: '12px',
                }}
              />
            </div>
          </div>
        </div>
      )}
    
      {/* Returning Customer Confirmation Dialog */}
      {returningPromptOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}>
          <div style={{ background: '#ffffff', borderRadius: '16px', maxWidth: '480px', width: '100%', padding: '28px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'inline-flex', padding: '10px', background: '#dcfce7', borderRadius: '12px', color: '#16a34a', marginBottom: '16px' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', margin: '0 0 8px' }}>
              Welcome back, {returningData?.customerName || customerName}!
            </h3>
            <p style={{ color: '#475569', fontSize: '0.92rem', lineHeight: '1.5', margin: '0 0 20px' }}>
              We found measurements from your previous order (<strong>{returningData?.orderReference}</strong>). Would you like to automatically fill in your previous measurements?
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <button
                type="button"
                onClick={handleSkipSavedMeasurements}
                style={{ padding: '12px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }}
              >
                No, Enter Fresh
              </button>
              <button
                type="button"
                onClick={handleApplySavedMeasurements}
                style={{ padding: '12px', borderRadius: '10px', border: 'none', background: '#0f172a', color: '#ffffff', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }}
              >
                Yes, Auto-fill
              </button>
            </div>
          </div>
        </div>
      )}


      {/* IN-APP BANK TRANSFER & RECEIPT VERIFICATION MODAL */}
      {bankModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
          <div style={{ background: '#ffffff', borderRadius: '18px', maxWidth: '540px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '28px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Atelier Direct Settlement
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '4px 0 0' }}>
                  Bank Transfer & Verification
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBankModalOpen(false)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontWeight: 800 }}
              >
                ✕
              </button>
            </div>

            {/* Amount Banner */}
            <div style={{ background: '#0f172a', color: '#ffffff', padding: '18px 20px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block' }}>
                  {paymentPlan === '80_PERCENT' ? '80% Initial Deposit Due' : '100% Full Payment Due'}
                </span>
                <span style={{ fontSize: '1.6rem', fontWeight: 900, color: '#38bdf8' }}>
                  ₦{(paymentPlan === '80_PERCENT' ? Math.round(totalPrice * 0.8) : totalPrice).toLocaleString()}
                </span>
              </div>
              <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.15)', padding: '4px 10px', borderRadius: '20px', fontWeight: 600 }}>
                {selectedStyle?.name || 'Garment'}
              </span>
            </div>

            {/* Account Details Box */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Bank</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>{bankDetails.bankName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Account Name</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>{bankDetails.accountName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Account Number</span>
                  <span style={{ fontSize: '1.15rem', fontWeight: 900, letterSpacing: '0.05em', color: '#0f172a' }}>{bankDetails.accountNumber}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  style={{ background: copiedAccount ? '#16a34a' : '#0f172a', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  {copiedAccount ? 'Copied ✓' : 'Copy'}
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={payingWithPaystack}
              onClick={handlePayOrderWithPaystack}
              className="w-full py-3.5 px-4 mb-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg transition cursor-pointer disabled:opacity-60"
            >
              {payingWithPaystack
                ? 'Redirecting to Paystack...'
                : `Pay ₦${(paymentPlan === '80_PERCENT' ? Math.round(totalPrice * 0.8) : totalPrice).toLocaleString()} Securely with Paystack`}
            </button>
            {/* Upload Receipt Section */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
                Upload Transfer Receipt (Screenshot / Photo) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleReceiptChange}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1.5px dashed #cbd5e1', background: '#fafafa', cursor: 'pointer', fontSize: '0.85rem' }}
              />

              {/* OCR Scanning Progress */}
              {verifyingReceipt && (
                <div style={{ marginTop: '12px', padding: '12px', background: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.1rem' }}>⏳</span>
                  <span style={{ fontSize: '0.82rem', color: '#1e40af', fontWeight: 600 }}>
                    Scanning receipt & checking 6 audit rules (Status, Account, Name, Amount, Date, Reference)...
                  </span>
                </div>
              )}

              {/* Verification Feedback Result */}
              {verificationResult && (
                <div style={{ marginTop: '12px', padding: '14px', borderRadius: '10px', background: verificationResult.isValid ? '#f0fdf4' : '#fff1f2', border: `1.5px solid ${verificationResult.isValid ? '#86efac' : '#fecdd3'}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span style={{ fontSize: '1.1rem' }}>{verificationResult.isValid ? '✓' : '⚠️'}</span>
                    <strong style={{ fontSize: '0.88rem', color: verificationResult.isValid ? '#166534' : '#991b1b' }}>
                      {verificationResult.isValid ? 'Receipt Verified Successfully!' : 'Verification Flagged Items'}
                    </strong>
                  </div>

                  {verificationResult.isValid ? (
                    <div style={{ fontSize: '0.78rem', color: '#15803d', display: 'grid', gap: '4px' }}>
                      <div>• Status: <strong>{verificationResult.extractedData.statusText}</strong></div>
                      <div>• Account: <strong>{verificationResult.extractedData.foundAccount}</strong></div>
                      <div>• Amount: <strong>₦{verificationResult.extractedData.foundAmount?.toLocaleString()}</strong></div>
                      <div>• Reference: <strong>{verificationResult.extractedData.referenceId}</strong></div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: '#991b1b' }}>
                      <ul style={{ margin: 0, paddingLeft: '18px' }}>
                        {verificationResult.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                      <p style={{ marginTop: '6px', fontSize: '0.73rem', fontStyle: 'italic', color: '#7f1d1d' }}>
                        You may still proceed with submission for manual workshop verification.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
              <button
                type="button"
                disabled={submitting || !receiptFile}
                onClick={handleCompleteOrderWithReceipt}
                style={{
                  padding: '14px',
                  borderRadius: '10px',
                  border: 'none',
                  background: !receiptFile ? '#94a3b8' : '#0f172a',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  cursor: !receiptFile ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                {submitting ? 'Confirming Order & Tracking...' : 'Confirm Payment & Track Order →'}
              </button>
            </div>
          </div>
        </div>
      )}

</div>
  );
}

