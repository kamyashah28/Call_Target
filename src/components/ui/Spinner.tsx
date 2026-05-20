import React from 'react';

export function Spinner(props: {
  size?: number;
  className?: string;
  /** If provided, spinner is announced to screen readers. */
  label?: string;
}) {
  const { size = 18, className = '', label } = props;

  const style: React.CSSProperties = {
    width: size,
    height: size,
  };

  return (
    <span
      className={[
        'inline-block animate-spin rounded-full border-2 border-slate-200 border-t-primary',
        className,
      ].join(' ')}
      style={style}
      {...(label
        ? { role: 'status' as const, 'aria-live': 'polite' as const, 'aria-label': label }
        : { 'aria-hidden': true })}
    />
  );
}

