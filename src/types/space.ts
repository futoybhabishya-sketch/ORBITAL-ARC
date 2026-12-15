export type ApiConnectionMode = 'live' | 'cached' | 'fallback';

export type AlertWindowOption = 'T-1 Hour' | 'T-10 Mins' | 'Liftoff';

export type UnitSystem = 'metric' | 'imperial';

export interface LaunchStatus {
  id: number;
  name: string;
  abbrev: string;
  description?: string;
}

export interface RocketConfiguration {
  id?: number;
  full_name: string;
  name: string;
  variant?: string;
  family?: string;
  image_url?: string | null;
  length?: number | null;
  diameter?: number | null;
  leo_capacity?: number | null;
  gto_capacity?: number | null;
  launch_mass?: number | null;
  to_thrust?: number | null;
  maiden_flight?: string | null;
  successful_launches?: number | null;
  total_launch_count?: number | null;
  info_url?: string | null;
  wiki_url?: string | null;
}

export interface LaunchServiceProvider {
  id?: number;
  name: string;
  abbrev?: string;
  type?: string;
  country_code?: string;
  logo_url?: string | null;
  info_url?: string | null;
  wiki_url?: string | null;
}

export interface MissionOrbit {
  id?: number;
  name: string;
  abbrev: string;
}

export interface LaunchMission {
  id?: number;
  name: string;
  description?: string;
  type?: string;
  orbit?: MissionOrbit | null;
}

export interface LaunchPad {
  id?: number;
  name: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  wiki_url?: string | null;
  map_url?: string | null;
  location?: {
    id?: number;
    name: string;
    country_code?: string;
  } | null;
}

export interface MissionPatch {
  id?: number;
  name: string;
  image_url: string;
}

export interface LaunchVidUrl {
  url: string;
  title?: string;
  publisher?: string;
}

export interface LaunchInfoUrl {
  url: string;
  title?: string;
}

export interface LaunchItem {
  id: string;
  name: string;
  net: string;
  window_start?: string | null;
  window_end?: string | null;
  status: LaunchStatus;
  probability?: number | null;
  holdreason?: string | null;
  failreason?: string | null;
  image?: string | { image_url?: string } | null;
  infographic?: string | null;
  url?: string | null;
  slug?: string | null;
  rocket: {
    configuration: RocketConfiguration;
  };
  launch_service_provider: LaunchServiceProvider;
  mission?: LaunchMission | null;
  pad?: LaunchPad | null;
  mission_patches?: MissionPatch[];
  vidURLs?: LaunchVidUrl[];
  infoURLs?: LaunchInfoUrl[];
  isFallback?: boolean;
  _inclination?: string;
  _payloadMassKg?: number;
}

export interface NewsArticle {
  id: number | string;
  title: string;
  url: string;
  image_url?: string;
  news_site: string;
  summary: string;
  published_at: string;
  featured?: boolean;
  isFallback?: boolean;
}

export interface WatchlistEntry {
  id: string;
  name: string;
  rocket: string;
  agency: string;
  net: string;
  statusAbbrev: string;
  image: string;
  alertWindow: AlertWindowOption;
  note?: string;
  addedAt: string;
}

export interface TelemetryDataPoint {
  tPlusSec: number;
  label: string;
  altitudeKm: number;
  velocityKmS: number;
  downrangeKm: number;
  dynamicPressureKpa: number;
  stage: string;
}

export interface AgencyProfile {
  id: string;
  name: string;
  abbrev: string;
  country: string;
  founded: string;
  type: 'Government' | 'Commercial';
  headquarters: string;
  flagshipVehicles: string[];
  primaryPads: string[];
  focus: string;
  officialUrl: string;
}

export interface TimelineMilestone {
  id: string;
  year: string;
  title: string;
  agency: string;
  category: 'Historic' | 'Current' | 'Upcoming';
  orbitRegime: string;
  summary: string;
  vehicle: string;
}

export type DashboardPanelId =
  | 'overview'
  | 'orbital3d'
  | 'telemetry'
  | 'manifest'
  | 'comparison'
  | 'timeline'
  | 'news';

export interface DashboardPanelConfig {
  id: DashboardPanelId;
  label: string;
  visible: boolean;
}

export interface ApiSyncMeta {
  launchesMode: ApiConnectionMode;
  newsMode: ApiConnectionMode;
  lastSyncedAt: string | null;
  launchesError?: string;
  newsError?: string;
}
