import React from 'react';
import { MessageSquare } from 'lucide-react';
import { DISCORD_INVITE_SHORT, DISCORD_INVITE_URL } from '../../config/links';
import { useLanguage } from '../../i18n/LanguageContext';
import { SectionHeading } from '../ui/SectionHeading';

export const CommunityCTA: React.FC = () => {
  const { t, lang } = useLanguage();
  const isIt = lang === 'it';

  return (
    <section id="discord-cta" className="cta-field relative bg-accent-cyan text-[#061018]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-28 grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-10 lg:gap-16 lg:items-end">
        <SectionHeading title={t.cta.title} accent={t.cta.titleAccent} />

        <div className="flex flex-col items-start">
          <p className="text-lg leading-relaxed">{t.cta.subtitle}</p>
          <p className="mt-4 text-base leading-relaxed">
            <strong className="font-semibold">{isIt ? 'Come entrare:' : 'How to join:'}</strong>{' '}
            {isIt
              ? 'scrivi allo staff su Discord, ti spiegherà requisiti e passaggi.'
              : 'message the staff on Discord, they will explain the requirements and steps.'}
          </p>
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mc-button-dark mt-8 inline-flex items-center gap-2.5 px-7 py-4 font-heading font-semibold text-base text-accent-cyan"
          >
            <MessageSquare className="w-4 h-4" />
            {t.cta.button}
          </a>
          <span className="mt-3 text-sm">{DISCORD_INVITE_SHORT}</span>
        </div>
      </div>
    </section>
  );
};
