import * as THREE from 'three';

export interface RealisticMaterialLib {
  stoneWall: THREE.MeshStandardMaterial;
  paleLimestone: THREE.MeshStandardMaterial;
  darkFortStone: THREE.MeshStandardMaterial;
  tudorWall: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofRoyalBlue: THREE.MeshStandardMaterial;
  cobblestone: THREE.MeshStandardMaterial;
  meadowGrass: THREE.MeshStandardMaterial;
  outerMeadowGrass: THREE.MeshStandardMaterial;
  trainingDirt: THREE.MeshStandardMaterial;
  wheatField: THREE.MeshStandardMaterial;
  desertRock: THREE.MeshStandardMaterial;
  woodTimber: THREE.MeshStandardMaterial;
  darkOak: THREE.MeshStandardMaterial;
  goldMetal: THREE.MeshStandardMaterial;
  steelMetal: THREE.MeshStandardMaterial;
  foliageDeep: THREE.MeshStandardMaterial;
  foliageSun: THREE.MeshStandardMaterial;
  warmWindow: THREE.MeshStandardMaterial;
  torchEmissive: THREE.MeshStandardMaterial;
  contactShadowMap: THREE.CanvasTexture;
  smokeSpriteMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  ringMap: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  waterMaterial: THREE.ShaderMaterial;
  waterUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 } };
  windUniform: { value: number };
}

/**
 * Generates a real tangent-space Sobel Normal Map directly from a loaded PBR albedo image
 * so every castle stone, roof shingle, timber beam, and cobblestone catches real directional light.
 */
function buildSobelNormalMap(image: HTMLImageElement, strength = 2.6): THREE.CanvasTexture {
  const size = 256;
  const srcC = document.createElement('canvas');
  srcC.width = size;
  srcC.height = size;
  const sctx = srcC.getContext('2d')!;
  sctx.drawImage(image, 0, 0, size, size);
  const srcData = sctx.getImageData(0, 0, size, size).data;

  const lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    lum[i] =
      (srcData[i * 4] * 0.299 + srcData[i * 4 + 1] * 0.587 + srcData[i * 4 + 2] * 0.114) / 255;
  }

  const outC = document.createElement('canvas');
  outC.width = size;
  outC.height = size;
  const octx = outC.getContext('2d')!;
  const outImg = octx.createImageData(size, size);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return lum[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * size + x) * 4;
      dst[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(outImg, 0, 0);

  const normalTex = new THREE.CanvasTexture(outC);
  normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.needsUpdate = true;
  return normalTex;
}

/**
 * Generates a realistic sunlit sky-to-earth PMREM Image-Based Lighting (IBL) environment
 * so steel, gold, slate roofs, stone masonry, and water exhibit natural reflections.
 */
export function createSunlitIBL(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(50, 24, 16);
  const skyC = document.createElement('canvas');
  skyC.width = 256;
  skyC.height = 128;
  const ctx = skyC.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#4f9be8');
  grad.addColorStop(0.38, '#a6d6fb');
  grad.addColorStop(0.52, '#fff7e6');
  grad.addColorStop(0.56, '#6e8c5b');
  grad.addColorStop(1.0, '#3a4a35');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Warm sun hotspot for realistic metallic specular glints
  const sun = ctx.createRadialGradient(64, 40, 2, 64, 40, 24);
  sun.addColorStop(0, 'rgba(255, 252, 232, 1)');
  sun.addColorStop(0.4, 'rgba(255, 236, 179, 0.75)');
  sun.addColorStop(1, 'rgba(255, 236, 179, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 256, 128);

  const envTex = new THREE.CanvasTexture(skyC);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envScene.add(
    new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ map: envTex, side: THREE.BackSide })
    )
  );

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Custom GLSL Realistic Water Shader:
 * Multi-wave animated ripples, Fresnel sky reflection, warm sun specular glints,
 * and shallow turquoise-to-deep-cerulean ocean shading.
 */
