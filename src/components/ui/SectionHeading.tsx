import React from 'react';

interface SectionHeadingProps {
  title: string;
  accent: string;
  subtitle?: string;
  className?: string;
}

/** Shared section title: size and width carry the hierarchy, no eyebrow label needed. */
export const SectionHeading: React.FC<SectionHeadingProps> = ({
  title,
  accent,
  subtitle,
  className = '',
}) => (
  <div className={className}>
    <h2 className="section-title text-text-primary">
      {title} {accent}
    </h2>
    {subtitle && (
      <p className="mt-4 max-w-[58ch] text-base text-text-secondary leading-relaxed">{subtitle}</p>
    )}
  </div>
);
