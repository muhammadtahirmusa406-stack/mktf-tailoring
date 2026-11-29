import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import {
  approveShopApplicationAction,
  rejectShopApplicationAction,
  toggleShopStatusAction,
} from './actions';
import {
  approveVendorApplicationAction,
  declineVendorApplicationAction,
  toggleVendorPartnerStatusAction,
} from '../vendors/actions';

export default async function AdminShopsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const activeTab = resolvedParams?.tab === 'vendors' ? 'vendors' : 'shops';

  const supabase = await createClient();

  const [{ data: allShops = [] }, { data: allVendors = [] }] = await Promise.all([
    supabase
      .from('child_shops')
      .select(`
        id,
        name,
        phone,
        location,
        status,
        equipment_count,
        capacity_tier,
        agreed_to_terms,
        terms_agreed_at,
        owner_profile_id,
        created_at,
        profiles:owner_profile_id (
          id,
          full_name,
          email
        )
      `)
      .order('created_at', { ascending: false }),
    supabase
      .from('vendor_partners')
      .select('id, owner_profile_id, business_name, partner_type, phone, location, status, logo_url, created_at')
      .order('created_at', { ascending: false }),
  ]);

  // Lookup applicant names/emails for vendors safely via profiles
  const vendorOwnerIds = Array.from(
    new Set((allVendors || []).map((v: any) => v.owner_profile_id).filter(Boolean))
  );
  const vendorProfileMap = new Map<string, { full_name?: string; email?: string }>();
  if (vendorOwnerIds.length > 0) {
    const { data: vendorProfiles } = await supabase
      .from('profiles')
      .select('id, full_name, email')
      .in('id', vendorOwnerIds);
    (vendorProfiles || []).forEach((p: any) => {
      vendorProfileMap.set(p.id, { full_name: p.full_name, email: p.email });
    });
  }

  const pendingApplications = (allShops || []).filter((s: any) => s.status === 'pending');
  const activeAndInactiveShops = (allShops || []).filter((s: any) => s.status !== 'pending');

  const pendingVendors = (allVendors || []).filter((v: any) => v.status === 'pending');
  const reviewedVendors = (allVendors || []).filter((v: any) => v.status !== 'pending');

  const getCapacityBadge = (tier: string) => {
    switch ((tier || '').toLowerCase()) {
      case 'high':
        return { label: 'HIGH CAPACITY (15+/wk)', bg: '#dcfce7', text: '#14532d', border: '#86efac' };
      case 'medium':
        return { label: 'MEDIUM CAPACITY (6-14/wk)', bg: '#fef3c7', text: '#92400e', border: '#fde047' };
      case 'low':
      default:
        return { label: 'LOW CAPACITY (1-5/wk)', bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '40px 20px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: '1060px', margin: '0 auto' }}>
        {/* Navigation & Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
          <div>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              HQ ADMIN PANEL
            </span>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 800, margin: '4px 0', color: '#0f172a' }}>
              Partners, Branches & Vendor Applications
            </h1>
            <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
              Switch between Child Shops and Marketplace Vendors (Fabric Dealers & Design Creators) to approve applications and manage active partners.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <Link
              href="/partner/choose"
              target="_blank"
              style={{
                background: '#6366f1',
                color: '#fff',
                padding: '10px 18px',
                borderRadius: '8px',
                textDecoration: 'none',
                fontSize: '0.88rem',
                fontWeight: 700,
              }}
            >
              ↗ Public Partner Portal
            </Link>
            <Link
              href="/admin/orders"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#0f172a',
                padding: '10px 18px',
                borderRadius: '8px',
                textDecoration: 'none',
                fontSize: '0.88rem',
                fontWeight: 700,
              }}
            >
              ← Orders Queue
            </Link>
          </div>
        </div>

        {/* 2-in-1 Switcher Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '10px',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            padding: '8px',
            borderRadius: '12px',
            marginBottom: '28px',
            flexWrap: 'wrap',
          }}
        >
          <Link
            href="/admin/shops?tab=shops"
            style={{
              flex: 1,
              minWidth: '220px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 800,
              fontSize: '0.92rem',
              background: activeTab === 'shops' ? '#0f172a' : 'transparent',
              color: activeTab === 'shops' ? '#ffffff' : '#475569',
            }}
          >
            <span>🏢 Child Shops & Branches</span>
            <span
              style={{
                fontSize: '0.75rem',
                padding: '2px 8px',
                borderRadius: '9999px',
                background: pendingApplications.length > 0 ? '#f59e0b' : activeTab === 'shops' ? '#334155' : '#e2e8f0',
                color: pendingApplications.length > 0 ? '#0f172a' : activeTab === 'shops' ? '#ffffff' : '#475569',
              }}
            >
              {pendingApplications.length > 0 ? `${pendingApplications.length} Pending` : (allShops || []).length}
            </span>
          </Link>

          <Link
            href="/admin/shops?tab=vendors"
            style={{
              flex: 1,
              minWidth: '220px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 800,
              fontSize: '0.92rem',
              background: activeTab === 'vendors' ? '#0f172a' : 'transparent',
              color: activeTab === 'vendors' ? '#ffffff' : '#475569',
            }}
          >
            <span>🧵 Fabric Dealers & Design Creators</span>
            <span
              style={{
                fontSize: '0.75rem',
                padding: '2px 8px',
                borderRadius: '9999px',
                background: pendingVendors.length > 0 ? '#f59e0b' : activeTab === 'vendors' ? '#334155' : '#e2e8f0',
                color: pendingVendors.length > 0 ? '#0f172a' : activeTab === 'vendors' ? '#ffffff' : '#475569',
              }}
            >
              {pendingVendors.length > 0 ? `${pendingVendors.length} Pending` : (allVendors || []).length}
            </span>
          </Link>
        </div>

        {activeTab === 'shops' ? (
          <>
            {/* SECTION 1: Pending Child Shop Applications */}
            <div style={{ marginBottom: '40px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 16px', color: '#92400e', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>⏳</span> Incoming Branch Applications ({pendingApplications.length})
              </h2>

              {pendingApplications.length === 0 ? (
                <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', padding: '28px', borderRadius: '12px', textAlign: 'center', color: '#64748b', fontSize: '0.92rem' }}>
                  No pending branch workshop requests right now. Prospective tailors can apply at <strong>/partner/apply</strong>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {pendingApplications.map((app: any) => {
                    const owner = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles;
                    const cap = getCapacityBadge(app.capacity_tier);

                    return (
                      <div
                        key={app.id}
                        style={{
                          background: '#ffffff',
                          border: '2px solid #fde047',
                          borderRadius: '12px',
                          padding: '22px 24px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '14px',
                          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '1.2rem', color: '#0f172a' }}>{app.name}</strong>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: cap.bg,
                                color: cap.text,
                                border: `1px solid ${cap.border}`,
                              }}
                            >
                              ● {cap.label}
                            </span>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: '#f1f5f9',
                                color: '#334155',
                                border: '1px solid #cbd5e1',
                              }}
                            >
                              ⚙️ {app.equipment_count || 1} Machine(s)
                            </span>
                          </div>

                          <div style={{ fontSize: '0.9rem', color: '#475569', marginTop: '6px' }}>
                            📍 <strong>Location:</strong> {app.location} • 📞 <strong>Phone:</strong> {app.phone}
                          </div>

                          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>
                            Applicant: <strong>{owner?.full_name || 'Partner'}</strong> ({owner?.email})
                          </div>

                          <div style={{ fontSize: '0.78rem', color: '#16a34a', marginTop: '4px', fontWeight: 600 }}>
                            ✓ Accepted Quality & Deactivation Policy on {app.terms_agreed_at ? new Date(app.terms_agreed_at).toLocaleDateString() : 'Submission'}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '10px' }}>
                          <form action={approveShopApplicationAction}>
                            <input type="hidden" name="shopId" value={app.id} />
                            <input type="hidden" name="ownerProfileId" value={app.owner_profile_id} />
                            <button
                              type="submit"
                              style={{
                                background: '#16a34a',
                                color: '#ffffff',
                                border: 'none',
                                padding: '10px 18px',
                                borderRadius: '8px',
                                fontWeight: 700,
                                fontSize: '0.88rem',
                                cursor: 'pointer',
                                boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
                              }}
                            >
                              ✓ Approve & Authorize
                            </button>
                          </form>

                          <form action={rejectShopApplicationAction}>
                            <input type="hidden" name="shopId" value={app.id} />
                            <button
                              type="submit"
                              style={{
                                background: '#ffffff',
                                color: '#dc2626',
                                border: '1px solid #fca5a5',
                                padding: '10px 16px',
                                borderRadius: '8px',
                                fontWeight: 700,
                                fontSize: '0.88rem',
                                cursor: 'pointer',
                              }}
                            >
                              ✕ Decline
                            </button>
                          </form>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SECTION 2: Authorized Branch Network */}
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 16px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🏢</span> Authorized Branch Network ({activeAndInactiveShops.length})
              </h2>

              {activeAndInactiveShops.length === 0 ? (
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '36px', textAlign: 'center', color: '#64748b' }}>
                  No approved workshops yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {activeAndInactiveShops.map((s: any) => {
                    const owner = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
                    const isActive = s.status === 'active';
                    const cap = getCapacityBadge(s.capacity_tier);

                    return (
                      <div
                        key={s.id}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '20px 24px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '14px',
                          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.02)',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '1.15rem', color: '#0f172a' }}>{s.name}</strong>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: cap.bg,
                                color: cap.text,
                                border: `1px solid ${cap.border}`,
                              }}
                            >
                              ● {cap.label}
                            </span>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: '#f1f5f9',
                                color: '#334155',
                                border: '1px solid #cbd5e1',
                              }}
                            >
                              ⚙️ {s.equipment_count || 1} Machine(s)
                            </span>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 10px',
                                borderRadius: '9999px',
                                background: isActive ? '#dcfce7' : '#fee2e2',
                                color: isActive ? '#14532d' : '#7f1d1d',
                                border: `1px solid ${isActive ? '#86efac' : '#fca5a5'}`,
                                letterSpacing: '0.04em',
                              }}
                            >
                              ● {s.status.toUpperCase()}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.9rem', color: '#475569', marginTop: '6px' }}>
                            📍 {s.location || 'No location set'} • 📞 {s.phone || 'No phone'}
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                            Master Tailor: <strong>{owner?.full_name || 'N/A'}</strong> ({owner?.email})
                          </div>
                        </div>

                        <form action={toggleShopStatusAction}>
                          <input type="hidden" name="shopId" value={s.id} />
                          <input type="hidden" name="currentStatus" value={s.status} />
                          <button
                            type="submit"
                            style={{
                              background: isActive ? '#ffffff' : '#16a34a',
                              color: isActive ? '#dc2626' : '#ffffff',
                              border: isActive ? '1px solid #fca5a5' : 'none',
                              padding: '8px 16px',
                              borderRadius: '8px',
                              fontSize: '0.85rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {isActive ? 'Deactivate Branch' : 'Reactivate Branch'}
                          </button>
                        </form>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* SECTION 1: Pending Fabric Dealer & Design Creator Applications */}
            <div style={{ marginBottom: '40px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 16px', color: '#92400e', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>⏳</span> Incoming Vendor Applications ({pendingVendors.length})
              </h2>

              {pendingVendors.length === 0 ? (
                <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', padding: '28px', borderRadius: '12px', textAlign: 'center', color: '#64748b', fontSize: '0.92rem' }}>
                  No pending Fabric Dealer or Design Creator applications right now. Partners can apply at <strong>/vendor/apply</strong>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {pendingVendors.map((v: any) => {
                    const owner = vendorProfileMap.get(v.owner_profile_id);
                    const isFabric = v.partner_type === 'fabric_dealer';

                    return (
                      <div
                        key={v.id}
                        style={{
                          background: '#ffffff',
                          border: '2px solid #fde047',
                          borderRadius: '12px',
                          padding: '22px 24px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '14px',
                          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            {v.logo_url && <img src={v.logo_url} alt={v.business_name} style={{ width: '36px', height: '36px', borderRadius: '10px', objectFit: 'cover', border: '1px solid #cbd5e1' }} />}<strong style={{ fontSize: '1.2rem', color: '#0f172a' }}>{v.business_name}</strong>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: isFabric ? '#ede9fe' : '#e0f2fe',
                                color: isFabric ? '#5b21b6' : '#0369a1',
                                border: `1px solid ${isFabric ? '#c4b5fd' : '#7dd3fc'}`,
                              }}
                            >
                              {isFabric ? '🧵 FABRIC DEALER (FAB-XXXX)' : '🎨 DESIGN CREATOR (DSN-XXXX)'}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.9rem', color: '#475569', marginTop: '6px' }}>
                            📍 <strong>Location:</strong> {v.location} • 📞 <strong>Phone:</strong> {v.phone}
                          </div>

                          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>
                            Applicant: <strong>{owner?.full_name || 'Marketplace Partner'}</strong>
                            {owner?.email ? ` (${owner.email})` : ''} • Applied {new Date(v.created_at).toLocaleDateString()}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '10px' }}>
                          <form action={approveVendorApplicationAction}>
                            <input type="hidden" name="vendorId" value={v.id} />
                            <button
                              type="submit"
                              style={{
                                background: '#16a34a',
                                color: '#ffffff',
                                border: 'none',
                                padding: '10px 18px',
                                borderRadius: '8px',
                                fontWeight: 700,
                                fontSize: '0.88rem',
                                cursor: 'pointer',
                                boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
                              }}
                            >
                              ✓ Approve & Authorize
                            </button>
                          </form>

                          <form action={declineVendorApplicationAction}>
                            <input type="hidden" name="vendorId" value={v.id} />
                            <button
                              type="submit"
                              style={{
                                background: '#ffffff',
                                color: '#dc2626',
                                border: '1px solid #fca5a5',
                                padding: '10px 16px',
                                borderRadius: '8px',
                                fontWeight: 700,
                                fontSize: '0.88rem',
                                cursor: 'pointer',
                              }}
                            >
                              ✕ Decline
                            </button>
                          </form>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SECTION 2: Authorized Marketplace Vendors */}
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 16px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🧵</span> Authorized Marketplace Vendors ({reviewedVendors.length})
              </h2>

              {reviewedVendors.length === 0 ? (
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '36px', textAlign: 'center', color: '#64748b' }}>
                  No approved fabric dealers or design creators yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {reviewedVendors.map((v: any) => {
                    const owner = vendorProfileMap.get(v.owner_profile_id);
                    const isActive = v.status === 'active';
                    const isFabric = v.partner_type === 'fabric_dealer';

                    return (
                      <div
                        key={v.id}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '20px 24px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '14px',
                          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.02)',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            {v.logo_url && <img src={v.logo_url} alt={v.business_name} style={{ width: '36px', height: '36px', borderRadius: '10px', objectFit: 'cover', border: '1px solid #cbd5e1' }} />}<strong style={{ fontSize: '1.15rem', color: '#0f172a' }}>{v.business_name}</strong>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: isFabric ? '#ede9fe' : '#e0f2fe',
                                color: isFabric ? '#5b21b6' : '#0369a1',
                                border: `1px solid ${isFabric ? '#c4b5fd' : '#7dd3fc'}`,
                              }}
                            >
                              {isFabric ? '🧵 FABRIC DEALER' : '🎨 DESIGN CREATOR'}
                            </span>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '3px 10px',
                                borderRadius: '9999px',
                                background: isActive ? '#dcfce7' : '#fee2e2',
                                color: isActive ? '#14532d' : '#7f1d1d',
                                border: `1px solid ${isActive ? '#86efac' : '#fca5a5'}`,
                                letterSpacing: '0.04em',
                              }}
                            >
                              ● {v.status.toUpperCase()}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.9rem', color: '#475569', marginTop: '6px' }}>
                            📍 {v.location} • 📞 {v.phone}
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                            Owner: <strong>{owner?.full_name || 'N/A'}</strong>
                            {owner?.email ? ` (${owner.email})` : ''}
                          </div>
                        </div>

                        <form action={toggleVendorPartnerStatusAction}>
                          <input type="hidden" name="vendorId" value={v.id} />
                          <input type="hidden" name="currentStatus" value={v.status} />
                          <button
                            type="submit"
                            style={{
                              background: isActive ? '#ffffff' : '#16a34a',
                              color: isActive ? '#dc2626' : '#ffffff',
                              border: isActive ? '1px solid #fca5a5' : 'none',
                              padding: '8px 16px',
                              borderRadius: '8px',
                              fontSize: '0.85rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {isActive ? 'Suspend Vendor' : 'Reactivate Vendor'}
                          </button>
                        </form>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}