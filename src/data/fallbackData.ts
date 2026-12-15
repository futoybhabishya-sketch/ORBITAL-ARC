import {
  AgencyProfile,
  LaunchItem,
  NewsArticle,
  TelemetryDataPoint,
  TimelineMilestone,
} from '../types/space';
import { ROCKET_FALLBACKS } from '../utils/formatters';

export function buildFallbackLaunches(): LaunchItem[] {
  const now = Date.now();
  const h = 3600 * 1000;
  const d = 24 * h;

  return [
    {
      id: 'oa-fb-1',
      name: 'Falcon 9 Block 5 | Starlink Group 14-8',
      net: new Date(now + 10 * h + 18 * 60000).toISOString(),
      window_start: new Date(now + 10 * h).toISOString(),
      window_end: new Date(now + 14 * h).toISOString(),
      status: {
        id: 1,
        name: 'Go for Launch',
        abbrev: 'Go',
        description:
          'Demonstration fallback schedule: Launch range weather favorable across Atlantic ascent corridor.',
      },
      probability: 92,
      holdreason: '',
      image: ROCKET_FALLBACKS.spacex,
      rocket: {
        configuration: {
          full_name: 'Falcon 9 Block 5',
          name: 'Falcon 9',
          variant: 'Block 5',
          image_url: ROCKET_FALLBACKS.falcon,
          leo_capacity: 22800,
          gto_capacity: 8300,
          length: 70,
          diameter: 3.7,
          to_thrust: 7607,
        },
      },
      launch_service_provider: {
        name: 'SpaceX',
        abbrev: 'SPX',
        country_code: 'USA',
        type: 'Commercial',
      },
      mission: {
        name: 'Starlink Group 14-8',
        description:
          'Batch of next-generation broadband satellites targeted to low-Earth orbit followed by autonomous first-stage booster recovery.',
        type: 'Communications',
        orbit: { name: 'Low Earth Orbit', abbrev: 'LEO' },
      },
      pad: {
        name: 'Launch Complex 39A',
        latitude: '28.608389',
        longitude: '-80.604333',
        location: { name: 'Kennedy Space Center, FL', country_code: 'USA' },
      },
      mission_patches: [],
      vidURLs: [{ url: 'https://www.youtube.com/watch?v=21X5lGlDOfg', title: 'Live Webcast' }],
      infoURLs: [{ url: 'https://www.spacex.com/launches/', title: 'SpaceX Launches' }],
      isFallback: true,
    },
    {
      id: 'oa-fb-2',
      name: 'LVM3 | Gaganyaan Orbital Qualification',
      net: new Date(now + 2 * d + 5 * h).toISOString(),
      window_start: new Date(now + 2 * d + 4.5 * h).toISOString(),
      window_end: new Date(now + 2 * d + 6.5 * h).toISOString(),
      status: {
        id: 1,
        name: 'Go for Launch',
        abbrev: 'Go',
        description: 'Demonstration fallback schedule: Human-rated LVM3 integrated at Sriharikota.',
      },
      probability: 88,
      holdreason: '',
      image: ROCKET_FALLBACKS.isro,
      rocket: {
        configuration: {
          full_name: 'LVM3 (GSLV Mk III)',
          name: 'LVM3',
          variant: 'HLVM3',
          image_url: ROCKET_FALLBACKS.isro,
          leo_capacity: 10000,
          gto_capacity: 4000,
          length: 43.5,
          diameter: 4.0,
        },
      },
      launch_service_provider: {
        name: 'Indian Space Research Organisation',
        abbrev: 'ISRO',
        country_code: 'IND',
        type: 'Government',
      },
      mission: {
        name: 'Gaganyaan Orbital Qualification',
        description:
          'Orbital qualification test validating crew escape systems, orbital life-support avionics, and splashdown recovery.',
        type: 'Human Spaceflight',
        orbit: { name: 'Low Earth Orbit', abbrev: 'LEO' },
      },
      pad: {
        name: 'Second Launch Pad (SLP)',
        latitude: '13.7199',
        longitude: '80.2304',
        location: { name: 'Satish Dhawan Space Centre, Sriharikota', country_code: 'IND' },
      },
      mission_patches: [],
      vidURLs: [],
      infoURLs: [{ url: 'https://www.isro.gov.in/', title: 'ISRO Official' }],
      isFallback: true,
    },
    {
      id: 'oa-fb-3',
      name: 'SLS Block 1 | Artemis Lunar Transit',
      net: new Date(now + 4 * d + 12 * h).toISOString(),
      window_start: new Date(now + 4 * d + 11 * h).toISOString(),
      window_end: new Date(now + 4 * d + 15 * h).toISOString(),
      status: {
        id: 1,
        name: 'Go for Launch',
        abbrev: 'Go',
        description: 'Demonstration fallback schedule: Cryogenic core stage chilldown nominal.',
      },
      probability: 85,
      holdreason: '',
      image: ROCKET_FALLBACKS.nasa,
      rocket: {
        configuration: {
          full_name: 'Space Launch System Block 1',
          name: 'SLS Block 1',
          variant: 'Block 1',
          image_url: ROCKET_FALLBACKS.nasa,
          leo_capacity: 95000,
          gto_capacity: 27000,
          length: 98.0,
          diameter: 8.4,
        },
      },
      launch_service_provider: {
        name: 'NASA',
        abbrev: 'NASA',
        country_code: 'USA',
        type: 'Government',
      },
      mission: {
        name: 'Artemis Lunar Free-Return',
        description:
          'Deep-space trajectory flight carrying the Orion crew vehicle on a cis-lunar free-return profile.',
        type: 'Lunar Exploration',
        orbit: { name: 'Trans-Lunar Injection', abbrev: 'TLI' },
      },
      pad: {
        name: 'Launch Complex 39B',
        latitude: '28.627222',
        longitude: '-80.620833',
        location: { name: 'Kennedy Space Center, FL', country_code: 'USA' },
      },
      mission_patches: [],
      vidURLs: [],
      infoURLs: [{ url: 'https://www.nasa.gov/artemis', title: 'NASA Artemis' }],
      isFallback: true,
    },
    {
      id: 'oa-fb-4',
      name: 'Electron | SynSAR Climate Constellation',
      net: new Date(now + 6 * d + 3 * h).toISOString(),
      window_start: new Date(now + 6 * d + 2 * h).toISOString(),
      window_end: new Date(now + 6 * d + 4 * h).toISOString(),
      status: {
        id: 1,
        name: 'Go for Launch',
        abbrev: 'Go',
        description: 'Demonstration fallback schedule: Māhia upper-level winds within envelope.',
      },
      probability: 94,
      holdreason: '',
      image: ROCKET_FALLBACKS.rocketlab,
      rocket: {
        configuration: {
          full_name: 'Rocket Lab Electron',
          name: 'Electron',
          variant: 'Curie',
          image_url: ROCKET_FALLBACKS.rocketlab,
          leo_capacity: 300,
          gto_capacity: null,
          length: 18.0,
          diameter: 1.2,
        },
      },
      launch_service_provider: {
        name: 'Rocket Lab',
        abbrev: 'RLAB',
        country_code: 'NZL',
        type: 'Commercial',
      },
      mission: {
        name: 'SynSAR Climate Mapper',
        description:
          'Dedicated small-launch mission deploying synthetic-aperture radar payloads into a sun-synchronous polar orbit.',
        type: 'Earth Science',
        orbit: { name: 'Sun-Synchronous Orbit', abbrev: 'SSO' },
      },
      pad: {
        name: 'Launch Complex 1B',
        latitude: '-39.2615',
        longitude: '177.8648',
        location: { name: 'Māhia Peninsula, New Zealand', country_code: 'NZL' },
      },
      mission_patches: [],
      vidURLs: [],
      infoURLs: [{ url: 'https://www.rocketlabusa.com/', title: 'Rocket Lab' }],
      isFallback: true,
    },
    {
      id: 'oa-fb-5',
      name: 'Ariane 64 | Galileo Navigation Batch',
      net: new Date(now + 9 * d + 16 * h).toISOString(),
      window_start: new Date(now + 9 * d + 15.5 * h).toISOString(),
      window_end: new Date(now + 9 * d + 17 * h).toISOString(),
      status: {
        id: 2,
        name: 'To Be Determined',
        abbrev: 'TBD',
        description: 'Demonstration fallback schedule: Fairing integration at Guiana Space Centre.',
      },
      probability: 80,
      holdreason: '',
      image: ROCKET_FALLBACKS.generic,
      rocket: {
        configuration: {
          full_name: 'Ariane 64',
          name: 'Ariane 6',
          variant: 'A64',
          image_url: ROCKET_FALLBACKS.generic,
          leo_capacity: 21650,
          gto_capacity: 11500,
          length: 63.0,
          diameter: 5.4,
        },
      },
      launch_service_provider: {
        name: 'Arianespace / ESA',
        abbrev: 'ESA',
        country_code: 'FRA',
        type: 'Commercial',
      },
      mission: {
        name: 'Galileo FOC Deployment',
        description:
          'Dual-satellite medium-Earth orbit constellation upgrade for precision timing and positioning.',
        type: 'Navigation',
        orbit: { name: 'Medium Earth Orbit', abbrev: 'MEO' },
      },
      pad: {
        name: 'ELA-4',
        latitude: '5.2602',
        longitude: '-52.7897',
        location: { name: 'Guiana Space Centre, Kourou', country_code: 'GUF' },
      },
      mission_patches: [],
      vidURLs: [],
      infoURLs: [{ url: 'https://www.esa.int/', title: 'ESA Portal' }],
      isFallback: true,
    },
    {
      id: 'oa-fb-6',
      name: 'Vulcan Centaur | Orbital Cargo Flight',
      net: new Date(now + 13 * d + 7 * h).toISOString(),
      window_start: new Date(now + 13 * d + 6.5 * h).toISOString(),
      window_end: new Date(now + 13 * d + 8 * h).toISOString(),
      status: {
        id: 8,
        name: 'On Hold',
        abbrev: 'Hold',
        description: 'Demonstration fallback schedule: Range telemetry calibration under review.',
      },
      probability: 76,
      holdreason: 'Upper-stage sensor calibration check at SLC-41.',
      image: ROCKET_FALLBACKS.falcon,
      rocket: {
        configuration: {
          full_name: 'Vulcan Centaur VC4S',
          name: 'Vulcan Centaur',
          variant: 'VC4S',
          image_url: ROCKET_FALLBACKS.falcon,
          leo_capacity: 27200,
          gto_capacity: 14400,
          length: 61.6,
          diameter: 5.4,
        },
      },
      launch_service_provider: {
        name: 'United Launch Alliance',
        abbrev: 'ULA',
        country_code: 'USA',
        type: 'Commercial',
      },
      mission: {
        name: 'Orbital Logistics Resupply',
        description:
          'Pressurized orbital cargo demonstration delivering research racks to low-Earth orbit.',
        type: 'Resupply',
        orbit: { name: 'Low Earth Orbit', abbrev: 'LEO' },
      },
      pad: {
        name: 'Space Launch Complex 41',
        latitude: '28.5834',
        longitude: '-80.5830',
        location: { name: 'Cape Canaveral Space Force Station, FL', country_code: 'USA' },
      },
      mission_patches: [],
      vidURLs: [],
      infoURLs: [{ url: 'https://www.ulalaunch.com/', title: 'ULA Missions' }],
      isFallback: true,
    },
  ];
}

