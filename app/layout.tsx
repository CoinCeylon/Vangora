import type { Metadata, Viewport } from 'next';
import {
  Bricolage_Grotesque,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import './globals.css';
import { WalletProvider } from '@/context/WalletContext';
import { Navbar } from '@/components/Navbar';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { RoleViewPill } from '@/components/RoleViewPill';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-bricolage',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#09090B',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: 'NoctisPass — Anti-Scalping Ticketing on Cardano & Midnight',
  description:
    'Production anti-scalping concert and sports ticketing powered by Cardano Plutus V3 CIP-68 price caps and Midnight Ledger 9 zero-knowledge gate verification.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NoctisPass',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'NoctisPass — Anti-Scalping Ticketing on Cardano & Midnight',
    description:
      'Production anti-scalping concert and sports ticketing powered by Cardano Plutus V3 CIP-68 price caps and Midnight Ledger 9 zero-knowledge gate verification.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NoctisPass — Anti-Scalping Ticketing on Cardano & Midnight',
    description:
      'Anti-scalping ticketing on Cardano Preprod and Midnight Preprod (Ledger 9).',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html suppressHydrationWarning
      lang="en"
      className={`${bricolage.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#09090B] text-zinc-50 selection:bg-emerald-500/30 selection:text-emerald-200"
      >
        <WalletProvider>
          <ServiceWorkerRegister />
          <Navbar />
          <main className="pb-24 lg:pb-12">{children}</main>
          <OfflineIndicator />
          <RoleViewPill />
        </WalletProvider>
      </body>
    </html>
  );
}
