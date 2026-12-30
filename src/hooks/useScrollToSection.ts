import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { scrollBehavior } from '../utils/motion';

/** Scrolls to a home page section, going back to the home page first if needed. */
export function useScrollToSection(): (id: string) => void {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return useCallback(
    (id: string) => {
      const scroll = () =>
        document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior() });
      if (pathname === '/') {
        scroll();
        return;
      }
      navigate('/');
      // Wait for the home page to render and for Layout to reset the scroll position.
      window.setTimeout(scroll, 120);
    },
    [navigate, pathname]
  );
}
