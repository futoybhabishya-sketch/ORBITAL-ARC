import type { OMMJsonObject } from 'satellite.js';

export type OrbitCategory = 'LEO' | 'MEO' | 'GEO' | 'HEO';

export type DataFeedStatus = 'LIVE DATA' | 'SIMULATION' | 'DATA UNAVAILABLE';

export type OrbitLayerFilter = 'ALL' | 'LEO' | 'MEO' | 'GEO' | 'PADS';

export interface SatelliteRecord {
  id: string;
  noradId: number;
  name: string;
  objectId: string;
  epoch: string;
  orbitCategory: OrbitCategory;
  operator: string;
  verifiedStatus: string;
  inclinationDeg: number;
  meanMotionRevPerDay: number;
  eccentricity: number;
  dataOrigin: 'LIVE_CELESTRAK' | 'SIMULATED';
  omm?: OMMJsonObject;
  simParams?: {
    altitudeKm: number;
    raanDeg: number;
    phaseRad: number;
    angularSpeedRadPerSec: number;
  };
}

export interface PropagatedSatellite {
  record: SatelliteRecord;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number | null;
  velocityKmS: number | null;
  sceneRadius: number;
}

export interface SatelliteApiResponse {
  status: 'live' | 'unavailable';
  source: string;
  fetchedAt: string | null;
  count?: number;
  error?: string;
  satellites: Array<Omit<SatelliteRecord, 'id'>>;
}

export interface LayerVisibilityState {
  satellites: boolean;
  orbits: boolean;
  network: boolean;
  autoRotate: boolean;
}
