'use server';

import { createClient } from '@/lib/supabase/server';
import { requireVendor } from '@/lib/security/auth-guards';
import { validateImageUpload } from '@/lib/security/file-upload';
import { revalidatePath } from 'next/cache';
import { getAllAdminUserIds, sendBatchNotifications } from '@/lib/notifications/send-notification';
import { listNigerianBanks, resolveNigerianBankAccount, createTransferRecipient } from '@/lib/paystack';

export async function applyVendorPartnerAction(formData: FormData): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: 'Please sign in first to apply as a partner.' };
  }

  const business_name = (formData.get('business_name') as string)?.trim();
  const partner_type = (formData.get('partner_type') as string)?.trim();
  const phone = (formData.get('phone') as string)?.trim();
  const location = (formData.get('location') as string)?.trim();

  if (!business_name || !phone || !location || !['fabric_dealer', 'design_creator'].includes(partner_type)) {
    return { success: false, error: 'All fields are required.' };
  }

  const { error } = await supabase.from('vendor_partners').insert({
    owner_profile_id: user.id,
    business_name,
    partner_type,
    phone,
    location,
    status: 'pending',
  });

  if (error) {
    if (error.code === '23505') {
      return { success: false, error: 'You already have a partner application on file.' };
    }
    return { success: false, error: error.message };
  }

  revalidatePath('/vendor/apply');
  revalidatePath('/vendor/dashboard');
  const admins = await getAllAdminUserIds();
  await sendBatchNotifications(
    admins.map((uid) => ({
      userId: uid,
      eventType: 'system_alert',
      title: 'New Vendor Partner Application',
      body: `${business_name} (${partner_type.replace('_', ' ')}) applied for review.`,
      actionUrl: '/admin/vendors',
    }))
  );

  revalidatePath('/admin/vendors');
  return { success: true };
}

export async function uploadMarketplaceItemAction(
  formData: FormData
): Promise<{ success: boolean; uploadedCount?: number; itemCodes?: string[]; error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Not authenticated.' };

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select('id, partner_type, status')
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor || vendor.status !== 'active') {
    return { success: false, error: 'Your partner account must be approved by Master Admin before uploading.' };
  }

  const title = (formData.get('title') as string)?.trim();
  const category = (formData.get('category') as string)?.trim();
  const rawDescription = (formData.get('description') as string)?.trim() || '';
  const priceRaw = parseInt((formData.get('price_ngn') as string) || '0', 10);

  const compatibleGarments = (formData.get('compatible_garments') as string)?.trim() || '';
  const stitchStyle = (formData.get('stitch_style') as string)?.trim() || '';
  const turnaroundDays = (formData.get('turnaround_days') as string)?.trim() || '';

  const designSpecs: string[] = [];
  if (compatibleGarments) designSpecs.push(`Garments: ${compatibleGarments}`);
  if (stitchStyle) designSpecs.push(`Stitch: ${stitchStyle}`);
  if (turnaroundDays) designSpecs.push(`Turnaround: ${turnaroundDays} day${turnaroundDays === '1' ? '' : 's'}`);

  const description =
    vendor.partner_type === 'design_creator' && designSpecs.length > 0
      ? [designSpecs.join(' • '), rawDescription].filter(Boolean).join(' — ')
      : rawDescription;

  const rawFiles = formData.getAll('images') as File[];
  const files = rawFiles.filter((f) => f && typeof f === 'object' && f.size > 0);

  if (!title || !category || isNaN(priceRaw) || priceRaw < 500) {
    return { success: false, error: 'Enter a valid full name, category, and price (minimum ₦500).' };
  }
  if (files.length === 0) {
    return { success: false, error: 'Please select at least one product photo.' };
  }

  const item_type = vendor.partner_type === 'fabric_dealer' ? 'fabric' : 'design';
  const itemCodes: string[] = [];

  for (const file of files) {
    const imgCheck = validateImageUpload(file, { label: file.name || 'Product photo' });
    if (!imgCheck.ok) {
      return { success: false, error: imgCheck.error };
    }
    const filePath = `vendors/${vendor.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${imgCheck.ext}`;

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('catalog')
      .upload(filePath, file, { contentType: imgCheck.contentType, upsert: true });

    if (uploadError || !uploadData) {
      return {
        success: false,
        error: `Image upload failed on ${file.name}: ${uploadError?.message || 'Unknown error'}`,
      };
    }

    const { data: { publicUrl } } = supabase.storage.from('catalog').getPublicUrl(uploadData.path);

    const { data: inserted, error: insertError } = await supabase
      .from('marketplace_items')
      .insert({
        vendor_id: vendor.id,
        item_type,
        item_code: '',
        title,
        category,
        price_ngn: priceRaw,
        unit_label: item_type === 'fabric' ? 'per yard' : 'per design',
        image_url: publicUrl,
        description,
        is_available: true,
      })
      .select('item_code')
      .single();

    if (insertError) {
      return { success: false, error: insertError.message };
    }
    if (inserted?.item_code) {
      itemCodes.push(inserted.item_code);
    }
  }

  revalidatePath('/vendor/dashboard');
  revalidatePath('/catalogue');
  return { success: true, uploadedCount: itemCodes.length, itemCodes };
}

