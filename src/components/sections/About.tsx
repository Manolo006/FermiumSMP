import React from 'react';
import aboutScreenshot from '../../assets/images/1.webp';
import aboutScreenshotSmall from '../../assets/images/1-960.webp';
import { useLanguage } from '../../i18n/LanguageContext';
import { SectionHeading } from '../ui/SectionHeading';

export const About: React.FC = () => {
  const { t, lang } = useLanguage();

  return (
    <section id="about" className="relative bg-bg-main lg:grid lg:grid-cols-2 lg:min-h-[46rem]">
      {/* The machine photo runs to the screen edge; the text keeps the page margin. */}
      <div className="px-4 sm:px-6 lg:pl-8 lg:pr-16 py-24 lg:py-28 w-full lg:max-w-[40rem] lg:ml-auto flex flex-col justify-center">
        <SectionHeading title={t.about.title} accent={t.about.titleAccent} />

        <p className="mt-6 text-base sm:text-lg text-text-primary leading-relaxed">
          {t.about.paragraph1}
        </p>
        <p className="mt-4 text-base text-text-secondary leading-relaxed">{t.about.paragraph2}</p>

        <dl className="mt-10 border-t border-white/10">
          {t.about.features.map((feat) => (
            <div
              key={feat.title}
              className="grid sm:grid-cols-[11rem_minmax(0,1fr)] gap-1 sm:gap-6 py-4 border-b border-white/10"
            >
              <dt className="font-heading font-semibold text-base text-accent-cyan">{feat.title}</dt>
              <dd className="text-base text-text-secondary leading-relaxed">{feat.desc}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="relative aspect-[4/3] lg:aspect-auto">
        <img
          src={aboutScreenshot}
          srcSet={`${aboutScreenshotSmall} 960w, ${aboutScreenshot} 1920w`}
          sizes="(min-width: 1024px) 90vw, 135vw"
          alt={
            lang === 'it'
              ? 'Macchinario redstone costruito su Fermium SMP'
              : 'Redstone machine built on Fermium SMP'
          }
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
        />
      </div>
    </section>
  );
};
