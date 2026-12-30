import type { GallerySlot } from '../types';
import shot1 from '../assets/images/1.webp';
import shot2 from '../assets/images/2.webp';
import shot3 from '../assets/images/3.webp';
import shot4 from '../assets/images/4.webp';
import shot5 from '../assets/images/5.webp';

export interface GallerySizeOption {
  id: string;
  labelIt: string;
  labelEn: string;
  shortLabel: string;
  cols: number;
}

export const GALLERY_SIZE_OPTIONS: GallerySizeOption[] = [
  {
    id: 'lg:col-span-4 aspect-[4/3]',
    labelIt: 'Compatta (1/3)',
    labelEn: 'Compact (1/3)',
    shortLabel: '1/3 · 4:3',
    cols: 4,
  },
  {
    id: 'lg:col-span-5 aspect-[16/10]',
    labelIt: 'Media (5/12)',
    labelEn: 'Medium (5/12)',
    shortLabel: '5/12 · 16:10',
    cols: 5,
  },
  {
    id: 'lg:col-span-6 aspect-[16/10]',
    labelIt: 'Metà riga (1/2)',
    labelEn: 'Half width (1/2)',
    shortLabel: '1/2 · 16:10',
    cols: 6,
  },
  {
    id: 'lg:col-span-7 aspect-[16/10]',
    labelIt: 'Grande (7/12)',
    labelEn: 'Large (7/12)',
    shortLabel: '7/12 · 16:10',
    cols: 7,
  },
  {
    id: 'lg:col-span-8 aspect-[16/9]',
    labelIt: 'Ampia (2/3)',
    labelEn: 'Wide (2/3)',
    shortLabel: '2/3 · 16:9',
    cols: 8,
  },
  {
    id: 'md:col-span-2 lg:col-span-12 aspect-[21/9]',
    labelIt: 'Banner Intero (12/12)',
    labelEn: 'Full Banner (12/12)',
    shortLabel: '12/12 · 21:9',
    cols: 12,
  },
];

export const DEFAULT_GALLERY_ASPECT_CLASS = 'lg:col-span-4 aspect-[4/3]';

export function getGallerySizeLabel(aspectClass: string, isIt: boolean): string {
  const match = GALLERY_SIZE_OPTIONS.find((opt) => opt.id === aspectClass);
  if (match) return match.shortLabel;
  return isIt ? 'Personalizzata' : 'Custom';
}

export const gallerySlots: GallerySlot[] = [
  { id: 'gallery-1', slotNumber: 1, aspectClass: 'lg:col-span-7 aspect-[16/10]', imageUrl: shot5 },
  { id: 'gallery-2', slotNumber: 2, aspectClass: 'lg:col-span-5 aspect-[16/10]', imageUrl: shot1 },
  { id: 'gallery-3', slotNumber: 3, aspectClass: 'lg:col-span-4 aspect-[4/3]', imageUrl: shot2 },
  { id: 'gallery-4', slotNumber: 4, aspectClass: 'lg:col-span-4 aspect-[4/3]', imageUrl: shot3 },
  { id: 'gallery-5', slotNumber: 5, aspectClass: 'lg:col-span-4 aspect-[4/3]', imageUrl: shot4 },
];
