import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { getWorldAgeDays } from '../../data/statistics';
import { useLanguage } from '../../i18n/LanguageContext';
import { useSiteContent } from '../../context/SiteContentContext';
import { useServerSnapshot } from '../../hooks/useServerSnapshot';

/** Real server and community numbers, docked to the bottom of the hero. */
export const ServerStrip: React.FC = () => {
  const { t, lang } = useLanguage();
  const isIt = lang === 'it';
  const { members, projects } = useSiteContent();
  const server = useServerSnapshot();
  const [worldDays, setWorldDays] = useState<number>(() => getWorldAgeDays());

  useEffect(() => {
    const timer = window.setInterval(() => setWorldDays(getWorldAgeDays()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const online = Boolean(server?.online);
  const statusText =
    server === undefined
      ? isIt ? 'Verifica…' : 'Checking…'
      : server === null
        ? isIt ? 'Stato non disponibile' : 'Status unavailable'
        : online
          ? 'Online'
          : 'Offline';

  const facts = [
    { label: t.stats.items.worldAge.label, value: worldDays, unit: isIt ? 'giorni' : 'days' },
    { label: t.stats.items.members.label, value: members.length },
    { label: t.stats.items.projects.label, value: projects.length },
    {
      label: t.stats.items.farms.label,
      value: projects.filter((p) => p.category === 'farms').length,
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))] bg-bg-main/90 border-t border-white/10">
      <Link
        to="/tools/status"
        className={`group col-span-2 lg:col-span-1 strip-lead flex items-center justify-between gap-4 pr-4 sm:pr-6 py-4 lg:py-5 transition-colors ${
          online
            ? 'bg-accent-cyan text-[#061018] hover:bg-accent-cyan-hover'
            : 'bg-bg-card text-text-primary hover:bg-bg-secondary'
        }`}
      >
        <span>
          <span className="block font-heading font-bold text-xl lg:text-2xl leading-tight">
            {statusText}
          </span>
          <span className="block text-sm tabular-nums">
            {online && server
              ? `${server.playersOnline}/${server.maxPlayers} ${isIt ? 'giocatori' : 'players'} · ${server.tps.toFixed(1)} TPS`
              : t.nav.status}
          </span>
        </span>
        <ArrowUpRight className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </Link>

      <dl className="contents">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="flex flex-col-reverse justify-end px-4 sm:px-6 py-3 lg:py-5 border-t lg:border-t-0 border-l border-white/10"
          >
            <dt className="text-sm text-text-secondary">{fact.label}</dt>
            <dd className="font-heading font-bold text-xl lg:text-2xl leading-tight tabular-nums text-text-primary">
              {fact.value}
              {fact.unit && <span className="text-base font-medium"> {fact.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
