import React, { useEffect, useMemo, useState } from 'react';
import { Box, Swords } from 'lucide-react';
import {
  getMinecraftBlockIconCandidates,
  getMinecraftMobIconCandidates,
} from '../../utils/mcBlockIcons';

interface VanillaTextureIconProps {
  assetId: string;
  label: string;
  getCandidates: (id: string) => string[];
  fallbackIcon: React.ReactNode;
  sizeClass?: string;
}

export const VanillaTextureIcon: React.FC<VanillaTextureIconProps> = ({
  assetId,
  label,
  getCandidates,
  fallbackIcon,
  sizeClass = 'w-6 h-6',
}) => {
  const candidates = useMemo(() => getCandidates(assetId), [assetId, getCandidates]);
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [assetId]);

  const src = candidates[candidateIdx];
  if (!src) {
    return (
      <div
        data-block-icon
        aria-label={label}
        className={`${sizeClass} rounded border border-white/10 bg-[#181C24] flex items-center justify-center shrink-0`}
      >
        {fallbackIcon}
      </div>
    );
  }

  return (
    <img
      data-block-icon
      src={src}
      alt={label}
      loading="lazy"
      onError={() => setCandidateIdx((prev) => prev + 1)}
      style={{ imageRendering: 'pixelated' }}
      className={`${sizeClass} rounded border border-white/10 bg-[#181C24] shrink-0 object-contain`}
    />
  );
};

export const BlockTextureIcon: React.FC<{
  blockId: string;
  label: string;
  sizeClass?: string;
}> = ({ blockId, label, sizeClass }) => (
  <VanillaTextureIcon
    assetId={blockId}
    label={label}
    getCandidates={getMinecraftBlockIconCandidates}
    fallbackIcon={<Box className="w-3.5 h-3.5 text-text-muted" />}
    sizeClass={sizeClass}
  />
);

export const MobTextureIcon: React.FC<{
  mobId: string;
  label: string;
  sizeClass?: string;
}> = ({ mobId, label, sizeClass }) => (
  <VanillaTextureIcon
    assetId={mobId}
    label={label}
    getCandidates={getMinecraftMobIconCandidates}
    fallbackIcon={<Swords className="w-3.5 h-3.5 text-purple-300" />}
    sizeClass={sizeClass}
  />
);
