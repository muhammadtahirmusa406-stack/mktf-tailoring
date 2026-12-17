import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';
import KeyboardAndTouchManager from '@/components/KeyboardAndTouchManager';
import { RealtimeNotificationProvider } from '@/components/notifications/RealtimeNotificationProvider';

const inter = Inter({ subsets: ['latin'] });

export const viewport: Viewport = {
  themeColor: '#020617',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'MKTF',
  },
  title: 'MKTF Tailoring - Workshop & Bespoke Production System',
  description: 'MKTF Tailoring Custom Kaftans, Embroidery Studio & Live Workshop Tracking',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className} style={{ margin: 0, padding: 0, backgroundColor: '#f8fafc' }}>
        <RealtimeNotificationProvider>
          <Navbar />
          <KeyboardAndTouchManager />
          <main>{children}</main>
        </RealtimeNotificationProvider>
      </body>
    </html>
  );
}