import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltPuddleMask: THREE.CanvasTexture;
  basaltMap: THREE.CanvasTexture;
  basaltBump: THREE.CanvasTexture;
  basaltNormal: THREE.CanvasTexture;
  sandstoneMap: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  sandstoneNormal: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileNormal: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  foliageAlpha: THREE.CanvasTexture;
  courtyardMap: THREE.CanvasTexture;
  courtyardNormal: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512, virtualSize = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (virtualSize !== size) {
    const s = size / virtualSize;
    ctx.scale(s, s);
  }
  return [canvas, ctx];
}

function pseudoNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Sobel height-to-tangent-space normal map generator (linear NoColorSpace).
 * Produces crisp micro-surface relief without external asset URLs.
 */
function heightCanvasToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  aniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const lum = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = lum(x - 1, y - 1);
      const t = lum(x, y - 1);
      const tr = lum(x + 1, y - 1);
      const l = lum(x - 1, y);
      const r = lum(x + 1, y);
      const bl = lum(x - 1, y + 1);
      const b = lum(x, y + 1);
      const br = lum(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = aniso;
  return tex;
}

/**
 * Procedural HDR Equirectangular Morning Sky DataTexture for PMREMGenerator IBL.
 * Produces rich cool blue zenith, warm peachy horizon, and HDR solar disc (>14.0).
 */
export function createMorningSkyHDRI(
  renderer: THREE.WebGLRenderer,
  sunDirection = new THREE.Vector3(165, 38, 88).normalize(),
  width = 256,
  height = 128,
  useFloatHdr = false
): THREE.Texture {
  const gl = renderer.getContext();
  const canUseFloat =
    useFloatHdr &&
    Boolean(gl.getExtension('EXT_color_buffer_float')) &&
    Boolean(gl.getExtension('OES_texture_float_linear'));

  const sDir = sunDirection.clone().normalize();
  const dir = new THREE.Vector3();

  const total = width * height * 4;
  const floatData = canUseFloat ? new Float32Array(total) : null;
  const byteData = canUseFloat ? null : new Uint8Array(total);

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const phi = (1.0 - v) * Math.PI; // 0 = zenith, PI = nadir
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const theta = u * Math.PI * 2;
      dir.set(sinPhi * Math.cos(theta), cosPhi, sinPhi * Math.sin(theta));

      let r: number;
      let g: number;
      let b: number;

      if (cosPhi >= 0) {
        const up = Math.pow(Math.max(cosPhi, 0.0001), 0.48);
        // Fresh morning sky zenith -> warm golden-peach horizon
        r = THREE.MathUtils.lerp(1.65, 0.30, up);
        g = THREE.MathUtils.lerp(1.18, 0.66, up);
        b = THREE.MathUtils.lerp(0.80, 1.52, up);

        // Soft Mie horizon glow around low morning sun
        const sunDot = Math.max(0, dir.dot(sDir));
        const haze = Math.pow(Math.max(sunDot, 0.0001), 4.0) * (1.0 - up * 0.6);
        r += haze * 2.4;
        g += haze * 1.48;
        b += haze * 0.68;

        // Bright HDR solar aureole & sun core
        const halo = Math.pow(Math.max(sunDot, 0.0001), 28.0);
        r += halo * 5.0;
        g += halo * 3.1;
        b += halo * 1.4;

        const core = Math.pow(Math.max(sunDot, 0.0001), 420.0);
        r += core * 18.0;
        g += core * 12.5;
        b += core * 7.2;
      } else {
        // Warm Deccan ground bounce for downward normals
        const down = Math.min(1, -cosPhi * 1.8);
        r = THREE.MathUtils.lerp(0.45, 0.16, down);
        g = THREE.MathUtils.lerp(0.35, 0.13, down);
        b = THREE.MathUtils.lerp(0.28, 0.10, down);
      }

      const idx = (y * width + x) * 4;
      if (floatData) {
        floatData[idx] = r;
        floatData[idx + 1] = g;
        floatData[idx + 2] = b;
        floatData[idx + 3] = 1.0;
      } else if (byteData) {
        // Soft Reinhard compress into [0..255] sRGB for 100% universal mobile GPU safety
        const tr = r / (1.0 + r * 0.65);
        const tg = g / (1.0 + g * 0.65);
        const tb = b / (1.0 + b * 0.65);
        byteData[idx] = Math.round(Math.min(1, Math.pow(Math.max(tr, 0), 1 / 2.2)) * 255);
        byteData[idx + 1] = Math.round(Math.min(1, Math.pow(Math.max(tg, 0), 1 / 2.2)) * 255);
        byteData[idx + 2] = Math.round(Math.min(1, Math.pow(Math.max(tb, 0), 1 / 2.2)) * 255);
        byteData[idx + 3] = 255;
      }
    }
  }

  const equirect = floatData
    ? new THREE.DataTexture(floatData, width, height, THREE.RGBAFormat, THREE.FloatType)
    : new THREE.DataTexture(byteData!, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = floatData ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
  equirect.minFilter = THREE.LinearFilter;
  equirect.magFilter = THREE.LinearFilter;
  equirect.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromEquirectangular(equirect).texture;
  equirect.dispose();
  pmrem.dispose();
  return envTex;
}

