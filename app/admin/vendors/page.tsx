import { createClient } from '@/lib/supabase/server';
import { updateVendorStatusAction } from './actions';

export default async function AdminVendorsPage() {
  const supabase = await createClient();
  const { data: vendors } = await supabase
    .from('vendor_partners')
    .select('id, business_name, partner_type, phone, location, status, created_at')
    .order('created_at', { ascending: false });

  async function setStatus(formData: FormData) {
    'use server';
    const id = formData.get('id') as string;
    const status = formData.get('status') as 'active' | 'suspended';
    await updateVendorStatusAction(id, status);
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-slate-900">Fabric Dealers & Design Creators</h1>
        <p className="text-sm text-slate-500">Approve or suspend marketplace partners displaying items in the MKTF Catalogue.</p>
      </div>

      <div className="grid gap-4">
        {(vendors || []).length === 0 ? (
          <div className="p-8 bg-white border rounded-2xl text-center text-slate-500 text-sm">
            No fabric dealers or design creators have applied yet.
          </div>
        ) : (
          (vendors || []).map((v: any) => (
            <div key={v.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700">
                    {v.partner_type === 'fabric_dealer' ? 'Fabric Dealer' : 'Design Creator'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-medium uppercase ${
                    v.status === 'active'
                      ? 'bg-emerald-100 text-emerald-700'
                      : v.status === 'pending'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}>
                    {v.status}
                  </span>
                </div>
                <h2 className="font-medium text-slate-900 text-lg">{v.business_name}</h2>
                <p className="text-xs text-slate-500">{v.location} • {v.phone}</p>
              </div>

              <div className="flex items-center gap-2">
                {v.status !== 'active' && (
                  <form action={setStatus}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="status" value="active" />
                    <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-[#ededed] text-xs font-medium">
                      Approve Partner
                    </button>
                  </form>
                )}
                {v.status !== 'suspended' && (
                  <form action={setStatus}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="status" value="suspended" />
                    <button type="submit" className="px-4 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-medium">
                      Suspend
                    </button>
                  </form>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}