export const FALLBACK_NEWS: NewsArticle[] = [
  {
    id: 'fb-news-1',
    news_site: 'Spaceflight Wire (Offline Backup)',
    published_at: new Date().toISOString(),
    title: 'Multi-pad cryogenic launch turnarounds sustain record orbital cadence',
    summary:
      'Demonstration backup article displayed while live Spaceflight News API v4 connectivity is unavailable.',
    url: 'https://www.spacenews.com',
    isFallback: true,
  },
  {
    id: 'fb-news-2',
    news_site: 'Orbital Dispatch (Offline Backup)',
    published_at: new Date(Date.now() - 3600000).toISOString(),
    title: 'Sun-synchronous climate observation constellations prepare polar orbital injections',
    summary:
      'Demonstration backup article displayed while live Spaceflight News API v4 connectivity is unavailable.',
    url: 'https://www.nasaspaceflight.com',
    isFallback: true,
  },
  {
    id: 'fb-news-3',
    news_site: 'Deep Space Network (Offline Backup)',
    published_at: new Date(Date.now() - 7200000).toISOString(),
    title: 'Optical laser relay payloads complete pre-integration environmental qualification',
    summary:
      'Demonstration backup article displayed while live Spaceflight News API v4 connectivity is unavailable.',
    url: 'https://www.esa.int',
    isFallback: true,
  },
];

