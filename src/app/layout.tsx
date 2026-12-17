import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/providers/app-providers';
import { APP_CONFIG, APP_DESCRIPTION, APP_SHORT_NAME } from '@/config/app-config';
import { THEME_COLORS } from '@/lib/theme/display';
import { THEME_SCRIPT } from '@/lib/theme/theme-script';
import './globals.css';

export const metadata: Metadata = {
  title: { default: APP_CONFIG.appName, template: `%s · ${APP_SHORT_NAME}` },
  description: APP_DESCRIPTION,
  applicationName: APP_CONFIG.appName,
  appleWebApp: { capable: true, title: APP_SHORT_NAME, statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false, email: false, address: false },
  other: { 'mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: THEME_COLORS.dark,
  colorScheme: 'dark light',
};

/**
 * Root layout (Blueprint §5). Dark is the default theme; the inline script applies the stored
 * preference before the first paint. Fonts are self-hosted through next/font.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${GeistSans.variable} ${GeistMono.variable} dark`}
      data-theme="dark"
      data-motion="system"
      data-sidebar="expanded"
      suppressHydrationWarning
    >
      <head>
        {/* A constant built at compile time from our own code; it contains no user input. */}
        {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
