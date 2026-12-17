import { PageHeader } from '@/components/common/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { APP_CONFIG, APP_DESCRIPTION } from '@/config/app-config';
import { pageMetadata } from '@/config/page-metadata';

export const metadata = pageMetadata('about');

const LIBRARIES = [
  ['Next.js and React', 'Application framework and interface'],
  ['TradingView Lightweight Charts™', 'Price charts'],
  ['Dexie', 'Local database on top of IndexedDB'],
  ['Radix UI and shadcn/ui', 'Accessible interface primitives'],
  ['Tailwind CSS', 'Styling'],
  ['Zustand', 'Application state'],
  ['Motion', 'Animation'],
  ['Zod', 'Data validation'],
  ['Serwist', 'Offline support'],
  ['Lucide', 'Icons'],
  ['Geist', 'Typeface'],
] as const;

export default function AboutPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="About" description={APP_DESCRIPTION} icon="about" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Version</CardTitle>
            <CardDescription>Updates install in the background; you choose when to switch.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="numeric text-2xl font-semibold">{APP_CONFIG.appVersion}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your data</CardTitle>
            <CardDescription>
              Profiles, progress, journal entries and settings are stored only in this browser on this device. Nothing
              is uploaded, and there is no tracking. Use Settings › Data and storage to export a backup.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Charting attribution</CardTitle>
          <CardDescription>
            Charts are powered by TradingView Lightweight Charts™, Copyright © TradingView, Inc. Learn more at{' '}
            <a
              href="https://www.tradingview.com/"
              className="text-primary underline-offset-4 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              tradingview.com
            </a>
            .
          </CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Open-source software</CardTitle>
          <CardDescription>The academy is built with these projects, under their own licences.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {LIBRARIES.map(([name, role]) => (
              <div key={name} className="flex flex-col">
                <dt className="font-medium">{name}</dt>
                <dd className="text-muted-foreground">{role}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
