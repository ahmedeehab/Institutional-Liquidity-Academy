'use client';

import { Check, Download, Keyboard, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { UTILITY_NAV, itemsIn } from '@/config/navigation';
import { href } from '@/config/route-utils';
import { initials } from '@/lib/strings';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUiStore } from '@/stores/ui-store';
import { Icon } from '../common/icon';
import { NewProfileDialog } from '../profile/new-profile-dialog';
import { Button } from '../ui/button';
import { Avatar } from '../ui/feedback';
import { Separator } from '../ui/misc';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../ui/sheet';
import { NavBadge, BADGE_LABELS } from './nav-link';
import { useSwitchProfile } from './profile-menu';
import { ThemeSwitch } from './theme-toggle';
import type { NavBadges } from './use-nav-badges';

export const ACCOUNT_SHEET = 'account';

/** Phone avatar sheet (Blueprint §4): profiles, appearance and the utility pages. */
export function AccountSheet({ badges }: { badges: NavBadges }) {
  const open = useUiStore((state) => state.mobileSheet === ACCOUNT_SHEET);
  const setSheet = useUiStore((state) => state.openMobileSheet);
  const openShortcuts = useUiStore((state) => state.setShortcutsSheetOpen);
  const profile = useProfileStore((state) => state.profile);
  const profiles = useProfileStore((state) => state.profiles);
  const installAvailable = useSettingsStore((state) => state.installPromptAvailable);
  const promptInstall = useSettingsStore((state) => state.promptInstall);
  const switchTo = useSwitchProfile();
  const [creating, setCreating] = useState(false);
  const close = () => setSheet(null);

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => setSheet(next ? ACCOUNT_SHEET : null)}>
        <SheetContent side="bottom" className="gap-2">
          <SheetHeader className="pt-2">
            <SheetTitle className="flex items-center gap-3">
              <Avatar className="size-10 text-sm">{initials(profile?.name ?? '?')}</Avatar>
              <span className="flex flex-col">
                <span>{profile?.name ?? 'Profile'}</span>
                <span className="text-xs font-normal text-muted-foreground">Local profile on this device</span>
              </span>
            </SheetTitle>
            <SheetDescription className="sr-only">
              Switch profiles, change the appearance and open settings.
            </SheetDescription>
          </SheetHeader>

          <div className="grid gap-4 px-4 pb-4">
            {profiles.length > 1 && (
              <ul className="grid gap-1" aria-label="Profiles">
                {profiles.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-accent"
                      onClick={() => {
                        if (item.id !== profile?.id) switchTo(item.id, item.name);
                        close();
                      }}
                    >
                      <Avatar className="size-7 text-[0.625rem]">{initials(item.name)}</Avatar>
                      <span className="flex-1 truncate">{item.name}</span>
                      {item.id === profile?.id && <Check className="size-4 text-primary" aria-label="Active" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="outline" className="h-11 justify-start" onClick={() => setCreating(true)}>
              <Plus aria-hidden />
              New profile
            </Button>

            <div className="grid gap-2">
              <span className="text-xs font-medium text-muted-foreground">Appearance</span>
              <ThemeSwitch />
            </div>

            <Separator />

            <nav aria-label="Account">
              <ul className="grid gap-1">
                {itemsIn('avatar-menu', 'mobile', UTILITY_NAV).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={href(item.route)}
                      onClick={close}
                      className="flex h-11 items-center gap-3 rounded-lg px-2 text-sm hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <Icon name={item.icon} className="size-4 text-muted-foreground" />
                      <span className="flex-1">{item.label}</span>
                      {item.badge && (
                        <NavBadge count={badges[item.badge]} dot label={BADGE_LABELS[item.badge](badges[item.badge])} />
                      )}
                    </Link>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    className="flex h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-accent"
                    onClick={() => {
                      close();
                      openShortcuts(true);
                    }}
                  >
                    <Keyboard className="size-4 text-muted-foreground" aria-hidden />
                    Keyboard shortcuts
                  </button>
                </li>
                {installAvailable && (
                  <li>
                    <button
                      type="button"
                      className="flex h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-accent"
                      onClick={() => void promptInstall()}
                    >
                      <Download className="size-4 text-muted-foreground" aria-hidden />
                      Install app
                    </button>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        </SheetContent>
      </Sheet>
      <NewProfileDialog
        open={creating}
        onOpenChange={(next) => {
          setCreating(next);
          if (!next) close();
        }}
      />
    </>
  );
}
