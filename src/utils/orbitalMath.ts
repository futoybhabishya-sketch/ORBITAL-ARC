import * as THREE from 'three';
import {
  degreesLat,
  degreesLong,
  eciToEcf,
  eciToGeodetic,
  gstime,
  jday,
  json2satrec,
  propagate,
  sunPos,
  type OMMJsonObject,
  type SatRec,
} from 'satellite.js';
import { OrbitCategory, PropagatedSatellite, SatelliteRecord } from '../types/satellite';

export const EARTH_RADIUS_UNITS = 1.65;

export function latLonToVector3(
  latDeg: number,
  lonDeg: number,
  radius: number,
  target: THREE.Vector3
): THREE.Vector3 {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  target.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return target;
}

/**
 * Maps real physical altitude (km) to visually legible 3D orbital shell radii
 * while preserving LEO < MEO < GEO ordering. True physical altitude (km) is always
 * preserved separately for telemetry inspection.
 */
export function altitudeKmToSceneRadius(altitudeKm: number): number {
  const safeAlt = Math.max(160, altitudeKm);
  if (safeAlt <= 2200) {
    // LEO: 1.80 -> 2.10
    return EARTH_RADIUS_UNITS + 0.15 + ((safeAlt - 160) / 2040) * 0.30;
  }
  if (safeAlt <= 24000) {
    // MEO: 2.14 -> 2.66
    return EARTH_RADIUS_UNITS + 0.49 + ((safeAlt - 2200) / 21800) * 0.52;
  }
  // GEO / HEO: 2.74 -> 3.05
  return EARTH_RADIUS_UNITS + 1.09 + Math.min(1, (safeAlt - 24000) / 14000) * 0.31;
}

export function computeRealSunDirection(date: Date, target: THREE.Vector3): THREE.Vector3 {
  try {
    const jd = jday(date);
    const { rsun } = sunPos(jd);
    const gmst = gstime(date);
    const ecf = eciToEcf(rsun, gmst);
    const r = Math.hypot(ecf.x, ecf.y, ecf.z) || 1;
    const sunLat = Math.asin(THREE.MathUtils.clamp(ecf.z / r, -1, 1)) * (180 / Math.PI);
    const sunLon = Math.atan2(ecf.y, ecf.x) * (180 / Math.PI);
    return latLonToVector3(sunLat, sunLon, 1, target).normalize();
  } catch {
    return target.set(0.75, 0.3, 0.58).normalize();
  }
}

export function buildSatRecFromRecord(record: SatelliteRecord): SatRec | null {
  if (!record.omm) return null;
  try {
    const omm: OMMJsonObject = {
      ...record.omm,
      ELEMENT_SET_NO: record.omm.ELEMENT_SET_NO ?? 999,
      BSTAR: record.omm.BSTAR ?? 0,
      MEAN_MOTION_DOT: record.omm.MEAN_MOTION_DOT ?? 0,
      MEAN_MOTION_DDOT: record.omm.MEAN_MOTION_DDOT ?? 0,
    };
    const satrec = json2satrec(omm);
    return satrec.error === 0 ? satrec : null;
  } catch {
    return null;
  }
}

export function propagateSatelliteAtDate(
  record: SatelliteRecord,
  satrec: SatRec | null,
  date: Date,
  elapsedSec: number
): PropagatedSatellite | null {
  if (record.dataOrigin === 'LIVE_CELESTRAK' && satrec) {
    const pv = propagate(satrec, date);
    if (!pv || !pv.position || typeof pv.position === 'boolean') return null;

    const gmst = gstime(date);
    const geo = eciToGeodetic(pv.position, gmst);
    const latitudeDeg = degreesLat(geo.latitude);
    const longitudeDeg = degreesLong(geo.longitude);
    const altitudeKm = Number.isFinite(geo.height) ? geo.height : null;
    if (altitudeKm === null || !Number.isFinite(latitudeDeg) || !Number.isFinite(longitudeDeg)) {
      return null;
    }

    let velocityKmS: number | null = null;
    if (pv.velocity && typeof pv.velocity !== 'boolean') {
      const speed = Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z);
      if (Number.isFinite(speed)) velocityKmS = speed;
    }

    return {
      record,
      latitudeDeg,
      longitudeDeg,
      altitudeKm,
      velocityKmS,
      sceneRadius: altitudeKmToSceneRadius(altitudeKm),
    };
  }

  // Illustrative simulation fallback kinematics
  if (record.simParams) {
    const { altitudeKm, raanDeg, phaseRad, angularSpeedRadPerSec } = record.simParams;
    const inclRad = THREE.MathUtils.degToRad(record.inclinationDeg);
    const raanRad = THREE.MathUtils.degToRad(raanDeg);
    const u = phaseRad + elapsedSec * angularSpeedRadPerSec;

    const x0 = Math.cos(u);
    const y0 = Math.sin(u) * Math.sin(inclRad);
    const z0 = Math.sin(u) * Math.cos(inclRad);

    const x = x0 * Math.cos(raanRad) - z0 * Math.sin(raanRad);
    const y = y0;
    const z = x0 * Math.sin(raanRad) + z0 * Math.cos(raanRad);

    const latitudeDeg = Math.asin(THREE.MathUtils.clamp(y, -1, 1)) * (180 / Math.PI);
    const longitudeDeg = Math.atan2(z, -x) * (180 / Math.PI) - 180;
    const wrappedLon = ((longitudeDeg + 540) % 360) - 180;

    return {
      record,
      latitudeDeg,
      longitudeDeg: wrappedLon,
      altitudeKm: null, // Never fabricate verified altitude on simulated demo nodes
      velocityKmS: null,
      sceneRadius: altitudeKmToSceneRadius(altitudeKm),
    };
  }

  return null;
}

