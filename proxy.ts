import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          const sessionOptions = { ...options };
          delete sessionOptions.maxAge;
          delete sessionOptions.expires;
          supabaseResponse.cookies.set(name, value, sessionOptions);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  const isStaffRoute =
    path.startsWith('/shop') ||
    path.startsWith('/staff/branch-floor') ||
    path.startsWith('/staff/school-projects');

  const isVendorRoute = path.startsWith('/vendor/dashboard');
  const isAdminRoute = path.startsWith('/admin');

  const isAuthenticatedRoute =
    isVendorRoute ||
    path.startsWith('/dashboard') ||
    path.startsWith('/profile') ||
    path.startsWith('/orders');

  // 1. Unauthenticated gatekeeping
  if (!user) {
    if (isAdminRoute || isAuthenticatedRoute) {
      const redirectUrl = new URL('/login', request.url);
      redirectUrl.searchParams.set('next', path);
      return NextResponse.redirect(redirectUrl);
    }
    if (isStaffRoute) {
      const redirectUrl = new URL('/staff/login', request.url);
      redirectUrl.searchParams.set('next', path);
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  // 2. Authenticated: Fetch user role from profiles to enforce strict role boundaries
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = (profile?.role || '').toLowerCase();
  const isAdmin = role === 'admin' || role === 'master_admin';
  const isStaff = role === 'tailor' || role === 'child_shop' || role === 'staff';
  const isVendor = role === 'vendor' || role === 'fabric_dealer' || role === 'design_creator';

  const fallbackHome = isAdmin
    ? '/admin/orders'
    : isStaff
      ? '/shop/dashboard'
      : isVendor
        ? '/vendor/dashboard'
        : '/dashboard';

  if (isAdminRoute && !isAdmin) {
    return NextResponse.redirect(new URL(fallbackHome, request.url));
  }

  if (isStaffRoute && !isStaff && !isAdmin) {
    return NextResponse.redirect(new URL(fallbackHome, request.url));
  }

  if (isVendorRoute && !isVendor && !isAdmin) {
    // Allow users who already submitted a vendor application to reach /vendor/dashboard (page checks vendor_partners)
    const { data: vendorRow } = await supabase
      .from('vendor_partners')
      .select('id')
      .eq('owner_profile_id', user.id)
      .maybeSingle();
    if (!vendorRow) {
      return NextResponse.redirect(new URL('/vendor/apply', request.url));
    }
  }

  // 3. Prevent logged-in users from viewing login pages again
  if (path === '/staff/login' || path === '/login') {
    return NextResponse.redirect(new URL(fallbackHome, request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