export async function toggleItemAvailabilityAction(itemId: string, nextState: boolean) {
  const auth = await requireVendor();
  if (!auth.ok) return { success: false, error: auth.error };

  const { error } = await auth.supabase
    .from('marketplace_items')
    .update({ is_available: nextState })
    .eq('id', itemId)
    .eq('vendor_id', auth.vendor.id);

  if (error) return { success: false, error: error.message };
  revalidatePath('/vendor/dashboard');
  revalidatePath('/catalogue');
  return { success: true };
}

export async function deleteMarketplaceItemAction(itemId: string) {
  const auth = await requireVendor();
  if (!auth.ok) return { success: false, error: auth.error };

  const { error } = await auth.supabase
    .from('marketplace_items')
    .delete()
    .eq('id', itemId)
    .eq('vendor_id', auth.vendor.id);

  if (error) return { success: false, error: error.message };
  revalidatePath('/vendor/dashboard');
  revalidatePath('/catalogue');
  return { success: true };
}

export async function uploadVendorLogoAction(
  formData: FormData
): Promise<{ success: boolean; logoUrl?: string; error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Not authenticated.' };

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select('id')
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor) return { success: false, error: 'Vendor profile not found.' };

  const file = formData.get('logo') as File | null;
  const imgCheck = validateImageUpload(file, { label: 'Logo image', maxBytes: 4 * 1024 * 1024 });
  if (!imgCheck.ok || !file) {
    return { success: false, error: imgCheck.ok ? 'Please select a logo image.' : imgCheck.error };
  }

  const filePath = `vendors/${vendor.id}/logo-${Date.now()}.${imgCheck.ext}`;

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from('catalog')
    .upload(filePath, file, { contentType: imgCheck.contentType, upsert: true });

  if (uploadError || !uploadData) {
    return { success: false, error: `Logo upload failed: ${uploadError?.message || 'Unknown error'}` };
  }

  const { data: { publicUrl } } = supabase.storage.from('catalog').getPublicUrl(uploadData.path);

  const { error: updateError } = await supabase
    .from('vendor_partners')
    .update({ logo_url: publicUrl })
    .eq('id', vendor.id);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  revalidatePath('/vendor/dashboard');
  revalidatePath('/catalogue');
  revalidatePath('/admin/shops');
  return { success: true, logoUrl: publicUrl };
}

export async function bulkUpdateMarketplaceItemsAction(
  itemIds: string[],
  isAvailable: boolean
): Promise<{ success: boolean; error?: string }> {
  if (!itemIds || itemIds.length === 0) return { success: false, error: 'No items selected.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Not authenticated.' };

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select('id')
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor) return { success: false, error: 'Vendor profile not found.' };

  const { error } = await supabase
    .from('marketplace_items')
    .update({ is_available: isAvailable })
    .eq('vendor_id', vendor.id)
    .in('id', itemIds);

  if (error) return { success: false, error: error.message };

  revalidatePath('/vendor/dashboard');
  revalidatePath('/catalogue');
  revalidatePath('/order/new');
  return { success: true };
}

export async function bulkDeleteMarketplaceItemsAction(
  itemIds: string[]
): Promise<{ success: boolean; error?: string }> {
  if (!itemIds || itemIds.length === 0) return { success: false, error: 'No items selected.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Not authenticated.' };

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select('id')
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor) return { success: false, error: 'Vendor profile not found.' };

  const { error } = await supabase
    .from('marketplace_items')
    .delete()
    .eq('vendor_id', vendor.id)
    .in('id', itemIds);

  if (error) return { success: false, error: error.message };

  revalidatePath('/vendor/dashboard');
  revalidatePath('/catalogue');
  revalidatePath('/order/new');
  return { success: true };
}

export async function getNigerianBanksAction(): Promise<{
  success: boolean;
  banks?: Array<{ name: string; code: string }>;
  error?: string;
}> {
  try {
    const banks = await listNigerianBanks();
    const activeBanks = banks
      .filter((b) => b.active)
      .map((b) => ({ name: b.name, code: b.code }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { success: true, banks: activeBanks };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to load Nigerian banks.' };
  }
}

export async function saveVendorBankAccountAction(params: {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  payoutMode?: 'instant' | 'daily_batch';
}): Promise<{
  success: boolean;
  accountName?: string;
  recipientCode?: string;
  error?: string;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: 'Please sign in first.' };
  }

  const accountNumber = params.accountNumber.replace(/\D/g, '');
  if (accountNumber.length !== 10) {
    return { success: false, error: 'Account number must be exactly 10 digits (NUBAN).' };
  }
  if (!params.bankCode || !params.bankName) {
    return { success: false, error: 'Please select your bank.' };
  }

  try {
    // 1. Verify account name with Paystack
    const resolved = await resolveNigerianBankAccount(accountNumber, params.bankCode);

    // 2. Register Paystack Transfer Recipient
    const recipient = await createTransferRecipient({
      name: resolved.account_name,
      accountNumber: resolved.account_number,
      bankCode: params.bankCode,
    });

    const safePayoutMode = params.payoutMode === 'daily_batch' ? 'daily_batch' : 'instant';

    // 3. Save to vendor_partners
    const { error } = await supabase
      .from('vendor_partners')
      .update({
        bank_name: params.bankName,
        bank_code: params.bankCode,
        account_number: resolved.account_number,
        account_name: resolved.account_name,
        paystack_recipient_code: recipient.recipient_code,
        payout_mode: safePayoutMode,
      })
      .eq('owner_profile_id', user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/vendor/dashboard');
    return {
      success: true,
      accountName: resolved.account_name,
      recipientCode: recipient.recipient_code,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Could not verify bank account with Paystack.' };
  }
}