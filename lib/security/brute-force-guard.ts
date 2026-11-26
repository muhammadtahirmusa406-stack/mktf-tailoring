import { headers } from 'next/headers';

export async function getClientIpAddress(): Promise<string> {
  try {
    const hdrs = await headers();
    const forwardedFor = hdrs.get('x-forwarded-for');
    if (forwardedFor) {
      const firstIp = forwardedFor.split(',')[0]?.trim();
      if (firstIp) return firstIp;
    }
    const realIp = hdrs.get('x-real-ip')?.trim();
    if (realIp) return realIp;

    const cfIp = hdrs.get('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;
  } catch {
    // Fallback when headers() is unavailable
  }
  return '127.0.0.1';
}

export function formatCooldownMessage(remainingSeconds?: number): string {
  const secs = Math.max(1, Number(remainingSeconds) || 900);
  const mins = Math.ceil(secs / 60);
  return `Security Lockout: Too many failed login attempts detected from your connection. Please wait ${mins} minute${mins === 1 ? '' : 's'} before trying again.`;
}

export async function checkLoginBruteForce(
  supabase: any,
  email: string
): Promise<{ blocked: boolean; message?: string; ip: string }> {
  const ip = await getClientIpAddress();
  try {
    const { data, error } = await supabase.rpc('check_login_brute_force', {
      p_ip_address: ip,
      p_target_email: email,
    });

    if (!error && data?.blocked) {
      return {
        blocked: true,
        ip,
        message: formatCooldownMessage(data.remaining_seconds),
      };
    }
  } catch (err) {
    console.error('Brute-force pre-check skipped:', err);
  }
  return { blocked: false, ip };
}

export async function recordLoginAttempt(
  supabase: any,
  params: {
    ip: string;
    email: string;
    portal: 'STAFF_PORTAL' | 'WORKSHOP_PORTAL';
    success: boolean;
    reason?: string;
  }
): Promise<{ blocked: boolean; message?: string; remainingAttempts?: number }> {
  try {
    const { data, error } = await supabase.rpc('record_login_attempt', {
      p_ip_address: params.ip,
      p_target_email: params.email,
      p_portal: params.portal,
      p_success: params.success,
      p_reason: params.reason ?? null,
    });

    if (!error && data) {
      if (data.blocked) {
        return {
          blocked: true,
          message: formatCooldownMessage(900),
        };
      }
      return {
        blocked: false,
        remainingAttempts: typeof data.remaining_attempts === 'number' ? data.remaining_attempts : undefined,
      };
    }
  } catch (err) {
    console.error('Brute-force audit log error:', err);
  }
  return { blocked: false };
}