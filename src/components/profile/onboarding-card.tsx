'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { href, safeNextPath } from '@/config/route-utils';
import { useProfileStore } from '@/stores/profile-store';
import { LogoMark } from '../common/logo';
import { Card, CardContent, CardDescription, CardHeader } from '../ui/card';
import { CreateProfileForm } from './create-profile-form';

/** First run: create the first local profile, then continue where the visitor was going (else the dashboard). */
export function OnboardingCard() {
  const router = useRouter();
  const hasProfile = useProfileStore((state) => state.status === 'ready');

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader>
        <LogoMark className="mb-2 size-10" />
        <h1 data-slot="card-title" className="text-xl leading-snug font-semibold">
          Welcome to the academy
        </h1>
        <CardDescription>
          Create a local profile to keep your progress, flashcards and journal. Everything stays on this device; nothing
          is uploaded.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <CreateProfileForm
          submitLabel={hasProfile ? 'Create another profile' : 'Start learning'}
          onCreated={() =>
            // Read at submit time (not with useSearchParams) so the page still prerenders the form.
            router.replace(safeNextPath(new URLSearchParams(window.location.search).get('next')) ?? href('dashboard'))
          }
        />
        {hasProfile && (
          <p className="text-center text-sm text-muted-foreground">
            Already set up?{' '}
            <Link href={href('dashboard')} className="font-medium text-primary underline-offset-4 hover:underline">
              Go to your dashboard
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