/**
 * Generates a clearly labeled, physically plausible simulated two-stage orbital ascent
 * demonstration curve for educational visualization only. Never represented as live telemetry.
 */
export function generateSimulatedAscentProfile(
  orbitAbbrev: string = 'LEO'
): TelemetryDataPoint[] {
  const isDeep = ['GTO', 'TLI', 'GEO', 'HCO'].includes(orbitAbbrev.toUpperCase());
  const targetAlt = isDeep ? 310 : 225;
  const targetVel = isDeep ? 9.8 : 7.82;
  const steps = 22;
  const points: TelemetryDataPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i * 25; // T+0 to T+550s
    const norm = i / steps;
    const alt = Math.round(targetAlt * Math.pow(norm, 1.38) * 10) / 10;
    const vel = Math.round(targetVel * Math.pow(norm, 1.15) * 100) / 100;
    const downrange = Math.round(1850 * Math.pow(norm, 1.75));
    // Max-Q peaks around T+75s
    const qCurve = Math.exp(-Math.pow((t - 75) / 36, 2));
    const dynamicPressureKpa = Math.round(32.5 * qCurve * 10) / 10;

    let stage = 'Pre-Ignition';
    if (t === 0) stage = 'Liftoff';
    else if (t < 75) stage = 'Stage 1 Ascent';
    else if (t === 75) stage = 'Max-Q';
    else if (t < 150) stage = 'Stage 1 Burn';
    else if (t < 175) stage = 'MECO / Stage Sep';
    else if (t < 225) stage = 'Fairing Jettison';
    else if (t < 525) stage = 'Stage 2 Orbital Burn';
    else stage = 'SECO / Orbital Insertion';

    points.push({
      tPlusSec: t,
      label: `T+${t}s`,
      altitudeKm: alt,
      velocityKmS: vel,
      downrangeKm: downrange,
      dynamicPressureKpa,
      stage,
    });
  }
  return points;
}

