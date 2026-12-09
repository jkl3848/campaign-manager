import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface ExpandableTextProps {
  children: ReactNode;
  /** Lines shown while collapsed. */
  lines?: 1 | 2 | 3 | 4;
  className?: string;
  /** Classes for the "more / less" toggle. */
  toggleClassName?: string;
}

const CLAMP: Record<NonNullable<ExpandableTextProps['lines']>, string> = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
};

/**
 * Text clamped to a few lines that the reader can expand in place.
 * The toggle only appears when the text actually overflows.
 */
export function ExpandableText({
  children,
  lines = 2,
  className = '',
  toggleClassName = 'text-[10px] text-oxblood hover:underline',
}: ExpandableTextProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [children, expanded, lines]);

  return (
    <div>
      <div ref={ref} className={`${className} ${expanded ? '' : CLAMP[lines]}`}>
        {children}
      </div>
      {(overflows || expanded) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(!expanded);
          }}
          className={toggleClassName}
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}
