import { useCallback, useEffect, useState } from 'react';

import { FILES_PATH } from '../shared/routes';

// The app's two pages. Real URLs (`/` and `/files`), so the Files page can be bookmarked or
// opened directly on any device; switching between them doesn't reload.
export type Page = 'library' | 'files';

const pageAt = (path: string): Page =>
  path === FILES_PATH || path.startsWith(`${FILES_PATH}/`) ? 'files' : 'library';

const pathOf = (page: Page) => (page === 'files' ? FILES_PATH : '/');

export const usePage = (): [Page, (page: Page) => void] => {
  const [page, setPage] = useState(() => pageAt(window.location.pathname));

  // Back and forward.
  useEffect(() => {
    const onPopState = () => setPage(pageAt(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const goTo = useCallback((next: Page) => {
    window.history.pushState(null, '', pathOf(next));
    setPage(next);
  }, []);

  return [page, goTo];
};
