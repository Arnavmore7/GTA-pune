import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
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

export function createProceduralTextures(
  maxAnisotropy: number,
  lowMemoryMobile = false
): ProceduralTextureSet {
  const aniso = Math.min(maxAnisotropy || 1, lowMemoryMobile ? 4 : 8);
  const texSize = lowMemoryMobile ? 256 : 512;

  // 1. Aggregate Asphalt Road Map + Bump + Tangent Normal + Micro Roughness
  const [aCanvas, aCtx] = makeCanvas(texSize, 512);
  const [abCanvas, abCtx] = makeCanvas(texSize, 512);
  const [arCanvas, arCtx] = makeCanvas(texSize, 512);
  const randA = pseudoNoise(101);

  aCtx.fillStyle = '#34383f';
  aCtx.fillRect(0, 0, 512, 512);
  abCtx.fillStyle = '#808080';
  abCtx.fillRect(0, 0, 512, 512);
  arCtx.fillStyle = '#d4d4d4'; // default high roughness (~0.83)
  arCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 20000; i++) {
    const x = randA() * 512;
    const y = randA() * 512;
    const sz = randA() > 0.78 ? 2 : 1.5;
    const v = Math.floor(38 + randA() * 48);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    aCtx.fillRect(x, y, sz, sz);

    const hv = Math.floor(78 + randA() * 110);
    abCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    abCtx.fillRect(x, y, sz, sz);
  }
  // Subtle weathered tar hairline seams & aggregate specular grit
  aCtx.strokeStyle = 'rgba(20, 22, 26, 0.35)';
  aCtx.lineWidth = 1.2;
  for (let s = 0; s < 5; s++) {
    aCtx.beginPath();
    let cx = randA() * 512;
    let cy = randA() * 512;
    aCtx.moveTo(cx, cy);
    for (let k = 0; k < 6; k++) {
      cx += (randA() - 0.5) * 34;
      cy += 18 + randA() * 24;
      aCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
  }
  // Tire-polished wheel tracks (darker & smoother specular gleam at grazing sun angles!)
  aCtx.fillStyle = 'rgba(18,20,24,0.32)';
  aCtx.fillRect(92, 0, 74, 512);
  aCtx.fillRect(346, 0, 74, 512);
  arCtx.fillStyle = '#929292'; // ~0.57 roughness inside polished tire tracks
  arCtx.fillRect(96, 0, 68, 512);
  arCtx.fillRect(350, 0, 68, 512);
  // Dusty shoulder grit
  aCtx.fillStyle = 'rgba(148,124,92,0.20)';
  aCtx.fillRect(0, 0, 24, 512);
  aCtx.fillRect(488, 0, 24, 512);
  arCtx.fillStyle = '#efefef';
  arCtx.fillRect(0, 0, 26, 512);
  arCtx.fillRect(486, 0, 26, 512);

  const asphaltMap = new THREE.CanvasTexture(aCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = aniso;

  const asphaltBump = new THREE.CanvasTexture(abCanvas);
  asphaltBump.wrapS = asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.anisotropy = aniso;

  const asphaltNormal = heightCanvasToNormalMap(abCanvas, 2.2, aniso, 1, 1);

  const asphaltRoughness = new THREE.CanvasTexture(arCanvas);
  asphaltRoughness.colorSpace = THREE.NoColorSpace;
  asphaltRoughness.wrapS = asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.anisotropy = aniso;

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
      // Chiseled top highlight & bottom shadow bevel
      bCtx.fillStyle = 'rgba(225,212,188,0.18)';
      bCtx.fillRect(bx, by, bw, 3);
      bCtx.fillStyle = 'rgba(20,16,12,0.22)';
      bCtx.fillRect(bx, by + bh - 3, bw, 3);
      // Stone pores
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

  const basaltNormal = heightCanvasToNormalMap(bbCanvas, 2.8, aniso, 3, 1.4);

  // 3. Carved Sandstone / Warm Heritage Plaster + Normal
  const [sCanvas, sCtx] = makeCanvas(texSize, 512);
  const [sbCanvas, sbCtx] = makeCanvas(texSize, 512);
  const randS = pseudoNoise(307);
  sCtx.fillStyle = '#e7d2b3';
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#909090';
  sbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7000; i++) {
    const x = randS() * 512;
    const y = randS() * 512;
    const a = randS() * 0.095;
    sCtx.fillStyle = randS() > 0.5 ? `rgba(255,248,230,${a})` : `rgba(155,112,68,${a})`;
    sCtx.fillRect(x, y, 7, 4);
    sbCtx.fillStyle = randS() > 0.5 ? 'rgba(200,200,200,0.22)' : 'rgba(95,95,95,0.22)';
    sbCtx.fillRect(x, y, 6, 4);
  }
  for (let y = 0; y < 512; y += 64) {
    sCtx.fillStyle = 'rgba(130,96,60,0.18)';
    sCtx.fillRect(0, y, 512, 3);
    sbCtx.fillStyle = '#484848';
    sbCtx.fillRect(0, y, 512, 3);
  }
  const sandstoneMap = new THREE.CanvasTexture(sCanvas);
  sandstoneMap.colorSpace = THREE.SRGBColorSpace;
  sandstoneMap.wrapS = sandstoneMap.wrapT = THREE.RepeatWrapping;
  sandstoneMap.anisotropy = aniso;

  const sandstoneBump = new THREE.CanvasTexture(sbCanvas);
  sandstoneBump.wrapS = sandstoneBump.wrapT = THREE.RepeatWrapping;

  const sandstoneNormal = heightCanvasToNormalMap(sbCanvas, 1.8, aniso, 1, 1);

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
  const courtyardNormal = heightCanvasToNormalMap(phCanvas, 2.2, aniso, 4, 4);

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
