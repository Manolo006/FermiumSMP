import React from 'react';
import { MessageSquare } from 'lucide-react';
import fermiumLogo from '../../assets/logo/Fermium_logo.png';
import { DISCORD_INVITE_URL, DISCORD_INVITE_SHORT } from '../../config/links';
import { useLanguage } from '../../i18n/LanguageContext';
import { Button } from '../ui/Button';

export const CommunityCTA: React.FC = () => {
  const { t, lang } = useLanguage();
  const isIt = lang === 'it';

  return (
    <section
      id="discord-cta"
      className="relative py-24 sm:py-32 bg-bg-main border-t border-white/[0.06] overflow-hidden"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="glass-panel border-gradient-cyan rounded-3xl p-8 sm:p-14 text-center relative overflow-hidden">
          {/* Subtle Top Radial Cyan Glow */}
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-64 bg-accent-cyan/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-center mb-6">
              <img
                src={fermiumLogo}
                alt="Fermium SMP Logo"
                className="w-full h-full object-contain"
              />
            </div>

            <h2 className="text-3xl sm:text-4xl md:text-5xl font-heading font-bold tracking-tight text-text-primary leading-tight mb-4 max-w-2xl">
              {t.cta.title}{' '}
              <span className="text-accent-cyan">{t.cta.titleAccent}</span>
            </h2>

            <p className="max-w-xl text-sm sm:text-base text-text-secondary leading-relaxed mb-8">
              {t.cta.subtitle}
            </p>
            <div className="mb-8 max-w-xl rounded-xl border border-white/20 bg-[#0B0F14]/80 p-4 text-left text-base text-white"><h3 className="mb-2 font-bold">{isIt ? "Come entrare" : "How to join"}</h3><p>{isIt ? "I requisiti non sono indicati sul sito. Apri Discord con il pulsante qui sotto e chiedi allo staff i requisiti e i passaggi per entrare." : "Requirements are not listed on this site. Open Discord using the button below and ask the staff about the requirements and steps to join."}</p></div>

            <Button
              variant="primary"
              size="lg"
              icon={<MessageSquare className="w-4 h-4" />}
              iconPosition="left"
              href={DISCORD_INVITE_URL}
              target="_blank"
              className="min-w-[210px]"
            >
              {t.cta.button}
            </Button>

            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 text-xs text-text-muted hover:text-accent-cyan font-mono transition-colors"
            >
              {DISCORD_INVITE_SHORT}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
