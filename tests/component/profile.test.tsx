import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateProfileForm } from '@/components/profile/create-profile-form';
import { IlaDatabase, setDatabaseForTests } from '@/db';
import { newId } from '@/lib/ids';
import { useProfileStore } from '@/stores/profile-store';
import { resetProfileStoreForTests } from '@/stores/profile-store';

beforeEach(() => {
  setDatabaseForTests(new IlaDatabase(`component-${newId()}`));
  resetProfileStoreForTests();
});

describe('create profile form', () => {
  it('explains what is missing, then creates and activates the profile', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    render(<CreateProfileForm onCreated={onCreated} />);

    await user.click(screen.getByRole('button', { name: 'Create profile' }));
    expect(await screen.findByText('Enter a name for this profile.')).toBeTruthy();
    expect(screen.getByText('Please confirm you have read the disclaimer.')).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Profile name'), 'Sarah');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Create profile' }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    const state = useProfileStore.getState();
    expect(state.status).toBe('ready');
    expect(state.profile?.name).toBe('Sarah');
    expect(state.profile?.preferences.disclaimerAcceptedAt).toBeTypeOf('number');
  });
});