function createRealisticWaterShader(): {
  material: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.48, 0.76, 0.44).normalize() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float wave = sin(worldPos.x * 0.45 + uTime * 1.15) * 0.055
                   + cos(worldPos.z * 0.38 - uTime * 0.95) * 0.045;
        worldPos.y += wave;
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p, float t) {
        float w = 0.0;
        w += sin(p.x * 0.95 + t * 1.4 + p.y * 0.35) * 0.35;
        w += cos(p.y * 1.15 - t * 1.15 + p.x * 0.4) * 0.30;
        w += sin((p.x - p.y) * 1.85 + t * 2.0) * 0.16;
        w += cos((p.x + p.y) * 2.9 - t * 2.4) * 0.08;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.08;
        float hC = waveHeight(p, uTime);
        float hX = waveHeight(p + vec2(eps, 0.0), uTime);
        float hZ = waveHeight(p + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3((hC - hX) * 0.42, 1.0, (hC - hZ) * 0.42));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

        // Shallow turquoise near floating islands, richer sapphire ocean farther out
        float distCenter = length(p);
        float shallowFactor = 1.0 - smoothstep(7.0, 26.0, distCenter);
        vec3 deepCol = vec3(0.11, 0.46, 0.72);
        vec3 shallowCol = vec3(0.20, 0.72, 0.85);
        vec3 skyReflect = vec3(0.76, 0.91, 1.0);

        vec3 waterCol = mix(deepCol, shallowCol, shallowFactor);
        waterCol = mix(waterCol, skyReflect, clamp(fresnel * 0.68, 0.0, 0.72));

        // Subtle sunlit crest highlights + animated stylized ripple foam contours
        float crest = smoothstep(0.42, 0.82, hC);
        waterCol += vec3(0.16, 0.22, 0.24) * crest;
        float foamBand = smoothstep(0.66, 0.78, sin(p.x * 2.1 + uTime * 1.4) * cos(p.y * 2.1 - uTime * 1.2) + shallowFactor * 0.45);
        waterCol = mix(waterCol, vec3(0.92, 0.98, 1.0), foamBand * 0.28 * shallowFactor);

        // Crisp golden sun specular glints
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        waterCol += vec3(1.0, 0.96, 0.84) * spec * 1.15;

        // Subtle atmospheric distance fade into sunny horizon
        float horizonFade = smoothstep(42.0, 96.0, distCenter);
        waterCol = mix(waterCol, vec3(0.74, 0.90, 0.99), horizonFade * 0.85);

        gl_FragColor = vec4(waterCol, 0.96);
      }
    `,
  });

  return { material, uniforms };
}

export function createRealisticMaterials(
  renderer: THREE.WebGLRenderer,
  compactMobile = false
): RealisticMaterialLib {
  const maxAniso = compactMobile ? 2 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const sourceCache = new Map<
    string,
    Promise<{ img: HTMLImageElement | HTMLCanvasElement; normal: THREE.CanvasTexture | null }>
  >();

  const getCachedSource = (url: string, normalStrength: number) => {
    const existing = sourceCache.get(url);
    if (existing) return existing;
    const promise = new Promise<{
      img: HTMLImageElement | HTMLCanvasElement;
      normal: THREE.CanvasTexture | null;
    }>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        // Downscale 1024px PBR textures to 512px on mobile to cut texture VRAM by 75%
        let finalImg: HTMLImageElement | HTMLCanvasElement = img;
        if (compactMobile && (img.width > 512 || img.height > 512)) {
          const c = document.createElement('canvas');
          c.width = 512;
          c.height = 512;
          c.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
          finalImg = c;
        }
        const normal = compactMobile ? null : buildSobelNormalMap(img, normalStrength);
        resolve({ img: finalImg, normal });
      };
      img.onerror = reject;
      img.src = url;
    });
    sourceCache.set(url, promise);
    return promise;
  };

  const loadPbrPair = (
    url: string,
    repeatX: number,
    repeatY: number,
    mat: THREE.MeshStandardMaterial,
    normalStrength = 2.4
  ) => {
    void getCachedSource(url, normalStrength)
      .then(({ img, normal }) => {
        const tex = new THREE.Texture(img);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = maxAniso;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        mat.map = tex;

        if (normal) {
          const nClone = normal.clone();
          nClone.wrapS = nClone.wrapT = THREE.RepeatWrapping;
          nClone.repeat.set(repeatX, repeatY);
          nClone.anisotropy = maxAniso;
          nClone.needsUpdate = true;
          mat.normalMap = nClone;
          mat.normalScale.set(0.85, 0.85);
        }
        mat.needsUpdate = true;
      })
      .catch(() => {
        // Keep clean flat fallback color
      });
  };

  // Core PBR Materials (start with natural earthy fallbacks and immediately upgrade to 1K PBR + Sobel Normals)
  const stoneWall = new THREE.MeshStandardMaterial({
    color: '#dcd6cb',
    roughness: 0.82,
    metalness: 0.06,
  });
  loadPbrPair('/assets/textures/stone-wall.jpg', 1.6, 1.6, stoneWall, 2.8);

  const paleLimestone = new THREE.MeshStandardMaterial({
    color: '#ede7dc',
    roughness: 0.78,
    metalness: 0.05,
  });
  loadPbrPair('/assets/textures/stone-wall.jpg', 1.4, 1.4, paleLimestone, 2.3);

  const darkFortStone = new THREE.MeshStandardMaterial({
    color: '#6e6a70',
    roughness: 0.88,
    metalness: 0.12,
  });
  loadPbrPair('/assets/textures/stone-wall.jpg', 1.6, 1.6, darkFortStone, 3.0);

  const tudorWall = new THREE.MeshStandardMaterial({
    color: '#f2e8d6',
    roughness: 0.84,
    metalness: 0.04,
  });
  loadPbrPair('/assets/textures/tudor-wall.jpg', 1.2, 1.0, tudorWall, 2.4);

  // Synthesize high-res 512x512 overlapping medieval roof shingles + real Sobel Normal Maps
  const createShingleTextures = (
    baseRgb: [number, number, number],
    variance: number,
    mossChance: number
  ): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } => {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = `rgb(${Math.max(0, baseRgb[0] - 32)}, ${Math.max(0, baseRgb[1] - 32)}, ${Math.max(0, baseRgb[2] - 32)})`;
    ctx.fillRect(0, 0, size, size);

    let s = baseRgb[0] * 31 + baseRgb[1] * 17 + 911;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const rows = 10;
    const cols = 8;
    const rh = size / rows;
    const cw = size / cols;

    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + off;
        const y = r * rh;
        const dv = Math.round((rnd() - 0.5) * variance);
        const rr = Math.min(255, Math.max(0, baseRgb[0] + dv));
        const gg = Math.min(255, Math.max(0, baseRgb[1] + dv));
        const bb = Math.min(255, Math.max(0, baseRgb[2] + dv));

        // Tile vertical gradient (sunlit top -> shadowed overlapping bottom lip)
        const tg = ctx.createLinearGradient(0, y, 0, y + rh);
        tg.addColorStop(0, `rgb(${Math.min(255, rr + 16)}, ${Math.min(255, gg + 16)}, ${Math.min(255, bb + 14)})`);
        tg.addColorStop(0.78, `rgb(${rr}, ${gg}, ${bb})`);
        tg.addColorStop(1, `rgb(${Math.max(0, rr - 36)}, ${Math.max(0, gg - 36)}, ${Math.max(0, bb - 34)})`);
        ctx.fillStyle = tg;
        ctx.fillRect(x + 1.5, y + 1, cw - 3, rh - 1.5);

        // Subtle curved tile ridge highlight
        ctx.fillStyle = 'rgba(255, 250, 240, 0.14)';
        ctx.fillRect(x + 2, y + 1.5, cw - 4, 2.5);

        // Occasional weathered lichen/moss fleck
        if (rnd() < mossChance) {
          ctx.fillStyle = 'rgba(78, 108, 56, 0.36)';
          ctx.beginPath();
          ctx.arc(x + cw * (0.3 + rnd() * 0.4), y + rh * 0.72, 3.5 + rnd() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    const img = new Image();
    img.src = c.toDataURL();
    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2.4, 2.4);
    map.anisotropy = maxAniso;
    map.colorSpace = THREE.SRGBColorSpace;

    // Build Sobel normal map synchronously from canvas pixel data
    const srcData = ctx.getImageData(0, 0, size, size).data;
    const lum = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      lum[i] = (srcData[i * 4] * 0.299 + srcData[i * 4 + 1] * 0.587 + srcData[i * 4 + 2] * 0.114) / 255;
    }
    const nC = document.createElement('canvas');
    nC.width = nC.height = size;
    const nctx = nC.getContext('2d')!;
    const outImg = nctx.createImageData(size, size);
    const dst = outImg.data;
    const smp = (px: number, py: number) => lum[(((py % size) + size) % size) * size + (((px % size) + size) % size)];
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const dx = (smp(px + 1, py - 1) + 2 * smp(px + 1, py) + smp(px + 1, py + 1) - (smp(px - 1, py - 1) + 2 * smp(px - 1, py) + smp(px - 1, py + 1))) * 3.0;
        const dy = (smp(px - 1, py + 1) + 2 * smp(px, py + 1) + smp(px + 1, py + 1) - (smp(px - 1, py - 1) + 2 * smp(px, py - 1) + smp(px + 1, py - 1))) * 3.0;
        const len = Math.hypot(dx, dy, 1) || 1;
        const idx = (py * size + px) * 4;
        dst[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    nctx.putImageData(outImg, 0, 0);
    const normalMap = new THREE.CanvasTexture(nC);
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(2.4, 2.4);
    normalMap.anisotropy = maxAniso;
    return { map, normalMap };
  };

  const slateShingles = createShingleTextures([76, 92, 114], 26, 0.22);
  const roofSlate = new THREE.MeshStandardMaterial({
    map: slateShingles.map,
    normalMap: slateShingles.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.62,
    metalness: 0.16,
  });

  const blueShingles = createShingleTextures([58, 102, 152], 24, 0.15);
  const roofRoyalBlue = new THREE.MeshStandardMaterial({
    map: blueShingles.map,
    normalMap: blueShingles.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.56,
    metalness: 0.2,
  });

  const terraShingles = createShingleTextures([172, 86, 58], 30, 0.24);
  const roofTerracotta = new THREE.MeshStandardMaterial({
    map: terraShingles.map,
    normalMap: terraShingles.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.72,
    metalness: 0.06,
  });

  const cobblestone = new THREE.MeshStandardMaterial({
    color: '#d9d0c1',
    roughness: 0.84,
    metalness: 0.06,
  });
  loadPbrPair('/assets/textures/cobblestone.jpg', 8, 8, cobblestone, 2.5);

  const meadowGrass = new THREE.MeshStandardMaterial({
    color: '#b4c99e',
    roughness: 0.92,
    metalness: 0.02,
  });
  loadPbrPair('/assets/textures/meadow-grass.jpg', 6, 6, meadowGrass, 1.8);

  const outerMeadowGrass = new THREE.MeshStandardMaterial({
    color: '#9db886',
    roughness: 0.94,
    metalness: 0.02,
  });
  loadPbrPair('/assets/textures/meadow-grass.jpg', 22, 22, outerMeadowGrass, 1.8);

  // Warm Packed Sandy-Earth Military Training Ground Texture (Image 4!)
  const dirtC = document.createElement('canvas');
  dirtC.width = 256;
  dirtC.height = 256;
  const dctx = dirtC.getContext('2d')!;
  dctx.fillStyle = '#c8aa7c';
  dctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const dx = (i * 97) % 254;
    const dy = (i * 53) % 254;
    dctx.fillStyle =
      i % 3 === 0
        ? 'rgba(155, 118, 72, 0.26)'
        : i % 3 === 1
          ? 'rgba(232, 210, 168, 0.28)'
          : 'rgba(105, 84, 52, 0.16)';
    dctx.fillRect(dx, dy, 4 + (i % 5), 3 + (i % 4));
  }
  const dirtTex = new THREE.CanvasTexture(dirtC);
  dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping;
  dirtTex.repeat.set(5, 8);
  dirtTex.colorSpace = THREE.SRGBColorSpace;
  const trainingDirt = new THREE.MeshStandardMaterial({
    map: dirtTex,
    roughness: 0.92,
    metalness: 0.02,
  });

  // Realistic furrowed golden wheatfield canvas texture
  const wheatC = document.createElement('canvas');
  wheatC.width = 256;
  wheatC.height = 256;
  const wctx = wheatC.getContext('2d')!;
  wctx.fillStyle = '#c89b3c';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    wctx.fillStyle = y % 12 === 0 ? '#dfb555' : '#9c7124';
    wctx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 650; i++) {
    wctx.fillStyle = i % 2 === 0 ? 'rgba(248, 224, 140, 0.35)' : 'rgba(110, 74, 20, 0.28)';
    wctx.fillRect((i * 73) % 254, (i * 41) % 254, 4, 2);
  }
  const wheatTex = new THREE.CanvasTexture(wheatC);
  wheatTex.wrapS = wheatTex.wrapT = THREE.RepeatWrapping;
  wheatTex.repeat.set(2, 2);
  wheatTex.colorSpace = THREE.SRGBColorSpace;
  const wheatField = new THREE.MeshStandardMaterial({
    map: wheatTex,
    roughness: 0.9,
    metalness: 0.02,
  });

  // Natural weathered timber & oak materials
  const woodC = document.createElement('canvas');
  woodC.width = 128;
  woodC.height = 128;
  const wdtx = woodC.getContext('2d')!;
  wdtx.fillStyle = '#8b5e36';
  wdtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    wdtx.fillStyle = y % 32 === 0 ? '#9c6c40' : '#7a502c';
    wdtx.fillRect(0, y, 128, 14);
    wdtx.fillStyle = 'rgba(35, 20, 10, 0.4)';
    wdtx.fillRect(0, y + 14, 128, 2);
  }
  const woodTex = new THREE.CanvasTexture(woodC);
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.colorSpace = THREE.SRGBColorSpace;

  const woodTimber = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.85,
    metalness: 0.05,
  });
  const darkOak = new THREE.MeshStandardMaterial({
    color: '#6e4a2b',
    map: woodTex,
    roughness: 0.88,
    metalness: 0.06,
  });

  const desertRock = new THREE.MeshStandardMaterial({
    color: '#c9a677',
    roughness: 0.9,
    metalness: 0.04,
  });

  const goldMetal = new THREE.MeshStandardMaterial({
    color: '#e8b93c',
    roughness: 0.26,
    metalness: 0.88,
    emissive: '#78350f',
    emissiveIntensity: 0.14,
  });

  const steelMetal = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.34,
    metalness: 0.82,
  });

  // Realistic organic European forest foliage with GPU vertex wind-sway animation!
  const windUniform = { value: 0 };
  const attachWindSway = (mat: THREE.MeshStandardMaterial) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uWindTime;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float sway = sin(uWindTime * 1.9 + position.x * 2.2 + position.z * 1.8) * 0.045;
          transformed.x += sway * max(0.0, position.y + 0.35);
          transformed.z += cos(uWindTime * 1.4 + position.z * 2.0) * 0.028 * max(0.0, position.y + 0.35);`
        );
    };
    mat.customProgramCacheKey = () => 'wind-sway-foliage-v1';
  };

  const foliageDeep = new THREE.MeshStandardMaterial({
    color: '#346338',
    roughness: 0.86,
    metalness: 0.02,
  });
  attachWindSway(foliageDeep);

  const foliageSun = new THREE.MeshStandardMaterial({
    color: '#5a8b46',
    roughness: 0.82,
    metalness: 0.02,
  });
  attachWindSway(foliageSun);

  const warmWindow = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#ea8c1a',
    emissiveIntensity: 1.25,
    roughness: 0.22,
  });

  const torchEmissive = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f97316',
    emissiveIntensity: 2.3,
    roughness: 0.2,
  });

  // Soft Ground Ambient Occlusion Contact Shadow texture
  const aoC = document.createElement('canvas');
  aoC.width = 128;
  aoC.height = 128;
  const aox = aoC.getContext('2d')!;
  const aog = aox.createRadialGradient(64, 64, 8, 64, 64, 60);
  aog.addColorStop(0, 'rgba(15, 20, 12, 0.42)');
  aog.addColorStop(0.55, 'rgba(15, 20, 12, 0.22)');
  aog.addColorStop(1, 'rgba(15, 20, 12, 0)');
  aox.fillStyle = aog;
  aox.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(aoC);

  // Soft rising chimney smoke sprite
  const smkC = document.createElement('canvas');
  smkC.width = 128;
  smkC.height = 128;
  const smx = smkC.getContext('2d')!;
  const smg = smx.createRadialGradient(64, 64, 6, 64, 64, 58);
  smg.addColorStop(0, 'rgba(240, 240, 240, 0.55)');
  smg.addColorStop(0.5, 'rgba(220, 225, 232, 0.25)');
  smg.addColorStop(1, 'rgba(220, 225, 232, 0)');
  smx.fillStyle = smg;
  smx.fillRect(0, 0, 128, 128);
  const smokeSpriteMap = new THREE.CanvasTexture(smkC);

  // Radial Glow Sprite
  const glC = document.createElement('canvas');
  glC.width = 128;
  glC.height = 128;
  const glx = glC.getContext('2d')!;
  const glg = glx.createRadialGradient(64, 64, 2, 64, 64, 60);
  glg.addColorStop(0, 'rgba(255,255,255,1)');
  glg.addColorStop(0.3, 'rgba(255,255,255,0.7)');
  glg.addColorStop(1, 'rgba(255,255,255,0)');
  glx.fillStyle = glg;
  glx.fillRect(0, 0, 128, 128);
  const glowSpriteMap = new THREE.CanvasTexture(glC);

  // Selection Ring
  const rC = document.createElement('canvas');
  rC.width = 256;
  rC.height = 256;
  const rctx = rC.getContext('2d')!;
  rctx.strokeStyle = '#ffffff';
  rctx.lineWidth = 7;
  rctx.beginPath();
  rctx.arc(128, 128, 112, 0, Math.PI * 2);
  rctx.stroke();
  rctx.lineWidth = 3;
  rctx.setLineDash([16, 10]);
  rctx.beginPath();
  rctx.arc(128, 128, 92, 0, Math.PI * 2);
  rctx.stroke();
  const ringMap = new THREE.CanvasTexture(rC);

  // Realistic Golden-Hour Atmospheric Sky Dome
  const skyC = document.createElement('canvas');
  skyC.width = 512;
  skyC.height = 256;
  const kctx = skyC.getContext('2d')!;
  const sg = kctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0.0, '#4489d6');
  sg.addColorStop(0.36, '#89c4f4');
  sg.addColorStop(0.62, '#d8effa');
  sg.addColorStop(0.74, '#f7ebd2');
  sg.addColorStop(1.0, '#74b8e6');
  kctx.fillStyle = sg;
  kctx.fillRect(0, 0, 512, 256);

  const sunHalo = kctx.createRadialGradient(115, 92, 8, 115, 92, 165);
  sunHalo.addColorStop(0, 'rgba(255, 252, 232, 0.92)');
  sunHalo.addColorStop(0.35, 'rgba(255, 232, 175, 0.38)');
  sunHalo.addColorStop(1, 'rgba(255, 232, 175, 0)');
  kctx.fillStyle = sunHalo;
  kctx.fillRect(0, 0, 512, 256);

  const skyMap = new THREE.CanvasTexture(skyC);
  skyMap.colorSpace = THREE.SRGBColorSpace;

  const { material: waterMaterial, uniforms: waterUniforms } = createRealisticWaterShader();

  return {
    stoneWall,
    paleLimestone,
    darkFortStone,
    tudorWall,
    roofSlate,
    roofTerracotta,
    roofRoyalBlue,
    cobblestone,
    meadowGrass,
    outerMeadowGrass,
    trainingDirt,
    wheatField,
    desertRock,
    woodTimber,
    darkOak,
    goldMetal,
    steelMetal,
    foliageDeep,
    foliageSun,
    warmWindow,
    torchEmissive,
    contactShadowMap,
    smokeSpriteMap,
    glowSpriteMap,
    ringMap,
    skyMap,
    waterMaterial,
    waterUniforms,
    windUniform,
  };
}
