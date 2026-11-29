import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { animate, createScope, stagger } from 'animejs';

export function PageTransition({ children }) {
  const containerRef = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const container = containerRef.current;
    if (!container || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }

    const page = container.firstElementChild;
    if (!page) return undefined;

    const targets = page.children.length ? Array.from(page.children) : [page];
    const scope = createScope({ root: container });

    scope.add(() => {
      animate(targets, {
        opacity: [0, 1],
        translateY: [8, 0],
        delay: stagger(32),
        duration: 260,
        ease: 'out(3)',
      });
    });

    return () => scope.revert();
  }, [pathname]);

  return <div ref={containerRef} className="page-transition">{children}</div>;
}