export function sampleOrbitTrajectoryPoints(
  record: SatelliteRecord,
  satrec: SatRec | null,
  referenceDate: Date,
  segments = 96
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const tmp = new THREE.Vector3();

  if (record.dataOrigin === 'LIVE_CELESTRAK' && satrec) {
    const periodMinutes = 1440 / Math.max(0.2, record.meanMotionRevPerDay);
    const periodMs = Math.min(periodMinutes, 1440) * 60 * 1000;
    const gmstRef = gstime(referenceDate);

    for (let i = 0; i <= segments; i++) {
      const sampleDate = new Date(referenceDate.getTime() + (i / segments) * periodMs);
      const pv = propagate(satrec, sampleDate);
      if (!pv || !pv.position || typeof pv.position === 'boolean') continue;
      // Use reference GMST so the orbital ring represents the instantaneous inertial orbital plane in scene space
      const geo = eciToGeodetic(pv.position, gmstRef);
      const lat = degreesLat(geo.latitude);
      const lon = degreesLong(geo.longitude);
      const alt = Number.isFinite(geo.height) ? geo.height : 550;
      latLonToVector3(lat, lon, altitudeKmToSceneRadius(alt), tmp);
      pts.push(tmp.clone());
    }
    return pts;
  }

  if (record.simParams) {
    const r = altitudeKmToSceneRadius(record.simParams.altitudeKm);
    const inclRad = THREE.MathUtils.degToRad(record.inclinationDeg);
    const raanRad = THREE.MathUtils.degToRad(record.simParams.raanDeg);
    for (let i = 0; i <= segments; i++) {
      const u = (i / segments) * Math.PI * 2;
      const x0 = r * Math.cos(u);
      const y0 = r * Math.sin(u) * Math.sin(inclRad);
      const z0 = r * Math.sin(u) * Math.cos(inclRad);
      const x = x0 * Math.cos(raanRad) - z0 * Math.sin(raanRad);
      const z = x0 * Math.sin(raanRad) + z0 * Math.cos(raanRad);
      pts.push(new THREE.Vector3(x, y0, z));
    }
  }

  return pts;
}

export function buildSimulatedConstellation(): SatelliteRecord[] {
  const shells: Array<{
    prefix: string;
    category: OrbitCategory;
    count: number;
    altitudeKm: number;
    inclinationDeg: number;
    speed: number;
  }> = [
    {
      prefix: 'DEMO-LEO-ALPHA',
      category: 'LEO',
      count: 14,
      altitudeKm: 540,
      inclinationDeg: 53.0,
      speed: 0.14,
    },
    {
      prefix: 'DEMO-LEO-POLAR',
      category: 'LEO',
      count: 10,
      altitudeKm: 780,
      inclinationDeg: 97.6,
      speed: 0.11,
    },
    {
      prefix: 'DEMO-MEO-NAV',
      category: 'MEO',
      count: 10,
      altitudeKm: 20200,
      inclinationDeg: 55.0,
      speed: 0.055,
    },
    {
      prefix: 'DEMO-GEO-RELAY',
      category: 'GEO',
      count: 8,
      altitudeKm: 35786,
      inclinationDeg: 2.5,
      speed: 0.025,
    },
  ];

  const list: SatelliteRecord[] = [];
  let seq = 1;
  shells.forEach((shell) => {
    for (let i = 0; i < shell.count; i++) {
      const planeIdx = i % 3;
      const raanDeg = planeIdx * 120 + (shell.category === 'MEO' ? 40 : 0);
      const phaseRad = (i / shell.count) * Math.PI * 2;
      list.push({
        id: `sim-${seq}`,
        noradId: 99000 + seq,
        name: `${shell.prefix}-${String(i + 1).padStart(2, '0')} (Simulated)`,
        objectId: 'SIMULATED-DEMO',
        epoch: new Date().toISOString(),
        orbitCategory: shell.category,
        operator: 'Simulated Orbital Model',
        verifiedStatus: 'Simulated Demonstration Node (Not Live)',
        inclinationDeg: shell.inclinationDeg,
        meanMotionRevPerDay: shell.category === 'LEO' ? 15.1 : shell.category === 'MEO' ? 2.0 : 1.0,
        eccentricity: 0.001,
        dataOrigin: 'SIMULATED',
        simParams: {
          altitudeKm: shell.altitudeKm,
          raanDeg,
          phaseRad,
          angularSpeedRadPerSec: shell.speed,
        },
      });
      seq++;
    }
  });
  return list;
}

export function getOrbitCategoryColorHex(category: OrbitCategory): number {
  switch (category) {
    case 'LEO':
      return 0x38bdf8; // Electric cyan
    case 'MEO':
      return 0x60a5fa; // Electric cobalt blue
    case 'GEO':
      return 0x34d399; // Orbital emerald
    case 'HEO':
      return 0xfbbf24; // Amber elliptical
  }
}
