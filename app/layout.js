import { Geist, Geist_Mono, Space_Grotesk } from 'next/font/google';
import { PREFS_BOOT_SCRIPT } from '@/lib/client/prefs';
import Providers from '@/components/app/Providers';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/ui.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-grotesk', display: 'swap', weight: ['500', '600', '700'] });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });

export const metadata = {
  title: { default: '666 Fitness', template: '%s · 666 Fitness' },
  description: 'Bodybuilding performance system: workout logging, progressive overload, physique and nutrition tracking.',
  applicationName: '666 Fitness',
  appleWebApp: { capable: true, title: '666 Fitness', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport = {
  themeColor: '#080808',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark light',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="dark" data-motion="full" className={`${geist.variable} ${grotesk.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
