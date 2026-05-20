import React from 'react';

type TitleLevel = 'h1' | 'h2';

export interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  titleAs?: TitleLevel;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, titleAs = 'h1', actions, className }: PageHeaderProps) {
  const Heading = titleAs;
  return (
    <header
      className={['flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4', className]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="min-w-0 flex-1">
        <Heading className="section-title break-words">{title}</Heading>
        {subtitle != null && subtitle !== '' ? (
          <p
            className="section-subtitle mt-1 max-w-none truncate"
            title={typeof subtitle === 'string' ? subtitle : undefined}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-col sm:flex-row flex-wrap sm:items-center gap-2 sm:gap-3 shrink-0 w-full sm:w-auto">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
