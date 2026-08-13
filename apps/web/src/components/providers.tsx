'use client';

import { useMemo, useState, useEffect, type ReactNode } from 'react';
import { NhostProvider } from '@nhost/nextjs';
import { ApolloProvider } from '@apollo/client';
import { nhost } from '@/lib/nhost';
import { createApolloClient } from '@/lib/apollo';
import { OrgProvider } from '@/lib/org-context';
import { ToastProvider } from '@/components/ui/toast';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => createApolloClient());
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const content = useMemo(() => children, [children]);

  if (!mounted) {
    return (
      <div className="min-h-screen grid place-items-center text-slate-600">
        Loading…
      </div>
    );
  }

  return (
    <NhostProvider nhost={nhost}>
      <ApolloProvider client={client}>
        <ToastProvider>
          <OrgProvider>{content}</OrgProvider>
        </ToastProvider>
      </ApolloProvider>
    </NhostProvider>
  );
}