export const SPACE_AGENCIES: AgencyProfile[] = [
  {
    id: 'nasa',
    name: 'National Aeronautics and Space Administration',
    abbrev: 'NASA',
    country: 'United States',
    founded: '1958',
    type: 'Government',
    headquarters: 'Washington, D.C., USA',
    flagshipVehicles: ['SLS Block 1', 'SLS Block 1B', 'Commercial Crew'],
    primaryPads: ['Kennedy Space Center LC-39B', 'Vandenberg SLC-2'],
    focus: 'Deep space exploration, Artemis lunar architecture, Earth science, and astrophysics.',
    officialUrl: 'https://www.nasa.gov/',
  },
  {
    id: 'isro',
    name: 'Indian Space Research Organisation',
    abbrev: 'ISRO',
    country: 'India',
    founded: '1969',
    type: 'Government',
    headquarters: 'Bengaluru, India',
    flagshipVehicles: ['LVM3 (HLVM3)', 'PSLV', 'SSLV', 'GSLV Mk II'],
    primaryPads: ['Satish Dhawan Space Centre FLP & SLP', 'Kulasekarapattinam'],
    focus: 'Cost-effective orbital access, Gaganyaan human spaceflight, lunar & solar exploration.',
    officialUrl: 'https://www.isro.gov.in/',
  },
  {
    id: 'spacex',
    name: 'Space Exploration Technologies Corp.',
    abbrev: 'SpaceX',
    country: 'United States',
    founded: '2002',
    type: 'Commercial',
    headquarters: 'Hawthorne / Starbase, USA',
    flagshipVehicles: ['Falcon 9 Block 5', 'Falcon Heavy', 'Starship / Super Heavy'],
    primaryPads: ['KSC LC-39A', 'CCSFS SLC-40', 'Vandenberg SLC-4E', 'Starbase OLP'],
    focus: 'Rapidly reusable orbital boosters, global broadband constellations, and heavy-lift Mars/lunar transport.',
    officialUrl: 'https://www.spacex.com/',
  },
  {
    id: 'esa',
    name: 'European Space Agency',
    abbrev: 'ESA',
    country: 'Europe (22 Member States)',
    founded: '1975',
    type: 'Government',
    headquarters: 'Paris, France',
    flagshipVehicles: ['Ariane 6 (A62 / A64)', 'Vega-C'],
    primaryPads: ['Guiana Space Centre ELA-4 & ELV'],
    focus: 'Autonomous European launch access, Galileo navigation, Copernicus climate monitoring, planetary science.',
    officialUrl: 'https://www.esa.int/',
  },
  {
    id: 'rocketlab',
    name: 'Rocket Lab',
    abbrev: 'RLAB',
    country: 'United States / New Zealand',
    founded: '2006',
    type: 'Commercial',
    headquarters: 'Long Beach, CA, USA',
    flagshipVehicles: ['Electron', 'HASTE', 'Neutron (in development)'],
    primaryPads: ['Māhia Launch Complex 1 (NZ)', 'Wallops LC-2 & LC-3 (USA)'],
    focus: 'Dedicated small-satellite orbital delivery, responsive launch, and medium-lift reusable boosters.',
    officialUrl: 'https://www.rocketlabusa.com/',
  },
  {
    id: 'cnsa',
    name: 'China National Space Administration / CASC',
    abbrev: 'CNSA',
    country: 'China',
    founded: '1993',
    type: 'Government',
    headquarters: 'Beijing, China',
    flagshipVehicles: ['Long March 5 / 5B', 'Long March 7', 'Long March 3B', 'Long March 2F'],
    primaryPads: ['Wenchang', 'Jiuquan', 'Xichang', 'Taiyuan'],
    focus: 'Tiangong orbital station operations, lunar sample return, planetary probes, and navigation.',
    officialUrl: 'https://www.cnsa.gov.cn/',
  },
  {
    id: 'ula',
    name: 'United Launch Alliance',
    abbrev: 'ULA',
    country: 'United States',
    founded: '2006',
    type: 'Commercial',
    headquarters: 'Centennial, CO, USA',
    flagshipVehicles: ['Vulcan Centaur', 'Atlas V'],
    primaryPads: ['Cape Canaveral SLC-41', 'Vandenberg SLC-3E'],
    focus: 'High-energy national security, scientific interplanetary trajectories, and precision direct-GEO insertions.',
    officialUrl: 'https://www.ulalaunch.com/',
  },
  {
    id: 'blueorigin',
    name: 'Blue Origin',
    abbrev: 'BO',
    country: 'United States',
    founded: '2000',
    type: 'Commercial',
    headquarters: 'Kent, WA, USA',
    flagshipVehicles: ['New Glenn', 'New Shepard'],
    primaryPads: ['Cape Canaveral LC-36', 'Corn Ranch (West Texas)'],
    focus: 'Reusable heavy-lift methalox propulsion (BE-4), orbital infrastructure, and lunar landers.',
    officialUrl: 'https://www.blueorigin.com/',
  },
];

