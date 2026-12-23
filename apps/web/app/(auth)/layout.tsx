import { SiteFooter } from '@overtime/ui';
import type { ReactNode } from 'react';
import { SiteHeader } from '../site-header';

export default function AuthPagesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
