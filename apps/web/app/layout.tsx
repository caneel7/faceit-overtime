import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { QueryProvider } from './query-provider';
import { SessionProvider } from './session-provider';

export const metadata: Metadata = {
  title: 'Overtime',
  description: 'Swiss-format CS2 tournaments for community organizers.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <QueryProvider>
          <SessionProvider>{children}</SessionProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
