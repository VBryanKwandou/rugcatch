import { useEffect, useState } from 'react';

export function navigate(to) {
  if (to === location.pathname + location.search) return;
  history.pushState({}, '', to);
  window.dispatchEvent(new Event('rc-nav'));
  window.scrollTo({ top: 0, behavior: 'instant' });
}

export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    window.addEventListener('popstate', on);
    window.addEventListener('rc-nav', on);
    return () => {
      window.removeEventListener('popstate', on);
      window.removeEventListener('rc-nav', on);
    };
  }, []);
  return path;
}

export function Link({ to, children, ...rest }) {
  return (
    <a
      href={to}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || to.startsWith('http') || to.startsWith('#')) return;
        e.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
