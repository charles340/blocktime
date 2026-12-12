import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { onSignedOut } from './api/client';
import { App } from './App';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 404 or a validation error will not change on a second try.
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

// A 401 from any request means the session ran out. Reading the session
// again then swaps the pages for the sign-in screen.
onSignedOut(() => {
  void queryClient.invalidateQueries({ queryKey: ['get', '/api/session'] });
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
