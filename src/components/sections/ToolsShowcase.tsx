import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Archive,
  ArrowUpRight,
  Database,
  Grid3X3,
  Map,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { getMinecraftItemTextureUrl } from '../../utils/mcBlockIcons';
import { SectionHeading } from '../ui/SectionHeading';

const TOOLS = [
  { key: 'worldMap', to: '/world', item: 'filled_map', icon: Map },
  { key: 'status', to: '/tools/status', item: 'comparator', icon: Activity },
  { key: 'enchanting', to: '/tools/enchanting', item: 'enchanted_book', icon: Sparkles },
  { key: 'chunkLoader', to: '/tools/chunk-loader', item: 'ender_pearl', icon: Grid3X3 },
  { key: 'storage', to: '/tools/storage', item: 'shulker_shell', icon: Database },
  { key: 'archive', to: '/tools/archive', item: 'writable_book', icon: Archive },
] as const;

/** Inventory slot with the vanilla item texture; falls back to the line icon if it cannot load. */
const ItemSlot: React.FC<{ item: string; icon: LucideIcon }> = ({ item, icon: Icon }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className="mc-slot w-16 h-16 sm:w-20 sm:h-20 shrink-0 flex items-center justify-center">
      {failed ? (
        <Icon className="w-7 h-7 text-accent-cyan" />
      ) : (
        <img
          src={getMinecraftItemTextureUrl(item)}
          alt=""
          width={48}
          height={48}
          loading="lazy"
          onError={() => setFailed(true)}
          style={{ imageRendering: 'pixelated' }}
          className="w-10 h-10 sm:w-12 sm:h-12 transition-transform duration-200 ease-out-Quart group-hover:scale-110"
        />
      )}
    </span>
  );
};

export const ToolsShowcase: React.FC = () => {
  const { t } = useLanguage();
  const copy = t.toolsShowcase;

  return (
    <section id="tools-hub" className="relative py-24 sm:py-28 bg-bg-secondary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title={copy.title}
          accent={copy.titleAccent}
          subtitle={copy.subtitle}
          className="mb-12"
        />

        <ul className="grid md:grid-cols-2 gap-x-12 border-t border-white/10">
          {TOOLS.map((tool) => {
            const data = copy.items[tool.key];
            return (
              <li key={tool.key} className="border-b border-white/10">
                <Link
                  to={tool.to}
                  className="group flex items-start gap-5 py-6 h-full focus-visible:outline-offset-4"
                >
                  <ItemSlot item={tool.item} icon={tool.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-heading font-semibold text-lg sm:text-xl text-text-primary group-hover:text-accent-cyan transition-colors">
                        {data.title}
                      </span>
                      <ArrowUpRight className="w-5 h-5 mt-1 shrink-0 text-text-muted group-hover:text-accent-cyan transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                    <span className="mt-1.5 block text-base text-text-secondary leading-relaxed">
                      {data.desc}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
