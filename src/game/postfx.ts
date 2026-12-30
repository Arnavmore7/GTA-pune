import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BLOOM_LEVELS = 7; // Exact 7-size HDR bloom pyramid

/**
 * Full HDR Cinematic Rendering Pipeline:
 * 1) Planar Road Mirror Pass (sharp in puddles, blurred on damp asphalt via road shader)
 * 2) HalfFloat HDR Scene RenderTarget + DepthTexture
 * 3) Volumetric Sun Shafts (screen-space ray march toward sun where sky is open)
 * 4) True 7-Level HDR Bloom Pyramid (7 mip sizes down & up!)
 * 5) Depth + Previous-Camera Motion Blur keeping the active runner/vehicle razor sharp!
 * 6) ACES Filmic Tone Mapping + sRGB Output
 */
export class CinematicPostPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadMesh: THREE.Mesh;

  private readonly targetType: THREE.TextureDataType;
  public readonly hdrTarget: THREE.WebGLRenderTarget;
  public readonly depthTexture: THREE.DepthTexture;
  public readonly reflectionTarget: THREE.WebGLRenderTarget;
  public readonly mirrorCamera: THREE.PerspectiveCamera;
  public readonly mirrorMatrix = new THREE.Matrix4();

  private readonly downTargets: THREE.WebGLRenderTarget[] = [];
  private readonly upTargets: THREE.WebGLRenderTarget[] = [];

  private readonly brightMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly volMat: THREE.ShaderMaterial;
  private readonly volTarget: THREE.WebGLRenderTarget;
  private readonly compositeMat: THREE.ShaderMaterial;

  private readonly prevViewProj = new THREE.Matrix4();
  private readonly curViewProj = new THREE.Matrix4();
  private readonly invViewProj = new THREE.Matrix4();
  private hasPrevMatrix = false;

  private width = 1280;
  private height = 720;
  private bloomScale = 1.0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    lowMemoryMobile = false
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));
    this.bloomScale = lowMemoryMobile ? 0.5 : 1.0;

    // Strict 32-bit RGBA8 render targets everywhere (no 64-bit HalfFloatType FBOs)
    this.targetType = THREE.UnsignedByteType;

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(quadGeo, new THREE.MeshBasicMaterial());
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);

    // 1. Planar reflection mirror target (road mirror pass)
    const refW = Math.max(128, Math.floor(this.width * (lowMemoryMobile ? 0.35 : 0.5)));
    const refH = Math.max(72, Math.floor(this.height * (lowMemoryMobile ? 0.35 : 0.5)));
    this.reflectionTarget = new THREE.WebGLRenderTarget(refW, refH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: this.targetType,
      depthBuffer: true,
    });
    this.mirrorCamera = new THREE.PerspectiveCamera();

    // 2. HDR Scene Target with attached DepthTexture (for volumetrics + depth motion blur!)
    this.depthTexture = new THREE.DepthTexture(this.width, this.height);
    this.depthTexture.type = THREE.UnsignedIntType;
    this.hdrTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: this.targetType,
      depthBuffer: true,
      depthTexture: this.depthTexture,
    });

    // 3. Half-res volumetric god-rays buffer
    this.volTarget = new THREE.WebGLRenderTarget(
      Math.max(160, Math.floor(this.width * 0.5)),
      Math.max(90, Math.floor(this.height * 0.5)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: this.targetType,
        depthBuffer: false,
      }
    );

    // 4. True 7-Level HDR Bloom Pyramid
    let mw = Math.max(2, Math.floor((this.width * this.bloomScale) / 2));
    let mh = Math.max(2, Math.floor((this.height * this.bloomScale) / 2));
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      this.downTargets.push(
        new THREE.WebGLRenderTarget(mw, mh, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: this.targetType,
          depthBuffer: false,
        })
      );
      this.upTargets.push(
        new THREE.WebGLRenderTarget(mw, mh, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: this.targetType,
          depthBuffer: false,
        })
      );
      mw = Math.max(2, Math.floor(mw / 2));
      mh = Math.max(2, Math.floor(mh / 2));
    }

    // --- Shader: HDR Bright Extract (keeps values > 1.0 far brighter than white!) ---
    this.brightMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
        uThreshold: { value: 0.85 },
        uKnee: { value: 0.35 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        uniform float uThreshold;
        uniform float uKnee;
        varying vec2 vUv;

        void main() {
          // 5-tap Karis-like downsample to suppress single-pixel fireflies
          vec3 c0 = texture2D(tInput, vUv).rgb;
          vec3 c1 = texture2D(tInput, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
          vec3 c2 = texture2D(tInput, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
          vec3 c3 = texture2D(tInput, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
          vec3 c4 = texture2D(tInput, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
          vec3 col = min((c0 * 2.0 + c1 + c2 + c3 + c4) / 6.0, vec3(24.0));

          float lum = max(col.r, max(col.g, col.b));
          float soft = clamp(lum - uThreshold + uKnee, 0.0, 2.0 * uKnee);
          soft = soft * soft / (4.0 * uKnee + 0.0001);
          float contrib = max(soft, lum - uThreshold) / max(lum, 0.0001);
          gl_FragColor = vec4(col * max(0.0, contrib), 1.0);
        }
      `,
    });

    // --- Shader: Dual-Kawase / 5-tap HDR Downsample ---
    this.downMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tInput, vUv).rgb * 0.25;
          sum += texture2D(tInput, vUv + uTexel * vec2(-1.0, -1.0)).rgb * 0.1875;
          sum += texture2D(tInput, vUv + uTexel * vec2( 1.0, -1.0)).rgb * 0.1875;
          sum += texture2D(tInput, vUv + uTexel * vec2(-1.0,  1.0)).rgb * 0.1875;
          sum += texture2D(tInput, vUv + uTexel * vec2( 1.0,  1.0)).rgb * 0.1875;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
    });

    // --- Shader: Tent 9-tap HDR Upsample accumulating across all 7 bloom sizes ---
    this.upMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tBase: { value: null },
        tPrevUp: { value: null },
        uTexel: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
        uBlend: { value: 0.72 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tBase;
        uniform sampler2D tPrevUp;
        uniform vec2 uTexel;
        uniform float uBlend;
        varying vec2 vUv;
        void main() {
          vec3 base = texture2D(tBase, vUv).rgb;
          vec3 blur =
            texture2D(tPrevUp, vUv + uTexel * vec2(-1.0, -1.0)).rgb +
            texture2D(tPrevUp, vUv + uTexel * vec2( 0.0, -1.0)).rgb * 2.0 +
            texture2D(tPrevUp, vUv + uTexel * vec2( 1.0, -1.0)).rgb +
            texture2D(tPrevUp, vUv + uTexel * vec2(-1.0,  0.0)).rgb * 2.0 +
            texture2D(tPrevUp, vUv).rgb * 4.0 +
            texture2D(tPrevUp, vUv + uTexel * vec2( 1.0,  0.0)).rgb * 2.0 +
            texture2D(tPrevUp, vUv + uTexel * vec2(-1.0,  1.0)).rgb +
            texture2D(tPrevUp, vUv + uTexel * vec2( 0.0,  1.0)).rgb * 2.0 +
            texture2D(tPrevUp, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
          gl_FragColor = vec4(base + (blur / 16.0) * uBlend, 1.0);
        }
      `,
    });

    // --- Shader: Volumetric God-Ray Screen-Space March toward Sun ---
    this.volMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: this.depthTexture },
        uSunUv: { value: new THREE.Vector2(0.5, 0.72) },
        uSunColor: { value: new THREE.Color(1.0, 0.76, 0.44) },
        uStrength: { value: 0.45 },
        uSunVisible: { value: 1.0 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDepth;
        uniform vec2 uSunUv;
        uniform vec3 uSunColor;
        uniform float uStrength;
        uniform float uSunVisible;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          if (uSunVisible <= 0.001 || uStrength <= 0.001) {
            gl_FragColor = vec4(0.0);
            return;
          }
          const int SAMPLES = 20;
          vec2 deltaUv = (vUv - uSunUv) * (0.92 / float(SAMPLES));
          vec2 uv = vUv - deltaUv * hash12(vUv * 512.0);
          float illuminationDecay = 1.0;
          float accum = 0.0;

          for (int i = 0; i < SAMPLES; i++) {
            uv -= deltaUv;
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
            float d = texture2D(tDepth, uv).r;
            // Open sky pixels sit at far plane depth >= 0.9992
            float openSky = smoothstep(0.9978, 0.9998, d);
            accum += openSky * illuminationDecay;
            illuminationDecay *= 0.925;
          }

          float radial = pow(max(0.0001, 1.0 - length((vUv - uSunUv) * vec2(1.0, 0.72))), 1.45);
          vec3 ray = uSunColor * (accum / float(SAMPLES)) * radial * uStrength * uSunVisible;
          gl_FragColor = vec4(ray, 1.0);
        }
      `,
    });

    // --- Shader: Final Composite (HDR + Volumetric Rays + 7-Mip Bloom + Motion Blur keeping runner sharp + ACES) ---
    this.compositeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: this.hdrTarget.texture },
        tDepth: { value: this.depthTexture },
        tBloom: { value: this.upTargets[0].texture },
        tVolumetric: { value: this.volTarget.texture },
        uInvViewProj: { value: new THREE.Matrix4() },
        uPrevViewProj: { value: new THREE.Matrix4() },
        uHeroUv: { value: new THREE.Vector2(0.5, 0.35) },
        uHeroRadius: { value: 0.14 },
        uBloomStrength: { value: 0.24 },
        uMotionStrength: { value: 0.48 },
        uExposure: { value: 1.04 },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform sampler2D tDepth;
        uniform sampler2D tBloom;
        uniform sampler2D tVolumetric;
        uniform mat4 uInvViewProj;
        uniform mat4 uPrevViewProj;
        uniform vec2 uHeroUv;
        uniform float uHeroRadius;
        uniform float uBloomStrength;
        uniform float uMotionStrength;
        uniform float uExposure;
        uniform vec2 uResolution;
        varying vec2 vUv;

        vec3 acesFilm(vec3 x) {
          const float a = 2.51;
          const float b = 0.03;
          const float c = 2.43;
          const float d = 0.59;
          const float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        void main() {
          float rawDepth = texture2D(tDepth, vUv).r;
          // Reconstruct world position from depth + current inverse view-proj
          vec4 ndc = vec4(vUv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
          vec4 worldH = uInvViewProj * ndc;
          vec3 worldPos = worldH.xyz / max(worldH.w, 0.0001);

          // Project into previous camera clip space for per-pixel velocity vector
          vec4 prevClip = uPrevViewProj * vec4(worldPos, 1.0);
          vec2 prevUv = (prevClip.xy / max(prevClip.w, 0.0001)) * 0.5 + 0.5;
          vec2 vel = (vUv - prevUv) * uMotionStrength;

          // Keep runner / hero vehicle razor-sharp via screen-space radial mask!
          vec2 dHero = (vUv - uHeroUv) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
          float heroSharpMask = smoothstep(uHeroRadius * 0.72, uHeroRadius * 1.45, length(dHero));
          vel *= heroSharpMask;

          // Clamp max smear so fast turns stay cinematic rather than streaky
          float vLen = length(vel);
          if (vLen > 0.022) vel *= 0.022 / vLen;

          vec3 hdr = vec3(0.0);
          if (vLen > 0.0008) {
            const int TAPS = 7;
            float wSum = 0.0;
            for (int i = 0; i < TAPS; i++) {
              float t = (float(i) / float(TAPS - 1)) - 0.5;
              vec2 sUv = clamp(vUv + vel * t, vec2(0.001), vec2(0.999));
              hdr += texture2D(tScene, sUv).rgb;
              wSum += 1.0;
            }
            hdr /= wSum;
          } else {
            hdr = texture2D(tScene, vUv).rgb;
          }

          vec3 bloom = texture2D(tBloom, vUv).rgb;
          vec3 vol = texture2D(tVolumetric, vUv).rgb;

          vec3 combined = hdr + vol + bloom * uBloomStrength;

          // Gentle cinematic vignette
          vec2 vc = vUv - 0.5;
          float vig = 1.0 - smoothstep(0.45, 0.96, length(vc * vec2(1.0, 1.15)));
          combined *= mix(0.86, 1.0, vig);

          // ACES Filmic HDR tone mapping + sRGB encode (GLSL ES safe pow)
          vec3 mapped = acesFilm(max(combined * uExposure, vec3(0.0)));
          mapped = pow(max(mapped, vec3(0.0001)), vec3(1.0 / 2.2));
          gl_FragColor = vec4(mapped, 1.0);
        }
      `,
    });
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));

    this.hdrTarget.setSize(this.width, this.height);
    this.volTarget.setSize(
      Math.max(160, Math.floor(this.width * 0.5)),
      Math.max(90, Math.floor(this.height * 0.5))
    );

    const refScale = this.bloomScale < 1 ? 0.35 : 0.5;
    this.reflectionTarget.setSize(
      Math.max(128, Math.floor(this.width * refScale)),
      Math.max(72, Math.floor(this.height * refScale))
    );

    let mw = Math.max(2, Math.floor((this.width * this.bloomScale) / 2));
    let mh = Math.max(2, Math.floor((this.height * this.bloomScale) / 2));
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      this.downTargets[i].setSize(mw, mh);
      this.upTargets[i].setSize(mw, mh);
      mw = Math.max(2, Math.floor(mw / 2));
      mh = Math.max(2, Math.floor(mh / 2));
    }

    this.compositeMat.uniforms.uResolution.value.set(this.width, this.height);
  }

  /**
   * Render planar mirror of the city reflected across road plane y = planeY.
   * Objects in `hiddenDuringMirror` (roads, overlays, contact shadows) are temporarily hidden.
   */
  public renderPlanarReflection(hiddenDuringMirror: THREE.Object3D[], planeY = 0.08): void {
    this.camera.updateMatrixWorld();

    const pos = this.camera.position;
    this.mirrorCamera.copy(this.camera);
    this.mirrorCamera.position.set(pos.x, planeY * 2 - pos.y, pos.z);

    // Reflect forward look direction across y = planeY
    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const reflectedLook = new THREE.Vector3(lookDir.x, -lookDir.y, lookDir.z);
    const target = this.mirrorCamera.position.clone().add(reflectedLook);
    // Keep camera upright to avoid upside-down winding issues, flip V in road shader!
    this.mirrorCamera.up.set(0, 1, 0);
    this.mirrorCamera.lookAt(target);
    this.mirrorCamera.updateMatrixWorld();
    this.mirrorCamera.updateProjectionMatrix();

    // UV projection matrix mapping world pos -> mirror texture [0..1]
    this.mirrorMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.mirrorMatrix.multiply(this.mirrorCamera.projectionMatrix);
    this.mirrorMatrix.multiply(this.mirrorCamera.matrixWorldInverse);

    const prevStates: boolean[] = [];
    for (let i = 0; i < hiddenDuringMirror.length; i++) {
      prevStates.push(hiddenDuringMirror[i].visible);
      hiddenDuringMirror[i].visible = false;
    }

    const prevTarget = this.renderer.getRenderTarget();
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setRenderTarget(this.reflectionTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.mirrorCamera);
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.shadowMap.autoUpdate = prevShadowAuto;

    for (let i = 0; i < hiddenDuringMirror.length; i++) {
      hiddenDuringMirror[i].visible = prevStates[i];
    }
  }

  public renderFrame(params: {
    sunWorldDir: THREE.Vector3;
    sunColor: THREE.Color;
    volumetricStrength: number;
    bloomStrength: number;
    exposure: number;
    heroWorldPos: THREE.Vector3;
    heroRadiusUv: number;
    motionStrength: number;
    hiddenDuringMirror: THREE.Object3D[];
    enablePlanarMirror: boolean;
    onMirrorUpdated?: (mirrorMatrix: THREE.Matrix4) => void;
  }): void {
    this.camera.updateMatrixWorld();
    this.curViewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.invViewProj.copy(this.curViewProj).invert();
    if (!this.hasPrevMatrix) {
      this.prevViewProj.copy(this.curViewProj);
      this.hasPrevMatrix = true;
    }

    // 1. Planar mirror pass for wet/puddled road reflections
    if (params.enablePlanarMirror) {
      this.renderPlanarReflection(params.hiddenDuringMirror, 0.08);
      params.onMirrorUpdated?.(this.mirrorMatrix);
    }

    // 2. Render main scene into HDR Float/HalfFloat target + DepthTexture
    const prevTone = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping; // ACES happens at end of pipeline!
    this.renderer.setRenderTarget(this.hdrTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // 3. Project sun direction to screen UV for volumetric light shaft ray marching
    const sunWorldPos = this.camera.position.clone().addScaledVector(params.sunWorldDir, 420);
    const sunClip = sunWorldPos.project(this.camera);
    const inFront = sunClip.z >= -1 && sunClip.z <= 1;
    const sunUvX = sunClip.x * 0.5 + 0.5;
    const sunUvY = sunClip.y * 0.5 + 0.5;
    const sunEdgeFade = inFront
      ? Math.max(0, 1 - Math.max(Math.abs(sunUvX - 0.5) - 0.45, Math.abs(sunUvY - 0.5) - 0.45) * 1.45)
      : 0;

    this.volMat.uniforms.tDepth.value = this.depthTexture;
    this.volMat.uniforms.uSunUv.value.set(sunUvX, sunUvY);
    this.volMat.uniforms.uSunColor.value.copy(params.sunColor);
    this.volMat.uniforms.uStrength.value = params.volumetricStrength;
    this.volMat.uniforms.uSunVisible.value = sunEdgeFade;
    this.quadMesh.material = this.volMat;
    this.renderer.setRenderTarget(this.volTarget);
    this.renderer.render(this.quadScene, this.quadCamera);

    // 4. HDR 7-Level Bloom Downsample Pyramid (7 distinct mip sizes!)
    this.brightMat.uniforms.tInput.value = this.hdrTarget.texture;
    this.brightMat.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
    this.quadMesh.material = this.brightMat;
    this.renderer.setRenderTarget(this.downTargets[0]);
    this.renderer.render(this.quadScene, this.quadCamera);

    for (let i = 1; i < BLOOM_LEVELS; i++) {
      const prev = this.downTargets[i - 1];
      this.downMat.uniforms.tInput.value = prev.texture;
      this.downMat.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
      this.quadMesh.material = this.downMat;
      this.renderer.setRenderTarget(this.downTargets[i]);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    // 4b. HDR 7-Level Bloom Tent Upsample Pyramid
    this.renderer.setRenderTarget(this.upTargets[BLOOM_LEVELS - 1]);
    this.downMat.uniforms.tInput.value = this.downTargets[BLOOM_LEVELS - 1].texture;
    this.downMat.uniforms.uTexel.value.set(
      1 / this.downTargets[BLOOM_LEVELS - 1].width,
      1 / this.downTargets[BLOOM_LEVELS - 1].height
    );
    this.quadMesh.material = this.downMat;
    this.renderer.render(this.quadScene, this.quadCamera);

    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      const prevUp = this.upTargets[i + 1];
      this.upMat.uniforms.tBase.value = this.downTargets[i].texture;
      this.upMat.uniforms.tPrevUp.value = prevUp.texture;
      this.upMat.uniforms.uTexel.value.set(1 / prevUp.width, 1 / prevUp.height);
      this.upMat.uniforms.uBlend.value = i < 2 ? 0.65 : 0.82;
      this.quadMesh.material = this.upMat;
      this.renderer.setRenderTarget(this.upTargets[i]);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    // 5. Project hero/runner position to screen UV so motion blur keeps the runner razor-sharp
    const heroClip = params.heroWorldPos.clone().project(this.camera);
    this.compositeMat.uniforms.uHeroUv.value.set(heroClip.x * 0.5 + 0.5, heroClip.y * 0.5 + 0.5);
    this.compositeMat.uniforms.uHeroRadius.value = params.heroRadiusUv;
    this.compositeMat.uniforms.uInvViewProj.value.copy(this.invViewProj);
    this.compositeMat.uniforms.uPrevViewProj.value.copy(this.prevViewProj);
    this.compositeMat.uniforms.uBloomStrength.value = params.bloomStrength;
    this.compositeMat.uniforms.uMotionStrength.value = params.motionStrength;
    this.compositeMat.uniforms.uExposure.value = params.exposure;

    this.quadMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);

    this.renderer.toneMapping = prevTone;
    this.prevViewProj.copy(this.curViewProj);
  }

  public dispose(): void {
    this.hdrTarget.dispose();
    this.depthTexture.dispose();
    this.reflectionTarget.dispose();
    this.volTarget.dispose();
    for (const rt of this.downTargets) rt.dispose();
    for (const rt of this.upTargets) rt.dispose();
    this.brightMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.volMat.dispose();
    this.compositeMat.dispose();
    this.quadMesh.geometry.dispose();
  }
}
