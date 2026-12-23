'use client';

import { AppHeader, InvitesDrawer } from '@overtime/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useSignOut } from '../lib/auth-queries';
import { useAcceptInvite, useDeclineInvite, useMyInvites } from '../lib/invite-queries';
import { useSessionStore } from '../lib/session-store';

export function SiteHeader() {
  const router = useRouter();
  const status = useSessionStore((s) => s.status);
  const me = useSessionStore((s) => s.me);
  const signOut = useSignOut();
  const invites = useMyInvites();
  const accept = useAcceptInvite();
  const decline = useDeclineInvite();
  const [invitesOpen, setInvitesOpen] = useState(false);

  function handleSignOut() {
    signOut.mutate(undefined, { onSettled: () => router.replace('/') });
  }

  let answeringId: string | undefined;
  if (accept.isPending) answeringId = accept.variables;
  else if (decline.isPending) answeringId = decline.variables;

  return (
    <>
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
        inviteCount={invites.data?.invites.length ?? 0}
        onInvitesClick={() => setInvitesOpen(true)}
        orgsHref={null}
        signInHref="/signin"
        onSignOut={handleSignOut}
      />
      {status === 'signed_in' ? (
        <InvitesDrawer
          open={invitesOpen}
          onOpenChange={setInvitesOpen}
          invites={invites.data?.invites ?? []}
          now={new Date(invites.dataUpdatedAt).toISOString()}
          faceitConnected={me?.player != null}
          connectFaceitHref="/settings"
          onAccept={(id) => accept.mutate(id)}
          onDecline={(id) => decline.mutate(id)}
          pendingId={answeringId}
        />
      ) : null}
    </>
  );
}
