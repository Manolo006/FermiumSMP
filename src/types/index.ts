export type MemberRoleGroup = 'owner' | 'member' | 'trial';

export interface Member {
  id: string;
  name: string;
  roleGroup: MemberRoleGroup;
  uuid?: string;
  customImageUrl?: string;
}

export interface MemberStatTopBlock {
  id: string;
  label: string;
  count: number;
}

export type MemberStatBreakdownItem = MemberStatTopBlock;

export interface MemberStats {
  name: string;
  uuid?: string;
  playTimeHours: number;
  blocksMined: number;
  blocksPlaced: number;
  deaths: number;
  mobKills: number;
  distanceKm: number;
  carpetScore: number;
  bedrockRemoved?: number;
  topBlocks: MemberStatTopBlock[];
  topPlacedBlocks?: MemberStatTopBlock[];
  topKilledMobs?: MemberStatBreakdownItem[];
}

export interface StreamerCreator {
  memberId: string;
  name: string;
  roleGroup: MemberRoleGroup;
  /** Username del canale Twitch (es. 'manolo006') per controllo live automatico + iframe */
  twitchChannel?: string;
  /** Channel ID di YouTube (es. 'UCxxxxxxxx') o URL/handle del canale */
  youtubeChannelId?: string;
  youtubeUrl?: string;
  /** ID o URL di una live YouTube attiva (opzionale, per embed diretto) */
  youtubeLiveVideoId?: string;
  /** Username TikTok senza @ (es. 'manolo006') per i link diretti al profilo e alla live */
  tiktokUsername?: string;
}

export interface FeaturedVideo {
  id: string;
  slotNumber: number;
  title?: string;
  creatorName?: string;
  platform: 'youtube' | 'tiktok';
  /** Link completo YouTube (es. https://youtu.be/...) o TikTok; se vuoto mostra lo slot segnaposto */
  videoUrl?: string;
  dateLabel?: string;
}

export type ProjectCategoryKey =
  | 'all'
  | 'farms'
  | 'redstone'
  | 'infrastructure'
  | 'perimeters'
  | 'storage'
  | 'megabuilds';

export interface ProjectSlot {
  id: string;
  slotNumber: number;
  order?: number;
  category: Exclude<ProjectCategoryKey, 'all'>;
  coverImage?: string;
  titleIt: string;
  titleEn: string;
  descIt: string;
  descEn: string;
  status?: 'planned' | 'in-progress' | 'completed';
  version?: string;
  projectDate?: string;
  recordIt?: string;
  recordEn?: string;
  recordVersion?: string;
  recordDate?: string;
  recordSource?: string;
}

export interface GallerySlot {
  id: string;
  slotNumber: number;
  order?: number;
  aspectClass: string;
  imageUrl?: string;
  captionIt?: string; captionEn?: string;
}

export interface StatisticSlot {
  id: 'members' | 'projects' | 'farms' | 'worldAge';
  value: string;
  isPlaceholder: boolean;
}

export interface ServerOnlinePlayer {
  name: string;
  uuid?: string;
  isBot?: boolean;
}

export interface ServerStatusSample {
  ts: number;
  tps: number;
  mspt: number;
  players: number;
  bots?: number;
}

export interface LiveServerStatus {
  online: boolean;
  tps: number;
  mspt: number;
  msptMin?: number;
  msptMax?: number;
  playersOnline: number;
  botsOnline?: number;
  maxPlayers: number;
  players?: ServerOnlinePlayer[];
  version?: string;
  motd?: string;
  uptimeSeconds?: number;
  memoryUsedMb?: number;
  memoryMaxMb?: number;
  history?: ServerStatusSample[];
  updatedAtMs: number;
}

export type TimelineCategory =
  | 'launch'
  | 'version'
  | 'milestone'
  | 'perimeter'
  | 'farm'
  | 'build';

export interface TimelineEventItem {
  id: string;
  day: number;
  dateIso: string;
  title: string;
  titleEn?: string;
  subtitle?: string;
  subtitleEn?: string;
  category: TimelineCategory;
  isMajor: boolean;
  versionTag?: string;
  imageUrl?: string;
  createdAt?: number;
}
