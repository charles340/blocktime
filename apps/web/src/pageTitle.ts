import { useEffect } from 'react';

const APP_NAME = 'Blocktime';

/** Names the browser tab, and so the history entry, after the page. */
export function usePageTitle(page: string) {
  useEffect(() => {
    document.title = `${page} - ${APP_NAME}`;
  }, [page]);
}