export function createProceduralTextures(
  maxAnisotropy: number,
  lowMemoryMobile = false
): ProceduralTextureSet {
  const aniso = Math.min(maxAnisotropy || 1, lowMemoryMobile ? 4 : 8);
  const texSize = lowMemoryMobile ? 256 : 512;

  // 1. Cracked Aggregate Asphalt Road Map + Bump + Deep Normal + Roughness + Puddle Mask
  const [aCanvas, aCtx] = makeCanvas(texSize, 512);
  const [abCanvas, abCtx] = makeCanvas(texSize, 512);
  const [arCanvas, arCtx] = makeCanvas(texSize, 512);
  const [apCanvas, apCtx] = makeCanvas(texSize, 512);
  const randA = pseudoNoise(101);

  aCtx.fillStyle = '#2a2e35';
  aCtx.fillRect(0, 0, 512, 512);
  abCtx.fillStyle = '#808080';
  abCtx.fillRect(0, 0, 512, 512);
  arCtx.fillStyle = '#c8c8c8'; // realistic damp asphalt base roughness (~0.78)
  arCtx.fillRect(0, 0, 512, 512);
  apCtx.fillStyle = '#181818'; // subtle damp sheen everywhere
  apCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 24000; i++) {
    const x = randA() * 512;
    const y = randA() * 512;
    const sz = randA() > 0.85 ? 1.8 : 1.2;
    const v = Math.floor(32 + randA() * 34);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    aCtx.fillRect(x, y, sz, sz);

    const hv = Math.floor(104 + randA() * 52);
    abCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    abCtx.fillRect(x, y, sz, sz);
  }

  // Realistic hairline branching tar cracks carved cleanly into albedo + height/normal maps
  const drawCrack = (sx: number, sy: number, segs: number, angleBase: number, width: number) => {
    let cx = sx;
    let cy = sy;
    let ang = angleBase;
    aCtx.beginPath();
    abCtx.beginPath();
    aCtx.moveTo(cx, cy);
    abCtx.moveTo(cx, cy);
    for (let k = 0; k < segs; k++) {
      ang += (randA() - 0.5) * 0.78;
      const stepLen = 12 + randA() * 20;
      cx += Math.cos(ang) * stepLen;
      cy += Math.sin(ang) * stepLen;
      aCtx.lineTo(cx, cy);
      abCtx.lineTo(cx, cy);
      if (randA() > 0.72 && width > 0.95) {
        drawCrack(cx, cy, 3, ang + (randA() > 0.5 ? 0.75 : -0.75), width * 0.6);
      }
    }
    // Subtle dark hairline recess (drawn underneath, zero thick grey overstroke)
    aCtx.strokeStyle = 'rgba(10, 12, 16, 0.72)';
    aCtx.lineWidth = width;
    aCtx.lineCap = 'round';
    aCtx.lineJoin = 'round';
    aCtx.stroke();

    // Subtle groove in height map for crisp raking morning highlights
    abCtx.strokeStyle = '#383838';
    abCtx.lineWidth = width + 0.8;
    abCtx.lineCap = 'round';
    abCtx.lineJoin = 'round';
    abCtx.stroke();
  };

  for (let s = 0; s < 10; s++) {
    drawCrack(randA() * 512, randA() * 512, 7 + Math.floor(randA() * 5), randA() * Math.PI * 2, 1.0 + randA() * 0.8);
  }

  // Organic multi-lobed standing rainwater puddles (feathered edges so roads never look spotted)
  const puddleClusters = [
    [
      { x: 148, y: 120, r: 92 },
      { x: 185, y: 158, r: 66 },
      { x: 112, y: 148, r: 58 },
    ],
    [
      { x: 368, y: 292, r: 98 },
      { x: 332, y: 338, r: 70 },
      { x: 404, y: 248, r: 60 },
    ],
    [
      { x: 220, y: 425, r: 76 },
      { x: 268, y: 448, r: 54 },
    ],
  ];
  for (const cluster of puddleClusters) {
    for (const lobe of cluster) {
      // Gently darken wet tarmac inside puddle
      const ag = aCtx.createRadialGradient(lobe.x, lobe.y, lobe.r * 0.1, lobe.x, lobe.y, lobe.r);
      ag.addColorStop(0, 'rgba(10, 14, 18, 0.34)');
      ag.addColorStop(0.55, 'rgba(12, 16, 20, 0.18)');
      ag.addColorStop(1, 'rgba(12, 16, 20, 0)');
      aCtx.fillStyle = ag;
      aCtx.beginPath();
      aCtx.arc(lobe.x, lobe.y, lobe.r, 0, Math.PI * 2);
      aCtx.fill();

      // Softly level aggregate inside puddle so water reflection stays smooth without hard ring borders
      const hg = abCtx.createRadialGradient(lobe.x, lobe.y, lobe.r * 0.15, lobe.x, lobe.y, lobe.r);
      hg.addColorStop(0, 'rgba(128, 128, 128, 0.88)');
      hg.addColorStop(0.6, 'rgba(128, 128, 128, 0.42)');
      hg.addColorStop(1, 'rgba(128, 128, 128, 0)');
      abCtx.fillStyle = hg;
      abCtx.beginPath();
      abCtx.arc(lobe.x, lobe.y, lobe.r, 0, Math.PI * 2);
      abCtx.fill();

      // Glossy wet roughness inside puddle (~0.06) tapering smoothly to damp asphalt
      const rg = arCtx.createRadialGradient(lobe.x, lobe.y, lobe.r * 0.18, lobe.x, lobe.y, lobe.r);
      rg.addColorStop(0, 'rgba(18, 18, 18, 0.92)');
      rg.addColorStop(0.6, 'rgba(72, 72, 72, 0.52)');
      rg.addColorStop(1, 'rgba(120, 120, 120, 0)');
      arCtx.fillStyle = rg;
      arCtx.beginPath();
      arCtx.arc(lobe.x, lobe.y, lobe.r, 0, Math.PI * 2);
      arCtx.fill();

      // Soft feathered puddle mask (sharp mirror at core, smooth fade into damp asphalt)
      const pg = apCtx.createRadialGradient(lobe.x, lobe.y, lobe.r * 0.15, lobe.x, lobe.y, lobe.r);
      pg.addColorStop(0, 'rgba(245, 245, 245, 0.92)');
      pg.addColorStop(0.55, 'rgba(175, 175, 175, 0.52)');
      pg.addColorStop(1, 'rgba(24, 24, 24, 0)');
      apCtx.fillStyle = pg;
      apCtx.beginPath();
      apCtx.arc(lobe.x, lobe.y, lobe.r, 0, Math.PI * 2);
      apCtx.fill();
    }
  }

  // Damp tire-polished wheel tracks (darker & subtly sleeker sheen)
  aCtx.fillStyle = 'rgba(18,20,24,0.28)';
  aCtx.fillRect(92, 0, 74, 512);
  aCtx.fillRect(346, 0, 74, 512);
  arCtx.fillStyle = 'rgba(120,120,120,0.34)';
  arCtx.fillRect(96, 0, 68, 512);
  arCtx.fillRect(350, 0, 68, 512);
  apCtx.fillStyle = 'rgba(85,85,85,0.28)';
  apCtx.fillRect(92, 0, 74, 512);
  apCtx.fillRect(346, 0, 74, 512);

  // Dusty shoulder grit
  aCtx.fillStyle = 'rgba(148,124,92,0.18)';
  aCtx.fillRect(0, 0, 22, 512);
  aCtx.fillRect(490, 0, 22, 512);
  arCtx.fillStyle = '#f2f2f2';
  arCtx.fillRect(0, 0, 24, 512);
  arCtx.fillRect(488, 0, 24, 512);

  const asphaltMap = new THREE.CanvasTexture(aCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = aniso;

  const asphaltBump = new THREE.CanvasTexture(abCanvas);
  asphaltBump.wrapS = asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.anisotropy = aniso;

  const asphaltNormal = heightCanvasToNormalMap(abCanvas, 1.15, aniso, 1, 1);

  const asphaltRoughness = new THREE.CanvasTexture(arCanvas);
  asphaltRoughness.colorSpace = THREE.NoColorSpace;
  asphaltRoughness.wrapS = asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.anisotropy = aniso;

  const asphaltPuddleMask = new THREE.CanvasTexture(apCanvas);
  asphaltPuddleMask.colorSpace = THREE.NoColorSpace;
  asphaltPuddleMask.wrapS = asphaltPuddleMask.wrapT = THREE.RepeatWrapping;
  asphaltPuddleMask.anisotropy = aniso;

  // 2. Chiseled Deccan Basalt Stone + Deep Mortar Bump + Normal
  const [bCanvas, bCtx] = makeCanvas(texSize, 512);
  const [bbCanvas, bbCtx] = makeCanvas(texSize, 512);
  const randB = pseudoNoise(203);
  bCtx.fillStyle = '#403831';
  bCtx.fillRect(0, 0, 512, 512);
  bbCtx.fillStyle = '#181818';
  bbCtx.fillRect(0, 0, 512, 512);
  const rows = 10;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 5;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 3;
      const by = r * rowH + 3;
      const bw = colW - 6;
      const bh = rowH - 6;
      const tint = Math.floor((randB() - 0.5) * 34);
      const warm = Math.floor(randB() * 12);
      bCtx.fillStyle = `rgb(${98 + tint + warm},${87 + tint},${77 + tint})`;
      bCtx.fillRect(bx, by, bw, bh);
      bCtx.fillStyle = 'rgba(225,212,188,0.18)';
      bCtx.fillRect(bx, by, bw, 3);
      bCtx.fillStyle = 'rgba(20,16,12,0.22)';
      bCtx.fillRect(bx, by + bh - 3, bw, 3);
      for (let g = 0; g < 22; g++) {
        const gx = bx + randB() * (bw - 5);
        const gy = by + randB() * (bh - 5);
        bCtx.fillStyle = randB() > 0.5 ? 'rgba(28,22,18,0.22)' : 'rgba(186,170,150,0.14)';
        bCtx.fillRect(gx, gy, 4, 2);
        bbCtx.fillStyle = randB() > 0.5 ? '#585858' : '#b8b8b8';
        bbCtx.fillRect(gx, gy, 4, 2);
      }
      bbCtx.fillStyle = `rgb(${165 + tint},${165 + tint},${165 + tint})`;
      bbCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      bbCtx.fillStyle = '#e0e0e0';
      bbCtx.fillRect(bx, by, bw, 3);
    }
  }
  const basaltMap = new THREE.CanvasTexture(bCanvas);
  basaltMap.colorSpace = THREE.SRGBColorSpace;
  basaltMap.wrapS = basaltMap.wrapT = THREE.RepeatWrapping;
  basaltMap.repeat.set(3, 1.4);
  basaltMap.anisotropy = aniso;

  const basaltBump = new THREE.CanvasTexture(bbCanvas);
  basaltBump.wrapS = basaltBump.wrapT = THREE.RepeatWrapping;
  basaltBump.repeat.set(3, 1.4);

  const basaltNormal = heightCanvasToNormalMap(bbCanvas, 1.85, aniso, 3, 1.4);

  // 3. Carved Sandstone / Troweled Lime Plaster + Crisp Hairline Relief Normal
  const [sCanvas, sCtx] = makeCanvas(texSize, 512);
  const [sbCanvas, sbCtx] = makeCanvas(texSize, 512);
  const randS = pseudoNoise(307);
  sCtx.fillStyle = '#e7d2b3';
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#909090';
  sbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = randS() * 512;
    const y = randS() * 512;
    const a = randS() * 0.11;
    sCtx.fillStyle = randS() > 0.5 ? `rgba(255,248,230,${a})` : `rgba(155,112,68,${a})`;
    sCtx.fillRect(x, y, 8, 4);
    sbCtx.fillStyle = randS() > 0.5 ? 'rgba(218,218,218,0.28)' : 'rgba(82,82,82,0.28)';
    sbCtx.fillRect(x, y, 7, 4);
  }
  for (let y = 0; y < 512; y += 64) {
    sCtx.fillStyle = 'rgba(130,96,60,0.20)';
    sCtx.fillRect(0, y, 512, 3);
    sbCtx.fillStyle = '#404040';
    sbCtx.fillRect(0, y, 512, 3);
  }
  // Fine plaster hairline weathering cracks
  sbCtx.strokeStyle = '#383838';
  sbCtx.lineWidth = 1.4;
  for (let c = 0; c < 6; c++) {
    let px = randS() * 512;
    let py = randS() * 512;
    sbCtx.beginPath();
    sbCtx.moveTo(px, py);
    for (let k = 0; k < 5; k++) {
      px += (randS() - 0.5) * 32;
      py += 12 + randS() * 22;
      sbCtx.lineTo(px, py);
    }
    sbCtx.stroke();
  }
  const sandstoneMap = new THREE.CanvasTexture(sCanvas);
  sandstoneMap.colorSpace = THREE.SRGBColorSpace;
  sandstoneMap.wrapS = sandstoneMap.wrapT = THREE.RepeatWrapping;
  sandstoneMap.anisotropy = aniso;

  const sandstoneBump = new THREE.CanvasTexture(sbCanvas);
  sandstoneBump.wrapS = sandstoneBump.wrapT = THREE.RepeatWrapping;

  const sandstoneNormal = heightCanvasToNormalMap(sbCanvas, 1.35, aniso, 1, 1);

  // 4. Terracotta Kavelu Sloped Roof Tiles + Height/Normal
  const [rCanvas, rCtx] = makeCanvas(texSize, 512);
  const [rhCanvas, rhCtx] = makeCanvas(texSize, 512);
  const randR = pseudoNoise(409);
  rCtx.fillStyle = '#8b3e28';
  rCtx.fillRect(0, 0, 512, 512);
  rhCtx.fillStyle = '#404040';
  rhCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 24) {
    for (let x = 0; x < 512; x += 32) {
      const shift = Math.floor((randR() - 0.5) * 32);
      rCtx.fillStyle = `rgb(${160 + shift},${75 + Math.floor(shift * 0.6)},${49 + Math.floor(shift * 0.4)})`;
      rCtx.fillRect(x + 2, y + 2, 28, 19);
      rCtx.fillStyle = 'rgba(255,210,175,0.16)';
      rCtx.fillRect(x + 4, y + 3, 12, 16);
      rCtx.fillStyle = 'rgba(35,12,8,0.45)';
      rCtx.fillRect(x, y + 21, 32, 3);

      rhCtx.fillStyle = '#a8a8a8';
      rhCtx.fillRect(x + 2, y + 2, 28, 19);
      rhCtx.fillStyle = '#e4e4e4';
      rhCtx.fillRect(x + 8, y + 3, 12, 17);
      rhCtx.fillStyle = '#282828';
      rhCtx.fillRect(x, y + 21, 32, 3);
    }
  }
  const roofTileMap = new THREE.CanvasTexture(rCanvas);
  roofTileMap.colorSpace = THREE.SRGBColorSpace;
  roofTileMap.wrapS = roofTileMap.wrapT = THREE.RepeatWrapping;
  roofTileMap.anisotropy = aniso;
  const roofTileNormal = heightCanvasToNormalMap(rhCanvas, 2.4, aniso, 1, 1);

  // 5. Carved Teakwood Planks + Height/Normal
  const [wCanvas, wCtx] = makeCanvas(texSize, 512);
  const [whCanvas, whCtx] = makeCanvas(texSize, 512);
  const randW = pseudoNoise(607);
  wCtx.fillStyle = '#4a2b18';
  wCtx.fillRect(0, 0, 512, 512);
  whCtx.fillStyle = '#808080';
  whCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    const t = Math.floor((randW() - 0.5) * 18);
    wCtx.fillStyle = `rgb(${76 + t},${44 + Math.floor(t * 0.7)},${24 + Math.floor(t * 0.5)})`;
    wCtx.fillRect(x + 2, 0, 60, 512);
    whCtx.fillStyle = '#a0a0a0';
    whCtx.fillRect(x + 2, 0, 60, 512);
    for (let g = 0; g < 95; g++) {
      const gx = x + 4 + randW() * 54;
      const gy = randW() * 512;
      const gl = 24 + randW() * 48;
      wCtx.fillStyle = randW() > 0.5 ? 'rgba(25,12,6,0.22)' : 'rgba(130,82,48,0.16)';
      wCtx.fillRect(gx, gy, 2, gl);
      whCtx.fillStyle = randW() > 0.5 ? '#707070' : '#bcbcbc';
      whCtx.fillRect(gx, gy, 2, gl);
    }
    wCtx.fillStyle = '#23130a';
    wCtx.fillRect(x, 0, 3, 512);
    whCtx.fillStyle = '#202020';
    whCtx.fillRect(x, 0, 3, 512);
  }
  const woodMap = new THREE.CanvasTexture(wCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = aniso;
  const woodNormal = heightCanvasToNormalMap(whCanvas, 2.0, aniso, 1, 1);

  // 5b. Furrowed Tropical Tree Bark Map + Deep Tangent Normal
  const [bkCanvas, bkCtx] = makeCanvas(texSize, 512);
  const [bkhCanvas, bkhCtx] = makeCanvas(texSize, 512);
  const randBk = pseudoNoise(821);
  bkCtx.fillStyle = '#4e3928';
  bkCtx.fillRect(0, 0, 512, 512);
  bkhCtx.fillStyle = '#707070';
  bkhCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 65; i++) {
    let bx = randBk() * 512;
    const fw = 5 + randBk() * 14;
    const dark = randBk() > 0.45;
    bkCtx.strokeStyle = dark ? 'rgba(30,20,12,0.75)' : 'rgba(122,94,68,0.52)';
    bkCtx.lineWidth = fw;
    bkhCtx.strokeStyle = dark ? '#202020' : '#dedede';
    bkhCtx.lineWidth = fw;
    bkCtx.beginPath();
    bkhCtx.beginPath();
    bkCtx.moveTo(bx, 0);
    bkhCtx.moveTo(bx, 0);
    for (let y = 32; y <= 512; y += 32) {
      bx += (randBk() - 0.5) * 16;
      bkCtx.lineTo(bx, y);
      bkhCtx.lineTo(bx, y);
    }
    bkCtx.stroke();
    bkhCtx.stroke();
  }
  const barkMap = new THREE.CanvasTexture(bkCanvas);
  barkMap.colorSpace = THREE.SRGBColorSpace;
  barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping;
  barkMap.repeat.set(2, 3);
  barkMap.anisotropy = aniso;
  const barkNormal = heightCanvasToNormalMap(bkhCanvas, 3.2, aniso, 2, 3);

  // 5c. Woven Cotton/Linen Cloth Micro-Weave Normal Map
  const fbSize = lowMemoryMobile ? 128 : 256;
  const [fbCanvas, fbCtx] = makeCanvas(fbSize);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, fbSize, fbSize);
  for (let y = 0; y < fbSize; y += 4) {
    for (let x = 0; x < fbSize; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      fbCtx.fillStyle = alt ? '#c8c8c8' : '#4a4a4a';
      fbCtx.fillRect(x, y, 2, 3);
      fbCtx.fillStyle = alt ? '#525252' : '#c0c0c0';
      fbCtx.fillRect(x + 2, y + 1, 2, 3);
    }
  }
  const fabricNormal = heightCanvasToNormalMap(fbCanvas, 1.8, aniso, 6, 6);

  // 5d. Alpha-Mapped Botanical Leaf Cluster Cutout (for alphaTest shrub/foliage cards)
  const [faCanvas, faCtx] = makeCanvas(256);
  const randFa = pseudoNoise(947);
  faCtx.fillStyle = '#000000';
  faCtx.fillRect(0, 0, 256, 256);
  faCtx.fillStyle = '#ffffff';
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2 + (randFa() - 0.5) * 0.3;
    const dist = 24 + randFa() * 64;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 128 + Math.sin(ang) * dist;
    faCtx.save();
    faCtx.translate(lx, ly);
    faCtx.rotate(ang);
    faCtx.beginPath();
    faCtx.ellipse(0, 0, 24 + randFa() * 14, 11 + randFa() * 7, 0, 0, Math.PI * 2);
    faCtx.fill();
    faCtx.restore();
  }
  const foliageAlpha = new THREE.CanvasTexture(faCanvas);
  foliageAlpha.colorSpace = THREE.NoColorSpace;
  foliageAlpha.anisotropy = aniso;

  // 6. Shahabad Stone Courtyard Pavers + Normal
  const [pCanvas, pCtx] = makeCanvas(texSize, 512);
  const [phCanvas, phCtx] = makeCanvas(texSize, 512);
  const randP = pseudoNoise(709);
  pCtx.fillStyle = '#6f6558';
  pCtx.fillRect(0, 0, 512, 512);
  phCtx.fillStyle = '#262626';
  phCtx.fillRect(0, 0, 512, 512);
  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const shade = Math.floor((randP() - 0.5) * 26);
      pCtx.fillStyle = `rgb(${164 + shade},${150 + shade},${128 + shade})`;
      pCtx.fillRect(x + 2, y + 2, step - 4, step - 4);
      pCtx.fillStyle = 'rgba(255,245,228,0.16)';
      pCtx.fillRect(x + 3, y + 3, step - 6, 3);

      phCtx.fillStyle = `rgb(${175 + shade},${175 + shade},${175 + shade})`;
      phCtx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  const courtyardMap = new THREE.CanvasTexture(pCanvas);
  courtyardMap.colorSpace = THREE.SRGBColorSpace;
  courtyardMap.wrapS = courtyardMap.wrapT = THREE.RepeatWrapping;
  courtyardMap.repeat.set(4, 4);
  courtyardMap.anisotropy = aniso;
  const courtyardNormal = heightCanvasToNormalMap(phCanvas, 1.55, aniso, 4, 4);

  // 7. Sahyadri Deccan Earth & Grass Terrain + Normal
  const [gCanvas, gCtx] = makeCanvas(texSize, 512);
  const [ghCanvas, ghCtx] = makeCanvas(texSize, 512);
  const randG = pseudoNoise(503);
  gCtx.fillStyle = '#667e43';
  gCtx.fillRect(0, 0, 512, 512);
  ghCtx.fillStyle = '#808080';
  ghCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    const pick = randG();
    gCtx.fillStyle =
      pick > 0.65
        ? 'rgba(132,150,84,0.36)'
        : pick > 0.25
        ? 'rgba(74,98,48,0.32)'
        : 'rgba(168,138,94,0.24)';
    gCtx.fillRect(x, y, 5, 5);
    const hv = pick > 0.65 ? 165 : pick > 0.25 ? 115 : 85;
    ghCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ghCtx.fillRect(x, y, 4, 4);
  }
  const grassMap = new THREE.CanvasTexture(gCanvas);
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(68, 68);
  grassMap.anisotropy = aniso;

  const grassNormal = heightCanvasToNormalMap(ghCanvas, 1.9, aniso, 68, 68);

  // 8. Seamless Tileable Mutha River Water Wave Height -> Normal Map
  const waSize = lowMemoryMobile ? 128 : 256;
  const [waCanvas, waCtx] = makeCanvas(waSize);
  const waImg = waCtx.createImageData(waSize, waSize);
  const waData = waImg.data;
  const tau = Math.PI * 2;
  for (let y = 0; y < waSize; y++) {
    const ny = y / waSize;
    for (let x = 0; x < waSize; x++) {
      const nx = x / waSize;
      const w1 = Math.sin(tau * (nx * 3 + ny * 2));
      const w2 = Math.cos(tau * (nx * 5 - ny * 4)) * 0.65;
      const w3 = Math.sin(tau * (nx * 8 + ny * 7 + 0.35)) * 0.35;
      const w4 = Math.cos(tau * (ny * 11 - nx * 2)) * 0.25;
      const val = Math.max(0, Math.min(255, Math.round(128 + (w1 + w2 + w3 + w4) * 46)));
      const idx = (y * waSize + x) * 4;
      waData[idx] = val;
      waData[idx + 1] = val;
      waData[idx + 2] = val;
      waData[idx + 3] = 255;
    }
  }
  waCtx.putImageData(waImg, 0, 0);
  const waterNormal = heightCanvasToNormalMap(waCanvas, 1.65, aniso, 4, 38);

  // 9. Soft Radial Contact Shadow Disc
  const [cCanvas, cCtx] = makeCanvas(128);
  const grad = cCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 12, 8, 0.56)');
  grad.addColorStop(0.55, 'rgba(18, 12, 8, 0.26)');
  grad.addColorStop(1, 'rgba(18, 12, 8, 0)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cCanvas);

  // 10. Soft Radial Glow Sprite (Golden dust motes + lamp twilight ground pools)
  const [pCanvas2, pCtx2] = makeCanvas(64);
  const pGrad = pCtx2.createRadialGradient(32, 32, 1, 32, 32, 31);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  pGrad.addColorStop(0.35, 'rgba(255, 240, 200, 0.55)');
  pGrad.addColorStop(1, 'rgba(255, 220, 160, 0.0)');
  pCtx2.fillStyle = pGrad;
  pCtx2.fillRect(0, 0, 64, 64);
  const particleGlow = new THREE.CanvasTexture(pCanvas2);

  return {
    asphaltMap,
    asphaltBump,
    asphaltNormal,
    asphaltRoughness,
    asphaltPuddleMask,
    basaltMap,
    basaltBump,
    basaltNormal,
    sandstoneMap,
    sandstoneBump,
    sandstoneNormal,
    roofTileMap,
    roofTileNormal,
    woodMap,
    woodNormal,
    barkMap,
    barkNormal,
    fabricNormal,
    foliageAlpha,
    courtyardMap,
    courtyardNormal,
    grassMap,
    grassNormal,
    waterNormal,
    contactShadow,
    particleGlow,
    dispose() {
      asphaltMap.dispose();
      asphaltBump.dispose();
      asphaltNormal.dispose();
      asphaltRoughness.dispose();
      asphaltPuddleMask.dispose();
      basaltMap.dispose();
      basaltBump.dispose();
      basaltNormal.dispose();
      sandstoneMap.dispose();
      sandstoneBump.dispose();
      sandstoneNormal.dispose();
      roofTileMap.dispose();
      roofTileNormal.dispose();
      woodMap.dispose();
      woodNormal.dispose();
      barkMap.dispose();
      barkNormal.dispose();
      fabricNormal.dispose();
      foliageAlpha.dispose();
      courtyardMap.dispose();
      courtyardNormal.dispose();
      grassMap.dispose();
      grassNormal.dispose();
      waterNormal.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
    },
  };
}