export const HISTORICAL_TIMELINE: TimelineMilestone[] = [
  {
    id: 'hist-1957',
    year: '1957',
    title: 'Sputnik 1 — First Artificial Earth Satellite',
    agency: 'Soviet Space Program',
    category: 'Historic',
    orbitRegime: 'LEO',
    vehicle: 'Sputnik 8K71PS',
    summary: 'Opened the Space Age with the first human-made spacecraft placed into elliptical low-Earth orbit.',
  },
  {
    id: 'hist-1969',
    year: '1969',
    title: 'Apollo 11 — First Crewed Lunar Landing',
    agency: 'NASA',
    category: 'Historic',
    orbitRegime: 'Lunar',
    vehicle: 'Saturn V',
    summary: 'Demonstrated heavy-lift cryogenic propulsion, lunar orbit rendezvous, and safe crew return.',
  },
  {
    id: 'hist-1981',
    year: '1981',
    title: 'STS-1 Columbia — Reusable Orbital Spaceplane',
    agency: 'NASA',
    category: 'Historic',
    orbitRegime: 'LEO',
    vehicle: 'Space Shuttle',
    summary: 'Pioneered winged orbital reentry and reusable main engines across 135 shuttle missions.',
  },
  {
    id: 'hist-2015',
    year: '2015',
    title: 'Orbital-Class Booster Propulsive Landing',
    agency: 'SpaceX',
    category: 'Historic',
    orbitRegime: 'LEO',
    vehicle: 'Falcon 9 FT',
    summary: 'First successful vertical propulsive recovery of an orbital rocket first stage at Landing Zone 1.',
  },
  {
    id: 'hist-2023',
    year: '2023',
    title: 'Chandrayaan-3 — Lunar South Pole Soft Landing',
    agency: 'ISRO',
    category: 'Historic',
    orbitRegime: 'Lunar',
    vehicle: 'LVM3 M4',
    summary: 'First precision soft landing near the lunar south polar region, advancing in-situ lunar surface science.',
  },
];
