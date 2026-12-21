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
  title: { default: 'THULANA_666', template: '%s · THULANA_666' },
  description: 'Bodybuilding performance system: workout logging, progressive overload, physique and nutrition tracking.',
  applicationName: 'THULANA_666',
  appleWebApp: { capable: true, title: 'THULANA_666', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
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
