'use client';

import { PageShell, Skeleton } from '@overtime/ui';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useSessionStore } from '../../lib/session-store';
import { SiteHeader } from '../site-header';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useSessionStore((s) => s.status);

  useEffect(() => {
    if (status === 'signed_out') router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (status !== 'signed_in') {
    return (
      <PageShell header={<SiteHeader />} width="narrow">
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      </PageShell>
    );
  }

  return children;
}
