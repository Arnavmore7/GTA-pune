import * as THREE from 'three';

/**
 * 100% GPU-integrated particle system (1 draw call, zero per-frame JS matrix churn!).
 * Handles radial footstep water-drop rings and rear tire road-spray plumes.
 */
export class GpuParticleSystem {
  public readonly points: THREE.Points;
  private readonly capacity: number;
  private cursor = 0;

  private readonly startPosAttr: THREE.BufferAttribute;
  private readonly velocityAttr: THREE.BufferAttribute;
  private readonly metaAttr: THREE.BufferAttribute; // x: spawnTime, y: life, z: size, w: gravity
  private readonly colorAttr: THREE.BufferAttribute;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity = 768) {
    this.capacity = capacity;

    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(capacity * 3); // dummy anchor for bounding sphere
    const startPos = new Float32Array(capacity * 3);
    const velocities = new Float32Array(capacity * 3);
    const meta = new Float32Array(capacity * 4);
    const colors = new Float32Array(capacity * 3);

    // Park all slots expired in the past
    for (let i = 0; i < capacity; i++) {
      meta[i * 4] = -1000;
      meta[i * 4 + 1] = 0.01;
      meta[i * 4 + 2] = 0.0;
      meta[i * 4 + 3] = 9.8;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.startPosAttr = new THREE.BufferAttribute(startPos, 3);
    this.startPosAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aStartPos', this.startPosAttr);

    this.velocityAttr = new THREE.BufferAttribute(velocities, 3);
    this.velocityAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aVelocity', this.velocityAttr);

    this.metaAttr = new THREE.BufferAttribute(meta, 4);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aMeta', this.metaAttr);

    this.colorAttr = new THREE.BufferAttribute(colors, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aColor', this.colorAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aStartPos;
        attribute vec3 aVelocity;
        attribute vec4 aMeta; // x=spawnTime, y=life, z=size, w=gravity
        attribute vec3 aColor;

        uniform float uTime;
        uniform float uPixelRatio;

        varying float vAlpha;
        varying vec3 vColor;

        void main() {
          float age = uTime - aMeta.x;
          float life = max(aMeta.y, 0.001);
          float t = age / life;

          if (age < 0.0 || t >= 1.0) {
            vAlpha = 0.0;
            vColor = aColor;
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // GPU ballistic integration with subtle air drag
          float drag = 1.0 - exp(-2.2 * age);
          vec3 worldPos = aStartPos + vec3(
            aVelocity.x * (drag / 2.2),
            aVelocity.y * age - 0.5 * aMeta.w * age * age,
            aVelocity.z * (drag / 2.2)
          );
          worldPos.y = max(aStartPos.y - 0.02, worldPos.y);

          vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
          float dist = max(-mvPosition.z, 0.5);

          float grow = mix(0.65, 1.45, smoothstep(0.0, 0.35, t));
          float fade = (1.0 - smoothstep(0.45, 1.0, t)) * smoothstep(0.0, 0.08, t);
          vAlpha = fade * 0.85;
          vColor = aColor;

          gl_PointSize = clamp((aMeta.z * grow * 360.0 * uPixelRatio) / dist, 1.5, 64.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vColor;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 c = gl_PointCoord - vec2(0.5);
          float r = length(c);
          if (r > 0.5) discard;
          // Crisp glistening water droplet highlight center + feathered edge
          float body = smoothstep(0.5, 0.14, r);
          float spec = smoothstep(0.24, 0.0, length(c - vec2(-0.1, -0.1)));
          vec3 col = vColor + vec3(0.42, 0.44, 0.48) * spec;
          gl_FragColor = vec4(col, body * vAlpha);
        }
      `,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  public setPixelRatio(dpr: number): void {
    this.material.uniforms.uPixelRatio.value = Math.min(dpr, 2);
  }

  public update(elapsedTime: number): void {
    this.material.uniforms.uTime.value = elapsedTime;
  }

  private emitOne(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    spawnTime: number,
    life: number,
    size: number,
    gravity: number,
    r: number,
    g: number,
    b: number
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;

    const i3 = i * 3;
    const i4 = i * 4;

    (this.startPosAttr.array as Float32Array)[i3] = x;
    (this.startPosAttr.array as Float32Array)[i3 + 1] = y;
    (this.startPosAttr.array as Float32Array)[i3 + 2] = z;

    (this.velocityAttr.array as Float32Array)[i3] = vx;
    (this.velocityAttr.array as Float32Array)[i3 + 1] = vy;
    (this.velocityAttr.array as Float32Array)[i3 + 2] = vz;

    (this.metaAttr.array as Float32Array)[i4] = spawnTime;
    (this.metaAttr.array as Float32Array)[i4 + 1] = life;
    (this.metaAttr.array as Float32Array)[i4 + 2] = size;
    (this.metaAttr.array as Float32Array)[i4 + 3] = gravity;

    (this.colorAttr.array as Float32Array)[i3] = r;
    (this.colorAttr.array as Float32Array)[i3 + 1] = g;
    (this.colorAttr.array as Float32Array)[i3 + 2] = b;
  }

  private flushDirty(): void {
    this.startPosAttr.needsUpdate = true;
    this.velocityAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
  }

  /** Throw a radial crown/ring of glistening water drops wherever a foot strikes the ground */
  public emitFootstepRing(x: number, y: number, z: number, now: number, sprint = false): void {
    const count = sprint ? 22 : 16;
    const baseSpeed = sprint ? 4.4 : 3.1;
    const upSpeed = sprint ? 2.8 : 2.1;
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      const spd = baseSpeed * (0.82 + Math.random() * 0.36);
      const life = 0.42 + Math.random() * 0.2;
      const size = (sprint ? 0.14 : 0.115) * (0.8 + Math.random() * 0.5);
      this.emitOne(
        x + Math.cos(ang) * 0.14,
        y + 0.06,
        z + Math.sin(ang) * 0.14,
        Math.cos(ang) * spd,
        upSpeed * (0.78 + Math.random() * 0.44),
        Math.sin(ang) * spd,
        now,
        life,
        size,
        9.4,
        0.84,
        0.92,
        0.98
      );
    }
    this.flushDirty();
  }

  /** Emit fine wet-asphalt tire spray mist trailing behind moving vehicle wheels */
  public emitTireSpray(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    speedAbs: number,
    now: number,
    drifting = false
  ): void {
    const count = drifting ? 4 : speedAbs > 14 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const spreadX = (Math.random() - 0.5) * (drifting ? 2.2 : 1.2);
      const spreadZ = (Math.random() - 0.5) * (drifting ? 2.2 : 1.2);
      const backSpd = Math.min(7.5, speedAbs * 0.26) * (0.6 + Math.random() * 0.7);
      const up = 0.85 + Math.random() * (drifting ? 2.3 : 1.45);
      const life = 0.38 + Math.random() * 0.32;
      const size = (drifting ? 0.28 : 0.2) * (0.75 + Math.random() * 0.65);
      const tint = drifting ? 0.92 : 0.82;
      this.emitOne(
        x + (Math.random() - 0.5) * 0.18,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.18,
        -dirX * backSpd + spreadX,
        up,
        -dirZ * backSpd + spreadZ,
        now,
        life,
        size,
        3.6,
        tint * 0.92,
        tint * 0.96,
        tint
      );
    }
    this.flushDirty();
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
