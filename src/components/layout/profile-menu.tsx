'use client';

import { Check, Download, Keyboard, Monitor, Moon, Plus, Sun } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { THEME_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { THEME_PREFERENCES } from '@/db/records';
import { initials } from '@/lib/strings';
import { cn } from '@/lib/cn';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUiStore } from '@/stores/ui-store';
import { Icon } from '../common/icon';
import { NewProfileDialog } from '../profile/new-profile-dialog';
import { Avatar } from '../ui/feedback';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

export function useSwitchProfile() {
  const switchProfile = useProfileStore((state) => state.switchProfile);
  return (id: string, name: string) => {
    switchProfile(id).then(
      () => toast.success(`Switched to ${name}`),
      () => toast.error('Could not switch profiles. Try again.'),
    );
  };
}

/** Sidebar and rail footer: the active profile, switching, theme, and the utility pages. */
export function ProfileMenu({ compact = false, className }: { compact?: boolean; className?: string }) {
  const profile = useProfileStore((state) => state.profile);
  const profiles = useProfileStore((state) => state.profiles);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const openShortcuts = useUiStore((state) => state.setShortcutsSheetOpen);
  const installAvailable = useSettingsStore((state) => state.installPromptAvailable);
  const promptInstall = useSettingsStore((state) => state.promptInstall);
  const switchTo = useSwitchProfile();
  const [creating, setCreating] = useState(false);

  const name = profile?.name ?? 'Profile';
  const ThemeIcon = THEME_ICONS[theme];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'flex w-full min-w-0 items-center gap-2.5 rounded-lg p-2 text-left text-sm transition-colors hover:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            compact && 'justify-center',
            className,
          )}
          aria-label={`Profile menu for ${name}`}
        >
          <Avatar>{initials(name)}</Avatar>
          {!compact && (
            <span className="flex min-w-0 flex-1 flex-col leading-tight in-data-[sidebar=collapsed]:hidden">
              <span className="truncate font-medium">{name}</span>
              <span className="truncate text-xs text-muted-foreground">Local profile</span>
            </span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-64">
          <DropdownMenuLabel>Profiles on this device</DropdownMenuLabel>
          <DropdownMenuGroup>
            {profiles.map((item) => (
              <DropdownMenuItem key={item.id} onSelect={() => item.id !== profile?.id && switchTo(item.id, item.name)}>
                <Avatar className="size-6 text-[0.625rem]">{initials(item.name)}</Avatar>
                <span className="flex-1 truncate">{item.name}</span>
                {item.id === profile?.id && <Check className="text-primary" aria-label="Active" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={() => setCreating(true)}>
              <Plus aria-hidden />
              New profile…
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ThemeIcon aria-hidden />
              Appearance
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => {
                  const option = THEME_PREFERENCES.find((candidate) => candidate === value);
                  if (option) setTheme(option);
                }}
              >
                {THEME_PREFERENCES.map((option) => (
                  <DropdownMenuRadioItem key={option} value={option}>
                    {THEME_LABELS[option]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem asChild>
            <Link href={href('profile')}>
              <Icon name="profile" />
              Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={href('settings')}>
              <Icon name="settings" />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={href('settingsData')}>
              <Icon name="data" />
              Data and storage
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openShortcuts(true)}>
            <Keyboard aria-hidden />
            Keyboard shortcuts
          </DropdownMenuItem>
          {installAvailable && (
            <DropdownMenuItem onSelect={() => void promptInstall()}>
              <Download aria-hidden />
              Install app
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={href('about')}>
              <Icon name="about" />
              About
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={href('disclaimer')}>
              <Icon name="disclaimer" />
              Risk disclaimer
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NewProfileDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
