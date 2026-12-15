import * as THREE from 'three';

export interface EarthTextureBundle {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic pseudo-random generator for reproducible procedural earth detail
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

// Detailed continent & major island polygons in [lon, lat]
const LANDMASS_POLYGONS: ReadonlyArray<ReadonlyArray<[number, number]>> = [
  // North America
  [
    [-168, 65], [-161, 71], [-140, 70], [-125, 71], [-108, 72], [-85, 70],
    [-64, 62], [-54, 52], [-66, 44], [-70, 42], [-75, 35], [-81, 30],
    [-80, 25], [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-90, 21],
    [-87, 16], [-83, 10], [-78, 8], [-85, 11], [-94, 15], [-105, 20],
    [-110, 24], [-115, 31], [-122, 37], [-125, 48], [-136, 58], [-152, 60], [-164, 55],
  ],
  // Greenland
  [
    [-72, 77], [-46, 82], [-18, 81], [-20, 70], [-36, 65], [-44, 60], [-53, 68], [-64, 75],
  ],
  // South America
  [
    [-78, 9], [-71, 12], [-62, 10], [-50, 1], [-35, -6], [-38, -14], [-40, -22],
    [-48, -28], [-54, -34], [-63, -40], [-67, -50], [-68, -55], [-74, -52],
    [-74, -40], [-71, -30], [-71, -18], [-81, -5], [-80, 2],
  ],
  // Europe (Western + Central + Scandinavia + Italy + Balkans)
  [
    [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [9, 57],
    [5, 61], [14, 68], [28, 71], [44, 68], [58, 69], [60, 56], [48, 45],
    [38, 45], [29, 41], [23, 37], [20, 39], [16, 38], [13, 44], [8, 44], [3, 41], [-5, 36],
  ],
  // Great Britain & Ireland
  [[-6, 50], [1, 51], [1, 53], [-2, 58], [-6, 58], [-5, 53]],
  [[-10, 52], [-6, 52], [-6, 55], [-9, 55]],
  // Africa
  [
    [-17, 15], [-17, 21], [-12, 28], [-6, 36], [10, 37], [12, 33], [24, 32],
    [33, 31], [38, 22], [43, 12], [51, 12], [46, 2], [40, -10], [35, -24],
    [28, -33], [18, -35], [14, -22], [12, -10], [9, 4], [2, 6], [-8, 4], [-15, 11],
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  // Eurasia / Asia
  [
    [27, 41], [36, 36], [35, 30], [43, 13], [54, 17], [60, 23], [56, 26],
    [62, 25], [68, 23], [73, 19], [77, 8], [81, 14], [89, 22], [94, 19],
    [98, 12], [103, 2], [105, 9], [109, 13], [108, 21], [116, 23], [122, 31],
    [120, 36], [126, 35], [129, 40], [136, 44], [141, 52], [138, 57], [156, 51],
    [162, 60], [178, 66], [160, 70], [135, 72], [105, 76], [72, 73], [58, 69],
    [52, 50], [46, 42], [38, 41],
  ],
  // Japan
  [[130, 32], [136, 34], [141, 38], [145, 44], [140, 43], [137, 37], [131, 34]],
  // Sumatra & Java & Borneo
  [[96, 5], [105, -5], [103, -6], [95, 2]],
  [[106, -6], [114, -7], [114, -9], [106, -8]],
  [[109, 1], [118, 5], [118, -3], [111, -3]],
  // Australia
  [
    [114, -22], [122, -17], [130, -12], [136, -12], [137, -15], [142, -11],
    [146, -18], [153, -27], [150, -37], [141, -38], [135, -34], [128, -32],
    [116, -34], [113, -26],
  ],
  // New Zealand
  [[172, -35], [178, -38], [174, -44], [167, -46], [169, -41]],
  // Antarctica rim
  [
    [-180, -72], [-150, -76], [-110, -74], [-70, -68], [-56, -63], [-30, -74],
    [10, -70], [60, -68], [110, -67], [150, -70], [180, -72], [180, -90], [-180, -90],
  ],
];

// Major urban night-light clusters [lon, lat, radiusPx, intensity]
const CITY_CLUSTERS: ReadonlyArray<[number, number, number, number]> = [
  // North America
  [-74, 40.7, 16, 1.0], [-71, 42.3, 11, 0.9], [-77, 38.9, 12, 0.9],
  [-87.6, 41.8, 13, 0.95], [-83, 42.3, 10, 0.85], [-79.4, 43.6, 11, 0.9],
  [-84.4, 33.7, 10, 0.85], [-80.2, 25.8, 9, 0.85], [-95.3, 29.7, 12, 0.9],
  [-96.8, 32.8, 11, 0.9], [-118.2, 34.0, 15, 1.0], [-122.4, 37.7, 11, 0.9],
  [-122.3, 47.6, 8, 0.8], [-99.1, 19.4, 12, 0.9],
  // South America
  [-46.6, -23.5, 14, 0.95], [-43.2, -22.9, 10, 0.85], [-58.4, -34.6, 12, 0.9],
  [-74.1, 4.7, 9, 0.8], [-77.0, -12.0, 8, 0.75], [-70.6, -33.4, 8, 0.75],
  // Europe
  [-0.1, 51.5, 14, 1.0], [2.3, 48.8, 13, 0.95], [4.9, 52.3, 12, 0.95],
  [9.2, 45.4, 12, 0.9], [13.4, 52.5, 11, 0.9], [12.5, 41.9, 10, 0.85],
  [-3.7, 40.4, 10, 0.85], [37.6, 55.7, 14, 0.95], [30.3, 59.9, 9, 0.8],
  [28.9, 41.0, 11, 0.9], [21.0, 52.2, 10, 0.85],
  // Middle East & Africa
  [31.2, 30.0, 14, 1.0], [34.8, 32.0, 9, 0.85], [46.7, 24.7, 10, 0.85],
  [55.3, 25.2, 10, 0.9], [3.4, 6.5, 9, 0.8], [28.0, -26.2, 10, 0.85],
  // South & East Asia
  [72.8, 19.0, 14, 0.95], [77.2, 28.6, 15, 1.0], [77.6, 12.9, 11, 0.85],
  [88.3, 22.5, 12, 0.9], [67.0, 24.8, 10, 0.85], [100.5, 13.7, 11, 0.9],
  [103.8, 1.3, 10, 0.95], [106.8, -6.2, 12, 0.9],
  [116.4, 39.9, 16, 1.0], [121.4, 31.2, 16, 1.0], [113.2, 23.1, 15, 1.0],
  [104.0, 30.6, 12, 0.9], [126.9, 37.5, 13, 0.95], [139.7, 35.7, 16, 1.0],
  [135.5, 34.7, 12, 0.95], [121.5, 25.0, 9, 0.9],
  // Australia
  [151.2, -33.8, 10, 0.85], [144.9, -37.8, 9, 0.85], [153.0, -27.4, 7, 0.75],
];

function drawContinentPaths(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  const toXY = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * w,
    ((90 - lat) / 180) * h,
  ];

  for (const poly of LANDMASS_POLYGONS) {
    ctx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const [x, y] = toXY(lon, lat);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
  }
}

export function createEarthTextureBundle(
  maxAnisotropy: number,
  highRes: boolean
): EarthTextureBundle {
  const w = highRes ? 2048 : 1024;
  const h = highRes ? 1024 : 512;

  // 1. Land mask canvas for crisp ocean/continent separation
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext('2d')!;
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, w, h);
  maskCtx.fillStyle = '#ffffff';
  drawContinentPaths(maskCtx, w, h);

  // Subtle continental shelf halo on ocean near coastlines
  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = w;
  shelfCanvas.height = h;
  const shelfCtx = shelfCanvas.getContext('2d')!;
  shelfCtx.filter = highRes ? 'blur(12px)' : 'blur(6px)';
  shelfCtx.drawImage(maskCanvas, 0, 0);
  shelfCtx.filter = 'none';

  const maskData = maskCtx.getImageData(0, 0, w, h).data;
  const shelfData = shelfCtx.getImageData(0, 0, w, h).data;

  // 2. Day albedo, 3. Roughness, 4. Bump
  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dayCtx = dayCanvas.getContext('2d')!;
  const dayImg = dayCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const lat = 90 - (y / h) * 180;
    const absLat = Math.abs(lat);
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const lon = (x / w) * 360 - 180;
      const isLand = maskData[idx] > 128;
      const shelfVal = shelfData[idx] / 255;

      // Multi-scale coherent noise wrapped nicely across globe
      const nx = (x / w) * 14;
      const ny = (y / h) * 7;
      const n1 = fbm2D(nx, ny, 4);
      const n2 = fbm2D(nx * 2.4 + 11.3, ny * 2.4 + 4.7, 3);

      if (!isLand) {
        // Deep realistic satellite-view ocean + shallow turquoise continental shelf
        const polarSeaIce = absLat > 78 + (n1 - 0.5) * 8;
        if (polarSeaIce) {
          dayImg.data[idx] = 212;
          dayImg.data[idx + 1] = 228;
          dayImg.data[idx + 2] = 242;
          dayImg.data[idx + 3] = 255;
          roughImg.data[idx] = 170;
          roughImg.data[idx + 1] = 170;
          roughImg.data[idx + 2] = 170;
          roughImg.data[idx + 3] = 255;
          bumpImg.data[idx] = 110;
          bumpImg.data[idx + 1] = 110;
          bumpImg.data[idx + 2] = 110;
          bumpImg.data[idx + 3] = 255;
        } else {
          const depth = Math.max(0, 1 - shelfVal * 1.4);
          const bathy = n1 * 0.18;
          const r = Math.round(10 + shelfVal * 26 + bathy * 10);
          const g = Math.round(42 + shelfVal * 78 + bathy * 28);
          const b = Math.round(98 + shelfVal * 82 + (1 - depth) * 20 + bathy * 30);
          dayImg.data[idx] = Math.min(255, r);
          dayImg.data[idx + 1] = Math.min(255, g);
          dayImg.data[idx + 2] = Math.min(255, b);
          dayImg.data[idx + 3] = 255;

          // Smooth glossy ocean specular response
          roughImg.data[idx] = 66;
          roughImg.data[idx + 1] = 66;
          roughImg.data[idx + 2] = 66;
          roughImg.data[idx + 3] = 255;

          bumpImg.data[idx] = 64;
          bumpImg.data[idx + 1] = 64;
          bumpImg.data[idx + 2] = 64;
          bumpImg.data[idx + 3] = 255;
        }
      } else {
        // Biome synthesis: polar ice, desert belt, tropical forest, temperate land, highlands
        let r = 38;
        let g = 86;
        let b = 58;

        const aridBelt =
          lat > 14 && lat < 35 && ((lon > -16 && lon < 65) || (lon > -118 && lon < -102)) ||
          (lat < -18 && lat > -32 && lon > 116 && lon < 142);

        const polarCap = absLat > 68 + (n1 - 0.5) * 6;
        const equatorial = absLat < 16;

        if (polarCap) {
          r = 216 + Math.round(n2 * 24);
          g = 228 + Math.round(n2 * 20);
          b = 240 + Math.round(n2 * 14);
        } else if (aridBelt) {
          const sandMix = Math.min(1, 0.5 + n2 * 0.6);
          r = Math.round(132 + sandMix * 48);
          g = Math.round(116 + sandMix * 34);
          b = Math.round(80 + sandMix * 20);
        } else if (equatorial) {
          r = Math.round(24 + n1 * 28);
          g = Math.round(78 + n1 * 38);
          b = Math.round(38 + n1 * 20);
        } else {
          // Temperate & boreal gradients
          const forest = n1 * 0.7 + n2 * 0.3;
          r = Math.round(42 + forest * 56);
          g = Math.round(78 + forest * 46);
          b = Math.round(52 + forest * 28);
        }

        // Mountain relief highlights (Himalayas, Andes, Rockies)
        const himalaya = lon > 72 && lon < 102 && lat > 26 && lat < 40;
        const andes = lon > -76 && lon < -66 && lat > -45 && lat < 5;
        const rockies = lon > -124 && lon < -104 && lat > 34 && lat < 58;
        let elev = 128 + Math.round(n1 * 72 + n2 * 36);
        if (himalaya || andes || rockies) {
          elev = Math.min(255, elev + 55);
          r = Math.min(255, r + 42);
          g = Math.min(255, g + 38);
          b = Math.min(255, b + 36);
        }

        dayImg.data[idx] = r;
        dayImg.data[idx + 1] = g;
        dayImg.data[idx + 2] = b;
        dayImg.data[idx + 3] = 255;

        // Matte land roughness
        roughImg.data[idx] = polarCap ? 175 : 220;
        roughImg.data[idx + 1] = polarCap ? 175 : 220;
        roughImg.data[idx + 2] = polarCap ? 175 : 220;
        roughImg.data[idx + 3] = 255;

        bumpImg.data[idx] = elev;
        bumpImg.data[idx + 1] = elev;
        bumpImg.data[idx + 2] = elev;
        bumpImg.data[idx + 3] = 255;
      }
    }
  }
  dayCtx.putImageData(dayImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  // Crisp subtle shoreline highlight
  dayCtx.save();
  dayCtx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
  dayCtx.lineWidth = highRes ? 1.5 : 1.0;
  for (const poly of LANDMASS_POLYGONS) {
    dayCtx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const px = ((lon + 180) / 360) * w;
      const py = ((90 - lat) / 180) * h;
      if (i === 0) dayCtx.moveTo(px, py);
      else dayCtx.lineTo(px, py);
    });
    dayCtx.closePath();
    dayCtx.stroke();
  }
  dayCtx.restore();

  // 5. Night City Lights Map
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nightCtx = nightCanvas.getContext('2d')!;
  nightCtx.fillStyle = '#000000';
  nightCtx.fillRect(0, 0, w, h);

  const rand = mulberry32(42077);
  const scaleFactor = w / 1024;

  CITY_CLUSTERS.forEach(([lon, lat, radiusPx, intensity]) => {
    const cx = ((lon + 180) / 360) * w;
    const cy = ((90 - lat) / 180) * h;
    const rad = radiusPx * scaleFactor;

    const grad = nightCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, `rgba(255, 214, 130, ${0.85 * intensity})`);
    grad.addColorStop(0.35, `rgba(251, 176, 72, ${0.42 * intensity})`);
    grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    nightCtx.fillStyle = grad;
    nightCtx.beginPath();
    nightCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    nightCtx.fill();

    // Micro city pinpoints
    const dotCount = Math.round(18 * intensity);
    for (let i = 0; i < dotCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.7) * rad * 0.9;
      const dx = cx + Math.cos(ang) * dist;
      const dy = cy + Math.sin(ang) * dist;
      const dotR = (0.7 + rand() * 1.1) * scaleFactor;
      nightCtx.fillStyle = `rgba(255, 234, 175, ${0.55 + rand() * 0.45})`;
      nightCtx.beginPath();
      nightCtx.arc(dx, dy, dotR, 0, Math.PI * 2);
      nightCtx.fill();
    }
  });

  // 6. Procedural Cloud Canopy Map
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = w;
  cloudCanvas.height = h;
  const cloudCtx = cloudCanvas.getContext('2d')!;
  const cloudImg = cloudCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const latRad = (0.5 - v) * Math.PI;
    // Slightly denser clouds in ITCZ & mid-latitude storm tracks
    const bandBoost =
      0.1 * Math.exp(-Math.pow((latRad - 0.1) / 0.25, 2)) +
      0.12 * Math.exp(-Math.pow((Math.abs(latRad) - 0.85) / 0.35, 2));

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = (y * w + x) * 4;
      // Domain warp for realistic swirling atmospheric fronts
      const warpX = fbm2D(u * 6 + 3.1, v * 3 + 1.4, 3) * 1.1;
      const warpY = fbm2D(u * 6 + 9.2, v * 3 + 7.8, 3) * 0.7;
      const cVal = fbm2D(u * 12 + warpX, v * 6 + warpY, 4) + bandBoost;
      const alpha = Math.max(0, Math.min(1, (cVal - 0.52) * 2.4));

      cloudImg.data[idx] = 242;
      cloudImg.data[idx + 1] = 248;
      cloudImg.data[idx + 2] = 255;
      cloudImg.data[idx + 3] = Math.round(alpha * 195);
    }
  }
  cloudCtx.putImageData(cloudImg, 0, 0);

  // 7. Radial Glow Sprite Texture for Stars & Satellites
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 64;
  spriteCanvas.height = 64;
  const sCtx = spriteCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  sGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  sGrad.addColorStop(0.25, 'rgba(205, 240, 255, 0.85)');
  sGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.25)');
  sGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 64, 64);

  const dayMap = new THREE.CanvasTexture(dayCanvas);
  dayMap.colorSpace = THREE.SRGBColorSpace;
  dayMap.anisotropy = maxAnisotropy;

  const nightMap = new THREE.CanvasTexture(nightCanvas);
  nightMap.colorSpace = THREE.SRGBColorSpace;
  nightMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.anisotropy = maxAnisotropy;

  const glowSprite = new THREE.CanvasTexture(spriteCanvas);
  glowSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    dayMap,
    nightMap,
    roughnessMap,
    bumpMap,
    cloudMap,
    glowSprite,
    dispose: () => {
      dayMap.dispose();
      nightMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      cloudMap.dispose();
      glowSprite.dispose();
    },
  };
}
