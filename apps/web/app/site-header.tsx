'use client';

import { AppHeader } from '@overtime/ui';
import { useRouter } from 'next/navigation';
import { useSignOut } from '../lib/auth-queries';
import { useSessionStore } from '../lib/session-store';

export function SiteHeader() {
  const router = useRouter();
  const status = useSessionStore((s) => s.status);
  const me = useSessionStore((s) => s.me);
  const signOut = useSignOut();

  function handleSignOut() {
    signOut.mutate(undefined, { onSettled: () => router.replace('/') });
  }

  return (
    <AppHeader
      nav={[]}
      userState={status === 'unknown' ? 'loading' : status}
      user={
        me
          ? {
              displayName: me.user.displayName,
              avatarUrl: me.player?.avatarUrl,
              cs2Level: me.player?.cs2Level,
            }
          : undefined
      }
      orgsHref={null}
      signInHref="/signin"
      onSignOut={handleSignOut}
    />
  );
}
