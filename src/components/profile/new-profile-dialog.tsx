'use client';

import { useRouter } from 'next/navigation';
import { lazy, Suspense } from 'react';
import { toast } from 'sonner';
import { href } from '@/config/route-utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Skeleton } from '../ui/misc';

// The form brings Zod and React Hook Form; load them only when the dialog opens.
const CreateProfileForm = lazy(() =>
  import('./create-profile-form').then((module) => ({ default: module.CreateProfileForm })),
);

function FormSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading the form">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

/** "New profile" from the profile menu, the account sheet or the command palette. */
export function NewProfileDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New profile</DialogTitle>
          <DialogDescription>
            Each profile keeps its own progress, journal and settings on this device.
          </DialogDescription>
        </DialogHeader>
        <Suspense fallback={<FormSkeleton />}>
          <CreateProfileForm
            onCreated={() => {
              onOpenChange(false);
              toast.success('Profile created');
              router.push(href('dashboard'));
            }}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}
