import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ArrowDown, MessageSquare } from 'lucide-react';
import heroScreenshot from '../../assets/images/5.webp';
import heroScreenshotSmall from '../../assets/images/5-960.webp';
import { DISCORD_INVITE_URL } from '../../config/links';
import { useLanguage } from '../../i18n/LanguageContext';
import { prefersReducedMotion, scrollBehavior } from '../../utils/motion';
import { FermiumLogo } from '../brand/FermiumLogo';
import { Button } from '../ui/Button';
import { ServerStrip } from './ServerStrip';

export const Hero: React.FC = () => {
  const { t, lang } = useLanguage();
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) return;

      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from('.hero-photo', { scale: 1.07, duration: 1.6 }, 0)
        .from('.hero-line', { yPercent: 105, duration: 0.8, stagger: 0.1 }, 0.1)
        .from('.hero-body', { opacity: 0, y: 14, duration: 0.5 }, 0.55);
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="home"
      ref={sectionRef}
      className="relative isolate min-h-[100svh] flex flex-col overflow-hidden"
    >
      <img
        src={heroScreenshot}
        srcSet={`${heroScreenshotSmall} 960w, ${heroScreenshot} 1920w`}
        sizes="(max-aspect-ratio: 19/8) 236vh, 100vw"
        width={1920}
        height={1009}
        fetchPriority="high"
        alt={
          lang === 'it'
            ? 'Il perimetro di Fermium SMP visto dall’alto, scavato fino alla bedrock'
            : 'The Fermium SMP perimeter from above, dug down to bedrock'
        }
        className="hero-photo absolute inset-x-0 -top-[24%] -z-20 w-full h-[124%] object-cover object-[52%_50%]"
      />
      <div aria-hidden="true" className="hero-grade absolute inset-0 -z-10" />

      <div className="flex-1 flex flex-col justify-end relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-8 lg:pb-12">
        <FermiumLogo
          play="enter"
          className="w-28 sm:w-36 -ml-1 mb-4 lg:mb-0 lg:ml-0 lg:absolute lg:right-8 lg:top-24 lg:w-[max(6rem,min(25vw,25rem,100svh-31rem))]"
        />

        <h1 className="hero-title text-text-primary">
          <span className="block overflow-hidden">
            <span className="hero-line block">{t.hero.titleLine1}</span>
          </span>{' '}
          <span className="block overflow-hidden">
            <span className="hero-line block text-accent-cyan">{t.hero.titleAccent}</span>
          </span>
        </h1>

        <div className="hero-body mt-6 lg:mt-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <p className="max-w-[52ch] text-base sm:text-lg text-text-primary leading-relaxed">
            {t.hero.description}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Button
              variant="primary"
              size="lg"
              icon={<MessageSquare className="w-4 h-4" />}
              iconPosition="left"
              href={DISCORD_INVITE_URL}
              target="_blank"
            >
              {t.hero.ctaSecondary}
            </Button>
            <Button
              variant="secondary"
              size="lg"
              icon={<ArrowDown className="w-4 h-4" />}
              onClick={() =>
                document.getElementById('about')?.scrollIntoView({ behavior: scrollBehavior() })
              }
            >
              {t.hero.ctaPrimary}
            </Button>
          </div>
        </div>
      </div>

      <ServerStrip />
    </section>
  );
};
