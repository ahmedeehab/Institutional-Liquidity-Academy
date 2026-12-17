import { OnboardingCard } from '@/components/profile/onboarding-card';
import { pageMetadata } from '@/config/page-metadata';

export const metadata = pageMetadata('onboarding');

export default function OnboardingPage() {
  return (
    <main id="main-content" className="flex min-h-dvh items-center justify-center px-4 py-10 pt-safe pb-safe">
      <OnboardingCard />
    </main>
  );
}
