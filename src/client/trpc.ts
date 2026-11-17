import { QueryClient } from '@tanstack/react-query';
import {
  createTRPCClient,
  httpBatchLink,
  httpSubscriptionLink,
  splitLink
} from '@trpc/client';
import { createTRPCContext } from '@trpc/tanstack-react-query';

import type { AppRouter } from '../server/router';

// Relative URL: Vite proxies `/trpc` to the Bun server in dev, and the Bun server will serve the
// built client itself in production, so the client never needs to know the server's address.
const TRPC_URL = '/trpc';

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

export const queryClient = new QueryClient();

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    // Subscriptions go over Server-Sent Events; queries and mutations over batched HTTP.
    splitLink({
      condition: (op) => op.type === 'subscription',
      true: httpSubscriptionLink({ url: TRPC_URL }),
      false: httpBatchLink({ url: TRPC_URL })
    })
  ]
});
