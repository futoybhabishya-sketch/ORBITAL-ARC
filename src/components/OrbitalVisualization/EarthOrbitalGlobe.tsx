import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { type SatRec } from 'satellite.js';
import {
  AlertTriangle,
  Crosshair,
  Eye,
  EyeOff,
  Globe2,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Satellite,
  Share2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { fetchLiveSatellites } from '../../services/satelliteApi';
import {
  DataFeedStatus,
  LayerVisibilityState,
  OrbitLayerFilter,
  PropagatedSatellite,
  SatelliteRecord,
} from '../../types/satellite';
import { LaunchItem } from '../../types/space';
import { getEstimatedInclinationDeg, getMissionTitle } from '../../utils/formatters';
import {
  buildSatRecFromRecord,
  buildSimulatedConstellation,
  computeRealSunDirection,
  EARTH_RADIUS_UNITS,
  getOrbitCategoryColorHex,
  latLonToVector3,
  propagateSatelliteAtDate,
  sampleOrbitTrajectoryPoints,
} from '../../utils/orbitalMath';
import { createAtmosphereHaloMaterial, createEarthPbrMaterial } from './earthShaders';
import { createEarthTextureBundle } from './earthTextures';
import { SatelliteInfoPanel } from './SatelliteInfoPanel';

interface EarthOrbitalGlobeProps {
  launches: LaunchItem[];
  selectedLaunch: LaunchItem | null;
  nowMs?: number;
  focusPadNonce?: number;
  onSelectLaunch: (launch: LaunchItem) => void;
  onInspectMission?: (launch: LaunchItem) => void;
}

interface PadNodeRuntime {
  launch: LaunchItem;
  lat: number;
  lon: number;
  padName: string;
  mesh: THREE.Mesh;
  stem: THREE.Line;
  position: THREE.Vector3;
}

interface SatNodeRuntime {
  record: SatelliteRecord;
  satrec: SatRec | null;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  orbitLine: THREE.Line;
  baseColorHex: number;
  latestPropagated: PropagatedSatellite | null;
  worldPosition: THREE.Vector3;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 1.55, 5.75);
const FOCUS_CAMERA_DIST = 3.25;
const MIN_CAMERA_DIST = 2.45;
const MAX_CAMERA_DIST = 11.5;

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpSunDir = new THREE.Vector3();

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Pending';
  return (
    d.toLocaleTimeString('en-US', {
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' UTC'
  );
}

export const EarthOrbitalGlobe: React.FC<EarthOrbitalGlobeProps> = ({
  launches,
  selectedLaunch,
  nowMs,
  focusPadNonce = 0,
  onSelectLaunch,
  onInspectMission,
}) => {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { playCue } = useMissionAudio();
  const playCueRef = useRef(playCue);
  playCueRef.current = playCue;

  const [feedMode, setFeedMode] = useState<'LIVE' | 'SIMULATION'>('LIVE');
  const [feedStatus, setFeedStatus] = useState<DataFeedStatus>('DATA UNAVAILABLE');
  const [feedSource, setFeedSource] = useState<string>('CelesTrak GP/OMM');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [isFeedLoading, setIsFeedLoading] = useState<boolean>(true);
  const [liveCatalog, setLiveCatalog] = useState<SatelliteRecord[]>([]);

  const [layerFilter, setLayerFilter] = useState<OrbitLayerFilter>('ALL');
  const [visibility, setVisibility] = useState<LayerVisibilityState>({
    satellites: true,
    orbits: true,
    network: true,
    autoRotate: true,
  });
  const [showLaunchArc, setShowLaunchArc] = useState<boolean>(true);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [networkLinkCount, setNetworkLinkCount] = useState(0);

  const [selectedSatId, setSelectedSatId] = useState<string | null>(null);
  const [selectedSatInfo, setSelectedSatInfo] = useState<PropagatedSatellite | null>(null);
  const [activeSelectionKind, setActiveSelectionKind] = useState<'satellite' | 'pad' | null>(null);

  const [hoveredItem, setHoveredItem] = useState<{
    title: string;
    subtitle: string;
    meta: string;
    x: number;
    y: number;
  } | null>(null);

  const simulatedCatalog = useMemo(() => buildSimulatedConstellation(), []);
  const activeSatellites = useMemo(
    () => (feedMode === 'LIVE' ? liveCatalog : simulatedCatalog),
    [feedMode, liveCatalog, simulatedCatalog]
  );

  // Refs for stable WebGL loop access without tearing down canvas on UI state changes
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const cameraTargetPosRef = useRef<THREE.Vector3 | null>(null);
  const cameraGoalLookRef = useRef<THREE.Vector3 | null>(null);
  const satNodesRef = useRef<SatNodeRuntime[]>([]);
  const padNodesRef = useRef<PadNodeRuntime[]>([]);
  const launchArcLineRef = useRef<THREE.Line | null>(null);
  const launchArcTipRef = useRef<THREE.Mesh | null>(null);
  const padHaloRingRef = useRef<THREE.Mesh | null>(null);

  const selectedLaunchIdRef = useRef<string | null>(selectedLaunch?.id || null);
  selectedLaunchIdRef.current = selectedLaunch?.id || null;
  const selectedSatIdRef = useRef<string | null>(selectedSatId);
  selectedSatIdRef.current = selectedSatId;
  const layerFilterRef = useRef<OrbitLayerFilter>(layerFilter);
  layerFilterRef.current = layerFilter;
  const visibilityRef = useRef<LayerVisibilityState>(visibility);
  visibilityRef.current = visibility;
  const showLaunchArcRef = useRef<boolean>(showLaunchArc);
  showLaunchArcRef.current = showLaunchArc;

  const onSelectLaunchRef = useRef(onSelectLaunch);
  onSelectLaunchRef.current = onSelectLaunch;

  const loadSatellites = useCallback(async (forceRefresh = false, signal?: AbortSignal) => {
    setIsFeedLoading(true);
    setFeedError(null);
    try {
      const res = await fetchLiveSatellites(forceRefresh, signal);
      if (res.status === 'LIVE DATA' && res.satellites.length > 0) {
        setLiveCatalog(res.satellites);
        setFeedStatus('LIVE DATA');
        setFeedSource(res.source);
        setLastUpdatedAt(res.fetchedAt);
        setFeedError(null);
        if (forceRefresh) playCueRef.current('data-refresh');
      } else {
        setLiveCatalog([]);
        setFeedStatus('DATA UNAVAILABLE');
        setFeedSource(res.source);
        setFeedError(res.error || 'Unable to retrieve live orbital catalog.');
        if (forceRefresh) playCueRef.current('api-error');
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setFeedStatus('DATA UNAVAILABLE');
        setFeedError('Satellite data connection interrupted.');
        if (forceRefresh) playCueRef.current('api-error');
      }
    } finally {
      setIsFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadSatellites(false, controller.signal);
    const interval = window.setInterval(() => {
      loadSatellites(true);
    }, 5 * 60 * 1000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [loadSatellites]);

  // Keep status badge strictly truthful when toggling Live vs Simulation
  const effectiveStatus: DataFeedStatus =
    feedMode === 'SIMULATION' ? 'SIMULATION' : feedStatus;

  // Periodic UI readout refresh for currently selected satellite
  useEffect(() => {
    if (!selectedSatId || activeSelectionKind !== 'satellite') return;
    const timer = window.setInterval(() => {
      const node = satNodesRef.current.find((n) => n.record.id === selectedSatId);
      if (node?.latestPropagated) {
        setSelectedSatInfo({ ...node.latestPropagated });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedSatId, activeSelectionKind]);

  // Native Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Main Three.js Scene Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setSceneReady(false);
    setWebglError(null);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!probeGl) {
      setWebglError('WebGL is unavailable in this browser environment.');
      return;
    }

    const isSoftwareGl = (() => {
      const ext = probeGl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probeGl.RENDERER;
      const gpu = String(probeGl.getParameter(param));
      probeGl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('Failed to initialize 3D WebGL context.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D graphics context was interrupted. Reload or reset the viewport.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x02050c);
    scene.fog = new THREE.FogExp2(0x02050c, 0.022);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    camera.position.copy(DEFAULT_CAMERA_POS);
    cameraRef.current = camera;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !prefersReducedMotion;
    controls.dampingFactor = 0.06;
    controls.minDistance = MIN_CAMERA_DIST;
    controls.maxDistance = MAX_CAMERA_DIST;
    controls.enablePan = true;
    controls.rotateSpeed = 0.68;
    controls.zoomSpeed = 0.85;
    controls.autoRotateSpeed = 0.55;
    controlsRef.current = controls;

    // Cancel camera focus flight if user manually grabs controls
    const onControlStart = () => {
      cameraTargetPosRef.current = null;
      cameraGoalLookRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // Real-time Solar Vector & Studio Space Lighting
    computeRealSunDirection(new Date(), _tmpSunDir);

    const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x050b16, 0.42);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff8eb, 2.35);
    sunLight.position.copy(_tmpSunDir).multiplyScalar(14);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.copy(_tmpSunDir).multiplyScalar(-10);
    scene.add(rimLight);

    // Procedural Textures
    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    const textures = createEarthTextureBundle(maxAniso, !isSoftwareGl);

    // Subtle Multi-Spectral Starfield (720 stars)
    const starCount = 720;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xe2f1ff),
      new THREE.Color(0xbae6fd),
      new THREE.Color(0xffffff),
      new THREE.Color(0xfef3c7),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 20 + Math.random() * 26;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);

      const c = palette[i % palette.length];
      const bright = 0.5 + Math.random() * 0.5;
      starColors[i * 3] = c.r * bright;
      starColors[i * 3 + 1] = c.g * bright;
      starColors[i * 3 + 2] = c.b * bright;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.22,
      map: textures.glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Earth System Group (ECEF fixed so real-time SGP4 lat/lon + pad coordinates stay aligned)
    const earthGroup = new THREE.Group();
    scene.add(earthGroup);

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS_UNITS, 64, 48);
    const { material: earthMat, uniforms: earthUniforms } = createEarthPbrMaterial({
      dayMap: textures.dayMap,
      nightMap: textures.nightMap,
      roughnessMap: textures.roughnessMap,
      bumpMap: textures.bumpMap,
      sunDirection: _tmpSunDir,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthGroup.add(earthMesh);

    // Cloud Canopy Layer
    const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS_UNITS * 1.013, 56, 42);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: textures.cloudMap,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      roughness: 0.95,
      metalness: 0.0,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.renderOrder = 2;
    earthGroup.add(cloudMesh);

    // Atmospheric Fresnel Glow Shell
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS_UNITS * 1.075, 56, 42);
    const atmoMat = createAtmosphereHaloMaterial(_tmpSunDir);
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    atmoMesh.renderOrder = 3;
    earthGroup.add(atmoMesh);

    // Subtle Geodesic Equatorial Grid Ring
    const eqPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      eqPts.push(new THREE.Vector3(Math.cos(a) * (EARTH_RADIUS_UNITS + 0.06), 0, Math.sin(a) * (EARTH_RADIUS_UNITS + 0.06)));
    }
    const eqGeo = new THREE.BufferGeometry().setFromPoints(eqPts);
    const eqMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
    });
    const eqLine = new THREE.LineLoop(eqGeo, eqMat);
    earthGroup.add(eqLine);

    // Launch Pad Pins on Earth Surface
    const padPinGeo = new THREE.SphereGeometry(0.032, 14, 14);
    const padNodes: PadNodeRuntime[] = [];
    const seenPads = new Set<string>();

    launches.slice(0, 14).forEach((launch) => {
      const lat = parseFloat(String(launch.pad?.latitude ?? ''));
      const lon = parseFloat(String(launch.pad?.longitude ?? ''));
      if (Number.isNaN(lat) || Number.isNaN(lon)) return;
      const key = `${lat.toFixed(2)},${lon.toFixed(2)}-${launch.id}`;
      if (seenPads.has(key)) return;
      seenPads.add(key);

      const padPos = latLonToVector3(lat, lon, EARTH_RADIUS_UNITS + 0.025, new THREE.Vector3());
      const topPos = latLonToVector3(lat, lon, EARTH_RADIUS_UNITS + 0.11, new THREE.Vector3());

      const mat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.6,
        roughness: 0.3,
        metalness: 0.4,
      });
      const pinMesh = new THREE.Mesh(padPinGeo, mat);
      pinMesh.position.copy(padPos);
      pinMesh.layers.enable(1);
      pinMesh.userData = { kind: 'pad', id: launch.id };
      earthGroup.add(pinMesh);

      const stemGeo = new THREE.BufferGeometry().setFromPoints([padPos.clone(), topPos]);
      const stemMat = new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.55,
      });
      const stemLine = new THREE.Line(stemGeo, stemMat);
      earthGroup.add(stemLine);

      padNodes.push({
        launch,
        lat,
        lon,
        padName: launch.pad?.name || 'Launch Complex',
        mesh: pinMesh,
        stem: stemLine,
        position: padPos.clone(),
      });
    });
    padNodesRef.current = padNodes;

    // Active Launch Complex Beacon Ring & Simulated Ascent Arc
    const padHaloGeo = new THREE.RingGeometry(0.055, 0.082, 28);
    const padHaloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const padHaloRing = new THREE.Mesh(padHaloGeo, padHaloMat);
    padHaloRing.visible = false;
    earthGroup.add(padHaloRing);
    padHaloRingRef.current = padHaloRing;

    const launchArcGeo = new THREE.BufferGeometry();
    const launchArcMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const launchArcLine = new THREE.Line(launchArcGeo, launchArcMat);
    launchArcLine.visible = false;
    launchArcLine.frustumCulled = false;
    earthGroup.add(launchArcLine);
    launchArcLineRef.current = launchArcLine;

    const arcTipGeo = new THREE.OctahedronGeometry(0.028, 0);
    const arcTipMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.0,
    });
    const launchArcTip = new THREE.Mesh(arcTipGeo, arcTipMat);
    launchArcTip.visible = false;
    earthGroup.add(launchArcTip);
    launchArcTipRef.current = launchArcTip;

    // Satellite Constellation Nodes & Orbital Rings
    const satCoreGeo = new THREE.OctahedronGeometry(0.026, 0);
    const satHitGeo = new THREE.SphereGeometry(0.09, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const satNodes: SatNodeRuntime[] = [];

    const nowDate = new Date();
    activeSatellites.forEach((record, idx) => {
      const satrec = record.dataOrigin === 'LIVE_CELESTRAK' ? buildSatRecFromRecord(record) : null;
      const initialProp = propagateSatelliteAtDate(record, satrec, nowDate, 0);
      if (!initialProp) return;

      const baseHex = getOrbitCategoryColorHex(record.orbitCategory);
      const group = new THREE.Group();
      latLonToVector3(
        initialProp.latitudeDeg,
        initialProp.longitudeDeg,
        initialProp.sceneRadius,
        group.position
      );

      const coreMat = new THREE.MeshStandardMaterial({
        color: baseHex,
        emissive: baseHex,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.75,
      });
      const coreMesh = new THREE.Mesh(satCoreGeo, coreMat);
      group.add(coreMesh);

      const haloMat = new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: baseHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.setScalar(0.16);
      group.add(haloSprite);

      const hitMesh = new THREE.Mesh(satHitGeo, hitMat);
      hitMesh.layers.enable(1);
      hitMesh.userData = { kind: 'satellite', id: record.id };
      group.add(hitMesh);

      earthGroup.add(group);

      // Build orbital trajectory path for first 28 diverse satellites + always build lazily if needed
      const pts = sampleOrbitTrajectoryPoints(record, satrec, nowDate, idx < 30 ? 88 : 64);
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: baseHex,
        transparent: true,
        opacity: idx < 22 ? 0.22 : 0.08,
        depthWrite: false,
      });
      const orbitLine = new THREE.Line(orbitGeo, orbitMat);
      earthGroup.add(orbitLine);

      satNodes.push({
        record,
        satrec,
        group,
        hitMesh,
        coreMesh,
        haloSprite,
        orbitLine,
        baseColorHex: baseHex,
        latestPropagated: initialProp,
        worldPosition: group.position.clone(),
      });
    });
    satNodesRef.current = satNodes;

    // Inter-Satellite Network LineSegments (Dynamic thin illuminated connections)
    const maxNetworkEdges = 160;
    const networkPositions = new Float32Array(maxNetworkEdges * 6);
    const networkGeo = new THREE.BufferGeometry();
    networkGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(networkPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    networkGeo.setDrawRange(0, 0);
    const networkMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const networkLines = new THREE.LineSegments(networkGeo, networkMat);
    networkLines.frustumCulled = false;
    earthGroup.add(networkLines);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for Hover & Selection (Layer 1)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverAt = 0;

    const getPickables = (): THREE.Object3D[] => {
      const list: THREE.Object3D[] = [];
      if (visibilityRef.current.satellites && layerFilterRef.current !== 'PADS') {
        satNodes.forEach((s) => {
          if (s.group.visible) list.push(s.hitMesh);
        });
      }
      padNodes.forEach((p) => {
        if (p.mesh.visible) list.push(p.mesh);
      });
      return list;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverAt < 45) return;
      lastHoverAt = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(getPickables(), false);

      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const { kind, id } = hitObj.userData as { kind?: string; id?: string };
        const contRect = container.getBoundingClientRect();

        if (kind === 'satellite') {
          const node = satNodes.find((s) => s.record.id === id);
          if (node && node.latestPropagated) {
            renderer.domElement.style.cursor = 'pointer';
            const altText =
              node.record.dataOrigin === 'LIVE_CELESTRAK' && node.latestPropagated.altitudeKm !== null
                ? `${node.latestPropagated.altitudeKm.toFixed(0)} km`
                : 'Simulated';
            setHoveredItem({
              title: node.record.name,
              subtitle: `${node.record.orbitCategory} · ${node.record.operator}`,
              meta: `ALT ${altText} · INCL ${node.record.inclinationDeg.toFixed(1)}°`,
              x: e.clientX - contRect.left,
              y: e.clientY - contRect.top,
            });
            return;
          }
        } else if (kind === 'pad') {
          const pad = padNodes.find((p) => p.launch.id === id);
          if (pad) {
            renderer.domElement.style.cursor = 'pointer';
            setHoveredItem({
              title: getMissionTitle(pad.launch),
              subtitle: pad.padName,
              meta: `${pad.lat.toFixed(2)}°, ${pad.lon.toFixed(2)}°`,
              x: e.clientX - contRect.left,
              y: e.clientY - contRect.top,
            });
            return;
          }
        }
      }

      renderer.domElement.style.cursor = 'grab';
      setHoveredItem(null);
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return; // Ignore drag release

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(getPickables(), false);

      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const { kind, id } = hitObj.userData as { kind?: string; id?: string };

        if (kind === 'satellite') {
          const node = satNodes.find((s) => s.record.id === id);
          if (node) {
            setSelectedSatId(node.record.id);
            setSelectedSatInfo(node.latestPropagated);
            setActiveSelectionKind('satellite');
            playCueRef.current('satellite-select');
          }
        } else if (kind === 'pad') {
          const pad = padNodes.find((p) => p.launch.id === id);
          if (pad) {
            setSelectedSatId(null);
            setSelectedSatInfo(null);
            setActiveSelectionKind('pad');
            playCueRef.current('satellite-select');
            onSelectLaunchRef.current(pad.launch);
          }
        }
      }
    };

    const onCanvasWheel = () => {
      playCueRef.current('earth-zoom');
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onCanvasWheel, { passive: true });

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastPropagateMs = 0;
    let lastLinkCountReported = -1;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const updateNetworkEdges = (visibleNodes: SatNodeRuntime[]) => {
      const showNet = visibilityRef.current.network && layerFilterRef.current !== 'PADS';
      networkLines.visible = showNet;
      if (!showNet) {
        if (lastLinkCountReported !== 0) {
          lastLinkCountReported = 0;
          setNetworkLinkCount(0);
        }
        return;
      }

      let edgeIdx = 0;
      const posAttr = networkGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const seenPairs = new Set<string>();

      for (let i = 0; i < visibleNodes.length && edgeIdx < maxNetworkEdges; i++) {
        const a = visibleNodes[i];
        let best1 = -1;
        let best1Dist = Infinity;
        let best2 = -1;
        let best2Dist = Infinity;

        for (let j = 0; j < visibleNodes.length; j++) {
          if (i === j) continue;
          const b = visibleNodes[j];
          // Prefer intra-shell connections or tight cross-shell relays
          const sameLayer = a.record.orbitCategory === b.record.orbitCategory;
          const dSq = a.worldPosition.distanceToSquared(b.worldPosition);
          const maxDistSq = sameLayer ? 3.2 : 1.45;
          if (dSq > maxDistSq) continue;

          if (dSq < best1Dist) {
            best2 = best1;
            best2Dist = best1Dist;
            best1 = j;
            best1Dist = dSq;
          } else if (dSq < best2Dist) {
            best2 = j;
            best2Dist = dSq;
          }
        }

        for (const neighborIdx of [best1, best2]) {
          if (neighborIdx < 0 || edgeIdx >= maxNetworkEdges) continue;
          const pairKey = i < neighborIdx ? `${i}-${neighborIdx}` : `${neighborIdx}-${i}`;
          if (seenPairs.has(pairKey)) continue;
          seenPairs.add(pairKey);

          const b = visibleNodes[neighborIdx];
          const base = edgeIdx * 6;
          arr[base] = a.worldPosition.x;
          arr[base + 1] = a.worldPosition.y;
          arr[base + 2] = a.worldPosition.z;
          arr[base + 3] = b.worldPosition.x;
          arr[base + 4] = b.worldPosition.y;
          arr[base + 5] = b.worldPosition.z;
          edgeIdx++;
        }
      }

      posAttr.needsUpdate = true;
      networkGeo.setDrawRange(0, edgeIdx * 2);
      if (lastLinkCountReported !== edgeIdx) {
        lastLinkCountReported = edgeIdx;
        setNetworkLinkCount(edgeIdx);
      }
    };

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const nowPerf = performance.now();
      const currentWallDate = new Date();

      // Gentle atmospheric cloud drift
      if (!prefersReducedMotion) {
        cloudMesh.rotation.y += delta * 0.0085;
      }

      // Auto-rotate camera around Earth without disturbing ECEF coordinates
      controls.autoRotate = visibilityRef.current.autoRotate && !prefersReducedMotion && !isSoftwareGl;
      if (isSoftwareGl && visibilityRef.current.autoRotate && !prefersReducedMotion) {
        // Gentle step on software WebGL when autoRotate is enabled
        camera.position.applyAxisAngle(_tmpVecA.set(0, 1, 0), delta * 0.12);
      }

      // Smooth damped camera preset transitions
      if (cameraTargetPosRef.current) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          cameraTargetPosRef.current.x,
          5.5,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          cameraTargetPosRef.current.y,
          5.5,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          cameraTargetPosRef.current.z,
          5.5,
          delta
        );
        if (cameraGoalLookRef.current) {
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            cameraGoalLookRef.current.x,
            5.5,
            delta
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            cameraGoalLookRef.current.y,
            5.5,
            delta
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            cameraGoalLookRef.current.z,
            5.5,
            delta
          );
        }
        if (camera.position.distanceTo(cameraTargetPosRef.current) < 0.015) {
          cameraTargetPosRef.current = null;
          cameraGoalLookRef.current = null;
        }
      }

      // Throttle SGP4 propagation & network edge rebuild (~15Hz on GPU, on every frame of software GL)
      const shouldPropagate =
        lastPropagateMs === 0 || isSoftwareGl || nowPerf - lastPropagateMs >= 75;
      if (shouldPropagate) {
        lastPropagateMs = nowPerf;
        computeRealSunDirection(currentWallDate, _tmpSunDir);
        sunLight.position.copy(_tmpSunDir).multiplyScalar(14);
        rimLight.position.copy(_tmpSunDir).multiplyScalar(-10);
        earthUniforms.uSunDir.value.copy(_tmpSunDir);
        atmoMat.uniforms.uSunDir.value.copy(_tmpSunDir);

        const activeLayer = layerFilterRef.current;
        const showSats = visibilityRef.current.satellites && activeLayer !== 'PADS';
        const showOrbits = visibilityRef.current.orbits && activeLayer !== 'PADS';
        const visibleNodes: SatNodeRuntime[] = [];

        for (let i = 0; i < satNodes.length; i++) {
          const node = satNodes[i];
          const layerMatch = activeLayer === 'ALL' || node.record.orbitCategory === activeLayer;
          const isSel = node.record.id === selectedSatIdRef.current;

          node.group.visible = showSats && layerMatch;
          node.orbitLine.visible = showOrbits && layerMatch;

          if (layerMatch) {
            const nextProp = propagateSatelliteAtDate(
              node.record,
              node.satrec,
              currentWallDate,
              elapsed
            );
            if (nextProp) {
              node.latestPropagated = nextProp;
              latLonToVector3(
                nextProp.latitudeDeg,
                nextProp.longitudeDeg,
                nextProp.sceneRadius,
                _tmpVecB
              );
              node.group.position.copy(_tmpVecB);
              node.worldPosition.copy(_tmpVecB);
            }

            if (showSats) visibleNodes.push(node);

            const coreMat = node.coreMesh.material as THREE.MeshStandardMaterial;
            const haloMat = node.haloSprite.material as THREE.SpriteMaterial;
            const orbMat = node.orbitLine.material as THREE.LineBasicMaterial;

            if (isSel) {
              coreMat.color.setHex(0xffffff);
              coreMat.emissive.setHex(0x38bdf8);
              node.coreMesh.scale.setScalar(1.65);
              node.haloSprite.scale.setScalar(0.28);
              haloMat.opacity = 1.0;
              orbMat.color.setHex(0x7dd3fc);
              orbMat.opacity = 0.85;
            } else {
              coreMat.color.setHex(node.baseColorHex);
              coreMat.emissive.setHex(node.baseColorHex);
              node.coreMesh.scale.setScalar(1.0);
              node.haloSprite.scale.setScalar(0.16);
              haloMat.opacity = 0.82;
              orbMat.color.setHex(node.baseColorHex);
              orbMat.opacity = i < 22 ? 0.22 : 0.08;
            }
          }
        }

        updateNetworkEdges(visibleNodes);
      }

      // Launch pad pin & simulated ascent arc styling sync
      const showPads = layerFilterRef.current === 'ALL' || layerFilterRef.current === 'PADS';
      let activePadPosition: THREE.Vector3 | null = null;
      padNodes.forEach((p) => {
        p.mesh.visible = showPads;
        p.stem.visible = showPads;
        const isSel = p.launch.id === selectedLaunchIdRef.current;
        if (isSel) activePadPosition = p.position;
        const mat = p.mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(isSel ? 0x38bdf8 : 0x10b981);
        mat.emissive.setHex(isSel ? 0x38bdf8 : 0x059669);
        mat.emissiveIntensity = isSel ? 1.25 : 0.55;
        p.mesh.scale.setScalar(isSel ? 1.55 : 1.0);
      });

      if (activePadPosition && showPads) {
        padHaloRing.visible = true;
        padHaloRing.position.copy(activePadPosition).multiplyScalar(1.005);
        padHaloRing.lookAt(padHaloRing.position.clone().multiplyScalar(2));
        const pulse = 1 + Math.sin(elapsed * 3.2) * 0.18;
        padHaloRing.scale.setScalar(pulse);
      } else {
        padHaloRing.visible = false;
      }

      controls.update();
      renderer.render(scene, camera);

      if (!sceneReady) setSceneReady(true);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onCanvasWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      textures.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      eqGeo.dispose();
      eqMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      padPinGeo.dispose();
      satCoreGeo.dispose();
      satHitGeo.dispose();
      hitMat.dispose();
      networkGeo.dispose();
      networkMat.dispose();
      envTex.dispose();

      padHaloGeo.dispose();
      padHaloMat.dispose();
      launchArcGeo.dispose();
      launchArcMat.dispose();
      arcTipGeo.dispose();
      arcTipMat.dispose();
      launchArcLineRef.current = null;
      launchArcTipRef.current = null;
      padHaloRingRef.current = null;

      padNodes.forEach((p) => {
        (p.mesh.material as THREE.Material).dispose();
        p.stem.geometry.dispose();
        (p.stem.material as THREE.Material).dispose();
      });
      satNodes.forEach((s) => {
        (s.coreMesh.material as THREE.Material).dispose();
        (s.haloSprite.material as THREE.Material).dispose();
        s.orbitLine.geometry.dispose();
        (s.orbitLine.material as THREE.Material).dispose();
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [activeSatellites, launches]);

  // Update illustrative parabolic orbital ascent arc when selected launch or toggle changes
  useEffect(() => {
    const arcLine = launchArcLineRef.current;
    const arcTip = launchArcTipRef.current;
    if (!arcLine || !arcTip) return;

    if (!showLaunchArc || !selectedLaunch) {
      arcLine.visible = false;
      arcTip.visible = false;
      return;
    }

    const lat = parseFloat(String(selectedLaunch.pad?.latitude ?? ''));
    const lon = parseFloat(String(selectedLaunch.pad?.longitude ?? ''));
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      arcLine.visible = false;
      arcTip.visible = false;
      return;
    }

    const inc = getEstimatedInclinationDeg(selectedLaunch);
    const dirSign = inc >= 85 ? -0.35 : 1.0;
    const points: THREE.Vector3[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const curLon = lon + t * 34 * dirSign;
      const curLat = lat + Math.sin(t * Math.PI * 0.5) * (inc > 50 ? 12 : 4.5);
      const radius = EARTH_RADIUS_UNITS + 0.03 + Math.sin(t * Math.PI * 0.52) * 0.24;
      points.push(latLonToVector3(curLat, curLon, radius, new THREE.Vector3()));
    }

    arcLine.geometry.dispose();
    arcLine.geometry = new THREE.BufferGeometry().setFromPoints(points);
    arcLine.visible = true;

    const endPt = points[points.length - 1];
    arcTip.position.copy(endPt);
    arcTip.visible = true;
  }, [selectedLaunch, showLaunchArc, sceneReady]);

  // Focus camera onto active launch complex when requested from Live Mission Control
  useEffect(() => {
    if (!focusPadNonce || !selectedLaunch) return;
    const lat = parseFloat(String(selectedLaunch.pad?.latitude ?? ''));
    const lon = parseFloat(String(selectedLaunch.pad?.longitude ?? ''));
    if (Number.isNaN(lat) || Number.isNaN(lon)) return;
    const targetVec = latLonToVector3(lat, lon, EARTH_RADIUS_UNITS + 0.03, new THREE.Vector3());
    cameraGoalLookRef.current = new THREE.Vector3(0, 0, 0);
    cameraTargetPosRef.current = targetVec.normalize().multiplyScalar(FOCUS_CAMERA_DIST);
    setActiveSelectionKind('pad');
  }, [focusPadNonce, selectedLaunch]);

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current;
    if (!cam) return;
    playCue('earth-zoom');
    cameraTargetPosRef.current = null;
    const dist = cam.position.length();
    const nextDist = THREE.MathUtils.clamp(dist * factor, MIN_CAMERA_DIST, MAX_CAMERA_DIST);
    cam.position.setLength(nextDist);
  };

  const handleResetView = () => {
    playCue('earth-zoom');
    cameraGoalLookRef.current = new THREE.Vector3(0, 0, 0);
    cameraTargetPosRef.current = DEFAULT_CAMERA_POS.clone();
  };

  const handleFocusEarth = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    playCue('earth-zoom');
    const dir = cam.position.clone().normalize();
    if (dir.lengthSq() < 0.001) dir.set(0, 0.25, 1).normalize();
    cameraGoalLookRef.current = new THREE.Vector3(0, 0, 0);
    cameraTargetPosRef.current = dir.multiplyScalar(FOCUS_CAMERA_DIST);
  };

  const handleFocusSelected = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    playCue('earth-zoom');
    if (activeSelectionKind === 'satellite' && selectedSatId) {
      const node = satNodesRef.current.find((n) => n.record.id === selectedSatId);
      if (node) {
        const dir = node.worldPosition.clone().normalize();
        cameraGoalLookRef.current = new THREE.Vector3(0, 0, 0);
        cameraTargetPosRef.current = dir.multiplyScalar(
          Math.max(FOCUS_CAMERA_DIST, node.worldPosition.length() + 1.8)
        );
      }
    } else if (activeSelectionKind === 'pad' && selectedLaunch) {
      const pad = padNodesRef.current.find((p) => p.launch.id === selectedLaunch.id);
      if (pad) {
        const dir = pad.position.clone().normalize();
        cameraGoalLookRef.current = new THREE.Vector3(0, 0, 0);
        cameraTargetPosRef.current = dir.multiplyScalar(FOCUS_CAMERA_DIST);
      }
    }
  };

  const handleToggleFullscreen = async () => {
    playCue('fullscreen');
    const el = sectionRef.current;
    if (!isFullscreen) {
      if (el && el.requestFullscreen) {
        try {
          await el.requestFullscreen();
        } catch {
          // Iframe sandboxes may disallow native fullscreen; CSS expanded viewport fallback still activates
        }
      }
      setIsFullscreen(true);
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exit errors
        }
      }
      setIsFullscreen(false);
    }
  };

  const statusBadge =
    effectiveStatus === 'LIVE DATA'
      ? {
          text: 'LIVE DATA',
          cls: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
        }
      : effectiveStatus === 'SIMULATION'
      ? {
          text: 'SIMULATION',
          cls: 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        }
      : {
          text: 'DATA UNAVAILABLE',
          cls: 'border-red-500/40 bg-red-500/12 text-red-700 dark:text-red-300',
        };

  return (
    <div
      ref={sectionRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[92] flex flex-col bg-[#03060c] text-slate-100'
          : 'rounded-lg border border-[var(--line-subtle)] mc-carbon-surface overflow-hidden'
      }
    >
      {/* Header Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b ${
          isFullscreen
            ? 'border-sky-400/20 bg-[#050912]'
            : 'border-[var(--line-subtle)]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <Globe2 className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
            <h2
              className={`font-display font-bold text-2xl tracking-[0.1em] uppercase ${
                isFullscreen ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              EARTH NETWORK VIEW
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded border text-[11px] font-label font-semibold tracking-[0.16em] uppercase whitespace-nowrap ${statusBadge.cls}`}
            >
              {statusBadge.text}
            </span>
          </div>
          <p
            className={`text-sm mt-1 ${
              isFullscreen ? 'text-slate-300' : 'text-[var(--ink-secondary)]'
            }`}
          >
            An interactive visualization of Earth&apos;s orbital environment.
          </p>
        </div>

        {/* Feed Mode + Refresh + Metadata */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded border border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-950/90 p-0.5">
            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setFeedMode('LIVE');
              }}
              aria-label="Switch to Live Satellite Data"
              aria-pressed={feedMode === 'LIVE'}
              className={`min-h-[34px] px-3 text-xs font-label font-semibold tracking-[0.12em] uppercase rounded transition-colors whitespace-nowrap shrink-0 ${
                feedMode === 'LIVE'
                  ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Live Feed
            </button>
            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setFeedMode('SIMULATION');
              }}
              aria-label="Switch to Simulated Orbital Demonstration"
              aria-pressed={feedMode === 'SIMULATION'}
              className={`min-h-[34px] px-3 text-xs font-label font-semibold tracking-[0.12em] uppercase rounded transition-colors whitespace-nowrap shrink-0 ${
                feedMode === 'SIMULATION'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Simulation
            </button>
          </div>

          <button
            type="button"
            onClick={() => loadSatellites(true)}
            disabled={isFeedLoading}
            aria-label="Refresh live satellite data"
            className="min-h-[36px] px-3 rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-950/85 hover:border-sky-500/50 text-xs font-label font-semibold tracking-[0.12em] uppercase text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFeedLoading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="min-h-[36px] px-3 rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-950/85 hover:border-sky-500/50 text-xs font-label font-semibold tracking-[0.12em] uppercase text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Telemetry Sub-Strip: Source, Timestamp, Shell Filters */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-b text-xs ${
          isFullscreen
            ? 'border-sky-400/15 bg-[#04070e] text-slate-300'
            : 'border-[var(--line-subtle)] bg-slate-50/70 dark:bg-[#060b14]/80 text-[var(--ink-secondary)]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tech text-[11px]">
          <span>
            SOURCE:{' '}
            <strong className={isFullscreen ? 'text-white' : 'text-slate-900 dark:text-slate-100'}>
              {feedMode === 'SIMULATION' ? 'Illustrative Keplerian Model' : feedSource}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            UPDATED:{' '}
            <strong className={isFullscreen ? 'text-white' : 'text-slate-900 dark:text-slate-100'}>
              {feedMode === 'SIMULATION' ? 'Demonstrative' : formatUtcTimestamp(lastUpdatedAt)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            OBJECTS:{' '}
            <strong className="text-sky-600 dark:text-sky-300">{activeSatellites.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            LINKS: <strong className="text-sky-600 dark:text-sky-300">{networkLinkCount}</strong>
          </span>
        </div>

        {/* Orbit Layer Filter Tabs */}
        <div className="flex items-center gap-1 rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-950/90 p-0.5">
          {(['ALL', 'LEO', 'MEO', 'GEO', 'PADS'] as OrbitLayerFilter[]).map((layer) => (
            <button
              key={layer}
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setLayerFilter(layer);
              }}
              aria-label={`Filter orbital layer ${layer}`}
              aria-pressed={layerFilter === layer}
              className={`px-2.5 py-1 text-[11px] font-label font-semibold uppercase tracking-wider rounded transition-colors whitespace-nowrap shrink-0 ${
                layerFilter === layer
                  ? 'bg-sky-600 text-white dark:bg-sky-500/25 dark:text-sky-300'
                  : 'text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {layer === 'PADS' ? 'Launch Pads' : layer}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3D Viewport Stage */}
      <div
        className={`relative w-full bg-[#02050c] ${
          isFullscreen ? 'flex-1 min-h-[420px]' : 'h-[470px] sm:h-[560px] lg:h-[600px]'
        }`}
      >
        <div ref={mountRef} className="w-full h-full" />

        {/* Loading Overlay (solid/rgba surface over WebGL, no backdrop-filter) */}
        {(isFeedLoading || !sceneReady) && !webglError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#03060c]/88 text-slate-200 px-6 text-center pointer-events-none">
            <Globe2 className="w-8 h-8 text-sky-400 animate-spin mb-3" />
            <p className="font-display font-semibold text-lg tracking-wider uppercase text-white">
              Initializing Orbital Network &amp; SGP4 Ephemeris
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Generating planetary textures and propagating cataloged orbital elements…
            </p>
          </div>
        )}

        {/* WebGL Unavailable Fallback */}
        {webglError && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#050912] text-slate-200 px-6 text-center">
            <AlertTriangle className="w-9 h-9 text-amber-400 mb-3" />
            <h4 className="font-display font-semibold text-xl uppercase text-white">
              3D WebGL Viewport Unavailable
            </h4>
            <p className="text-sm text-slate-300 max-w-md mt-1">{webglError}</p>
          </div>
        )}

        {/* Data Unavailable Banner (explicitly lets user inspect or switch to Simulation without faking LIVE DATA) */}
        {feedMode === 'LIVE' && feedStatus === 'DATA UNAVAILABLE' && !isFeedLoading && (
          <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md z-10 rounded-lg border border-red-500/40 bg-[#0b0e16]/95 p-3.5 text-xs text-slate-200 shadow-xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-label font-semibold tracking-[0.14em] uppercase text-red-300">
                  Live Satellite Feed Unavailable
                </div>
                <p className="text-slate-300 mt-0.5">
                  {feedError || 'CelesTrak GP endpoint could not be reached.'} Launch pad pins
                  remain active.
                </p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => loadSatellites(true)}
                    className="px-2.5 py-1 rounded border border-red-400/40 bg-red-500/15 hover:bg-red-500/25 text-[11px] font-label font-semibold uppercase tracking-wider text-red-200"
                  >
                    Retry Live Feed
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedMode('SIMULATION')}
                    className="px-2.5 py-1 rounded border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-label font-semibold uppercase tracking-wider text-amber-200"
                  >
                    Preview Simulation Mode
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Top-Left Compact Legend (when live/sim active & no error card overlapping) */}
        {!(feedMode === 'LIVE' && feedStatus === 'DATA UNAVAILABLE' && !isFeedLoading) && (
          <div className="hidden sm:flex absolute top-3 left-3 z-10 flex-col gap-1.5 rounded border border-sky-400/20 bg-[#050912]/90 px-3 py-2 text-[11px] text-slate-300 pointer-events-none">
            <div className="flex items-center gap-3 font-label tracking-wider uppercase">
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <span className="w-2 h-2 rounded-full bg-sky-400" /> LEO
              </span>
              <span className="inline-flex items-center gap-1.5 text-blue-300">
                <span className="w-2 h-2 rounded-full bg-blue-400" /> MEO
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> GEO / Pads
              </span>
            </div>
            <span className="text-[10px] text-slate-400">
              {feedMode === 'SIMULATION'
                ? 'Simulated orbital constellation & illustrative inter-satellite links'
                : 'Real SGP4 satellite propagation · Network links & altitude scaling are illustrative'}
            </span>
            {showLaunchArc && selectedLaunch && (
              <span className="text-[10px] font-label tracking-wider uppercase text-sky-300 border-t border-sky-400/20 pt-1">
                ILLUSTRATIVE TRAJECTORY — Simulated orbital ascent arc only
              </span>
            )}
          </div>
        )}

        {/* Selected Satellite or Launch Complex Info Panel */}
        {activeSelectionKind && (
          <div className="absolute top-3 right-3 z-20 max-w-[calc(100%-24px)]">
            <SatelliteInfoPanel
              selectedSat={selectedSatInfo}
              selectedLaunch={selectedLaunch}
              nowMs={nowMs}
              activeSelectionKind={activeSelectionKind}
              onClose={() => {
                setActiveSelectionKind(null);
                setSelectedSatId(null);
                setSelectedSatInfo(null);
              }}
              onFocusSelected={handleFocusSelected}
              onInspectLaunch={onInspectMission}
            />
          </div>
        )}

        {/* Hover Readout */}
        {hoveredItem && (
          <div
            className="hidden sm:block absolute z-30 pointer-events-none rounded border border-sky-400/45 bg-[#050912]/95 px-3 py-2 text-xs shadow-xl"
            style={{
              left: Math.min(hoveredItem.x + 14, 540),
              top: Math.max(12, hoveredItem.y - 54),
            }}
          >
            <div className="font-display font-semibold text-sm uppercase text-white">
              {hoveredItem.title}
            </div>
            <div className="text-sky-300 text-[11px]">{hoveredItem.subtitle}</div>
            <div className="font-mono-tech text-[10px] text-slate-400 mt-0.5">
              {hoveredItem.meta}
            </div>
          </div>
        )}

        {/* Unified Bottom Control Dock (Zero Center Occlusion) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-20px)]">
          <div
            className="flex flex-wrap items-center justify-center gap-1.5 rounded-lg border border-sky-400/25 bg-[#050912]/92 px-2.5 py-2 shadow-2xl"
            role="toolbar"
            aria-label="Earth Network 3D Controls"
          >
            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setVisibility((v) => ({ ...v, autoRotate: !v.autoRotate }));
              }}
              aria-label="Toggle Auto Rotate"
              aria-pressed={visibility.autoRotate}
              className={`min-h-[34px] px-2.5 rounded border text-[11px] font-label font-semibold tracking-wider uppercase inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                visibility.autoRotate
                  ? 'border-sky-400/45 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900/90 text-slate-400 hover:text-white'
              }`}
            >
              {visibility.autoRotate ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>Auto Rotate</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setVisibility((v) => ({ ...v, satellites: !v.satellites }));
              }}
              aria-label="Toggle Satellite Visibility"
              aria-pressed={visibility.satellites}
              className={`min-h-[34px] px-2.5 rounded border text-[11px] font-label font-semibold tracking-wider uppercase inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                visibility.satellites
                  ? 'border-sky-400/45 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900/90 text-slate-400 hover:text-white'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              <span>Satellites</span>
              {visibility.satellites ? (
                <Eye className="w-3 h-3 opacity-80" />
              ) : (
                <EyeOff className="w-3 h-3 opacity-60" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setVisibility((v) => ({ ...v, orbits: !v.orbits }));
              }}
              aria-label="Toggle Orbit Visibility"
              aria-pressed={visibility.orbits}
              className={`min-h-[34px] px-2.5 rounded border text-[11px] font-label font-semibold tracking-wider uppercase inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                visibility.orbits
                  ? 'border-sky-400/45 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900/90 text-slate-400 hover:text-white'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>Orbits</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setVisibility((v) => ({ ...v, network: !v.network }));
              }}
              aria-label="Toggle Network Connections Visibility"
              aria-pressed={visibility.network}
              className={`min-h-[34px] px-2.5 rounded border text-[11px] font-label font-semibold tracking-wider uppercase inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                visibility.network
                  ? 'border-sky-400/45 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900/90 text-slate-400 hover:text-white'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Network</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                setShowLaunchArc((v) => !v);
              }}
              aria-label="Toggle Simulated Launch Trajectory Arc"
              aria-pressed={showLaunchArc}
              className={`min-h-[34px] px-2.5 rounded border text-[11px] font-label font-semibold tracking-wider uppercase inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showLaunchArc
                  ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-900/90 text-slate-400 hover:text-white'
              }`}
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Sim. Launch Arc</span>
            </button>

            <span className="hidden sm:inline-block w-px h-5 bg-sky-400/20 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={handleFocusEarth}
              aria-label="Focus Earth"
              className="min-h-[34px] px-2.5 rounded border border-slate-700 bg-slate-900/90 hover:border-sky-400/50 text-[11px] font-label font-semibold tracking-wider uppercase text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Crosshair className="w-3.5 h-3.5 text-sky-400" />
              <span>Focus Earth</span>
            </button>

            <button
              type="button"
              onClick={() => handleZoom(0.84)}
              aria-label="Zoom In"
              className="w-8 h-[34px] rounded border border-slate-700 bg-slate-900/90 hover:border-sky-400/50 grid place-items-center text-slate-200 hover:text-white transition-colors shrink-0"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleZoom(1.18)}
              aria-label="Zoom Out"
              className="w-8 h-[34px] rounded border border-slate-700 bg-slate-900/90 hover:border-sky-400/50 grid place-items-center text-slate-200 hover:text-white transition-colors shrink-0"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset View"
              className="min-h-[34px] px-2.5 rounded border border-slate-700 bg-slate-900/90 hover:border-sky-400/50 text-[11px] font-label font-semibold tracking-wider uppercase text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
