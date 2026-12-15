import * as THREE from 'three';

export interface EarthDayNightUniforms {
  uSunDir: { value: THREE.Vector3 };
  uNightMap: { value: THREE.Texture };
}

/**
 * Extends Three.js PBR MeshStandardMaterial via onBeforeCompile to render:
 * - Physical sunlit ocean/continent shading on day hemisphere
 * - Subtle atmospheric blue Rayleigh scattering across the twilight limb
 * - Golden city lights emerging smoothly across the night hemisphere
 */
export function createEarthPbrMaterial(params: {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  sunDirection: THREE.Vector3;
}): {
  material: THREE.MeshStandardMaterial;
  uniforms: EarthDayNightUniforms;
} {
  const uniforms: EarthDayNightUniforms = {
    uSunDir: { value: params.sunDirection.clone().normalize() },
    uNightMap: { value: params.nightMap },
  };

  const material = new THREE.MeshStandardMaterial({
    map: params.dayMap,
    roughnessMap: params.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    bumpMap: params.bumpMap,
    bumpScale: 0.024,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uNightMap = uniforms.uNightMap;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vEarthWorldNormal;
        varying vec3 vEarthWorldPos;
        varying vec2 vEarthUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vEarthUv = uv;
        vEarthWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vEarthWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform sampler2D uNightMap;
        varying vec3 vEarthWorldNormal;
        varying vec3 vEarthWorldPos;
        varying vec2 vEarthUv;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 nWorld = normalize(vEarthWorldNormal);
        vec3 sunDirN = normalize(uSunDir);
        float sunNdotL = dot(nWorld, sunDirN);

        // Night hemisphere city lights appear smoothly past the terminator
        float nightMask = smoothstep(0.14, -0.22, sunNdotL);
        vec3 cityLights = texture2D(uNightMap, vEarthUv).rgb;
        totalEmissiveRadiance += cityLights * nightMask * 1.15;

        // Subtle atmospheric limb scatter on sunlit hemisphere
        vec3 viewDirW = normalize(cameraPosition - vEarthWorldPos);
        float fresnelLimb = pow(1.0 - max(0.0, dot(viewDirW, nWorld)), 3.2);
        float dayWeight = smoothstep(-0.25, 0.45, sunNdotL);
        totalEmissiveRadiance += vec3(0.14, 0.56, 0.96) * fresnelLimb * (0.18 + 0.52 * dayWeight);`
      );
  };

  material.customProgramCacheKey = () => 'orbital-arc-earth-daynight-v1';

  return { material, uniforms };
}

/**
 * Outer atmospheric Fresnel halo shell catching real solar direction.
 */
export function createAtmosphereHaloMaterial(sunDirection: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uGlowColor: { value: new THREE.Color(0x38bdf8) },
      uTwilightColor: { value: new THREE.Color(0x60a5fa) },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPosition = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uGlowColor;
      uniform vec3 uTwilightColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPosition);
        // BackSide normal faces outward from globe center, so rim factor rises near silhouette edge
        float rim = pow(clamp(0.68 - dot(vWorldNormal, viewDir), 0.0, 1.0), 3.0);
        float sunFactor = smoothstep(-0.45, 0.55, dot(vWorldNormal, normalize(uSunDir)));
        vec3 col = mix(uTwilightColor * 0.45, uGlowColor, sunFactor);
        float alpha = rim * (0.22 + 0.72 * sunFactor);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}
