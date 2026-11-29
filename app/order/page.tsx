import { redirect } from 'next/navigation';

export default async function LegacyOrderRedirectPage({
  searchParams,
}: {
  searchParams?: Promise<{ fabric?: string; design?: string; item_code?: string; item_type?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const qs = new URLSearchParams();

  if (params.fabric) {
    qs.set('fabric', params.fabric);
  } else if (params.item_code && params.item_type === 'fabric') {
    qs.set('fabric', params.item_code);
  }

  if (params.design) {
    qs.set('design', params.design);
  } else if (params.item_code && params.item_type === 'design') {
    qs.set('design', params.item_code);
  }

  const query = qs.toString();
  redirect(query ? `/order/new?${query}` : '/order/new');
}