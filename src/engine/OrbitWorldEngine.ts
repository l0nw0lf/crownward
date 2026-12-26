import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BuildingId,
  BuildingState,
  GameFX,
  HexTile,
  ScreenAnchor,
  TroopCounts,
  UnitTiers,
  ViewMode,
} from '../types/game';
import {
  createRealisticMaterials,
  createSunlitIBL,
  RealisticMaterialLib,
} from './RealisticMaterials';
import { AssetKey, KayKitAssetLibrary } from './KayKitAssets';
import {
  GRAND_CITADEL_TILE_ID,
  WORLD_COLS,
  WORLD_ROWS,
} from '../services/stellarGame';

const HEX_RADIUS = 2.04;
const HEX_W = Math.sqrt(3) * HEX_RADIUS;
const HEX_V = 1.5 * HEX_RADIUS;

export interface EngineCallbacks {
  onSelectHex: (tileId: number | null) => void;
  onSelectBuilding: (buildingId: BuildingId | null) => void;
  onHoverLabel: (info: { label: string; sub: string; x: number; y: number } | null) => void;
  onAnchorsUpdate: (anchors: Record<string, ScreenAnchor>) => void;
}

interface ActiveBurst {
  group: THREE.Group;
  age: number;
  duration: number;
  ring: THREE.Mesh;
  particles: THREE.Points;
  velocities: Float32Array;
}

interface BirdAnim {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  radius: number;
  angle: number;
  speed: number;
  height: number;
}

interface VillagerWalk {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  pA: THREE.Vector3;
  pB: THREE.Vector3;
  speed: number;
  phase: number;
}

interface AnimatedUnitRig {
  group: THREE.Group;
  baseY: number;
  phase: number;
  rightArm?: THREE.Group;
  horseHead?: THREE.Group;
}

interface SmokeColumn {
  points: THREE.Points;
  origin: THREE.Vector3;
}

export class OrbitWorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private mats: RealisticMaterialLib;
  private assets = new KayKitAssetLibrary();
  private callbacks: EngineCallbacks;

  private macroGroup = new THREE.Group();
  private microGroup = new THREE.Group();
  private macroMixers: THREE.AnimationMixer[] = [];
  private microMixers: THREE.AnimationMixer[] = [];
  private kaykitWalkers: {
    group: THREE.Group;
    pA: THREE.Vector3;
    pB: THREE.Vector3;
    speed: number;
    phase: number;
  }[] = [];
  private latestMacroArgs: { tiles: HexTile[]; selectedId: number | null } | null = null;
  private latestMicroArgs: {
    buildings: Record<BuildingId, BuildingState>;
    troops: TroopCounts;
    tiers: UnitTiers;
    selectedBuildingId: BuildingId | null;
  } | null = null;
  private oceanMesh!: THREE.Mesh;
  private waterwheelGroup: THREE.Group | null = null;
  private windmillBlades: THREE.Group[] = [];
  private armillaryRings: THREE.Mesh[] = [];
  private fountainDrops: THREE.Points | null = null;
  private bobbingBoats: { group: THREE.Group; baseY: number; phase: number }[] = [];
  private forgeGlowLight: THREE.PointLight | null = null;
  private portalRings: THREE.Mesh[] = [];
  private animatedUnits: AnimatedUnitRig[] = [];
  private walkers: VillagerWalk[] = [];
  private smokeColumns: SmokeColumn[] = [];
  private flags: THREE.Mesh[] = [];
  private clouds: THREE.Group[] = [];
  private birds: BirdAnim[] = [];

  private macroHitMeshes: THREE.Mesh[] = [];
  private microHitMeshes: THREE.Mesh[] = [];
  private macroTileAnchors = new Map<number, THREE.Vector3>();
  private microBuildingAnchors = new Map<BuildingId, THREE.Vector3>();

  private hexSelectionRing!: THREE.Mesh;
  private hoverHighlightRing!: THREE.Mesh;

  private viewMode: ViewMode = 'macro';
  private selectedHexId: number | null = null;
  private selectedBuildingId: BuildingId | null = null;

  private cameraPosGoal = new THREE.Vector3(0, 38.5, 44.0);
  private cameraTargetGoal = new THREE.Vector3(0, 0.25, 0.8);
  private transitioningCamera = false;
  private trauma = 0;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private pointerDownPos = new THREE.Vector2();
  private activePointers = new Set<number>();
  private wasMultiTouch = false;
  private resizeObserver: ResizeObserver | null = null;
  private lastViewportW = 0;
  private lastViewportH = 0;

  private activeBursts: ActiveBurst[] = [];
  private clock = new THREE.Clock();
  private animId = 0;
  private disposed = false;
  private contextLost = false;
  private pageHidden = false;
  private isMobileGpu = false;
  private isIOS = false;
  private lastMobileFrameTime = 0;
  private sharedMaterials = new Set<THREE.Material>();
  private anchorProjVec = new THREE.Vector3();
  private lastAnchorSig = '';
  private anchorFrameTick = 0;

  private lastMacroSig = '';
  private lastMicroSig = '';

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.lastViewportW = w;
    this.lastViewportH = h;
    this.isIOS =
      typeof navigator !== 'undefined' &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    this.isMobileGpu =
      this.isIOS ||
      w < 768 ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && w < 1024);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8bc6f2');
    this.scene.fog = new THREE.FogExp2('#c6e3f5', 0.0024);

    this.camera = new THREE.PerspectiveCamera(31, w / h, 0.5, 420);
    const initCam = this.getDefaultCameraVectors('macro', w);
    this.camera.position.copy(initCam.pos);
    this.cameraPosGoal.copy(initCam.pos);
    this.cameraTargetGoal.copy(initCam.target);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobileGpu,
      powerPreference: this.isMobileGpu ? 'low-power' : 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, this.isIOS ? 1 : this.isMobileGpu ? 1.25 : 1.5)
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Real sunlit Image-Based Lighting (IBL) on Desktop; skip heavy float PMREM cubemap on mobile WebKit to save VRAM
    if (!this.isMobileGpu) {
      this.scene.environment = createSunlitIBL(this.renderer);
      this.scene.environmentIntensity = 0.72;
    }

    this.mats = createRealisticMaterials(this.renderer, this.isMobileGpu);
    for (const val of Object.values(this.mats)) {
      if (val instanceof THREE.Material) this.sharedMaterials.add(val);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.068;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 11;
    this.controls.maxDistance = w < 640 ? 120 : 95;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.43;
    this.controls.target.copy(initCam.target);
    this.controls.update();

    this.setupAtmosphereAndLighting();
    this.scene.add(this.macroGroup);
    this.scene.add(this.microGroup);
    this.microGroup.visible = false;

    this.buildSelectionRings();
    this.bindEvents();
    this.animate();

    // Two-stage KayKit preload: Stage 1 (~2.5MB architecture) upgrades buildings almost immediately;
    // Stage 2 (rigged .glb characters, compact on mobile) upgrades soldiers without causing mobile OOM.
    const rebuildActiveView = () => {
      if (this.disposed || this.contextLost) return;
      this.upgradeCloudsToKayKit();
      this.lastMacroSig = '';
      this.lastMicroSig = '';
      if (this.viewMode === 'macro' && this.latestMacroArgs) {
        this.syncMacroMap(this.latestMacroArgs.tiles, this.latestMacroArgs.selectedId);
      } else if (this.viewMode === 'micro' && this.latestMicroArgs) {
        this.syncMicroStronghold(
          this.latestMicroArgs.buildings,
          this.latestMicroArgs.troops,
          this.latestMicroArgs.tiers,
          this.latestMicroArgs.selectedBuildingId
        );
      }
    };

    window.setTimeout(() => {
      if (this.disposed) return;
      void this.assets.preloadAll({
        compactMobile: this.isMobileGpu,
        onCoreReady: rebuildActiveView,
        onCharsReady: rebuildActiveView,
      });
    }, 100);
  }

  private upgradeCloudsToKayKit(): void {
    if (!this.assets.ready) return;
    for (let i = 0; i < this.clouds.length; i++) {
      const cg = this.clouds[i];
      const key: AssetKey = i % 2 === 0 ? 'cloud_big' : 'cloud_small';
      const cloud = this.assets.spawnStatic(key, {
        targetWidth: i % 2 === 0 ? 8.8 : 6.4,
        rotY: i * 1.1,
      });
      if (!cloud) continue;
      this.clearGroup(cg);
      cg.add(cloud);
    }
  }

  private setupAtmosphereAndLighting(): void {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(225, 32, 20),
      new THREE.MeshBasicMaterial({ map: this.mats.skyMap, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    // Custom GLSL Realistic Ocean Water Plane (optimized mesh density for high PC & mobile FPS)
    this.oceanMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420, 36, 36),
      this.mats.waterMaterial
    );
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.position.y = -1.65;
    this.scene.add(this.oceanMesh);

    // Natural Golden-Hour Daylight Rig
    const hemi = new THREE.HemisphereLight('#d7efff', '#6d7a58', 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff0d2', 2.45);
    sun.position.set(-34, 52, 32);
    sun.castShadow = true;
    const shadowRes = this.isMobileGpu ? 512 : 1024;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 175;
    const d = 39;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);

    const skyRim = new THREE.DirectionalLight('#9fd4ff', 0.72);
    skyRim.position.set(28, 18, -24);
    this.scene.add(skyRim);

    // Framing clouds strictly around the outer horizon perimeter of the 10x10 (100-tile) floating archipelago
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      transparent: true,
      opacity: 0.82,
    });
    const cloudPuffGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudRing: [number, number, number, number][] = [
      [-28.5, -1.7, -21.5, 3.2],
      [-31.5, -1.9, 1.5, 3.6],
      [-28.5, -1.8, 22.5, 3.4],
      [29.5, -1.6, -21.8, 3.5],
      [32.5, -1.9, 2.2, 3.7],
      [29.5, -1.8, 22.8, 3.4],
      [-13.5, -2.0, 26.5, 3.2],
      [14.2, -2.0, 26.8, 3.3],
      [-14.5, -1.8, -25.8, 3.5],
      [14.8, -1.8, -25.4, 3.4],
      [-38, 10.5, -36, 4.2],
      [39, 11.5, -37, 4.4],
    ];
    for (const [cx, cy, cz, sc] of cloudRing) {
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(cloudPuffGeo, cloudMat);
      p1.scale.set(sc * 1.15, sc * 0.62, sc * 0.95);
      const p2 = new THREE.Mesh(cloudPuffGeo, cloudMat);
      p2.position.set(sc * 0.85, -sc * 0.12, sc * 0.25);
      p2.scale.set(sc * 0.85, sc * 0.5, sc * 0.78);
      const p3 = new THREE.Mesh(cloudPuffGeo, cloudMat);
      p3.position.set(-sc * 0.82, -sc * 0.14, -sc * 0.2);
      p3.scale.set(sc * 0.78, sc * 0.46, sc * 0.72);
      g.add(p1, p2, p3);
      g.position.set(cx, cy, cz);
      this.scene.add(g);
      this.clouds.push(g);
    }

    // Gliding white seabirds circling high over the 100-tile realm
    const wingMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const bg = new THREE.Group();
      const lw = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), wingMat);
      lw.position.x = -0.28;
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), wingMat);
      rw.position.x = 0.28;
      bg.add(lw, rw);
      this.scene.add(bg);
      this.birds.push({
        group: bg,
        leftWing: lw,
        rightWing: rw,
        radius: 17 + (i % 4) * 4.2,
        angle: (i / 8) * Math.PI * 2,
        speed: 0.18 + (i % 3) * 0.05,
        height: 9.2 + (i % 3) * 1.4,
      });
    }
  }

  private buildSelectionRings(): void {
    this.hexSelectionRing = new THREE.Mesh(
      new THREE.RingGeometry(HEX_RADIUS * 0.85, HEX_RADIUS * 1.0, 6),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    );
    this.hexSelectionRing.rotation.x = -Math.PI / 2;
    this.hexSelectionRing.rotation.z = Math.PI / 6;
    this.hexSelectionRing.visible = false;
    this.scene.add(this.hexSelectionRing);

    this.hoverHighlightRing = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: this.mats.ringMap,
        color: '#fef08a',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.hoverHighlightRing.rotation.x = -Math.PI / 2;
    this.hoverHighlightRing.visible = false;
    this.scene.add(this.hoverHighlightRing);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.userData?.sharedAsset) return;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (m && !this.sharedMaterials.has(m)) {
              m.dispose();
            }
          }
        }
      });
    }
  }

  /**
   * Registers an invisible bounding-box click hitbox for a KayKit 3D building group
   * so pointer hover & click picking are 100% reliable across the whole footprint.
   */
  private registerBuildingHitBox(
    parent: THREE.Group,
    b: BuildingState,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    anchorWorld: THREE.Vector3
  ): void {
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      })
    );
    hitMesh.position.set(cx, cy, cz);
    parent.add(hitMesh);
    this.registerBuildingHit(hitMesh, b, anchorWorld);
  }

  /* ============================================================================
   * ARCHITECTURAL HELPERS (REAL GABLED ROOFS, ORGANIC TREES, CONTACT AO, SMOKE)
   * ========================================================================== */

  /**
   * Soft ground Ambient Occlusion contact shadow decal so buildings & trees look truly grounded.
   */
  private addContactShadow(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rx: number,
    rz: number,
    opacity = 0.72
  ): void {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(rx * 2, rz * 2),
      new THREE.MeshBasicMaterial({
        map: this.mats.contactShadowMap,
        transparent: true,
        opacity,
        depthWrite: false,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.025, z);
    parent.add(m);
  }

  /**
   * True Medieval Pitched Gabled Roof (ExtrudeGeometry prism with overhanging eaves & ridge beam!)
   * Eliminates generic toy-box pyramids!
   */
  private addGabledRoof(
    parent: THREE.Group,
    width: number,
    height: number,
    depth: number,
    roofMat: THREE.Material,
    yBase: number,
    gableWallMat: THREE.Material = this.mats.tudorWall
  ): void {
    const overhang = 0.24;
    const hw = width / 2 + overhang;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(0, height);
    shape.lineTo(hw, 0);
    shape.closePath();

    // Inner gable wall triangles
    const innerShape = new THREE.Shape();
    innerShape.moveTo(-width / 2, 0);
    innerShape.lineTo(0, height - 0.06);
    innerShape.lineTo(width / 2, 0);
    innerShape.closePath();

    const gableGeo = new THREE.ExtrudeGeometry(innerShape, {
      depth: depth,
      bevelEnabled: false,
    });
    gableGeo.translate(0, 0, -depth / 2);
    const gableMesh = new THREE.Mesh(gableGeo, gableWallMat);
    gableMesh.position.y = yBase;
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    parent.add(gableMesh);

    // Pitched overhanging roof planes (left & right slopes with clean UVs for roof shingles!)
    const slopeLen = Math.hypot(hw, height);
    const slopeAngle = Math.atan2(height, hw);
    const roofDepth = depth + overhang * 2;
    const slabGeo = new THREE.BoxGeometry(slopeLen, 0.14, roofDepth);

    const leftSlope = new THREE.Mesh(slabGeo, roofMat);
    leftSlope.position.set(-hw / 2, yBase + height / 2 + 0.04, 0);
    leftSlope.rotation.z = slopeAngle;
    leftSlope.castShadow = true;
    leftSlope.receiveShadow = true;

    const rightSlope = new THREE.Mesh(slabGeo, roofMat);
    rightSlope.position.set(hw / 2, yBase + height / 2 + 0.04, 0);
    rightSlope.rotation.z = -slopeAngle;
    rightSlope.castShadow = true;
    rightSlope.receiveShadow = true;

    // Carved dark oak ridge beam capping the apex
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, roofDepth + 0.14),
      this.mats.darkOak
    );
    ridge.position.set(0, yBase + height + 0.06, 0);
    parent.add(leftSlope, rightSlope, ridge);
  }

  /**
   * Organic Multi-Cluster Deciduous / Apple / Cypress Tree (replaces primitive cones!)
   */
  private addOrganicTree(
    parent: THREE.Group,
    x: number,
    z: number,
    scale: number,
    withApples = false
  ): void {
    if (this.assets.ready) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      this.addContactShadow(g, 0, 0, 0, 0.78 * scale, 0.78 * scale, 0.5);
      const hash = Math.abs(Math.round(x * 13 + z * 29));
      const key: AssetKey = withApples
        ? hash % 2 === 0
          ? 'tree_single_A'
          : 'tree_single_B'
        : hash % 3 === 0
          ? 'trees_A_medium'
          : hash % 3 === 1
            ? 'trees_B_medium'
            : 'tree_single_A';
      const tree = this.assets.spawnStatic(key, {
        targetHeight: (withApples ? 2.15 : 2.3) * scale,
        rotY: (hash % 6) * (Math.PI / 3),
      });
      if (tree) {
        g.add(tree);
        if (withApples) {
          const appleMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 });
          for (const [ax, ay, az] of [
            [0.34, 1.35, 0.24],
            [-0.32, 1.42, 0.26],
            [0.12, 1.62, 0.34],
            [-0.18, 1.28, -0.28],
            [0.36, 1.5, -0.16],
          ] as [number, number, number][]) {
            const a = new THREE.Mesh(new THREE.SphereGeometry(0.08 * scale, 6, 6), appleMat);
            a.position.set(ax * scale, ay * scale, az * scale);
            g.add(a);
          }
        }
        parent.add(g);
        return;
      }
    }

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 0.72 * scale, 0.72 * scale, 0.55);

    // Gnarled tapered trunk + angled boughs
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * scale, 0.16 * scale, 0.92 * scale, 7),
      this.mats.darkOak
    );
    trunk.position.y = 0.45 * scale;
    trunk.rotation.z = 0.05;
    trunk.castShadow = true;
    g.add(trunk);

    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04 * scale, 0.07 * scale, 0.55 * scale, 5),
      this.mats.darkOak
    );
    branch.position.set(0.18 * scale, 0.72 * scale, 0.06 * scale);
    branch.rotation.z = -0.62;
    g.add(branch);

    // Layered multi-lobe organic foliage clusters
    const clusters: [number, number, number, number, boolean][] = [
      [0, 1.15, 0, 0.52, false],
      [-0.36, 0.98, 0.18, 0.4, false],
      [0.38, 1.02, -0.14, 0.42, true],
      [0.12, 1.38, 0.22, 0.38, true],
      [-0.22, 1.3, -0.26, 0.36, false],
      [0.24, 0.92, 0.32, 0.32, true],
    ];
    for (const [cx, cy, cz, r, sunlit] of clusters) {
      const leaf = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r * scale, 1),
        sunlit ? this.mats.foliageSun : this.mats.foliageDeep
      );
      leaf.position.set(cx * scale, cy * scale, cz * scale);
      leaf.scale.set(1.1, 0.86, 1.05);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      g.add(leaf);
    }

    // Ripe crimson apples on Orchard trees!
    if (withApples) {
      const appleMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 });
      const appleSpots: [number, number, number][] = [
        [0.42, 0.98, 0.28],
        [-0.38, 1.04, 0.34],
        [0.15, 1.24, 0.46],
        [-0.12, 0.88, -0.36],
        [0.44, 1.12, -0.22],
      ];
      for (const [ax, ay, az] of appleSpots) {
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.08 * scale, 6, 6), appleMat);
        a.position.set(ax * scale, ay * scale, az * scale);
        g.add(a);
      }
    }

    parent.add(g);
  }

  /**
   * Wooden split-rail perimeter fence segment for Farms, Orchards & Stables!
   */
  private addWoodenFence(
    parent: THREE.Group,
    x1: number,
    z1: number,
    x2: number,
    z2: number
  ): void {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(z2 - z1, x2 - x1);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = -angle;

    const posts = Math.max(2, Math.round(len / 1.4) + 1);
    for (let i = 0; i < posts; i++) {
      const px = -len / 2 + (i / (posts - 1)) * len;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.11), this.mats.darkOak);
      post.position.set(px, 0.28, 0);
      post.castShadow = true;
      g.add(post);
    }
    for (const ry of [0.22, 0.44]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), this.mats.woodTimber);
      rail.position.y = ry;
      g.add(rail);
    }
    parent.add(g);
  }

  private addChimneySmoke(parent: THREE.Group, origin: THREE.Vector3): void {
    const count = 10;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = origin.x + (Math.random() - 0.5) * 0.25;
      pos[i * 3 + 1] = origin.y + (i / count) * 2.4;
      pos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.25;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.72,
        map: this.mats.smokeSpriteMap,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    parent.add(points);
    this.smokeColumns.push({ points, origin: origin.clone() });
  }

  /* ============================================================================
   * LAYER A: REALISTIC SCULPTED MACRO WORLD MAP (10x10 GRAND HEX ARCHIPELAGO)
   * ========================================================================== */

  private hexToWorld(row: number, col: number): { x: number; z: number } {
    const xOffset = (row % 2 === 1 ? HEX_W * 0.5 : 0) - ((WORLD_COLS - 0.5) / 2) * HEX_W;
    const zOffset = -((WORLD_ROWS - 1) / 2) * HEX_V;
    return {
      x: col * HEX_W + xOffset,
      z: row * HEX_V + zOffset,
    };
  }

  public syncMacroMap(tiles: HexTile[], selectedId: number | null): void {
    this.latestMacroArgs = { tiles, selectedId };
    this.selectedHexId = selectedId;
    if (this.viewMode !== 'macro') {
      this.hexSelectionRing.visible = false;
      return;
    }
    const sig =
      (this.assets.ready ? 'K1|' : 'P0|') +
      (this.assets.charactersReady && !this.isMobileGpu ? 'C1|' : 'C0|') +
      tiles
        .map((t) => `${t.id}:${t.kind}:${t.strongholdLevel}:${t.owner ?? ''}:${t.resourceStock ?? 0}`)
        .join('|');

    if (sig !== this.lastMacroSig) {
      this.lastMacroSig = sig;
      this.clearGroup(this.macroGroup);
      this.macroHitMeshes = [];
      this.macroMixers = [];
      this.macroTileAnchors.clear();
      this.flags = [];
      this.windmillBlades = [];

      for (const tile of tiles) {
        this.buildRealisticHexTile(tile);
      }

      // Stone & timber arched bridges spanning across the heartland & regional crossings
      this.addMacroBridge(43, 44);
      this.addMacroBridge(44, 45);
      this.addMacroBridge(34, 44);
      this.addMacroBridge(54, 44);
      this.addMacroBridge(42, 43);
      this.addMacroBridge(33, 43);
      this.addMacroBridge(57, 58);
      this.addMacroBridge(14, 24);
      this.addMacroBridge(73, 83);
    }

    if (this.viewMode === 'macro' && selectedId !== null) {
      const anchor = this.macroTileAnchors.get(selectedId);
      if (anchor) {
        this.hexSelectionRing.visible = true;
        this.hexSelectionRing.position.set(anchor.x, anchor.y - 1.42, anchor.z);
      }
    } else {
      this.hexSelectionRing.visible = false;
    }
    this.lastAnchorSig = '';
    this.projectAnchors();
  }

  private addMacroBridge(idA: number, idB: number): void {
    const pA = this.hexToWorld(Math.floor(idA / WORLD_COLS), idA % WORLD_COLS);
    const pB = this.hexToWorld(Math.floor(idB / WORLD_COLS), idB % WORLD_COLS);
    const mx = (pA.x + pB.x) / 2;
    const mz = (pA.z + pB.z) / 2;
    const angle = Math.atan2(pB.z - pA.z, pB.x - pA.x);

    if (this.assets.ready) {
      const kBridge = this.assets.spawnStatic('bridge_A', {
        x: mx,
        y: 0.44,
        z: mz,
        targetWidth: 1.55,
        rotY: -angle + Math.PI / 2,
      });
      if (kBridge) {
        this.macroGroup.add(kBridge);
        return;
      }
    }

    const bridge = new THREE.Group();
    bridge.position.set(mx, 0.56, mz);
    bridge.rotation.y = -angle;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.46), this.mats.woodTimber);
    deck.castShadow = true;
    const railL = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.16, 0.05), this.mats.stoneWall);
    railL.position.set(0, 0.12, 0.21);
    const railR = railL.clone();
    railR.position.z = -0.21;
    bridge.add(deck, railL, railR);
    this.macroGroup.add(bridge);
  }

  private buildRealisticHexTile(tile: HexTile): void {
    const { x, z } = this.hexToWorld(tile.row, tile.col);
    const tileGroup = new THREE.Group();
    tileGroup.position.set(x, 0, z);

    const elevVariance =
      tile.id === GRAND_CITADEL_TILE_ID
        ? 0.32
        : tile.kind === 'player'
          ? 0.2
          : tile.biome === 'desert'
            ? 0.14
            : (tile.id % 3) * 0.05;
    const tileH = 0.96 + elevVariance;

    // Crisp Tapered Faceted Rocky Cliff Underside plunging into foamy turquoise ocean (Image 1!)
    const cliffGeo = new THREE.CylinderGeometry(HEX_RADIUS * 0.96, HEX_RADIUS * 0.72, tileH + 1.45, 6, 3);
    const cPos = cliffGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vy = cPos.getY(i);
      const vz = cPos.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.4 && vy < tileH * 0.3) {
        const crag = 1 + Math.sin(vx * 3.4 + tile.id) * 0.065 + Math.cos(vz * 3.1 - tile.id) * 0.065;
        cPos.setX(i, vx * crag);
        cPos.setZ(i, vz * crag);
      }
    }
    cliffGeo.computeVertexNormals();

    const cliffMat = new THREE.MeshStandardMaterial({
      color: tile.biome === 'desert' ? '#d4b37f' : '#6c727a',
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    });
    const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
    cliffMesh.position.y = (tileH - 1.45) / 2 - 0.5;
    cliffMesh.castShadow = true;
    cliffMesh.receiveShadow = true;
    cliffMesh.userData = {
      hitKind: 'hex',
      tileId: tile.id,
      label: tile.name,
      sub:
        tile.strongholdLevel > 0
          ? `${tile.ownerLabel} · Lv.${tile.strongholdLevel}`
          : tile.ownerLabel,
    };
    tileGroup.add(cliffMesh);
    this.macroHitMeshes.push(cliffMesh);

    // Subtle shoreline seafoam collar kissing the GLSL water surface
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(HEX_RADIUS * 0.86, HEX_RADIUS * 1.02, 18),
      new THREE.MeshBasicMaterial({
        color: '#e6f7ff',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = -1.56;
    tileGroup.add(foam);

    // Top realistic PBR terrain cap
    const topY = tileH - 0.5;
    let topMat: THREE.Material = this.mats.meadowGrass;
    if (tile.biome === 'wheat') topMat = this.mats.wheatField;
    else if (tile.biome === 'desert') topMat = this.mats.desertRock;
    else if (tile.biome === 'citadel') topMat = this.mats.waterMaterial;

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(HEX_RADIUS * 0.95, HEX_RADIUS * 0.97, 0.16, 6),
      topMat
    );
    cap.position.y = topY;
    cap.receiveShadow = true;
    tileGroup.add(cap);

    const buildY = topY + 0.08;

    if (tile.biome === 'citadel') {
      const innerIsland = new THREE.Mesh(
        new THREE.CylinderGeometry(HEX_RADIUS * 0.76, HEX_RADIUS * 0.82, 0.28, 6),
        this.mats.cobblestone
      );
      innerIsland.position.y = buildY + 0.12;
      innerIsland.receiveShadow = true;
      innerIsland.castShadow = true;
      tileGroup.add(innerIsland);
    }

    if (tile.kind === 'npc_fort') {
      const npcBorder = new THREE.Mesh(
        new THREE.RingGeometry(HEX_RADIUS * 0.86, HEX_RADIUS * 0.96, 6),
        new THREE.MeshBasicMaterial({ color: '#dc2626', side: THREE.DoubleSide })
      );
      npcBorder.rotation.x = -Math.PI / 2;
      npcBorder.rotation.z = Math.PI / 6;
      npcBorder.position.y = topY + 0.1;
      tileGroup.add(npcBorder);
    }

    if (tile.kind === 'player') {
      const ownBorder = new THREE.Mesh(
        new THREE.RingGeometry(HEX_RADIUS * 0.85, HEX_RADIUS * 0.96, 6),
        new THREE.MeshBasicMaterial({ color: '#0ea5e9', side: THREE.DoubleSide })
      );
      ownBorder.rotation.x = -Math.PI / 2;
      ownBorder.rotation.z = Math.PI / 6;
      ownBorder.position.y = topY + 0.1;
      tileGroup.add(ownBorder);
    }

    const propGroup = new THREE.Group();
    propGroup.position.y = tile.biome === 'citadel' ? buildY + 0.25 : buildY;

    if (tile.strongholdLevel > 0) {
      this.buildRealisticMacroCastle(
        propGroup,
        tile.strongholdLevel,
        tile.kind === 'npc_fort',
        tile.factionColor,
        tile.kind === 'player'
          ? 'blue'
          : tile.kind === 'npc_fort'
            ? 'red'
            : tile.id % 2 === 0
              ? 'yellow'
              : 'green'
      );
      if (tile.biome !== 'citadel') {
        if (this.assets.ready) {
          const hamletKey: AssetKey =
            tile.kind === 'player'
              ? 'home_A_blue'
              : tile.kind === 'npc_fort'
                ? 'home_A_red'
                : 'home_A_yellow';
          const hamlet = this.assets.spawnStatic(hamletKey, {
            x: -1.14,
            z: 0.66,
            targetWidth: 0.72,
            rotY: 0.55,
          });
          if (hamlet) propGroup.add(hamlet);
        } else {
          this.addMacroTudorCottage(propGroup, -1.16, 0.68, 0.45);
        }
        if (tile.biome !== 'desert') {
          this.addOrganicTree(propGroup, 1.18, -0.68, 0.44);
          this.addOrganicTree(propGroup, -1.08, -0.8, 0.38);
        }
      }
      // Sculpted rigged KayKit sentry guards standing watch in front of Lv 4 & Lv 5 Boss Citadels (skip heavy rigs on mobile macro map!)
      if (tile.strongholdLevel >= 4) {
        for (const gx of [-0.46, 0.46]) {
          if (this.assets.charactersReady && !this.isMobileGpu) {
            const spawned = this.assets.spawnAnimatedCharacter(
              tile.kind === 'npc_fort' ? 'char_barbarian' : 'char_knight',
              {
                x: gx,
                y: 0,
                z: 1.15,
                targetHeight: 0.52,
                animHint: 'combat',
                timeOffset: Math.abs(gx) * 3.1 + tile.id * 0.4,
              }
            );
            if (spawned) {
              propGroup.add(spawned.group);
              if (spawned.mixer) this.macroMixers.push(spawned.mixer);
              continue;
            }
          }
          const sentry = new THREE.Group();
          const sBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.08, 0.24, 6),
            new THREE.MeshStandardMaterial({ color: tile.factionColor, roughness: 0.7 })
          );
          sBody.position.y = 0.14;
          const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), this.mats.steelMetal);
          sHead.position.y = 0.3;
          const sSpear = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 5), this.mats.steelMetal);
          sSpear.position.set(0.08, 0.24, 0);
          sentry.add(sBody, sHead, sSpear);
          sentry.position.set(gx, 0, 1.12);
          propGroup.add(sentry);
        }
      }
    } else if (tile.kind === 'npc_resource') {
      this.buildMacroResourceNode(propGroup, tile.resourceNodeType || 'food');
    } else {
      if (this.assets.ready) {
        const grove = this.assets.spawnStatic(
          tile.biome === 'forest' ? 'trees_A_large' : 'trees_B_medium',
          { x: -0.68, z: -0.45, targetWidth: 1.32, rotY: tile.id * 0.8 }
        );
        const hill = this.assets.spawnStatic(
          tile.id % 2 === 0 ? 'hills_A_trees' : 'trees_A_medium',
          { x: 0.65, z: -0.35, targetWidth: 1.25, rotY: tile.id * 1.4 }
        );
        const camp = this.assets.spawnStatic('tent', {
          x: -0.25,
          z: 0.45,
          targetWidth: 0.72,
          rotY: 0.4,
        });
        const flag = this.assets.spawnStatic('flag_green', {
          x: 0.45,
          z: 0.35,
          targetHeight: 0.95,
          rotY: 0.2,
        });
        if (grove) propGroup.add(grove);
        if (hill) propGroup.add(hill);
        if (camp) propGroup.add(camp);
        if (flag) propGroup.add(flag);
      } else {
        this.addOrganicTree(propGroup, -0.78, -0.48, 0.66);
        this.addOrganicTree(propGroup, 0.72, -0.44, 0.58);
        if (tile.biome === 'forest') this.addOrganicTree(propGroup, -0.35, 0.65, 0.55);
        // Surveyor tent & green claim flag
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.92, 6), this.mats.darkOak);
        post.position.y = 0.46;
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(0.44, 0.24),
          new THREE.MeshStandardMaterial({ color: '#16a34a', side: THREE.DoubleSide })
        );
        banner.position.set(0.22, 0.74, 0);
        propGroup.add(post, banner);
        this.flags.push(banner);
      }
    }

    tileGroup.add(propGroup);
    this.macroGroup.add(tileGroup);

    this.macroTileAnchors.set(
      tile.id,
      new THREE.Vector3(x, buildY + 1.55 + tile.strongholdLevel * 0.38, z)
    );
  }

  private addMacroTudorCottage(parent: THREE.Group, x: number, z: number, rotY: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.addContactShadow(g, 0, 0, 0, 0.34, 0.28, 0.5);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.32), this.mats.tudorWall);
    body.position.y = 0.13;
    body.castShadow = true;
    g.add(body);
    this.addGabledRoof(g, 0.42, 0.22, 0.32, this.mats.roofTerracotta, 0.26, this.mats.tudorWall);
    parent.add(g);
  }

  private addCrenellations(
    parent: THREE.Group,
    span: number,
    yTop: number,
    mat: THREE.Material,
    count = 5
  ): void {
    const half = span / 2;
    const step = span / count;
    const size = Math.min(0.14, step * 0.46);
    for (let i = 0; i < count; i++) {
      const off = -half + step * (i + 0.5);
      const mN = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.9, size), mat);
      mN.position.set(off, yTop + size * 0.45, -half + size * 0.4);
      const mS = mN.clone();
      mS.position.z = half - size * 0.4;
      const mE = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.9, size), mat);
      mE.position.set(half - size * 0.4, yTop + size * 0.45, off);
      const mW = mE.clone();
      mW.position.x = -half + size * 0.4;
      parent.add(mN, mS, mE, mW);
    }
  }

  private buildRealisticMacroCastle(
    parent: THREE.Group,
    level: number,
    isNpcDark: boolean,
    factionColor: string,
    team: 'blue' | 'red' | 'yellow' | 'green' = 'blue'
  ): void {
    this.addContactShadow(parent, 0, 0, 0, 1.05 + level * 0.14, 1.05 + level * 0.14, 0.62);

    // Real Sculpted CC0 KayKit Medieval Castles & Outposts scaling dynamically Lv 1 -> Lv 5!
    if (this.assets.ready) {
      const homeKey: AssetKey = `home_A_${team}`;
      const towerAKey: AssetKey = `tower_A_${team}`;
      const castleKey: AssetKey = `castle_${team}`;
      const flagKey: AssetKey = `flag_${team}`;
      const towerBKey: AssetKey =
        team === 'blue' ? 'tower_B_blue' : team === 'red' ? 'tower_B_red' : towerAKey;

      const add = (key: AssetKey, opts: Parameters<KayKitAssetLibrary['spawnStatic']>[1]) => {
        const m = this.assets.spawnStatic(key, opts);
        if (m) parent.add(m);
      };

      if (level === 1) {
        // Lv 1: Timber Frontier Outpost + Tent + Faction Banner
        add(homeKey, { x: -0.15, z: -0.12, targetWidth: 1.5, rotY: 0.25 });
        add('tent', { x: 0.72, z: 0.36, targetWidth: 0.76, rotY: -0.45 });
        add('fence_wood', { x: 0, z: 0.85, targetWidth: 1.35, rotY: 0 });
        add(flagKey, { x: 0.65, z: -0.45, targetHeight: 1.05 });
        return;
      }

      if (level === 2) {
        // Lv 2: Stone Keep Tower + Barracks Hall + Front Curtain Wall
        add(towerAKey, { x: -0.25, z: -0.22, targetHeight: 1.85, rotY: 0.15 });
        add(team === 'blue' ? 'home_B_blue' : homeKey, {
          x: 0.56,
          z: 0.14,
          targetWidth: 1.15,
          rotY: -0.4,
        });
        add('wall_straight', { x: 0, z: 0.82, targetWidth: 1.45, rotY: 0 });
        add(flagKey, { x: -0.82, z: 0.55, targetHeight: 1.05 });
        return;
      }

      if (level === 3) {
        // Lv 3: Fortified Keep with Gatehouse, Twin Bastions & Garrison Wing
        add(castleKey, { x: 0, z: -0.12, targetWidth: 2.15, rotY: 0 });
        add(towerAKey, { x: -0.92, z: 0.45, targetHeight: 1.55, rotY: 0.3 });
        add(flagKey, { x: 0.92, z: 0.52, targetHeight: 1.15 });
        return;
      }

      if (level === 4) {
        // Lv 4: Imposing Imperial Stone Fortress + Twin Flanking Bastion Towers
        add(castleKey, { x: 0, z: -0.08, targetWidth: 2.55, rotY: 0 });
        add(towerBKey, { x: -1.06, z: 0.42, targetHeight: 1.95, rotY: 0.25 });
        add(towerAKey, { x: 1.06, z: 0.42, targetHeight: 1.85, rotY: -0.25 });
        add(flagKey, { x: 0, z: 1.02, targetHeight: 1.25 });
        return;
      }

      // Lv 5: Monumental Sovereign Grand Citadel with 3 Flanking Towers & Siege Battery!
      add(castleKey, { x: 0, z: -0.05, targetWidth: 3.15, rotY: 0 });
      add(towerBKey, { x: -1.16, z: 0.58, targetHeight: 2.35, rotY: 0.3 });
      add(towerBKey, { x: 1.16, z: 0.58, targetHeight: 2.35, rotY: -0.3 });
      if (team === 'blue') {
        add('tower_catapult_blue', { x: 0, z: -1.18, targetHeight: 2.15, rotY: 0 });
      }
      add(flagKey, { x: -0.68, z: 1.08, targetHeight: 1.35 });
      add(flagKey, { x: 0.68, z: 1.08, targetHeight: 1.35 });
      return;
    }

    const wallMat = isNpcDark ? this.mats.darkFortStone : this.mats.paleLimestone;
    const baseSlopeMat = isNpcDark ? this.mats.darkFortStone : this.mats.stoneWall;
    const roofMat = isNpcDark
      ? this.mats.roofSlate
      : level >= 4
        ? this.mats.roofSlate
        : this.mats.roofRoyalBlue;
    const flagMat = new THREE.MeshStandardMaterial({
      color: factionColor,
      emissive: factionColor,
      emissiveIntensity: 0.22,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });

    this.addContactShadow(parent, 0, 0, 0, 1.0 + level * 0.14, 1.0 + level * 0.14, 0.65);

    // LEVEL 1: Clean Frontier Timber Stockade on earthen berm
    if (level === 1) {
      const berm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.98, 1.12, 0.18, 12),
        this.mats.desertRock
      );
      berm.position.y = 0.09;
      parent.add(berm);

      const posts = 16;
      for (let i = 0; i < posts; i++) {
        if (i === 4) continue;
        const a = (i / posts) * Math.PI * 2;
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.56, 6), this.mats.woodTimber);
        log.position.set(Math.cos(a) * 0.88, 0.42, Math.sin(a) * 0.88);
        log.castShadow = true;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), this.mats.darkOak);
        tip.position.set(Math.cos(a) * 0.88, 0.77, Math.sin(a) * 0.88);
        parent.add(log, tip);
      }
      const hall = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 0.58), this.mats.tudorWall);
      hall.position.set(-0.08, 0.4, -0.05);
      hall.castShadow = true;
      parent.add(hall);
      const gHall = new THREE.Group();
      gHall.position.set(-0.08, 0.16, -0.05);
      this.addGabledRoof(gHall, 0.72, 0.34, 0.58, this.mats.roofTerracotta, 0.48);
      parent.add(gHall);
      this.addBannerFlag(parent, 0.34, 0.96, -0.22, flagMat);
      return;
    }

    // LEVEL 2: Clean Stone Watch-Fort with battered base, battlements & twin slate turrets
    if (level === 2) {
      const talus = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 1.4), baseSlopeMat);
      talus.position.y = 0.11;
      const curtain = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.56, 1.26), wallMat);
      curtain.position.y = 0.48;
      curtain.castShadow = curtain.receiveShadow = true;
      parent.add(talus, curtain);
      this.addCrenellations(parent, 1.26, 0.76, wallMat, 5);

      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.16), this.mats.darkOak);
      gate.position.set(0, 0.34, 0.62);
      const keep = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.92, 0.7), wallMat);
      keep.position.set(0, 0.68, -0.08);
      keep.castShadow = true;
      parent.add(gate, keep);
      const gk = new THREE.Group();
      gk.position.set(0, 0.22, -0.08);
      this.addGabledRoof(gk, 0.78, 0.44, 0.7, roofMat, 0.92, wallMat);
      parent.add(gk);

      for (const sx of [-0.63, 0.63]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.02, 10), wallMat);
        t.position.set(sx, 0.58, 0.6);
        t.castShadow = true;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 10), roofMat);
        spire.position.set(sx, 1.31, 0.6);
        spire.castShadow = true;
        parent.add(t, spire);
      }
      this.addBannerFlag(parent, 0, 1.56, -0.08, flagMat);
      return;
    }

    // LEVEL 3: Classic Medieval Stone Castle (battered ramparts, 4 machicolated towers, tall central donjon)
    if (level === 3) {
      const span = 1.36;
      const wallH = 0.64;
      const talus = new THREE.Mesh(new THREE.BoxGeometry(span + 0.18, 0.24, span + 0.18), baseSlopeMat);
      talus.position.y = 0.12;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(span, wallH, span), wallMat);
      walls.position.y = 0.22 + wallH / 2;
      walls.castShadow = walls.receiveShadow = true;
      parent.add(talus, walls);
      this.addCrenellations(parent, span, 0.22 + wallH, wallMat, 5);

      // Stone Barbican Gatehouse
      const barbican = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.84, 0.3), wallMat);
      barbican.position.set(0, 0.56, span / 2 + 0.06);
      barbican.castShadow = true;
      const portcullis = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.08), this.mats.steelMetal);
      portcullis.position.set(0, 0.36, span / 2 + 0.19);
      parent.add(barbican, portcullis);

      const half = span / 2;
      for (const [cx, cz] of [
        [-half, -half],
        [half, -half],
        [-half, half],
        [half, half],
      ]) {
        const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.24, 10), wallMat);
        turret.position.set(cx, 0.7, cz);
        turret.castShadow = true;
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.21, 0.14, 10), baseSlopeMat);
        collar.position.set(cx, 1.26, cz);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.56, 10), roofMat);
        cone.position.set(cx, 1.6, cz);
        cone.castShadow = true;
        parent.add(turret, collar, cone);
      }

      const donjon = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.38, 0.72), wallMat);
      donjon.position.y = 0.82;
      donjon.castShadow = true;
      parent.add(donjon);
      this.addGabledRoof(parent, 0.72, 0.62, 0.72, roofMat, 1.51, wallMat);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.05), this.mats.warmWindow);
      win.position.set(0, 1.18, 0.37);
      parent.add(win);
      this.addBannerFlag(parent, 0, 2.08, 0, flagMat);
      return;
    }

    // LEVEL 4 & LEVEL 5: INTIMIDATING, MONUMENTAL CONCENTRIC IMPERIAL FORTRESS (Clean & Authoritative!)
    const isLv5 = level >= 5;
    const outerSpan = isLv5 ? 1.84 : 1.56;
    const outerH = isLv5 ? 0.72 : 0.62;

    // 1. Heavy Battered Outer Stone Foundation & Curtain Wall
    const outerTalus = new THREE.Mesh(
      new THREE.CylinderGeometry(outerSpan * 0.72, outerSpan * 0.8, 0.32, 8),
      baseSlopeMat
    );
    outerTalus.rotation.y = Math.PI / 8;
    outerTalus.position.y = 0.16;
    const outerWalls = new THREE.Mesh(new THREE.BoxGeometry(outerSpan, outerH, outerSpan), wallMat);
    outerWalls.position.y = 0.28 + outerH / 2;
    outerWalls.castShadow = outerWalls.receiveShadow = true;
    parent.add(outerTalus, outerWalls);
    this.addCrenellations(parent, outerSpan, 0.28 + outerH, wallMat, 6);

    // 2. Twin-Towered Intimidating Barbican Gatehouse + Drawbridge (+Z front)
    const gateZ = outerSpan / 2 + 0.1;
    for (const gx of [-0.26, 0.26]) {
      const gt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, outerH + 0.56, 8), wallMat);
      gt.position.set(gx, 0.28 + (outerH + 0.56) / 2, gateZ);
      gt.castShadow = true;
      const gCap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 8), roofMat);
      gCap.position.set(gx, 0.28 + outerH + 0.56 + 0.19, gateZ);
      parent.add(gt, gCap);
    }
    const gateBridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.55), this.mats.darkOak);
    gateBridge.position.set(0, 0.26, gateZ + 0.28);
    const portcullis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.08), this.mats.steelMetal);
    portcullis.position.set(0, 0.46, gateZ + 0.06);
    parent.add(gateBridge, portcullis);

    // 3. Four Massive Octagonal Corner Bastions with Steel-Trimmed Battlements & Braziers
    const halfOuter = outerSpan / 2;
    const bastionH = outerH + (isLv5 ? 0.92 : 0.68);
    for (const [cx, cz] of [
      [-halfOuter, -halfOuter],
      [halfOuter, -halfOuter],
      [-halfOuter, halfOuter],
      [halfOuter, halfOuter],
    ]) {
      const bastion = new THREE.Mesh(
        new THREE.CylinderGeometry(isLv5 ? 0.27 : 0.23, isLv5 ? 0.33 : 0.27, bastionH, 8),
        wallMat
      );
      bastion.position.set(cx, 0.28 + bastionH / 2, cz);
      bastion.castShadow = true;
      const machi = new THREE.Mesh(
        new THREE.CylinderGeometry(isLv5 ? 0.31 : 0.26, isLv5 ? 0.27 : 0.23, 0.16, 8),
        baseSlopeMat
      );
      machi.position.set(cx, 0.28 + bastionH - 0.04, cz);
      parent.add(bastion, machi);

      if (isLv5) {
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.14, 8), wallMat);
        crown.position.set(cx, 0.28 + bastionH + 0.11, cz);
        const brazier = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 7), this.mats.torchEmissive);
        brazier.position.set(cx, 0.28 + bastionH + 0.24, cz);
        parent.add(crown, brazier);
      } else {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 8), roofMat);
        cap.position.set(cx, 0.28 + bastionH + 0.28, cz);
        cap.castShadow = true;
        parent.add(cap);
      }
    }

    // 4. Elevated Inner Acropolis Keep + Buttressed Gothic Sovereign Citadel Spire!
    const innerY = 0.28 + outerH;
    const innerSpan = outerSpan * 0.64;
    const innerH = isLv5 ? 0.88 : 0.68;
    const innerKeep = new THREE.Mesh(new THREE.BoxGeometry(innerSpan, innerH, innerSpan), wallMat);
    innerKeep.position.y = innerY + innerH / 2;
    innerKeep.castShadow = true;
    parent.add(innerKeep);

    // Tall Central Sovereign Donjon rising cleanly from the inner citadel
    const spireW = isLv5 ? 0.78 : 0.66;
    const spireH = isLv5 ? 1.55 : 1.15;
    const spireY = innerY + innerH;
    const donjon = new THREE.Mesh(new THREE.BoxGeometry(spireW, spireH, spireW), wallMat);
    donjon.position.y = spireY + spireH / 2;
    donjon.castShadow = true;
    parent.add(donjon);

    // Gothic Vertical Corner Buttress Ribs on the Central Donjon (sharp, intimidating!)
    for (const [bx, bz] of [
      [-spireW / 2, -spireW / 2],
      [spireW / 2, -spireW / 2],
      [-spireW / 2, spireW / 2],
      [spireW / 2, spireW / 2],
    ]) {
      const rib = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, spireH + 0.35, 8),
        baseSlopeMat
      );
      rib.position.set(bx, spireY + (spireH + 0.35) / 2, bz);
      rib.castShadow = true;
      const ribCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), roofMat);
      ribCap.position.set(bx, spireY + spireH + 0.54, bz);
      parent.add(rib, ribCap);
    }

    // Steep Dark-Slate Gothic Spire Roof + Steel Finial Peak
    const roofH = isLv5 ? 1.05 : 0.82;
    const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(spireW * 0.78, roofH, 4), roofMat);
    mainSpire.position.y = spireY + spireH + roofH / 2;
    mainSpire.rotation.y = Math.PI / 4;
    mainSpire.castShadow = true;
    const steelNeedle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.04, 0.48, 6),
      this.mats.steelMetal
    );
    steelNeedle.position.y = spireY + spireH + roofH + 0.22;
    parent.add(mainSpire, steelNeedle);

    // Warm Glowing Narrow Gothic Lancet Windows + Vertical Draped Faction Banners
    for (const wx of [-0.18, 0.18]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.05), this.mats.warmWindow);
      win.position.set(wx, spireY + spireH * 0.58, spireW / 2 + 0.02);
      parent.add(win);
    }
    const wallBanner = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.65), flagMat);
    wallBanner.position.set(0, innerY + innerH * 0.5, innerSpan / 2 + 0.04);
    parent.add(wallBanner);

    this.addBannerFlag(parent, 0, spireY + spireH + roofH + 0.05, 0, flagMat);
  }

  private addBannerFlag(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    flagMat: THREE.Material
  ): void {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 6), this.mats.goldMetal);
    pole.position.set(x, y + 0.28, z);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.22), flagMat);
    flag.position.set(x + 0.19, y + 0.46, z);
    parent.add(pole, flag);
    this.flags.push(flag);
  }

  private buildMacroResourceNode(parent: THREE.Group, type: 'food' | 'wood' | 'iron'): void {
    if (this.assets.ready) {
      const add = (key: AssetKey, opts: Parameters<KayKitAssetLibrary['spawnStatic']>[1]) => {
        const m = this.assets.spawnStatic(key, opts);
        if (m) parent.add(m);
      };
      if (type === 'wood') {
        add('lumbermill_blue', { x: 0.1, z: 0.15, targetWidth: 1.65, rotY: 0.35 });
        add('trees_A_large', { x: -0.82, z: -0.45, targetWidth: 1.35, rotY: 0.6 });
        add('trees_B_large', { x: 0.85, z: -0.48, targetWidth: 1.25, rotY: -0.5 });
        add('resource_lumber', { x: -0.65, z: 0.68, targetWidth: 0.82, rotY: 0.25 });
        return;
      }
      if (type === 'food') {
        add('windmill_blue', { x: -0.35, z: -0.22, targetHeight: 2.15, rotY: 0.25 });
        add('grain', { x: 0.68, z: 0.35, targetWidth: 1.15, rotY: 0 });
        add('grain', { x: -0.55, z: 0.68, targetWidth: 1.1, rotY: Math.PI / 3 });
        add('home_A_yellow', { x: 0.65, z: -0.45, targetWidth: 0.95, rotY: -0.4 });
        add('wheelbarrow', { x: 0.12, z: 0.85, targetWidth: 0.55, rotY: 0.7 });
        return;
      }
      // iron quarry node
      add('mine_blue', { x: -0.1, z: 0.12, targetWidth: 1.85, rotY: 0.2 });
      add('mountain_A', { x: 0.45, z: -0.55, targetHeight: 1.95, rotY: -0.4 });
      add('resource_stone', { x: -0.78, z: 0.65, targetWidth: 0.78, rotY: 0.3 });
      add('wheelbarrow', { x: 0.62, z: 0.72, targetWidth: 0.58, rotY: -0.5 });
      return;
    }

    if (type === 'wood') {
      const spots: [number, number, number][] = [
        [-0.78, -0.52, 0.72],
        [0.54, -0.56, 0.68],
        [-0.25, 0.4, 0.78],
        [0.74, 0.36, 0.64],
        [-0.86, 0.46, 0.58],
      ];
      for (const [tx, tz, sc] of spots) this.addOrganicTree(parent, tx, tz, sc);
      this.addMacroTudorCottage(parent, 0.18, 0.04, 0.32);
    } else if (type === 'food') {
      const millTower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.36, 1.1, 8),
        this.mats.paleLimestone
      );
      millTower.position.set(-0.34, 0.55, -0.22);
      millTower.castShadow = true;
      const millCap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.34, 8), this.mats.roofTerracotta);
      millCap.position.set(-0.34, 1.25, -0.22);
      parent.add(millTower, millCap);

      const blades = new THREE.Group();
      blades.position.set(-0.34, 0.88, 0.06);
      const sailMat = new THREE.MeshStandardMaterial({ color: '#f8f0dc', roughness: 0.75 });
      for (let b = 0; b < 4; b++) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.6, 0.03), sailMat);
        arm.position.set(Math.sin((b * Math.PI) / 2) * 0.29, Math.cos((b * Math.PI) / 2) * 0.29, 0);
        arm.rotation.z = -(b * Math.PI) / 2;
        blades.add(arm);
      }
      parent.add(blades);
      this.windmillBlades.push(blades);
      this.addMacroTudorCottage(parent, 0.52, -0.24, -0.4);
    } else {
      const peak = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 1), this.mats.darkFortStone);
      peak.scale.set(1.2, 1.15, 0.95);
      peak.position.set(-0.18, 0.56, -0.22);
      peak.castShadow = true;
      const subPeak = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), this.mats.stoneWall);
      subPeak.position.set(0.46, 0.3, 0.18);
      subPeak.castShadow = true;
      const oreMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        metalness: 0.85,
        roughness: 0.22,
        emissive: '#0284c7',
        emissiveIntensity: 0.55,
      });
      const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), oreMat);
      c1.position.set(0.32, 0.58, 0.08);
      // Small wooden quarry cart beside the mine (Image 1!)
      const qCart = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), this.mats.woodTimber);
      qCart.position.set(-0.35, 0.14, 0.72);
      qCart.rotation.y = 0.4;
      parent.add(peak, subPeak, c1, qCart);
    }
  }

  /* ============================================================================
   * LAYER B: SPACIOUS 42x42 REALISTIC MEDIEVAL STRONGHOLD ESTATE (13 BUILDINGS!)
   * ========================================================================== */

  public syncMicroStronghold(
    buildings: Record<BuildingId, BuildingState>,
    troops: TroopCounts,
    tiers: UnitTiers,
    selectedBuildingId: BuildingId | null
  ): void {
    this.latestMicroArgs = { buildings, troops, tiers, selectedBuildingId };
    this.selectedBuildingId = selectedBuildingId;
    if (this.viewMode !== 'micro') return;
    const sig =
      (this.assets.ready ? 'K1|' : 'P0|') +
      (this.assets.charactersReady ? 'C1|' : 'C0|') +
      Object.values(buildings)
        .map((b) => `${b.id}:${b.level}:${b.upgradingUntil ? 1 : 0}`)
        .join('|') +
      `#${Math.min(this.isMobileGpu ? 4 : 8, Math.floor(troops.infantry / 12))}-${Math.min(this.isMobileGpu ? 3 : 6, Math.floor(troops.cavalry / 10))}-${Math.min(this.isMobileGpu ? 4 : 8, Math.floor(troops.archers / 12))}` +
      `#${tiers.infantry}${tiers.cavalry}${tiers.archers}`;

    if (sig !== this.lastMicroSig) {
      this.lastMicroSig = sig;
      this.buildSpaciousMicroEstate(buildings, troops, tiers);
    }
    this.lastAnchorSig = '';
    this.projectAnchors();
  }

  /**
   * Tall Layered Woodland Pine / Spruce Tree (uses real sculpted KayKit forest clusters when loaded!)
   */
  private addRealisticPine(parent: THREE.Group, x: number, z: number, scale: number): void {
    if (this.assets.ready) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      this.addContactShadow(g, 0, 0, 0, 0.85 * scale, 0.85 * scale, 0.45);
      const hash = Math.abs(Math.round(x * 17 + z * 31));
      const key: AssetKey = hash % 2 === 0 ? 'trees_A_large' : 'trees_B_large';
      const cluster = this.assets.spawnStatic(key, {
        targetHeight: 3.1 * scale,
        rotY: (hash % 8) * (Math.PI / 4),
      });
      if (cluster) {
        if (this.isMobileGpu) {
          cluster.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) o.castShadow = false;
          });
        }
        g.add(cluster);
        parent.add(g);
        return;
      }
    }

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 0.68 * scale, 0.68 * scale, 0.52);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 1.1 * scale, 6),
      this.mats.darkOak
    );
    trunk.position.y = 0.55 * scale;
    trunk.castShadow = true;
    g.add(trunk);

    const tiers: [number, number, number, boolean][] = [
      [0.82, 1.05, 0.92, false],
      [1.36, 0.88, 0.85, false],
      [1.86, 0.68, 0.78, true],
      [2.32, 0.44, 0.68, true],
    ];
    for (const [ty, rad, h, sunlit] of tiers) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(rad * scale, h * scale, 7),
        sunlit ? this.mats.foliageSun : this.mats.foliageDeep
      );
      cone.position.y = ty * scale;
      cone.rotation.y = ty * 1.4;
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
    parent.add(g);
  }

  /**
   * Lush Surrounding Woodland Forest, Royal Approach Road & Outbound River outside the Stronghold Walls!
   */
  private buildSurroundingForest(root: THREE.Group): void {
    // Dedicated async-loaded high-repeat PBR woodland grass covering the 180x180 exterior countryside
    const outerGrassMat = this.mats.outerMeadowGrass;

    // Four surrounding countryside ground aprons (seamlessly joining the 48x48 estate at ±24, preserving the harbor river at x: +4.4..+14.6)
    const northMeadow = new THREE.Mesh(new THREE.BoxGeometry(192, 1.8, 72), outerGrassMat);
    northMeadow.position.set(0, -0.92, -60); // z: -96 .. -24
    northMeadow.receiveShadow = true;

    const westMeadow = new THREE.Mesh(new THREE.BoxGeometry(72, 1.8, 120), outerGrassMat);
    westMeadow.position.set(-60, -0.92, 36); // x: -96 .. -24, z: -24 .. +96
    westMeadow.receiveShadow = true;

    const eastMeadow = new THREE.Mesh(new THREE.BoxGeometry(72, 1.8, 120), outerGrassMat);
    eastMeadow.position.set(60, -0.92, 36); // x: +24 .. +96, z: -24 .. +96
    eastMeadow.receiveShadow = true;

    const southWestOuter = new THREE.Mesh(new THREE.BoxGeometry(28.4, 1.8, 72), outerGrassMat);
    southWestOuter.position.set(-9.8, -0.92, 60); // x: -24.0 .. +4.4, z: +24 .. +96
    southWestOuter.receiveShadow = true;

    const southEastOuter = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.8, 72), outerGrassMat);
    southEastOuter.position.set(19.3, -0.92, 60); // x: +14.6 .. +24.0, z: +24 .. +96
    southEastOuter.receiveShadow = true;

    root.add(northMeadow, westMeadow, eastMeadow, southWestOuter, southEastOuter);

    // Royal Cobblestone Approach Road leading straight out from the Grand South Gatehouse into the forest!
    const approachRoad = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 66), this.mats.cobblestone);
    approachRoad.position.set(0, 0.02, 55.5);
    approachRoad.receiveShadow = true;
    root.add(approachRoad);

    // Stone road border markers & lanterns flanking the Gatehouse approach
    for (let rz = 26.5; rz <= 47; rz += 6.5) {
      for (const side of [-2.45, 2.45]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 0.28), this.mats.stoneWall);
        post.position.set(side, 0.42, rz);
        post.castShadow = true;
        root.add(post);
      }
    }

    // Outbound Harbor River flowing south beneath the Stone Harbor Watergate Bridge!
    const outboundBed = new THREE.Mesh(
      new THREE.BoxGeometry(11.4, 0.4, 72),
      new THREE.MeshStandardMaterial({ color: '#1b3d4a', roughness: 0.95 })
    );
    outboundBed.position.set(9.5, -1.55, 59);
    const outboundRiver = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 70, 14, 28),
      this.mats.waterMaterial
    );
    outboundRiver.rotation.x = -Math.PI / 2;
    outboundRiver.position.set(9.5, -0.32, 59);
    root.add(outboundBed, outboundRiver);

    // Rocky riverbanks framing the outbound river
    for (let rz = 26; rz <= 59; rz += 5.5) {
      for (const bx of [4.25, 14.75]) {
        if (this.assets.ready) {
          const rk = this.assets.spawnStatic(rz % 2 === 0 ? 'rock_A' : 'rock_B', {
            x: bx,
            y: -0.25,
            z: rz,
            targetWidth: 1.45,
            rotY: rz * 0.7,
          });
          if (rk) {
            root.add(rk);
            continue;
          }
        }
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), this.mats.stoneWall);
        rock.position.set(bx, -0.1, rz);
        rock.scale.set(1.1, 0.7, 1.3);
        rock.castShadow = true;
        root.add(rock);
      }
    }

    // Rich European Woodland Forest wrapping all 4 sides with a CLEAN 7-unit sunlit meadow clearing outside the walls!
    let seed = 88421;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const forestGroup = new THREE.Group();
    const totalTrees = this.isMobileGpu ? 52 : 150;
    let placed = 0;
    let attempts = 0;

    while (placed < totalTrees && attempts < 1100) {
      attempts++;
      const tx = (rand() - 0.5) * 124;
      const tz = (rand() - 0.5) * 124;

      // Generous 7-unit grassy meadow buffer outside the ±22.4 fortress walls so ZERO trees ever encroach on walls!
      if (Math.abs(tx) < 29.5 && Math.abs(tz) < 29.5) continue;
      // Keep the Royal Approach Road clear (x: -5.5..+5.5, z > 22)
      if (tz > 22 && tx > -5.5 && tx < 5.5) continue;
      // Keep the Outbound Harbor River channel clear (x: +2.6..+16.8, z > 22)
      if (tz > 22 && tx > 2.6 && tx < 16.8) continue;

      const edgeDist = Math.max(Math.abs(tx), Math.abs(tz));
      if (edgeDist > 52 && rand() > 0.45) continue;

      const scale = 1.15 + rand() * 0.9;
      if (rand() < 0.55) {
        this.addRealisticPine(forestGroup, tx, tz, scale);
      } else {
        this.addOrganicTree(forestGroup, tx, tz, scale);
      }

      if (rand() < 0.14) {
        if (this.assets.ready) {
          const b = this.assets.spawnStatic('rock_C', {
            x: tx + (rand() - 0.5) * 2.2,
            z: tz + (rand() - 0.5) * 2.2,
            targetWidth: 1.2 + rand() * 0.6,
            rotY: rand() * Math.PI * 2,
          });
          if (b) forestGroup.add(b);
        }
      }
      placed++;
    }

    root.add(forestGroup);

    // 360-Degree Distant Rolling Mountain Horizon Ring (Image 3 backdrop!)
    const buildMountainRing = (
      radius: number,
      segments: number,
      baseH: number,
      amp: number,
      colorHex: string,
      phase: number
    ) => {
      const geo = new THREE.CylinderGeometry(radius, radius * 1.12, baseH, segments, 2, true);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y > 0) {
          const a = Math.atan2(pos.getZ(i), pos.getX(i));
          const ridge =
            Math.sin(a * 5 + phase) * amp * 0.55 +
            Math.cos(a * 9 - phase * 1.3) * amp * 0.3 +
            Math.sin(a * 15 + phase * 2) * amp * 0.15;
          pos.setY(i, y + Math.max(0, ridge + amp * 0.45));
        }
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.96,
          side: THREE.BackSide,
          flatShading: true,
        })
      );
      m.position.y = baseH * 0.32 - 2.0;
      root.add(m);
    };
    buildMountainRing(98, 64, 14, 11, '#79a07b', 0.4);
    buildMountainRing(126, 72, 22, 18, '#8fb4c4', 2.1);

    // Exterior Wooden Dock & Stylized Curved Sailboat moored south of the Harbor Watergate
    const extDock = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 2.0), this.mats.woodTimber);
    extDock.position.set(4.1, 0.1, 29.8);
    extDock.castShadow = true;
    root.add(extDock);
    const extBoat = this.createStylizedBoat(1.18, true);
    extBoat.position.set(7.6, -0.22, 30.8);
    extBoat.rotation.y = -0.35;
    root.add(extBoat);
    this.bobbingBoats.push({ group: extBoat, baseY: -0.22, phase: 2.4 });
  }

  /**
   * Sculpted Stylized Medieval Wooden Boat / Caravel matching KayKit's crisp faceted aesthetic:
   * Tapered curved bow & transom stern, cream gunwale rim, cedar thwarts, billowing curved sail,
   * royal blue pennant, cargo barrels, and water wake ring.
   */
  private createStylizedBoat(scale: number, withSail: boolean): THREE.Group {
    const boat = new THREE.Group();

    const hullWood = new THREE.MeshStandardMaterial({ color: '#7c4a26', roughness: 0.72, flatShading: true });
    const trimWood = new THREE.MeshStandardMaterial({ color: '#d8b682', roughness: 0.75, flatShading: true });
    const deckWood = new THREE.MeshStandardMaterial({ color: '#a56e3f', roughness: 0.8 });
    const sailCream = new THREE.MeshStandardMaterial({
      color: '#fbf5e6',
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const royalBlue = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.65,
      side: THREE.DoubleSide,
    });

    // Tapered curved boat hull planform (pointed prow at +X, tapered stern at -X)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(1.28, 0);
    hullShape.quadraticCurveTo(0.75, 0.56, -0.35, 0.52);
    hullShape.quadraticCurveTo(-0.98, 0.44, -1.08, 0.24);
    hullShape.lineTo(-1.08, -0.24);
    hullShape.quadraticCurveTo(-0.98, -0.44, -0.35, -0.52);
    hullShape.quadraticCurveTo(0.75, -0.56, 1.28, 0);

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    hullGeo.rotateX(Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, hullWood);
    hull.position.y = 0.26;
    hull.castShadow = hull.receiveShadow = true;
    boat.add(hull);

    // Cream gunwale rim collar & recessed wooden deck
    const rimGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.08,
      bevelEnabled: false,
    });
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, trimWood);
    rim.scale.set(1.03, 1, 1.04);
    rim.position.y = 0.34;
    boat.add(rim);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 0.72), deckWood);
    deck.position.set(-0.08, 0.28, 0);
    boat.add(deck);

    // Cross benches (thwarts) & angled wooden bowsprit
    for (const bx of [-0.52, 0.42]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.82), trimWood);
      bench.position.set(bx, 0.34, 0);
      boat.add(bench);
    }
    const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.78, 6), trimWood);
    bowsprit.rotation.z = -Math.PI * 0.38;
    bowsprit.position.set(1.42, 0.44, 0);
    boat.add(bowsprit);

    // Miniature KayKit barrel / crate cargo on deck
    if (this.assets.ready) {
      const cargo = this.assets.spawnStatic('barrel', {
        x: -0.62,
        y: 0.3,
        z: 0.14,
        targetWidth: 0.34,
      });
      if (cargo) boat.add(cargo);
    }

    if (withSail) {
      // Tall mast + upper & lower wooden yards
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.25, 7), trimWood);
      mast.position.set(0.06, 1.32, 0);
      mast.castShadow = true;
      const topYard = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.25, 6), trimWood);
      topYard.rotation.x = Math.PI / 2;
      topYard.position.set(0.12, 2.08, 0);
      const lowYard = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.32, 6), trimWood);
      lowYard.rotation.x = Math.PI / 2;
      lowYard.position.set(0.12, 0.86, 0);
      boat.add(mast, topYard, lowYard);

      // Billowing curved canvas sail (displaced plane curving forward with the wind!)
      const sailGeo = new THREE.PlaneGeometry(1.22, 1.22, 8, 8);
      const sp = sailGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        const sx = sp.getX(i);
        const sy = sp.getY(i);
        const bulge = (1 - (sy / 0.65) ** 2) * (1 - (sx / 0.72) ** 2) * 0.28;
        sp.setZ(i, bulge);
      }
      sailGeo.computeVertexNormals();
      const sail = new THREE.Mesh(sailGeo, sailCream);
      sail.rotation.y = Math.PI / 2;
      sail.position.set(0.14, 1.48, 0);
      sail.castShadow = true;

      // Royal blue heraldic stripe across the sail + masthead pennant
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 1.16), royalBlue);
      stripe.position.set(0.37, 1.48, 0);
      const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 3), royalBlue);
      pennant.rotation.z = Math.PI / 2;
      pennant.position.set(-0.22, 2.38, 0);
      boat.add(sail, stripe, pennant);
    } else {
      // Wooden oars resting across the fishing skiff
      for (const side of [-1, 1]) {
        const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 5), trimWood);
        oar.rotation.x = side * 1.18;
        oar.position.set(-0.1, 0.34, side * 0.58);
        boat.add(oar);
      }
    }

    // Crisp translucent white water wake foam ellipse hugging the waterline
    const wake = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.24, 18),
      new THREE.MeshBasicMaterial({
        color: '#e0f7ff',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    wake.rotation.x = -Math.PI / 2;
    wake.scale.set(1.25, 0.62, 1);
    wake.position.y = -0.02;
    boat.add(wake);

    boat.scale.setScalar(scale);
    return boat;
  }

  private buildSpaciousMicroEstate(
    buildings: Record<BuildingId, BuildingState>,
    troops: TroopCounts,
    tiers: UnitTiers
  ): void {
    this.clearGroup(this.microGroup);
    this.microHitMeshes = [];
    this.microMixers = [];
    this.kaykitWalkers = [];
    this.microBuildingAnchors.clear();
    this.portalRings = [];
    this.animatedUnits = [];
    this.armillaryRings = [];
    this.walkers = [];
    this.smokeColumns = [];
    this.bobbingBoats = [];
    this.waterwheelGroup = null;
    this.fountainDrops = null;
    this.forgeGlowLight = null;

    const root = new THREE.Group();

    // 0. Lush Surrounding Medieval Forest, Approach Road & Outbound River outside the castle walls!
    this.buildSurroundingForest(root);

    // 1. Grand 48x48 Estate Terrain with a GENUINELY RECESSED HARBOR BASIN (x: +4.4..+14.6, z: +10.2..+24.0)
    // Leaves solid ground cleanly beneath the Grand Main Gatehouse at x = 0!
    const northTerrain = new THREE.Mesh(new THREE.BoxGeometry(48, 1.8, 34.2), this.mats.meadowGrass);
    northTerrain.position.set(0, -0.9, -6.9); // covers z: -24.0 .. +10.2
    northTerrain.receiveShadow = true;

    const southWestTerrain = new THREE.Mesh(new THREE.BoxGeometry(28.4, 1.8, 13.8), this.mats.meadowGrass);
    southWestTerrain.position.set(-9.8, -0.9, 17.1); // covers x: -24.0 .. +4.4, z: +10.2 .. +24.0
    southWestTerrain.receiveShadow = true;

    // East Watchtower Headland Peninsula beside the harbor cove (x: +14.6..+24.0, z: +10.2..+24.0)
    const eastPeninsula = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.8, 13.8), this.mats.meadowGrass);
    eastPeninsula.position.set(19.3, -0.9, 17.1);
    eastPeninsula.receiveShadow = true;

    // Deep submerged dark-stone riverbed floor 1.35 units BELOW the harbor waterline
    const riverbed = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.4, 15.0),
      new THREE.MeshStandardMaterial({ color: '#1b3d4a', roughness: 0.95 })
    );
    riverbed.position.set(9.5, -1.55, 17.0);
    root.add(northTerrain, southWestTerrain, eastPeninsula, riverbed);

    // Wide paved flagstone royal avenues connecting Master Keep straight through the Grand Main Gatehouse!
    const mainAvenueZ = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 42.0), this.mats.cobblestone);
    mainAvenueZ.position.set(0, 0.04, 1.8);
    mainAvenueZ.receiveShadow = true;
    const mainAvenueX = new THREE.Mesh(new THREE.BoxGeometry(39.5, 0.08, 3.6), this.mats.cobblestone);
    mainAvenueX.position.set(0, 0.04, 2.4);
    mainAvenueX.receiveShadow = true;
    // Warm Packed Sandy-Earth Military Training Yard
    const garrisonPlaza = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.075, 26.0), this.mats.trainingDirt);
    garrisonPlaza.position.set(-14.6, 0.038, 5.8);
    garrisonPlaza.receiveShadow = true;
    const townSquare = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.0, 0.09, 24), this.mats.cobblestone);
    townSquare.position.set(0, 0.045, 6.4);
    townSquare.receiveShadow = true;
    root.add(mainAvenueZ, mainAvenueX, garrisonPlaza, townSquare);

    // 2. Central Town Square: Ornate Sculpted Plaza Fountain + KayKit Market Stalls, Well & Royal Standards
    this.buildCourtyardFountain(root, 0, 6.4);
    if (this.assets.ready) {
      const m1 = this.assets.spawnStatic('market_blue', {
        x: -5.4,
        z: 6.2,
        targetWidth: 3.1,
        rotY: 0.45,
      });
      const m2 = this.assets.spawnStatic('market_blue', {
        x: 5.4,
        z: 4.0,
        targetWidth: 2.9,
        rotY: -0.65,
      });
      const well = this.assets.spawnStatic('well_blue', {
        x: -5.4,
        z: -6.8,
        targetWidth: 2.2,
        rotY: 0.3,
      });
      const wb = this.assets.spawnStatic('wheelbarrow', {
        x: -5.2,
        z: 10.6,
        targetWidth: 1.5,
        rotY: 0.55,
      });
      const crates = this.assets.spawnStatic('crate_open', {
        x: 5.6,
        z: -1.4,
        targetWidth: 1.25,
        rotY: -0.4,
      });
      const barrel = this.assets.spawnStatic('barrel', {
        x: -3.6,
        z: 7.8,
        targetWidth: 0.9,
      });
      for (const obj of [m1, m2, well, wb, crates, barrel]) {
        if (obj) root.add(obj);
      }
      for (const [fx, fz] of [
        [-4.2, 2.6],
        [4.2, 8.2],
      ]) {
        const fl = this.assets.spawnStatic('flag_blue', {
          x: fx,
          z: fz,
          targetHeight: 2.8,
          rotY: 0.2,
        });
        if (fl) root.add(fl);
      }
    } else {
      this.buildMarketStall(root, -5.2, 6.0, '#b91c1c');
      this.buildMarketStall(root, 5.0, 4.0, '#1d4ed8');
      this.buildMarketStall(root, -4.8, -6.2, '#b45309');
    }

    // Scenic sculpted interior trees framing avenues and quiet corners (clear of walls & buildings)
    const estateTrees: [number, number, number][] = [
      [-19.8, -19.2, 1.3],
      [-6.8, -18.8, 1.25],
      [7.2, -18.8, 1.25],
      [19.8, -19.2, 1.3],
      [-7.6, 0.4, 1.15],
      [7.6, -0.2, 1.15],
      [-19.8, 19.6, 1.25],
      [19.8, 0.8, 1.2],
      [8.6, -9.6, 1.18],
    ];
    for (const [tx, tz, sc] of estateTrees) {
      this.addOrganicTree(root, tx, tz, sc);
    }

    // 3. Recessed Realistic GLSL Harbor Cove (x: +4.4..+14.6, z: +10.2..+24.0, water at y = -0.32!)
    const harborWater = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 14.2, 20, 24),
      this.mats.waterMaterial
    );
    harborWater.rotation.x = -Math.PI / 2;
    harborWater.position.set(9.5, -0.32, 17.1);
    root.add(harborWater);

    // Deep weathered stone harbor seawall embankments plunging below the waterline
    const quayNorth = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.85, 0.85), this.mats.stoneWall);
    quayNorth.position.set(9.5, -0.62, 10.15);
    quayNorth.castShadow = quayNorth.receiveShadow = true;

    const quayWest = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 14.0), this.mats.stoneWall);
    quayWest.position.set(4.35, -0.62, 17.1);
    quayWest.castShadow = quayWest.receiveShadow = true;

    const quayEast = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 14.0), this.mats.stoneWall);
    quayEast.position.set(14.65, -0.62, 17.1);
    quayEast.castShadow = quayEast.receiveShadow = true;

    // Subtle white shoreline foam trim + KayKit water lilies & reeds along quiet edges
    const foamMat = new THREE.MeshBasicMaterial({
      color: '#e0f7ff',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    const foamN = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 0.28), foamMat);
    foamN.rotation.x = -Math.PI / 2;
    foamN.position.set(9.5, -0.24, 10.72);
    const foamW = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 13.0), foamMat);
    foamW.rotation.x = -Math.PI / 2;
    foamW.position.set(4.92, -0.24, 17.1);
    root.add(quayNorth, quayWest, quayEast, foamN, foamW);

    if (this.assets.ready) {
      for (const [wx, wz, key] of [
        [5.4, 11.4, 'waterlily_A'],
        [13.5, 12.2, 'waterplant_A'],
        [5.3, 19.6, 'waterplant_A'],
        [13.4, 19.2, 'waterlily_A'],
      ] as [number, number, AssetKey][]) {
        const plant = this.assets.spawnStatic(key, {
          x: wx,
          y: -0.3,
          z: wz,
          targetWidth: 1.15,
          rotY: wx + wz,
        });
        if (plant) root.add(plant);
      }
    }

    for (let bx = 5.6; bx <= 13.4; bx += 2.6) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.42, 8), this.mats.darkOak);
      bollard.position.set(bx, 0.45, 10.15);
      bollard.castShadow = true;
      root.add(bollard);
    }

    // 4. ALL 13 SPACIOUSLY SEPARATED STRONGHOLD BUILDINGS ACROSS THE 45x45 FORTRESS!
    this.buildMicroWalls(root, buildings.wall);
    this.buildMicroKeep(root, buildings.keep);
    this.buildMicroWarRoom(root, buildings.war_room);

    // West Military Garrison District (generous 9.4-unit spacing!)
    this.buildMicroMilitaryWing(
      root,
      buildings.barracks,
      'barracks',
      -15.6,
      -3.4,
      '#38bdf8',
      Math.max(4, Math.min(8, Math.ceil(troops.infantry / 10))),
      tiers.infantry
    );
    this.buildMicroMilitaryWing(
      root,
      buildings.stables,
      'stables',
      -15.6,
      6.0,
      '#a855f7',
      Math.max(3, Math.min(6, Math.ceil(troops.cavalry / 9))),
      tiers.cavalry
    );
    this.buildMicroMilitaryWing(
      root,
      buildings.archery_range,
      'archery_range',
      -15.6,
      15.2,
      '#10b981',
      Math.max(4, Math.min(8, Math.ceil(troops.archers / 10))),
      tiers.archers
    );

    // South-West Foundry & Siege Yard
    this.buildMicroFoundry(root, buildings.foundry, -6.8, 15.2);

    // North-West & North-East Agriculture & Food Estates
    this.buildMicroFarm(root, buildings.farm, -13.8, -14.8);
    this.buildMicroOrchard(root, buildings.orchard, 13.8, -14.8);

    // East Mining, Timber & Harbor Estates
    this.buildMicroIronMine(root, buildings.iron_mine, 15.4, -3.8);
    this.buildMicroLoggingMill(root, buildings.lumber_mill, 15.0, 5.4);
    this.buildMicroFishery(root, buildings.fishery, 9.4, 15.4);
    this.buildMicroWatchtower(root, buildings.watchtower, 18.4, 16.4);

    // 5. Rigged & Animated Strolling Estate Citizens (KayKit .glb skeletal walk cycles!)
    const walkRoutes: [
      THREE.Vector3,
      THREE.Vector3,
      string,
      'basket' | 'wood' | 'bucket' | 'pitchfork',
      'char_rogue' | 'char_mage' | 'char_barbarian' | 'char_rogue_hooded' | 'char_knight',
    ][] = [
      [new THREE.Vector3(-8.2, 0.08, -7.2), new THREE.Vector3(-1.4, 0.08, 3.8), '#9a5b2c', 'basket', 'char_rogue'],
      [new THREE.Vector3(8.4, 0.08, -7.2), new THREE.Vector3(2.2, 0.08, 4.0), '#4a6b35', 'pitchfork', 'char_mage'],
      [new THREE.Vector3(8.6, 0.08, 3.0), new THREE.Vector3(-1.2, 0.08, 2.2), '#335482', 'wood', 'char_barbarian'],
      [new THREE.Vector3(4.2, 0.08, 7.6), new THREE.Vector3(-2.6, 0.08, 8.6), '#7c3f2e', 'bucket', 'char_rogue_hooded'],
      [new THREE.Vector3(-6.2, 0.08, 2.2), new THREE.Vector3(5.6, 0.08, 2.2), '#6b5344', 'basket', 'char_knight'],
    ];
    const walkLimit = this.isMobileGpu ? 2 : walkRoutes.length;
    for (let i = 0; i < walkLimit; i++) {
      const [pA, pB, col, prop, charKey] = walkRoutes[i];
      if (this.assets.charactersReady) {
        const spawned = this.assets.spawnAnimatedCharacter(charKey, {
          x: pA.x,
          y: 0.08,
          z: pA.z,
          targetHeight: 1.55,
          animHint: 'walk',
          timeOffset: i * 0.45,
        });
        if (spawned) {
          this.addContactShadow(spawned.group, 0, 0, 0, 0.45, 0.45, 0.5);
          root.add(spawned.group);
          if (spawned.mixer) this.microMixers.push(spawned.mixer);
          this.kaykitWalkers.push({
            group: spawned.group,
            pA,
            pB,
            speed: 0.14 + i * 0.02,
            phase: i * 1.35,
          });
          continue;
        }
      }
      const rig = this.createArticulatedVillager(col, prop);
      rig.group.position.copy(pA);
      root.add(rig.group);
      this.walkers.push({
        group: rig.group,
        leftLeg: rig.leftLeg,
        rightLeg: rig.rightLeg,
        leftArm: rig.leftArm,
        rightArm: rig.rightArm,
        pA,
        pB,
        speed: 0.14 + i * 0.02,
        phase: i * 1.35,
      });
    }

    this.microGroup.add(root);
  }

  /**
   * Sculpted Ornate Octagonal Royal Plaza Fountain matching KayKit's stylized faceted stonework:
   * Stepped octagonal dais, thick carved stone coping wall, deep turquoise animated water basin,
   * fluted royal chalice spire with 4 heraldic spouts, glowing blue-gold crown finial, and stone benches.
   */
  private buildCourtyardFountain(parent: THREE.Group, x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 2.4, 2.4, 0.5);

    const kStoneLight = new THREE.MeshStandardMaterial({
      color: '#d8d3c8',
      roughness: 0.78,
      flatShading: true,
    });
    const kStoneMid = new THREE.MeshStandardMaterial({
      color: '#a8a296',
      roughness: 0.82,
      flatShading: true,
    });
    const kBlueTrim = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.45,
      metalness: 0.18,
      flatShading: true,
    });

    // Stepped octagonal base plinth
    const step = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.2, 8), kStoneMid);
    step.position.y = 0.1;
    step.receiveShadow = step.castShadow = true;
    g.add(step);

    // 8 carved octagonal stone basin coping blocks enclosing the water pool
    const sides = 8;
    const rad = 1.62;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const wallSeg = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.56, 0.28), kStoneLight);
      wallSeg.position.set(Math.sin(a) * rad, 0.46, Math.cos(a) * rad);
      wallSeg.rotation.y = a;
      wallSeg.castShadow = wallSeg.receiveShadow = true;

      const capSeg = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.12, 0.36), kStoneMid);
      capSeg.position.set(Math.sin(a) * rad, 0.78, Math.cos(a) * rad);
      capSeg.rotation.y = a;
      g.add(wallSeg, capSeg);
    }

    // Deep inner basin floor + animated turquoise GLSL water + white concentric ripple ring
    const innerFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(1.48, 1.48, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: '#1b5068', roughness: 0.9 })
    );
    innerFloor.position.y = 0.26;
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52, 1.52, 0.08, 16),
      this.mats.waterMaterial
    );
    pool.position.y = 0.62;
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.84, 18),
      new THREE.MeshBasicMaterial({
        color: '#e0f7ff',
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.68;
    g.add(innerFloor, pool, ripple);

    // Sculpted Two-Tier Carved Pedestal + 4 Royal Blue-Gold Heraldic Spouts
    const basePed = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.55, 8), kStoneLight);
    basePed.position.y = 0.72;
    basePed.castShadow = true;
    const lowerBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.44, 0.28, 8), kStoneLight);
    lowerBowl.position.y = 1.12;
    lowerBowl.castShadow = true;
    const lowerWater = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.06, 12), this.mats.waterMaterial);
    lowerWater.position.y = 1.24;

    const midShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.68, 8), kStoneLight);
    midShaft.position.y = 1.56;
    const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.24, 0.22, 8), kStoneLight);
    upperBowl.position.y = 1.92;
    const upperTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.58, 0.08, 8), kBlueTrim);
    upperTrim.position.y = 2.02;

    // Glowing Royal Crownward Crest Finial at the apex
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.2, 8), this.mats.goldMetal);
    crownBase.position.y = 2.16;
    const crestCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: '#60a5fa',
        emissive: '#2563eb',
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    crestCrystal.position.y = 2.48;
    g.add(basePed, lowerBowl, lowerWater, midShaft, upperBowl, upperTrim, crownBase, crestCrystal);

    // 4 arcing crystalline water jets spilling from upper bowl to lower basin
    const jetMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
    });
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2;
      const spout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.24), this.mats.goldMetal);
      spout.position.set(Math.sin(a) * 0.45, 1.98, Math.cos(a) * 0.45);
      spout.rotation.y = a;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 6, 12, Math.PI * 0.65), jetMat);
      arc.position.set(Math.sin(a) * 0.78, 1.54, Math.cos(a) * 0.78);
      arc.rotation.y = a + Math.PI / 2;
      g.add(spout, arc);
    }

    // 4 Carved Stone Courtyard Benches framing the diagonal plaza corners
    for (let b = 0; b < 4; b++) {
      const a = (b * Math.PI) / 2 + Math.PI / 4;
      const bench = new THREE.Group();
      bench.position.set(Math.sin(a) * 3.1, 0, Math.cos(a) * 3.1);
      bench.rotation.y = a;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.42), kStoneLight);
      seat.position.y = 0.42;
      seat.castShadow = true;
      for (const lx of [-0.48, 0.48]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.36), kStoneMid);
        leg.position.set(lx, 0.19, 0);
        bench.add(leg);
      }
      bench.add(seat);
      g.add(bench);
    }

    const count = 28;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * (0.28 + (i % 4) * 0.24);
      pos[i * 3 + 1] = 0.78 + (i % 5) * 0.28;
      pos[i * 3 + 2] = Math.sin(a) * (0.28 + (i % 4) * 0.24);
    }
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const drops = new THREE.Points(
      dropGeo,
      new THREE.PointsMaterial({
        color: '#e0f2fe',
        size: 0.24,
        map: this.mats.glowSpriteMap,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    g.add(drops);
    this.fountainDrops = drops;
    parent.add(g);
  }

  private buildMarketStall(parent: THREE.Group, x: number, z: number, colorHex: string): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 1.25, 0.85, 0.45);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.58, 0.85), this.mats.woodTimber);
    counter.position.y = 0.29;
    counter.castShadow = true;
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.98, 0.1, 1.15),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78 })
    );
    awning.position.set(0, 1.32, 0);
    awning.rotation.x = 0.2;
    awning.castShadow = true;
    for (const px of [-0.82, 0.82]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 6), this.mats.darkOak);
      post.position.set(px, 0.68, -0.36);
      g.add(post);
    }
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.44, 8), this.mats.darkOak);
    barrel.position.set(1.12, 0.22, 0.12);
    g.add(counter, awning, barrel);
    parent.add(g);
  }

  private registerBuildingHit(
    mesh: THREE.Mesh,
    b: BuildingState,
    anchorWorld: THREE.Vector3
  ): void {
    mesh.userData = {
      hitKind: 'building',
      buildingId: b.id,
      label: `${b.name} (Lv.${b.level})`,
      sub: b.upgradingUntil ? 'Builders Upgrading...' : 'Click to inspect & upgrade',
    };
    this.microHitMeshes.push(mesh);
    this.microBuildingAnchors.set(b.id, anchorWorld);
  }

  /**
   * COMPLETE 4-SIDED FORTIFIED CASTLE WALLS + GRAND MEDIEVAL MAIN GATEHOUSE + HARBOR WATERGATE ARCH!
   */
  private buildMicroWalls(parent: THREE.Group, wall: BuildingState): void {
    const lv = wall.level;
    const wallH = 2.25 + lv * 0.28;
    const span = 44.8;
    const half = span / 2;
    const thick = 1.45;

    // 1. North, West & East Continuous Curtain Walls
    const north = new THREE.Mesh(new THREE.BoxGeometry(span, wallH, thick), this.mats.stoneWall);
    north.position.set(0, wallH / 2, -half);
    north.castShadow = north.receiveShadow = true;

    const west = new THREE.Mesh(new THREE.BoxGeometry(thick, wallH, span), this.mats.stoneWall);
    west.position.set(-half, wallH / 2, 0);
    west.castShadow = west.receiveShadow = true;

    const east = new THREE.Mesh(new THREE.BoxGeometry(thick, wallH, span), this.mats.stoneWall);
    east.position.set(half, wallH / 2, 0);
    east.castShadow = east.receiveShadow = true;

    // 2. South Wall Segments — 100% Continuous Perimeter connecting Main Gatehouse & Harbor Watergate Bridge!
    const southWestSeg = new THREE.Mesh(new THREE.BoxGeometry(19.4, wallH, thick), this.mats.stoneWall);
    southWestSeg.position.set(-12.7, wallH / 2, half); // x: -22.4 .. -3.0
    southWestSeg.castShadow = southWestSeg.receiveShadow = true;

    const southMidSeg = new THREE.Mesh(new THREE.BoxGeometry(2.0, wallH, thick), this.mats.stoneWall);
    southMidSeg.position.set(3.7, wallH / 2, half); // x: +2.7 .. +4.7
    southMidSeg.castShadow = true;

    const southEastSeg = new THREE.Mesh(new THREE.BoxGeometry(8.2, wallH, thick), this.mats.stoneWall);
    southEastSeg.position.set(18.3, wallH / 2, half); // x: +14.2 .. +22.4
    southEastSeg.castShadow = southEastSeg.receiveShadow = true;

    parent.add(north, west, east, southWestSeg, southMidSeg, southEastSeg);

    // Individual stone crenellation merlons along ALL 4 walls!
    for (let i = -19.5; i <= 19.5; i += 2.2) {
      const mN = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.44), this.mats.paleLimestone);
      mN.position.set(i, wallH + 0.22, -half - 0.44);
      const mW = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.95), this.mats.paleLimestone);
      mW.position.set(-half - 0.44, wallH + 0.22, i);
      const mE = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.95), this.mats.paleLimestone);
      mE.position.set(half + 0.44, wallH + 0.22, i);
      parent.add(mN, mW, mE);

      // South wall merlons (skip main gatehouse -3.4..+3.4 and harbor watergate +4.2..+14.8)
      if (i < -3.4 || i > 14.8) {
        const mS = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.44), this.mats.paleLimestone);
        mS.position.set(i, wallH + 0.22, half + 0.44);
        parent.add(mS);
      }
    }

    if (lv >= 3) {
      const trimN = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, thick + 0.12), this.mats.goldMetal);
      trimN.position.set(0, wallH - 0.1, -half);
      const trimW = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.12, 0.14, span), this.mats.goldMetal);
      trimW.position.set(-half, wallH - 0.1, 0);
      parent.add(trimN, trimW);
    }

    // 3. GRAND MEDIEVAL MAIN CASTLE GATEHOUSE (Centered on Royal Approach Road at x = 0, z = +19.4!)
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0, half);

    const gateTowerH = wallH + 2.45;
    const bannerMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', side: THREE.DoubleSide });

    // Twin Flanking Octagonal Gatehouse Bastion Towers with Spires & Banners
    for (const gx of [-2.75, 2.75]) {
      const talus = new THREE.Mesh(
        new THREE.CylinderGeometry(1.48, 1.72, 0.65, 8),
        this.mats.stoneWall
      );
      talus.position.set(gx, 0.32, 0);
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.36, 1.48, gateTowerH, 8),
        this.mats.paleLimestone
      );
      tower.position.set(gx, gateTowerH / 2, 0);
      tower.castShadow = tower.receiveShadow = true;
      const machi = new THREE.Mesh(
        new THREE.CylinderGeometry(1.56, 1.38, 0.36, 8),
        this.mats.stoneWall
      );
      machi.position.set(gx, gateTowerH - 0.08, 0);
      const goldBand = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 1.6, 0.14, 8),
        this.mats.goldMetal
      );
      goldBand.position.set(gx, gateTowerH + 0.12, 0);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.62, 2.2, 8), this.mats.roofRoyalBlue);
      spire.position.set(gx, gateTowerH + 1.22, 0);
      spire.castShadow = true;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), this.mats.goldMetal);
      finial.position.set(gx, gateTowerH + 2.38, 0);

      // Draped heraldic banner on exterior face of each gate tower
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.95), bannerMat);
      banner.position.set(gx, gateTowerH * 0.56, 1.48);

      // Flickering exterior gatehouse torch brazier
      const torch = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), this.mats.torchEmissive);
      torch.position.set(gx * 0.7, 2.35, 1.28);

      gateGroup.add(talus, tower, machi, goldBand, spire, finial, banner, torch);
    }

    // Overhead Vaulted Gatehouse Bridge + Crenellations + Royal Crest Shield
    const lintelH = 1.75;
    const lintelY = 2.95;
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, lintelH, thick + 0.75),
      this.mats.paleLimestone
    );
    lintel.position.set(0, lintelY + lintelH / 2, 0);
    lintel.castShadow = true;
    gateGroup.add(lintel);

    for (let mx = -1.6; mx <= 1.6; mx += 0.8) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.35), this.mats.paleLimestone);
      m.position.set(mx, lintelY + lintelH + 0.21, 0.92);
      gateGroup.add(m);
    }

    // Carved Golden Royal Shield Crest above the main archway!
    const crestBack = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 0.16), this.mats.goldMetal);
    crestBack.position.set(0, lintelY + 0.85, 1.12);
    const crestBlue = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.78, 0.19), bannerMat);
    crestBlue.position.set(0, lintelY + 0.85, 1.13);
    gateGroup.add(crestBack, crestBlue);

    // Raised Forged Black-Iron Portcullis Lattice suspended in upper archway
    const ironDark = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.35 });
    for (let px = -1.35; px <= 1.35; px += 0.45) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 6), ironDark);
      bar.position.set(px, 2.35, 0.2);
      gateGroup.add(bar);
    }
    for (const py of [1.85, 2.35, 2.85]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.07, 0.08), ironDark);
      cross.position.set(0, py, 0.2);
      gateGroup.add(cross);
    }

    // Heavy Iron-Studded Oak Double Doors swung open inward!
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.75, 0.18), this.mats.darkOak);
      door.position.set(side * 1.42, 1.38, -0.95);
      door.rotation.y = side * 0.92;
      door.castShadow = true;
      gateGroup.add(door);
    }

    // Two Armored Royal Gate Guards standing vigil flanking the open gate!
    this.addArticulatedUnit(gateGroup, -2.05, 0.05, 1.85, '#1d4ed8', 'infantry', 3);
    this.addArticulatedUnit(gateGroup, 2.05, 0.05, 1.85, '#1d4ed8', 'infantry', 3);

    parent.add(gateGroup);

    // 4. SCULPTED KAYKIT HARBOR WATERGATE STONE BRIDGE + FLANKING GUARD TOWERS + ROYAL KNIGHTS!
    const waterGate = new THREE.Group();
    waterGate.position.set(9.5, 0, half);
    if (this.assets.ready) {
      // Twin sculpted KayKit stone arch spans aligned along X (rotY: 0) seamlessly crossing the 10.2-unit harbor canal
      const bridgeL = this.assets.spawnStatic('bridge_B', {
        x: -2.45,
        y: -0.25,
        z: 0,
        targetWidth: 5.4,
        rotY: 0,
      });
      const bridgeR = this.assets.spawnStatic('bridge_B', {
        x: 2.45,
        y: -0.25,
        z: 0,
        targetWidth: 5.4,
        rotY: 0,
      });
      if (bridgeL) waterGate.add(bridgeL);
      if (bridgeR) waterGate.add(bridgeR);

      // Central stone bridge pier joining the twin arches cleanly in the water
      const centerPier = this.assets.spawnStatic('tower_base_blue', {
        x: 0,
        y: -0.85,
        z: 0,
        targetWidth: 2.4,
        rotY: 0,
      });
      if (centerPier) waterGate.add(centerPier);

      // Twin sculpted KayKit Blue-Roofed Harbor Guard Towers anchoring both bridgeheads!
      for (const px of [-5.0, 5.0]) {
        const pierTower = this.assets.spawnStatic('tower_A_blue', {
          x: px,
          y: -0.2,
          z: 0,
          targetHeight: wallH + 4.1,
          rotY: px < 0 ? 0.2 : -0.2,
        });
        if (pierTower) waterGate.add(pierTower);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), this.mats.torchEmissive);
        lantern.position.set(px * 0.78, wallH + 0.9, 1.35);
        waterGate.add(lantern);
      }

      // Compute exact roadway deck elevation from bridge_B bounds so bridge knights stand cleanly on deck!
      const bSize = this.assets.getSize('bridge_B');
      const bScale = bSize ? 5.4 / Math.max(bSize.x, bSize.z, 0.001) : 1;
      const deckY = -0.25 + (bSize ? bSize.y * bScale * 0.84 : 2.9);

      // 3 Armored Royal Knights: 2 standing atop the twin stone arch walkways + 1 on the central bastion pier!
      this.addArticulatedUnit(waterGate, -2.45, deckY, 0, '#1d4ed8', 'infantry', 2);
      this.addArticulatedUnit(waterGate, 0, 1.92, 0, '#1d4ed8', 'infantry', 3);
      this.addArticulatedUnit(waterGate, 2.45, deckY, 0, '#1d4ed8', 'infantry', 2);
    } else {
      for (const px of [-4.8, 4.8]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, wallH + 2.4, 2.1), this.mats.stoneWall);
        pier.position.set(px, (wallH + 0.6) / 2 - 0.5, 0);
        pier.castShadow = true;
        waterGate.add(pier);
      }
      const wgBridge = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.35, thick + 0.45), this.mats.paleLimestone);
      wgBridge.position.set(0, wallH + 0.15, 0);
      wgBridge.castShadow = true;
      waterGate.add(wgBridge);
    }
    parent.add(waterGate);

    // 5. Four Monumental Corner Bastion Towers (Sculpted KayKit Tower Bastions when loaded!)
    for (const [cx, cz] of [
      [-half, -half],
      [half, -half],
      [-half, half],
      [half, half],
    ]) {
      const tH = wallH + 1.85 + (lv >= 2 ? 0.45 : 0);
      if (this.assets.ready) {
        const bastion = this.assets.spawnStatic(lv >= 2 ? 'tower_B_blue' : 'tower_A_blue', {
          x: cx,
          y: 0,
          z: cz,
          targetHeight: tH + 3.2,
          rotY: Math.atan2(-cx, -cz),
        });
        if (bastion) {
          parent.add(bastion);
          const torch = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.mats.torchEmissive);
          torch.position.set(cx * 0.91, wallH + 0.55, cz * 0.91);
          parent.add(torch);
          continue;
        }
      }
      const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, tH, 3.2), this.mats.paleLimestone);
      tower.position.set(cx, tH / 2, cz);
      tower.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 2.15, 4), this.mats.roofRoyalBlue);
      roof.position.set(cx, tH + 1.07, cz);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      const torch = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.mats.torchEmissive);
      torch.position.set(cx * 0.91, wallH + 0.55, cz * 0.91);
      parent.add(tower, roof, torch);
    }

    this.registerBuildingHit(west, wall, new THREE.Vector3(-half + 0.4, wallH + 1.5, -8.5));
  }

  private buildMicroKeep(parent: THREE.Group, keep: BuildingState): void {
    const lv = keep.level;
    const g = new THREE.Group();
    const x = 0;
    const z = -15.6;
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 5.8, 4.8, 0.6);

    const step = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.36, 7.4), this.mats.cobblestone);
    step.position.y = 0.18;
    step.receiveShadow = true;
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.04, 3.6),
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.85 })
    );
    carpet.position.set(0, 0.38, 3.8);
    g.add(step, carpet);

    if (this.assets.ready) {
      const keepCastle = this.assets.spawnStatic('castle_blue', {
        x: 0,
        y: 0.36,
        z: -0.4,
        targetWidth: 8.5 + lv * 0.45,
        rotY: 0,
      });
      if (keepCastle) g.add(keepCastle);

      if (lv >= 2) {
        for (const sx of [-3.95, 3.95]) {
          const flank = this.assets.spawnStatic('tower_B_blue', {
            x: sx,
            y: 0.36,
            z: 1.55,
            targetHeight: 5.6 + lv * 0.35,
            rotY: sx < 0 ? 0.25 : -0.25,
          });
          if (flank) g.add(flank);
        }
      }
      if (lv >= 3) {
        const siegeTower = this.assets.spawnStatic('tower_catapult_blue', {
          x: 0,
          y: 0.36,
          z: -3.9,
          targetHeight: 6.2,
        });
        if (siegeTower) g.add(siegeTower);
      }
      if (keep.upgradingUntil) {
        const scaff = this.assets.spawnStatic('scaffolding', {
          x: 3.3,
          y: 0.36,
          z: 2.6,
          targetHeight: 3.4,
        });
        if (scaff) g.add(scaff);
      }
      for (const fx of [-2.3, 2.3]) {
        const banner = this.assets.spawnStatic('flag_blue', {
          x: fx,
          y: 0.36,
          z: 3.3,
          targetHeight: 2.6,
        });
        if (banner) g.add(banner);
      }

      parent.add(g);
      this.registerBuildingHitBox(
        g,
        keep,
        0,
        3.4,
        0,
        8.8,
        6.8,
        7.2,
        new THREE.Vector3(x, 5.9 + lv * 0.45, z)
      );
      return;
    }

    const h = 3.0 + lv * 0.65;
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(6.2, h, 4.5), this.mats.paleLimestone);
    mainHall.position.y = 0.36 + h / 2;
    mainHall.castShadow = mainHall.receiveShadow = true;
    g.add(mainHall);

    // True shingled gabled palace roof!
    this.addGabledRoof(g, 6.2, 2.5, 4.5, this.mats.roofRoyalBlue, 0.36 + h, this.mats.paleLimestone);

    for (const wx of [-1.85, 0, 1.85]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.05, 0.1), this.mats.warmWindow);
      win.position.set(wx, 0.36 + h * 0.66, 2.26);
      g.add(win);
    }

    if (lv >= 2) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(6.45, 0.2, 4.75), this.mats.goldMetal);
      trim.position.y = 0.36 + h;
      g.add(trim);
    }

    const turretSpots: [number, number][] =
      lv >= 3
        ? [
            [-3.15, 2.1],
            [3.15, 2.1],
            [-3.15, -2.1],
            [3.15, -2.1],
          ]
        : [
            [-3.15, 2.1],
            [3.15, 2.1],
          ];
    for (const [sx, sz] of turretSpots) {
      const t = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.94, h + 1.3, 12),
        this.mats.paleLimestone
      );
      t.position.set(sx, 0.36 + (h + 1.3) / 2, sz);
      t.castShadow = true;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.16, 12), this.mats.goldMetal);
      collar.position.set(sx, 0.36 + h + 1.2, sz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.06, 1.4, 12), this.mats.roofRoyalBlue);
      cap.position.set(sx, 0.36 + h + 1.3 + 0.7, sz);
      cap.castShadow = true;
      g.add(t, collar, cap);
    }

    // Monumental Rear Crenellated Stone Keep Watchtower rising behind the Gabled Palace Roof (Image 3!)
    const rearKeepH = h + 3.2;
    const rearKeep = new THREE.Mesh(new THREE.BoxGeometry(3.6, rearKeepH, 3.0), this.mats.paleLimestone);
    rearKeep.position.set(0, 0.36 + rearKeepH / 2, -2.1);
    rearKeep.castShadow = true;
    g.add(rearKeep);
    for (let mx = -1.4; mx <= 1.4; mx += 0.7) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.38), this.mats.paleLimestone);
      m.position.set(mx, 0.36 + rearKeepH + 0.22, -0.78);
      g.add(m);
    }
    // Twin draped royal blue-gold banners on Master Keep front facade (Image 2 & 3!)
    const keepBannerMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', side: THREE.DoubleSide });
    for (const bx of [-1.85, 1.85]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.65), keepBannerMat);
      b.position.set(bx, 0.36 + h * 0.42, 2.3);
      g.add(b);
    }

    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.9, 0.28), this.mats.darkOak);
    arch.position.set(0, 0.36 + 0.95, 2.24);
    g.add(arch);

    parent.add(g);
    this.registerBuildingHit(mainHall, keep, new THREE.Vector3(x, rearKeepH + 1.25, z));
  }

  /**
   * Upgraded KayKit Royal War Room & Officer Academy:
   * Sculpted KayKit Academy Hall (`church_blue`) anchoring a raised stone Tactical Command Dais
   * enclosed by KayKit stone balustrades (`fence_stone`), royal banners, a carved oak Strategy Table
   * topped with real miniature 3D KayKit castles & terrain pieces, and 4 animated KayKit Officers!
   */
  private buildMicroWarRoom(parent: THREE.Group, warRoom: BuildingState): void {
    const lv = warRoom.level;
    const g = new THREE.Group();
    const x = 0;
    const z = -4.6;
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 4.4, 3.8, 0.55);

    const kStone = new THREE.MeshStandardMaterial({
      color: '#cbc6bb',
      roughness: 0.78,
      flatShading: true,
    });

    // Stepped Stone Royal Command Dais + Embroidered Royal Blue & Gold Carpet
    const dais = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 5.2), kStone);
    dais.position.set(0, 0.17, 0.65);
    dais.receiveShadow = dais.castShadow = true;
    const rugBorder = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.03, 3.3),
      this.mats.goldMetal
    );
    rugBorder.position.set(0, 0.35, 0.85);
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.045, 3.0),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.82 })
    );
    rug.position.set(0, 0.36, 0.85);
    g.add(dais, rugBorder, rug);

    if (this.assets.ready) {
      // Sculpted KayKit Royal War Academy Hall framing the northern side of the tactical plaza
      const academy = this.assets.spawnStatic('church_blue', {
        x: 0,
        y: 0.34,
        z: -2.45,
        targetWidth: 5.4 + lv * 0.2,
        rotY: 0,
      });
      if (academy) g.add(academy);

      // Low sculpted KayKit stone balustrades enclosing left & right wings (keeps view 100% open!)
      for (const side of [-1, 1]) {
        const rail = this.assets.spawnStatic('fence_stone', {
          x: side * 3.3,
          y: 0.34,
          z: 0.9,
          targetWidth: 4.1,
          rotY: Math.PI / 2,
        });
        if (rail) g.add(rail);
        const flag = this.assets.spawnStatic('flag_blue', {
          x: side * 3.2,
          y: 0.34,
          z: 3.1,
          targetHeight: 2.5,
        });
        if (flag) g.add(flag);
      }
      const rack = this.assets.spawnStatic('weaponrack', {
        x: -2.55,
        y: 0.34,
        z: -0.7,
        targetWidth: 1.15,
        rotY: 0.4,
      });
      const chest = this.assets.spawnStatic('crate_open', {
        x: 2.55,
        y: 0.34,
        z: -0.65,
        targetWidth: 1.0,
        rotY: -0.35,
      });
      if (rack) g.add(rack);
      if (chest) g.add(chest);
    }

    // Carved Oak Strategy Table with Gold Trim + Miniature 3D KayKit Realm Diorama on Top!
    const tableGroup = new THREE.Group();
    tableGroup.position.set(0, 0.36, 0.85);
    for (const [lx, lz] of [
      [-1.15, -0.72],
      [1.15, -0.72],
      [-1.15, 0.72],
      [1.15, 0.72],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), this.mats.darkOak);
      leg.position.set(lx, 0.31, lz);
      tableGroup.add(leg);
    }
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 1.85), this.mats.darkOak);
    tableTop.position.y = 0.66;
    tableTop.castShadow = true;
    const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.06, 1.92), this.mats.goldMetal);
    goldTrim.position.y = 0.68;
    const mapSurface = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.05, 1.58),
      new THREE.MeshStandardMaterial({ color: '#e6d3a7', roughness: 0.85 })
    );
    mapSurface.position.y = 0.74;
    tableGroup.add(tableTop, goldTrim, mapSurface);

    // Real Miniature KayKit 3D Castles & Mountains as Tactical Map Pieces!
    if (this.assets.ready) {
      const miniBlue = this.assets.spawnStatic('castle_blue', {
        x: -0.72,
        y: 0.76,
        z: 0.15,
        targetWidth: 0.56,
        rotY: 0.2,
      });
      const miniRed = this.assets.spawnStatic('castle_red', {
        x: 0.76,
        y: 0.76,
        z: -0.18,
        targetWidth: 0.56,
        rotY: -0.3,
      });
      const miniPeak = this.assets.spawnStatic('mountain_A', {
        x: 0.04,
        y: 0.76,
        z: -0.32,
        targetHeight: 0.38,
      });
      const miniWoods = this.assets.spawnStatic('trees_A_medium', {
        x: -0.08,
        y: 0.76,
        z: 0.32,
        targetHeight: 0.3,
      });
      for (const m of [miniBlue, miniRed, miniPeak, miniWoods]) if (m) tableGroup.add(m);
    }

    if (lv >= 2) {
      const holo = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.8 })
      );
      holo.position.set(0, 1.38, 0);
      tableGroup.add(holo);
    }
    g.add(tableGroup);

    // 4 Rigged & Animated KayKit Officers gathered around the Tactical War Table!
    for (const [ox, oz, col, cls, charKey, rotY] of [
      [-1.85, 0.65, '#2563eb', 'infantry', 'char_knight', Math.PI * 0.5],
      [1.85, 0.75, '#d97706', 'infantry', 'char_barbarian', -Math.PI * 0.5],
      [-0.55, 2.25, '#16a34a', 'archers', 'char_rogue_hooded', Math.PI],
      [0.65, -0.5, '#7c3aed', 'infantry', 'char_mage', 0],
    ] as [
      number,
      number,
      string,
      'infantry' | 'cavalry' | 'archers',
      'char_knight' | 'char_barbarian' | 'char_rogue_hooded' | 'char_mage',
      number,
    ][]) {
      if (this.assets.charactersReady) {
        const officer = this.assets.spawnAnimatedCharacter(charKey, {
          x: ox,
          y: 0.34,
          z: oz,
          targetHeight: 1.55,
          rotY,
          animHint: 'idle',
          timeOffset: Math.abs(ox) * 1.7 + Math.abs(oz),
        });
        if (officer) {
          g.add(officer.group);
          if (officer.mixer) this.microMixers.push(officer.mixer);
          continue;
        }
      }
      this.addArticulatedUnit(g, ox, 0.34, oz, col, cls, 3);
    }

    parent.add(g);
    this.registerBuildingHitBox(g, warRoom, 0, 2.2, -0.2, 7.2, 4.6, 7.4, new THREE.Vector3(x, 4.5, z - 0.5));
  }

  private buildMicroMilitaryWing(
    parent: THREE.Group,
    building: BuildingState,
    kind: 'barracks' | 'stables' | 'archery_range',
    x: number,
    z: number,
    portalColor: string,
    soldierCount: number,
    tier: 1 | 2 | 3
  ): void {
    const lv = building.level;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, -0.5, 3.6, 3.6, 0.45);

    // Carved Stone Runic Upgrade Portal Dais
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.88, 0.3, 14), this.mats.stoneWall);
    dais.position.set(1.2, 0.15, 0.4);
    dais.castShadow = dais.receiveShadow = true;
    const stoneArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.22, 8, 22, Math.PI * 1.15),
      this.mats.paleLimestone
    );
    stoneArch.position.set(1.2, 1.22, 0.25);
    stoneArch.rotation.z = -Math.PI * 0.075;
    stoneArch.castShadow = true;
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.36), this.mats.goldMetal);
    keystone.position.set(1.2, 2.48, 0.25);
    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1.25, 28),
      new THREE.MeshBasicMaterial({
        color: portalColor,
        transparent: true,
        opacity: 0.72 + tier * 0.08,
        side: THREE.DoubleSide,
      })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.set(1.2, 0.33, 0.4);
    g.add(dais, stoneArch, keystone, glowRing);
    this.portalRings.push(glowRing);

    // Real Sculpted KayKit Military Hall + Authentic Props beside the Upgrade Portal!
    if (this.assets.ready) {
      const bKey: AssetKey =
        kind === 'barracks'
          ? 'barracks_blue'
          : kind === 'stables'
            ? 'home_B_blue'
            : 'archeryrange_blue';
      const hallModel = this.assets.spawnStatic(bKey, {
        x: -1.7,
        y: 0,
        z: -1.15,
        targetWidth: 5.2 + lv * 0.25,
        rotY: Math.PI * 0.12,
      });
      if (hallModel) g.add(hallModel);

      const fenceL = this.assets.spawnStatic('fence_wood', {
        x: -2.2,
        y: 0,
        z: -3.2,
        targetWidth: 3.2,
      });
      const fenceR = this.assets.spawnStatic('fence_wood', {
        x: 1.4,
        y: 0,
        z: -3.2,
        targetWidth: 3.2,
      });
      if (fenceL) g.add(fenceL);
      if (fenceR) g.add(fenceR);

      if (kind === 'barracks') {
        const wr = this.assets.spawnStatic('weaponrack', {
          x: -2.4,
          z: 1.05,
          targetWidth: 1.2,
          rotY: 0.3,
        });
        const brl = this.assets.spawnStatic('barrel', { x: -1.1, z: 1.1, targetWidth: 0.72 });
        if (wr) g.add(wr);
        if (brl) g.add(brl);
      } else if (kind === 'archery_range') {
        for (let t = 0; t < 3; t++) {
          const tgt = this.assets.spawnStatic('target', {
            x: -2.8 + t * 1.05,
            z: 0.95,
            targetHeight: 1.15,
            rotY: 0,
          });
          if (tgt) g.add(tgt);
        }
        const arr = this.assets.spawnStatic('bucket_arrows', {
          x: 0.35,
          z: 0.95,
          targetHeight: 0.72,
        });
        if (arr) g.add(arr);
      } else {
        const wb = this.assets.spawnStatic('wheelbarrow', {
          x: -2.6,
          z: 0.95,
          targetWidth: 1.25,
          rotY: 0.6,
        });
        const cr = this.assets.spawnStatic('crate_big', { x: -1.2, z: 1.05, targetWidth: 0.85 });
        if (wb) g.add(wb);
        if (cr) g.add(cr);
      }
      if (building.upgradingUntil) {
        const sc = this.assets.spawnStatic('scaffolding', {
          x: -3.2,
          z: -0.4,
          targetHeight: 2.8,
        });
        if (sc) g.add(sc);
      }
    } else {
      // Tudor Half-Timbered Gabled Military Hall beside the Portal!
      const hallH = 1.65 + lv * 0.18;
      const hall = new THREE.Mesh(new THREE.BoxGeometry(3.4, hallH, 2.3), this.mats.tudorWall);
      hall.position.set(-1.6, hallH / 2, -1.2);
      hall.castShadow = hall.receiveShadow = true;
      g.add(hall);
      const gHallRoof = new THREE.Group();
      gHallRoof.position.set(-1.6, 0, -1.2);
      const roofMat =
        kind === 'barracks'
          ? this.mats.roofRoyalBlue
          : kind === 'stables'
            ? this.mats.roofTerracotta
            : this.mats.roofSlate;
      this.addGabledRoof(gHallRoof, 3.4, 1.35, 2.3, roofMat, hallH);
      g.add(gHallRoof);

      // Wooden fence & class props
      this.addWoodenFence(g, -3.5, -2.6, 3.4, -2.6);
      if (kind === 'archery_range') {
        const targetRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 });
        const targetCream = new THREE.MeshStandardMaterial({ color: '#f5ebd6', roughness: 0.85 });
        for (let t = 0; t < 3; t++) {
          const tx = -2.6 + t * 1.1;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.82, 6), this.mats.darkOak);
          post.position.set(tx, 0.41, 0.85);
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 12), targetCream);
          disc.rotation.x = Math.PI / 2;
          disc.position.set(tx, 0.65, 0.88);
          const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.11, 10), targetRed);
          bull.rotation.x = Math.PI / 2;
          bull.position.set(tx, 0.65, 0.88);
          g.add(post, disc, bull);
        }
      } else if (kind === 'barracks') {
        for (const dx of [-2.4, -1.4]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 6), this.mats.darkOak);
          pole.position.set(dx, 0.52, 0.9);
          const arms = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.13, 0.13), this.mats.woodTimber);
          arms.position.set(dx, 0.78, 0.9);
          g.add(pole, arms);
        }
      }
    }

    const tunicColor =
      kind === 'barracks' ? '#1d4ed8' : kind === 'stables' ? '#6d28d9' : '#15803d';
    const unitCls =
      kind === 'barracks' ? 'infantry' : kind === 'stables' ? 'cavalry' : 'archers';
    const renderCount = this.isMobileGpu ? Math.min(soldierCount, 3) : soldierCount;
    for (let i = 0; i < renderCount; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      this.addArticulatedUnit(g, -0.6 + col * 1.12, 0.08, 2.2 + row * 1.12, tunicColor, unitCls, tier);
    }

    // Add a real rigged KayKit Cavalry Captain standing beside the Stables Dais!
    if (kind === 'stables' && this.assets.charactersReady) {
      const cap = this.assets.spawnAnimatedCharacter('char_barbarian', {
        x: 2.95,
        y: 0.08,
        z: 1.65,
        targetHeight: 1.65,
        rotY: -0.5,
        animHint: 'combat',
        timeOffset: 0.7,
      });
      if (cap) {
        this.addContactShadow(cap.group, 0, 0, 0, 0.45, 0.45, 0.5);
        g.add(cap.group);
        if (cap.mixer) this.microMixers.push(cap.mixer);
      }
    }

    parent.add(g);
    this.registerBuildingHitBox(g, building, -0.4, 2.0, -0.4, 7.2, 4.2, 5.8, new THREE.Vector3(x + 0.6, 3.6, z - 0.3));
  }

  /**
   * Realistic Articulated Civilian Villager with swinging legs/arms, cloth tunic, hat & working prop.
   */
  private createArticulatedVillager(
    tunicHex: string,
    prop: 'basket' | 'wood' | 'bucket' | 'pitchfork'
  ): {
    group: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
  } {
    const group = new THREE.Group();
    this.addContactShadow(group, 0, 0, 0, 0.34, 0.34, 0.48);

    const tunicMat = new THREE.MeshStandardMaterial({ color: tunicHex, roughness: 0.85 });
    const trouserMat = new THREE.MeshStandardMaterial({ color: '#4a3d31', roughness: 0.9 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#2e1d12', roughness: 0.88 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b892', roughness: 0.72 });
    const hatMat = new THREE.MeshStandardMaterial({ color: '#c9a66b', roughness: 0.88 });

    const makeLeg = (xOff: number) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.38, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.24, 7), trouserMat);
      thigh.position.y = -0.11;
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.16, 7), bootMat);
      boot.position.y = -0.3;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.15), bootMat);
      foot.position.set(0, -0.35, 0.03);
      hip.add(thigh, boot, foot);
      return hip;
    };

    const leftLeg = makeLeg(-0.085);
    const rightLeg = makeLeg(0.085);
    group.add(leftLeg, rightLeg);

    // Tapered linen tunic + leather waist belt + skirt apron
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.4, 9), tunicMat);
    torso.position.y = 0.58;
    torso.castShadow = true;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.06, 9), bootMat);
    belt.position.y = 0.44;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 7), skinMat);
    neck.position.y = 0.81;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 9), skinMat);
    head.position.y = 0.91;
    head.castShadow = true;

    // Straw farmer sun-hat or cloth hood
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.025, 10), hatMat);
    brim.position.y = 0.98;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.115, 0.09, 10), hatMat);
    crown.position.y = 1.03;
    group.add(torso, belt, neck, head, brim, crown);

    const makeArm = (xOff: number) => {
      const sh = new THREE.Group();
      sh.position.set(xOff, 0.74, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.22, 7), tunicMat);
      sleeve.position.y = -0.1;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.16, 7), skinMat);
      forearm.position.y = -0.26;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), skinMat);
      hand.position.y = -0.35;
      sh.add(sleeve, forearm, hand);
      return sh;
    };

    const leftArm = makeArm(-0.18);
    const rightArm = makeArm(0.18);
    group.add(leftArm, rightArm);

    // Working civilian props gripped in hands!
    if (prop === 'basket') {
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.16, 8), this.mats.woodTimber);
      basket.position.set(0, -0.34, 0.14);
      const apples = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 7, 6),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 })
      );
      apples.position.set(0, -0.26, 0.14);
      rightArm.add(basket, apples);
    } else if (prop === 'wood') {
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6), this.mats.darkOak);
        log.rotation.z = Math.PI / 2;
        log.position.set(-0.15, -0.26 + i * 0.06, 0.16);
        rightArm.add(log);
      }
    } else if (prop === 'bucket') {
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.18, 8), this.mats.darkOak);
      bucket.position.set(0, -0.44, 0.04);
      rightArm.add(bucket);
    } else {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 6), this.mats.darkOak);
      staff.position.set(0, -0.1, 0.1);
      staff.rotation.x = 0.25;
      const tines = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.03), this.mats.steelMetal);
      tines.position.set(0, 0.48, 0.25);
      rightArm.add(staff, tines);
    }

    return { group, leftLeg, rightLeg, leftArm, rightArm };
  }

  /**
   * Realistic Articulated Medieval Soldiers & Anatomical Armored Warhorses!
   * Distinct limbs, articulated arms gripping shields/halberds/bows/lances, sculpted horses, flowing capes.
   */
  private addArticulatedUnit(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    tunicHex: string,
    cls: 'infantry' | 'cavalry' | 'archers',
    tier: 1 | 2 | 3
  ): void {
    // Use real rigged & animated CC0 KayKit Adventurer characters (.glb) for Infantry & Archers!
    if (this.assets.charactersReady && cls !== 'cavalry') {
      const charKey = cls === 'infantry' ? 'char_knight' : 'char_rogue_hooded';
      const tierBoost = tier === 3 ? 1.12 : tier === 2 ? 1.05 : 1.0;
      const spawned = this.assets.spawnAnimatedCharacter(charKey, {
        x,
        y,
        z,
        targetHeight: (cls === 'infantry' ? 1.52 : 1.46) * tierBoost,
        rotY: 0,
        animHint: 'combat',
        timeOffset: Math.abs(x * 1.3 + z * 0.9),
      });
      if (spawned) {
        this.addContactShadow(spawned.group, 0, 0, 0, 0.44, 0.44, 0.52);
        parent.add(spawned.group);
        if (spawned.mixer) this.microMixers.push(spawned.mixer);
        return;
      }
    }

    const unit = new THREE.Group();
    unit.position.set(x, y, z);
    this.addContactShadow(unit, 0, 0, 0, cls === 'cavalry' ? 0.56 : 0.36, cls === 'cavalry' ? 0.72 : 0.36, 0.52);

    const tunicMat = new THREE.MeshStandardMaterial({ color: tunicHex, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b892', roughness: 0.72 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.85 });
    const armorMat = tier === 3 ? this.mats.goldMetal : this.mats.steelMetal;

    let horseHeadGroup: THREE.Group | undefined;

    if (cls === 'cavalry') {
      // Anatomical Sculpted Warhorse (rounded muscular barrel, arched neck, mane, hooves & barding!)
      const horseMat = new THREE.MeshStandardMaterial({
        color: tier === 3 ? '#e8ecf2' : tier === 2 ? '#5c341d' : '#78482a',
        roughness: 0.7,
      });
      const maneMat = new THREE.MeshStandardMaterial({ color: '#231710', roughness: 0.9 });

      // Sculpted muscular chest, barrel & hindquarters
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), horseMat);
      chest.position.set(0, 0.56, 0.22);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.56, 10), horseMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.55, 0);
      barrel.castShadow = true;
      const rump = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), horseMat);
      rump.position.set(0, 0.55, -0.25);

      // Jointed 4 legs with upper thigh, lower cannon & dark hooves
      for (const [lx, lz] of [
        [-0.12, 0.26],
        [0.12, 0.26],
        [-0.12, -0.26],
        [0.12, -0.26],
      ]) {
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.042, 0.28, 7), horseMat);
        upper.position.set(lx, 0.38, lz);
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.24, 7), horseMat);
        lower.position.set(lx, 0.14, lz);
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.06, 7), maneMat);
        hoof.position.set(lx, 0.03, lz);
        unit.add(upper, lower, hoof);
      }

      // Arched neck + sculpted equine head + ears + mane (pivots gently!)
      horseHeadGroup = new THREE.Group();
      horseHeadGroup.position.set(0, 0.66, 0.28);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.44, 9), horseMat);
      neck.position.set(0, 0.16, 0.09);
      neck.rotation.x = 0.48;
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.09), maneMat);
      mane.position.set(0, 0.22, 0.02);
      mane.rotation.x = 0.48;
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 9, 8), horseMat);
      skull.position.set(0, 0.35, 0.22);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.088, 0.24, 8), horseMat);
      muzzle.rotation.x = Math.PI * 0.62;
      muzzle.position.set(0, 0.28, 0.34);
      for (const ex of [-0.055, 0.055]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 5), horseMat);
        ear.position.set(ex, 0.46, 0.2);
        horseHeadGroup.add(ear);
      }
      if (tier >= 2) {
        // Armored Steel/Gold Chanfron face-plate
        const chanfron = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.22), armorMat);
        chanfron.position.set(0, 0.35, 0.32);
        chanfron.rotation.x = 0.32;
        horseHeadGroup.add(chanfron);
      }
      horseHeadGroup.add(neck, mane, skull, muzzle);

      // Flowing tail + draped heraldic caparison + leather saddle
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 6), maneMat);
      tail.position.set(0, 0.42, -0.46);
      tail.rotation.x = 0.38;
      const caparison = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.34, 0.66),
        tier >= 2 ? armorMat : tunicMat
      );
      caparison.position.set(0, 0.52, 0.02);
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), leatherMat);
      saddle.position.set(0, 0.72, -0.02);

      unit.add(chest, barrel, rump, horseHeadGroup, tail, caparison, saddle);
    }

    const ry = cls === 'cavalry' ? 0.72 : 0;

    // Articulated Human Legs & Greaves (standing or astride saddle)
    if (cls !== 'cavalry') {
      for (const lx of [-0.085, 0.085]) {
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.22, 7), leatherMat);
        thigh.position.set(lx, 0.27, 0);
        const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.18, 7), armorMat);
        greave.position.set(lx, 0.1, 0);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.16), leatherMat);
        foot.position.set(lx, 0.03, 0.03);
        unit.add(thigh, greave, foot);
      }
    } else {
      for (const lx of [-0.19, 0.19]) {
        const riderLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.36, 7), armorMat);
        riderLeg.position.set(lx, ry - 0.1, 0.02);
        riderLeg.rotation.z = lx > 0 ? -0.18 : 0.18;
        unit.add(riderLeg);
      }
    }

    // Sculpted Armored Cuirass + Tabard Skirt + Flowing Cloak
    const tabard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 9), tunicMat);
    tabard.position.y = ry + 0.36;
    const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.125, 0.32, 9), armorMat);
    cuirass.position.y = ry + 0.56;
    cuirass.castShadow = true;
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.04), tunicMat);
    cloak.position.set(0, ry + 0.44, -0.15);
    cloak.rotation.x = 0.12;
    unit.add(tabard, cuirass, cloak);

    // Shoulder Pauldrons
    for (const px of [-0.18, 0.18]) {
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(tier >= 2 ? 0.088 : 0.072, 8, 7),
        cls === 'archers' ? tunicMat : armorMat
      );
      pauldron.position.set(px, ry + 0.68, 0);
      unit.add(pauldron);
    }

    // Sculpted Head + Helmet / Ranger Hood + Visor
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 9), skinMat);
    head.position.y = ry + 0.82;
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.122, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      cls === 'archers' ? tunicMat : armorMat
    );
    helm.position.y = ry + 0.84;
    unit.add(head, helm);

    if (cls !== 'archers') {
      // Dark steel visor band
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.06), leatherMat);
      visor.position.set(0, ry + 0.83, 0.1);
      unit.add(visor);
    }
    if (tier >= 3) {
      const crest = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.14, 0.2),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 })
      );
      crest.position.set(0, ry + 0.99, -0.02);
      unit.add(crest);
    }

    // Articulated Left & Right Arms Gripping Real Weapons & Shields!
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.19, ry + 0.66, 0);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.24, 7), armorMat);
    lUpper.position.set(0, -0.1, 0.05);
    lUpper.rotation.x = -0.45;
    leftArm.add(lUpper);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.19, ry + 0.66, 0);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.24, 7), armorMat);
    rUpper.position.set(0, -0.1, 0.08);
    rUpper.rotation.x = -0.65;
    rightArm.add(rUpper);

    if (cls === 'infantry') {
      // Curved Heraldic Heater Shield with Gold Boss strapped to Left Arm
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.3), tunicMat);
      shield.position.set(-0.06, -0.18, 0.16);
      shield.rotation.y = 0.42;
      const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.05), this.mats.goldMetal);
      shieldRim.position.set(-0.06, -0.18, 0.16);
      shieldRim.rotation.y = 0.42;
      leftArm.add(shield, shieldRim);

      // Steel Halberd (Pole + Curved Axe Head + Spear Tip) gripped in Right Hand!
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.38, 6), this.mats.darkOak);
      shaft.position.set(0.02, 0.1, 0.18);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.26, 4), armorMat);
      tip.position.set(0.02, 0.88, 0.18);
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.18), armorMat);
      axeBlade.position.set(0.02, 0.65, 0.28);
      rightArm.add(shaft, tip, axeBlade);
    } else if (cls === 'cavalry') {
      // Knight Kite Shield on Left Arm + Couched Jousting Lance with Pennant in Right Hand
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.26), armorMat);
      shield.position.set(-0.05, -0.16, 0.15);
      leftArm.add(shield);

      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.036, 1.75, 7), armorMat);
      lance.position.set(0.04, 0.08, 0.62);
      lance.rotation.x = Math.PI * 0.38;
      const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.14), tunicMat);
      pennant.position.set(0.06, 0.38, 1.05);
      pennant.rotation.y = Math.PI / 2;
      rightArm.add(lance, pennant);
    } else {
      // Left Arm Extended Holding Curved Recurve Bow + Back Quiver with Feathered Arrows!
      leftArm.rotation.x = -1.05;
      const bow = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.024, 6, 14, Math.PI),
        this.mats.darkOak
      );
      bow.position.set(0.08, -0.22, 0.08);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.y = Math.PI / 2;
      const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.48, 5), this.mats.woodTimber);
      arrow.position.set(0.08, -0.34, 0.12);
      leftArm.add(bow, arrow);

      const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.32, 7), leatherMat);
      quiver.position.set(-0.06, ry + 0.54, -0.17);
      quiver.rotation.z = 0.32;
      unit.add(quiver);
    }

    unit.add(leftArm, rightArm);
    parent.add(unit);
    this.animatedUnits.push({
      group: unit,
      baseY: y,
      phase: x * 1.3 + z * 0.9,
      rightArm,
      horseHead: horseHeadGroup,
    });
  }

  /**
   * Royal Wheat Farms (Spacious Fenced Golden Terraces + Tudor Farmhouse + Spinning Windmill + Chimney Smoke!)
   */
  private buildMicroFarm(parent: THREE.Group, farm: BuildingState, x: number, z: number): void {
    const lv = farm.level;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    if (this.assets.ready) {
      const add = (key: AssetKey, opts: Parameters<KayKitAssetLibrary['spawnStatic']>[1]) => {
        const m = this.assets.spawnStatic(key, opts);
        if (m) g.add(m);
      };
      for (const [bx, bz, rot] of [
        [-1.8, 0.7, 0],
        [1.8, 0.7, Math.PI / 3],
        [-1.8, 3.2, -Math.PI / 6],
        [1.8, 3.2, Math.PI / 2],
      ]) {
        add('grain', { x: bx, z: bz, targetWidth: 3.4, rotY: rot });
      }
      add('home_A_blue', { x: -1.5, z: -2.5, targetWidth: 3.8, rotY: 0.2 });
      add('windmill_blue', { x: 2.3, z: -2.2, targetHeight: 4.8 + lv * 0.45, rotY: -0.35 });
      add('wheelbarrow', { x: 0.2, z: -1.2, targetWidth: 1.25, rotY: 0.8 });
      add('fence_wood', { x: -1.8, z: 4.6, targetWidth: 3.3 });
      add('fence_wood', { x: 1.8, z: 4.6, targetWidth: 3.3 });
      if (farm.upgradingUntil) {
        add('scaffolding', { x: -3.2, z: -2.2, targetHeight: 2.8 });
      }
      this.addChimneySmoke(parent, new THREE.Vector3(x - 1.9, 3.3, z - 2.6));

      parent.add(g);
      this.registerBuildingHitBox(g, farm, 0, 2.2, 0.5, 7.6, 4.8, 8.2, new THREE.Vector3(x, 3.9, z));
      return;
    }

    // Wide fenced wheat plots
    let hitTarget!: THREE.Mesh;
    for (const [bx, bz] of [
      [-1.7, 0.4],
      [1.7, 0.4],
      [-1.7, 3.0],
      [1.7, 3.0],
    ]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.2, 2.2), this.mats.wheatField);
      bed.position.set(bx, 0.1, bz);
      bed.receiveShadow = true;
      g.add(bed);
      hitTarget = bed;
    }
    this.addWoodenFence(g, -3.5, 4.4, 3.5, 4.4);
    this.addWoodenFence(g, -3.5, -1.0, -3.5, 4.4);

    // Tudor Gabled Farmhouse with Stone Chimney & Smoke
    this.addContactShadow(g, -1.2, 0, -2.6, 2.2, 1.6, 0.5);
    const barn = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.55, 2.0), this.mats.tudorWall);
    barn.position.set(-1.2, 0.78, -2.6);
    barn.castShadow = true;
    g.add(barn);
    const gRoof = new THREE.Group();
    gRoof.position.set(-1.2, 0, -2.6);
    this.addGabledRoof(gRoof, 2.8, 1.2, 2.0, this.mats.roofTerracotta, 1.55);
    g.add(gRoof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.8, 0.42), this.mats.stoneWall);
    chimney.position.set(-2.1, 1.4, -3.1);
    g.add(chimney);
    this.addChimneySmoke(parent, new THREE.Vector3(x - 2.1, 3.1, z - 3.1));

    // Spinning Wooden Windmill (Lv 2+)
    if (lv >= 2) {
      const mill = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.85, 2.8, 8),
        this.mats.paleLimestone
      );
      mill.position.set(2.2, 1.4, -2.4);
      mill.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.78, 8), this.mats.roofTerracotta);
      cap.position.set(2.2, 3.18, -2.4);
      g.add(mill, cap);

      const blades = new THREE.Group();
      blades.position.set(2.2, 2.35, -1.72);
      const sailMat = new THREE.MeshStandardMaterial({ color: '#f7f1e3', roughness: 0.75 });
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 0.05), sailMat);
        arm.position.set(Math.sin((i * Math.PI) / 2) * 0.72, Math.cos((i * Math.PI) / 2) * 0.72, 0);
        arm.rotation.z = -(i * Math.PI) / 2;
        blades.add(arm);
      }
      g.add(blades);
      this.windmillBlades.push(blades);
    }

    parent.add(g);
    this.registerBuildingHit(hitTarget, farm, new THREE.Vector3(x, 3.2, z));
  }

  /**
   * NEW BUILDING #12: Apple Orchard & Livestock Pasture (Fresh Food Gathering Estate!)
   */
  private buildMicroOrchard(parent: THREE.Group, orchard: BuildingState, x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // 5 lush Apple Trees loaded with red apples!
    const appleSpots: [number, number][] = [
      [-2.8, -1.6],
      [-0.6, -2.4],
      [2.2, -2.0],
      [-2.6, 1.6],
      [2.5, 1.2],
    ];
    for (const [ax, az] of appleSpots) {
      this.addOrganicTree(g, ax, az, 1.15, true);
    }

    // Fenced Livestock Paddock + Stylized Grazing White Sheep!
    this.addWoodenFence(g, -3.4, 3.6, 3.4, 3.6);
    this.addWoodenFence(g, 3.4, -3.0, 3.4, 3.6);
    const woolMat = new THREE.MeshStandardMaterial({ color: '#f5f2eb', roughness: 0.92 });
    const darkFaceMat = new THREE.MeshStandardMaterial({ color: '#3b332d', roughness: 0.85 });
    for (const [sx, sz, rot] of [
      [-0.8, 1.8, 0.4],
      [0.6, 2.4, -0.8],
      [1.2, 1.1, 2.1],
      [-1.4, 2.7, 1.2],
    ]) {
      const sheep = new THREE.Group();
      sheep.position.set(sx, 0, sz);
      sheep.rotation.y = rot;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 7), woolMat);
      body.scale.set(1.25, 0.9, 0.9);
      body.position.y = 0.34;
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.2), darkFaceMat);
      head.position.set(0.32, 0.38, 0);
      sheep.add(body, head);
      g.add(sheep);
    }

    // Timber Livestock Barn & Cider Press (KayKit Home B Lodge when loaded!)
    if (this.assets.ready) {
      const lodge = this.assets.spawnStatic('home_B_blue', {
        x: 0.2,
        z: -0.4,
        targetWidth: 3.8 + orchard.level * 0.2,
        rotY: -0.25,
      });
      const cr = this.assets.spawnStatic('crate_open', {
        x: -1.5,
        z: 0.65,
        targetWidth: 1.15,
        rotY: 0.4,
      });
      const brl = this.assets.spawnStatic('barrel', { x: 1.8, z: 0.45, targetWidth: 0.8 });
      for (const p of [lodge, cr, brl]) if (p) g.add(p);

      parent.add(g);
      this.registerBuildingHitBox(g, orchard, 0, 2.0, 0.2, 7.2, 4.2, 7.2, new THREE.Vector3(x, 3.6, z));
      return;
    }

    // Timber Livestock Barn & Cider Press
    const barn = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 1.8), this.mats.woodTimber);
    barn.position.set(0.2, 0.7, -0.4);
    barn.castShadow = true;
    g.add(barn);
    const gr = new THREE.Group();
    gr.position.set(0.2, 0, -0.4);
    this.addGabledRoof(gr, 2.4, 1.1, 1.8, this.mats.roofTerracotta, 1.4, this.mats.woodTimber);
    g.add(gr);

    parent.add(g);
    this.registerBuildingHit(barn, orchard, new THREE.Vector3(x, 3.1, z));
  }

  /**
   * Logging Camp & Waterwheel Sawmill (Wood Gathering Estate!)
   */
  private buildMicroLoggingMill(parent: THREE.Group, mill: BuildingState, x: number, z: number): void {
    const lv = mill.level;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 3.6, 2.8, 0.5);

    if (this.assets.ready) {
      const add = (key: AssetKey, opts: Parameters<KayKitAssetLibrary['spawnStatic']>[1]) => {
        const m = this.assets.spawnStatic(key, opts);
        if (m) g.add(m);
      };
      add('watermill_blue', { x: -0.8, z: 0.4, targetWidth: 4.5 + lv * 0.22, rotY: Math.PI * 0.1 });
      add('lumbermill_blue', { x: 2.3, z: -0.8, targetWidth: 4.2, rotY: -0.45 });
      add('resource_lumber', { x: -2.9, z: -1.1, targetWidth: 1.9, rotY: 0.35 });
      add('resource_lumber', { x: -2.2, z: 1.6, targetWidth: 1.6, rotY: -0.2 });
      add('trees_B_large', { x: 2.8, z: -2.6, targetHeight: 3.4, rotY: 0.5 });
      if (mill.upgradingUntil) {
        add('scaffolding', { x: 0.8, z: 1.8, targetHeight: 2.8 });
      }
      parent.add(g);
      this.registerBuildingHitBox(g, mill, 0, 2.2, 0, 7.4, 4.4, 5.8, new THREE.Vector3(x, 3.8, z));
      return;
    }

    const house = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.95, 2.5), this.mats.tudorWall);
    house.position.y = 0.98;
    house.castShadow = true;
    g.add(house);
    this.addGabledRoof(g, 3.2, 1.4, 2.5, this.mats.roofRoyalBlue, 1.95);

    // Detailed Spoked Wooden Waterwheel turning over the canal edge
    const wheelG = new THREE.Group();
    wheelG.position.set(0, 1.0, 1.48);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.14, 6, 16), this.mats.darkOak);
    wheelG.add(rim);
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 0.12), this.mats.woodTimber);
      spoke.rotation.z = (s * Math.PI) / 4;
      wheelG.add(spoke);
    }
    g.add(wheelG);
    this.waterwheelGroup = wheelG;

    // Timber logging yard: stacked felled logs & surrounding oaks
    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.75, 7), this.mats.woodTimber);
      log.rotation.z = Math.PI / 2;
      log.position.set(-2.7, 0.16 + Math.floor(i / 2) * 0.26, -0.8 + (i % 2) * 0.42);
      log.castShadow = true;
      g.add(log);
    }
    this.addOrganicTree(g, 2.9, -1.6, 1.15);
    this.addOrganicTree(g, -2.8, -2.2, 1.05);

    if (lv >= 2) {
      const crane = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 6), this.mats.darkOak);
      crane.position.set(2.3, 1.3, 0.4);
      g.add(crane);
    }

    parent.add(g);
    this.registerBuildingHit(house, mill, new THREE.Vector3(x, 3.4, z));
  }

  /**
   * Deep Iron Mine & Smelter (Rocky Cliff Face + Steel Minecart Rails + Smoking Twin Furnaces!)
   */
  private buildMicroIronMine(parent: THREE.Group, mine: BuildingState, x: number, z: number): void {
    const lv = mine.level;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    if (this.assets.ready) {
      const add = (key: AssetKey, opts: Parameters<KayKitAssetLibrary['spawnStatic']>[1]) => {
        const m = this.assets.spawnStatic(key, opts);
        if (m) g.add(m);
      };
      add('mountain_A', { x: 0.9, z: -1.4, targetHeight: 5.4 + lv * 0.35, rotY: -0.3 });
      add('mine_blue', { x: -0.4, z: 0.65, targetWidth: 5.6 + lv * 0.25, rotY: 0.25 });
      add('resource_stone', { x: -2.8, z: 1.8, targetWidth: 1.75, rotY: 0.4 });
      add('wheelbarrow', { x: 1.9, z: 2.1, targetWidth: 1.35, rotY: -0.5 });
      add('rock_B', { x: -2.4, z: -1.2, targetWidth: 2.2 });
      this.addChimneySmoke(parent, new THREE.Vector3(x + 1.2, 3.6, z + 0.4));

      const glow = new THREE.PointLight('#fb923c', 2.4, 9);
      glow.position.set(0.2, 1.1, 2.2);
      g.add(glow);
      this.forgeGlowLight = glow;

      parent.add(g);
      this.registerBuildingHitBox(g, mine, 0, 2.5, 0, 7.6, 5.2, 6.4, new THREE.Vector3(x, 4.4, z));
      return;
    }

    // Craggy Pale-Gray Mountain Rock Outcrop with Glowing Fiery Mine Adit (Image 2!)
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#8e9296',
      roughness: 0.9,
      flatShading: true,
    });
    const rockMound = new THREE.Mesh(new THREE.DodecahedronGeometry(2.75, 1), rockMat);
    rockMound.scale.set(1.32, 1.04, 1.05);
    rockMound.position.set(0.35, 1.45, -0.75);
    rockMound.castShadow = true;
    const sideCrag = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), rockMat);
    sideCrag.position.set(-1.95, 0.85, -0.4);
    sideCrag.castShadow = true;
    g.add(rockMound, sideCrag);

    const tunnel = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 1.55, 0.65),
      new THREE.MeshStandardMaterial({
        color: '#2b1306',
        emissive: '#ea580c',
        emissiveIntensity: 0.95,
        roughness: 0.8,
      })
    );
    tunnel.position.set(-0.2, 0.75, 1.0);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.24, 0.78), this.mats.darkOak);
    frameTop.position.set(-0.2, 1.58, 1.0);
    g.add(tunnel, frameTop);

    // Steel mine rails + loaded ore cart
    for (const rx of [-0.48, 0.08]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 2.5), this.mats.steelMetal);
      rail.position.set(rx, 0.05, 2.2);
      g.add(rail);
    }
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.48, 1.02), this.mats.steelMetal);
    cart.position.set(-0.2, 0.36, 2.5);
    cart.castShadow = true;
    const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), this.mats.goldMetal);
    ore.position.set(-0.2, 0.62, 2.5);
    g.add(cart, ore);

    const chimneys = lv >= 2 ? 2 : 1;
    for (let c = 0; c < chimneys; c++) {
      const cx = 2.0 + c * 1.25;
      const ch = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.7 + c * 0.4, 1.15), this.mats.stoneWall);
      ch.position.set(cx, (2.7 + c * 0.4) / 2, 0.65);
      ch.castShadow = true;
      const fire = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.58, 0.2), this.mats.torchEmissive);
      fire.position.set(cx, 0.48, 1.25);
      g.add(ch, fire);
      this.addChimneySmoke(parent, new THREE.Vector3(x + cx, 3.0 + c * 0.4, z + 0.65));
    }

    const glow = new THREE.PointLight('#fb923c', 2.4, 9);
    glow.position.set(2.0, 0.9, 2.0);
    g.add(glow);
    this.forgeGlowLight = glow;

    parent.add(g);
    this.registerBuildingHit(rockMound, mine, new THREE.Vector3(x, 3.4, z));
  }

  /**
   * NEW BUILDING #13: Harbor Fishery & Smokehouse (Waterfront Pier + Fishing Boats + Smokehouse!)
   */
  private buildMicroFishery(parent: THREE.Group, fishery: BuildingState, x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Timber pier pilings plunging straight into the sunken harbor riverbed (waterline at y = -0.32!)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 6.4), this.mats.woodTimber);
    pier.position.set(0, 0.26, -1.4);
    pier.castShadow = true;
    for (const [px, pz] of [
      [-1.1, -4.1],
      [1.1, -4.1],
      [-1.1, -1.4],
      [1.1, -1.4],
      [-1.1, 1.4],
      [1.1, 1.4],
    ]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.9, 7), this.mats.darkOak);
      piling.position.set(px, -0.55, pz);
      g.add(piling);
    }
    g.add(pier);

    // Waterfront Smokehouse Hut resting cleanly on the North Stone Quay!
    if (this.assets.ready) {
      const hutModel = this.assets.spawnStatic('home_A_blue', {
        x: -1.6,
        z: -6.2,
        targetWidth: 3.6,
        rotY: 0.15,
      });
      const brl = this.assets.spawnStatic('barrel', { x: 0.55, y: 0.36, z: -3.2, targetWidth: 0.78 });
      const cr = this.assets.spawnStatic('crate_big', { x: -0.55, y: 0.36, z: -1.8, targetWidth: 0.92 });
      for (const p of [hutModel, brl, cr]) if (p) g.add(p);
      this.addChimneySmoke(parent, new THREE.Vector3(x - 1.6, 3.0, z - 6.2));
    } else {
      const hut = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.45, 2.2), this.mats.tudorWall);
      hut.position.set(-1.6, 0.72, -6.2);
      hut.castShadow = true;
      g.add(hut);
      const gh = new THREE.Group();
      gh.position.set(-1.6, 0, -6.2);
      this.addGabledRoof(gh, 2.5, 1.1, 2.2, this.mats.roofTerracotta, 1.45);
      g.add(gh);
      this.addChimneySmoke(parent, new THREE.Vector3(x - 1.6, 2.8, z - 6.2));
    }

    // Two sculpted stylized medieval harbor boats floating naturally on the recessed harbor water (y = -0.22)
    const sloop = this.createStylizedBoat(1.15, true);
    sloop.position.set(2.9, -0.22, 1.3);
    sloop.rotation.y = -0.45;
    g.add(sloop);
    this.bobbingBoats.push({ group: sloop, baseY: -0.22, phase: 1.1 });

    const skiff = this.createStylizedBoat(0.88, false);
    skiff.position.set(-2.5, -0.22, 1.8);
    skiff.rotation.y = 0.55;
    g.add(skiff);
    this.bobbingBoats.push({ group: skiff, baseY: -0.22, phase: 2.9 });

    parent.add(g);
    this.registerBuildingHit(pier, fishery, new THREE.Vector3(x - 1.5, 2.6, z - 2.8));
  }

  private buildMicroFoundry(parent: THREE.Group, foundry: BuildingState, x: number, z: number): void {
    const lv = foundry.level;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 3.2, 2.6, 0.5);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 4.4), this.mats.cobblestone);
    floor.position.y = 0.11;
    floor.receiveShadow = true;
    g.add(floor);

    if (this.assets.ready) {
      const add = (key: AssetKey, opts: Parameters<KayKitAssetLibrary['spawnStatic']>[1]) => {
        const m = this.assets.spawnStatic(key, opts);
        if (m) g.add(m);
      };
      add('blacksmith_blue', {
        x: -0.7,
        y: 0.22,
        z: -0.45,
        targetWidth: 4.8 + lv * 0.22,
        rotY: 0.2,
      });
      add('weaponrack', { x: 1.5, y: 0.22, z: 1.15, targetWidth: 1.3, rotY: -0.4 });
      add('barrel', { x: -2.0, y: 0.22, z: 1.35, targetWidth: 0.8 });
      if (lv >= 2) {
        add('tower_catapult_blue', { x: 2.1, y: 0.22, z: -1.1, targetHeight: 3.6, rotY: -0.3 });
      }
      this.addChimneySmoke(parent, new THREE.Vector3(x - 1.3, 3.4, z - 0.9));

      parent.add(g);
      this.registerBuildingHitBox(g, foundry, 0, 2.0, 0, 5.6, 4.2, 4.8, new THREE.Vector3(x, 3.5, z));
      return;
    }

    const smithy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.65, 2.2), this.mats.stoneWall);
    smithy.position.set(-0.85, 0.82, -0.6);
    smithy.castShadow = true;
    g.add(smithy);
    const gr = new THREE.Group();
    gr.position.set(-0.85, 0, -0.6);
    this.addGabledRoof(gr, 2.6, 1.15, 2.2, this.mats.roofSlate, 1.65, this.mats.stoneWall);
    g.add(gr);
    this.addChimneySmoke(parent, new THREE.Vector3(x - 1.6, 3.0, z - 1.1));

    const coals = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.65), this.mats.torchEmissive);
    coals.position.set(-0.85, 0.55, 0.75);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.28), this.mats.steelMetal);
    anvil.position.set(0.1, 0.42, 0.75);
    g.add(coals, anvil);

    // Wooden Siege Catapult
    const catBase = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 0.88), this.mats.woodTimber);
    catBase.position.set(1.25, 0.4, 0.65);
    catBase.castShadow = true;
    const catArm = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.11, 0.13), this.mats.darkOak);
    catArm.position.set(1.25, 0.86, 0.65);
    catArm.rotation.z = 0.48;
    const cup = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 8),
      lv >= 2 ? this.mats.goldMetal : this.mats.steelMetal
    );
    cup.position.set(0.72, 1.15, 0.65);
    g.add(catBase, catArm, cup);

    parent.add(g);
    this.registerBuildingHit(floor, foundry, new THREE.Vector3(x, 2.8, z));
  }

  private buildMicroWatchtower(parent: THREE.Group, tower: BuildingState, x: number, z: number): void {
    const lv = tower.level;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.addContactShadow(g, 0, 0, 0, 2.2, 2.2, 0.55);

    const h = 3.8 + lv * 0.55;
    if (this.assets.ready) {
      const towerH = 6.2 + lv * 0.55;
      const tModel = this.assets.spawnStatic('tower_B_blue', {
        x: 0,
        y: 0,
        z: 0,
        targetHeight: towerH,
        rotY: -0.4,
      });
      const fl = this.assets.spawnStatic('flag_blue', {
        x: 1.4,
        y: 0,
        z: 1.1,
        targetHeight: 2.3,
      });
      if (tModel) g.add(tModel);
      if (fl) g.add(fl);

      const crystalY = towerH + 0.95;
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#0ea5e9', emissiveIntensity: 2.1 })
      );
      core.position.y = crystalY;
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 8, 28), this.mats.goldMetal);
      ring1.position.y = crystalY;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 24), this.mats.goldMetal);
      ring2.position.y = crystalY;
      ring2.rotation.x = Math.PI / 2;
      g.add(core, ring1, ring2);
      this.armillaryRings.push(ring1, ring2);

      parent.add(g);
      this.registerBuildingHitBox(
        g,
        tower,
        0,
        towerH / 2,
        0,
        3.8,
        towerH + 1.8,
        3.8,
        new THREE.Vector3(x + 1.0, crystalY + 1.35, z + 0.9)
      );
      return;
    }

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.55, 0.7, 8), this.mats.stoneWall);
    base.position.y = 0.35;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.18, h, 8), this.mats.paleLimestone);
    shaft.position.y = 0.7 + h / 2;
    shaft.castShadow = true;
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.04, 0.32, 8), this.mats.darkOak);
    balcony.position.y = 0.7 + h;

    const crystalY = 0.7 + h + 1.18;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#0ea5e9', emissiveIntensity: 2.0 })
    );
    core.position.y = crystalY;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 8, 28), this.mats.goldMetal);
    ring1.position.y = crystalY;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 24), this.mats.goldMetal);
    ring2.position.y = crystalY;
    ring2.rotation.x = Math.PI / 2;

    g.add(base, shaft, balcony, core, ring1, ring2);
    this.armillaryRings.push(ring1, ring2);

    parent.add(g);
    this.registerBuildingHit(shaft, tower, new THREE.Vector3(x, crystalY + 1.1, z));
  }

  /* ============================================================================
   * CAMERA TRANSITIONS, INTERACTION & ANIMATION LOOP
   * ========================================================================== */

  private getDefaultCameraVectors(
    mode: ViewMode,
    width = this.container.clientWidth
  ): { pos: THREE.Vector3; target: THREE.Vector3; maxDist: number } {
    const isNarrow = width > 0 && width < 640;
    if (mode === 'macro') {
      return isNarrow
        ? {
            pos: new THREE.Vector3(0, 52.0, 58.0),
            target: new THREE.Vector3(0, 0.25, 1.2),
            maxDist: 120,
          }
        : {
            pos: new THREE.Vector3(0, 38.5, 44.0),
            target: new THREE.Vector3(0, 0.25, 0.8),
            maxDist: 95,
          };
    }
    return isNarrow
      ? {
          pos: new THREE.Vector3(52.0, 48.0, 53.0),
          target: new THREE.Vector3(0, 0.2, -0.2),
          maxDist: 105,
        }
      : {
          pos: new THREE.Vector3(42.5, 39.5, 43.5),
          target: new THREE.Vector3(0, 0.2, -0.4),
          maxDist: 76,
        };
  }

  public setViewMode(mode: ViewMode): void {
    const changed = this.viewMode !== mode;
    this.viewMode = mode;

    this.macroGroup.visible = mode === 'macro';
    this.microGroup.visible = mode === 'micro';
    this.oceanMesh.visible = mode === 'macro';
    for (const c of this.clouds) c.visible = mode === 'macro';
    for (const b of this.birds) b.group.visible = mode === 'macro';
    this.hexSelectionRing.visible = mode === 'macro' && this.selectedHexId !== null;
    this.hoverHighlightRing.visible = false;

    // On mobile GPUs, unload the hidden scene so VRAM never holds BOTH 100-tile Macro & 45x45 Stronghold simultaneously
    if (this.isMobileGpu && changed) {
      if (mode === 'micro') {
        this.clearGroup(this.macroGroup);
        this.macroHitMeshes = [];
        this.macroMixers = [];
        this.lastMacroSig = '';
      } else {
        this.clearGroup(this.microGroup);
        this.microHitMeshes = [];
        this.microMixers = [];
        this.kaykitWalkers = [];
        this.lastMicroSig = '';
      }
    }

    // Lazily build whichever scene just became active
    if (mode === 'macro' && this.latestMacroArgs) {
      this.syncMacroMap(this.latestMacroArgs.tiles, this.latestMacroArgs.selectedId);
    } else if (mode === 'micro' && this.latestMicroArgs) {
      this.syncMicroStronghold(
        this.latestMicroArgs.buildings,
        this.latestMicroArgs.troops,
        this.latestMicroArgs.tiers,
        this.latestMicroArgs.selectedBuildingId
      );
    }

    const cam = this.getDefaultCameraVectors(mode);
    this.cameraPosGoal.copy(cam.pos);
    this.cameraTargetGoal.copy(cam.target);
    this.controls.minDistance = mode === 'macro' ? 11 : 10;
    this.controls.maxDistance = cam.maxDist;
    this.transitioningCamera = changed;
    this.lastAnchorSig = '';
    this.projectAnchors();
  }

  public resetCamera(): void {
    const cam = this.getDefaultCameraVectors(this.viewMode);
    this.cameraPosGoal.copy(cam.pos);
    this.cameraTargetGoal.copy(cam.target);
    this.controls.maxDistance = cam.maxDist;
    this.transitioningCamera = true;
  }

  public triggerFX(fx: GameFX): void {
    let origin: THREE.Vector3 | undefined;
    if (fx.view === 'macro' && typeof fx.targetId === 'number') {
      origin = this.macroTileAnchors.get(fx.targetId);
    } else if (fx.view === 'micro' && typeof fx.targetId === 'string') {
      origin = this.microBuildingAnchors.get(fx.targetId);
    }
    if (!origin) return;

    const group = new THREE.Group();
    group.position.set(origin.x, Math.max(0.4, origin.y - 1.2), origin.z);
    const col = new THREE.Color(fx.color);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.65, 28),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const count = 36;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.4;
      pos[i * 3 + 1] = 0.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      const a = Math.random() * Math.PI * 2;
      const s = 1.8 + Math.random() * 3.5;
      vel[i * 3] = Math.cos(a) * s;
      vel[i * 3 + 1] = 2.4 + Math.random() * 4.2;
      vel[i * 3 + 2] = Math.sin(a) * s;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const particles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: col,
        size: 0.42,
        map: this.mats.glowSpriteMap,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      })
    );
    group.add(particles);
    this.scene.add(group);

    this.activeBursts.push({ group, age: 0, duration: 1.15, ring, particles, velocities: vel });
    if (fx.kind === 'attack-win' || fx.kind === 'attack-lose') this.trauma = 0.65;
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerCancel);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('webglcontextlost', this.onContextLost, false);
    el.addEventListener('webglcontextrestored', this.onContextRestored, false);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.animId);
    this.animId = 0;
  };

  private onContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    try {
      if (!this.isMobileGpu) {
        this.scene.environment = createSunlitIBL(this.renderer);
      }
      this.lastMacroSig = '';
      this.lastMicroSig = '';
      if (this.viewMode === 'macro' && this.latestMacroArgs) {
        this.syncMacroMap(this.latestMacroArgs.tiles, this.latestMacroArgs.selectedId);
      } else if (this.viewMode === 'micro' && this.latestMicroArgs) {
        this.syncMicroStronghold(
          this.latestMicroArgs.buildings,
          this.latestMicroArgs.troops,
          this.latestMicroArgs.tiers,
          this.latestMicroArgs.selectedBuildingId
        );
      }
      this.clock.getDelta();
      if (!this.pageHidden && this.animId === 0) {
        this.animate();
      }
    } catch {
      // Recover on next render tick
    }
  };

  private onVisibilityChange = (): void => {
    if (this.disposed) return;
    this.pageHidden = document.hidden;
    if (this.pageHidden) {
      cancelAnimationFrame(this.animId);
      this.animId = 0;
    } else if (!this.contextLost && this.animId === 0) {
      this.clock.getDelta();
      this.animate();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = this.viewMode === 'macro' ? this.macroHitMeshes : this.microHitMeshes;
    const hits = this.raycaster.intersectObjects(targets, false);

    if (hits.length > 0) {
      const data = hits[0].object.userData;
      this.renderer.domElement.style.cursor = 'pointer';
      if (this.viewMode === 'macro' && typeof data.tileId === 'number') {
        const a = this.macroTileAnchors.get(data.tileId);
        if (a) {
          this.hoverHighlightRing.visible = true;
          this.hoverHighlightRing.position.set(a.x, 0.56, a.z);
        }
      } else if (this.viewMode === 'micro' && data.buildingId) {
        const a = this.microBuildingAnchors.get(data.buildingId as BuildingId);
        if (a) {
          this.hoverHighlightRing.visible = true;
          this.hoverHighlightRing.position.set(a.x, 0.16, a.z);
        }
      }
      this.callbacks.onHoverLabel({
        label: String(data.label || ''),
        sub: String(data.sub || ''),
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    } else {
      this.hoverHighlightRing.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverLabel(null);
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      this.wasMultiTouch = true;
    } else {
      this.wasMultiTouch = false;
      this.pointerDownPos.set(e.clientX, e.clientY);
    }
    this.transitioningCamera = false;
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) this.wasMultiTouch = false;
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.wasMultiTouch) {
      if (this.activePointers.size === 0) this.wasMultiTouch = false;
      return;
    }
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist >= 8) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = this.viewMode === 'macro' ? this.macroHitMeshes : this.microHitMeshes;
    const hits = this.raycaster.intersectObjects(targets, false);

    if (hits.length > 0) {
      const data = hits[0].object.userData;
      if (this.viewMode === 'macro' && typeof data.tileId === 'number') {
        this.callbacks.onSelectHex(data.tileId);
      } else if (this.viewMode === 'micro' && data.buildingId) {
        this.callbacks.onSelectBuilding(data.buildingId as BuildingId);
      }
    } else if (this.viewMode === 'macro') {
      this.callbacks.onSelectHex(null);
    }
  };

  private onPointerLeave = (): void => {
    this.hoverHighlightRing.visible = false;
    this.callbacks.onHoverLabel(null);
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (w === this.lastViewportW && h === this.lastViewportH) return;
    this.lastViewportW = w;
    this.lastViewportH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, this.isIOS ? 1 : this.isMobileGpu ? 1.25 : 1.5)
    );
    this.renderer.setSize(w, h);
    const cam = this.getDefaultCameraVectors(this.viewMode, w);
    this.controls.maxDistance = cam.maxDist;
    this.lastAnchorSig = '';
    this.projectAnchors();
  };

  private projectAnchors(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    // Skip redundant React re-renders when camera & viewport haven't moved
    const camSig = `${this.viewMode}|${w}x${h}|${this.camera.position.x.toFixed(2)},${this.camera.position.y.toFixed(2)},${this.camera.position.z.toFixed(2)}|${this.controls.target.x.toFixed(2)},${this.controls.target.z.toFixed(2)}`;
    if (camSig === this.lastAnchorSig) return;
    this.lastAnchorSig = camSig;

    const out: Record<string, ScreenAnchor> = {};
    const v = this.anchorProjVec;

    if (this.viewMode === 'macro') {
      for (const [tileId, pos] of this.macroTileAnchors.entries()) {
        v.copy(pos).project(this.camera);
        out[`hex_${tileId}`] = {
          id: `hex_${tileId}`,
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          visible: v.z < 1,
        };
      }
    } else {
      for (const [bId, pos] of this.microBuildingAnchors.entries()) {
        v.copy(pos).project(this.camera);
        out[`bld_${bId}`] = {
          id: `bld_${bId}`,
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          visible: v.z < 1,
        };
      }
    }
    this.callbacks.onAnchorsUpdate(out);
  }

  private animate = (): void => {
    if (this.disposed || this.contextLost || this.pageHidden) {
      this.animId = 0;
      return;
    }
    this.animId = requestAnimationFrame(this.animate);
    if (this.renderer.getContext().isContextLost()) return;

    // Cap mobile WebGL to smooth 30 FPS to prevent iOS Safari thermal throttling & JetSam kills
    if (this.isMobileGpu) {
      const nowPerf = performance.now();
      if (nowPerf - this.lastMobileFrameTime < 32) return;
      this.lastMobileFrameTime = nowPerf;
    }

    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;

    // Drive Realistic GLSL Water ripples & GPU Vertex Wind-Sway Foliage!
    this.mats.waterUniforms.uTime.value = t;
    this.mats.windUniform.value = t;

    // Step skeletal AnimationMixers for rigged KayKit .glb characters
    const activeMixers = this.viewMode === 'macro' ? this.macroMixers : this.microMixers;
    for (let i = 0; i < activeMixers.length; i++) {
      activeMixers[i].update(dt);
    }

    // Advance rigged KayKit strolling citizens smoothly along their avenues
    for (const w of this.kaykitWalkers) {
      const cycle = 0.5 + 0.5 * Math.sin(t * w.speed + w.phase);
      const prevX = w.group.position.x;
      const prevZ = w.group.position.z;
      w.group.position.lerpVectors(w.pA, w.pB, cycle);
      const dx = w.group.position.x - prevX;
      const dz = w.group.position.z - prevZ;
      if (Math.hypot(dx, dz) > 0.0004) {
        w.group.rotation.y = Math.atan2(dx, dz);
      }
    }

    if (this.transitioningCamera) {
      this.camera.position.lerp(this.cameraPosGoal, Math.min(1, dt * 4.5));
      this.controls.target.lerp(this.cameraTargetGoal, Math.min(1, dt * 4.5));
      if (this.camera.position.distanceTo(this.cameraPosGoal) < 0.08) {
        this.transitioningCamera = false;
      }
    }
    this.controls.update();

    let sx = 0;
    let sy = 0;
    if (this.trauma > 0.01) {
      const m = this.trauma * this.trauma * 0.4;
      sx = (Math.random() - 0.5) * m;
      sy = (Math.random() - 0.5) * m;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this.trauma = Math.max(0, this.trauma - dt * 1.5);
    }

    // Gently bob perimeter clouds in place so they frame the floating island without ever drifting across castles
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.y += Math.sin(t * 0.55 + i * 1.4) * dt * 0.08;
    }

    for (const b of this.birds) {
      const a = b.angle + t * b.speed;
      b.group.position.set(
        Math.cos(a) * b.radius,
        b.height + Math.sin(t * 2.2 + b.angle) * 0.35,
        Math.sin(a) * b.radius
      );
      b.group.rotation.y = -a;
      const flap = Math.sin(t * 7.5 + b.angle * 3) * 0.42;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    for (let i = 0; i < this.flags.length; i++) {
      this.flags[i].rotation.y = Math.sin(t * 4.2 + i) * 0.24;
    }

    for (const blades of this.windmillBlades) {
      blades.rotation.z = -t * 1.1;
    }

    for (let i = 0; i < this.armillaryRings.length; i++) {
      this.armillaryRings[i].rotation.y = t * (0.85 + i * 0.3);
      this.armillaryRings[i].rotation.z = t * (0.55 - i * 0.2);
    }

    if (this.waterwheelGroup) this.waterwheelGroup.rotation.z = -t * 1.3;

    for (const boat of this.bobbingBoats) {
      boat.group.position.y = boat.baseY + Math.sin(t * 2.0 + boat.phase) * 0.05;
      boat.group.rotation.z = Math.sin(t * 1.5 + boat.phase) * 0.04;
    }

    if (this.forgeGlowLight) this.forgeGlowLight.intensity = 2.1 + Math.sin(t * 9.0) * 0.45;
    if (this.fountainDrops) this.fountainDrops.rotation.y = t * 1.2;

    for (let i = 0; i < this.portalRings.length; i++) {
      this.portalRings[i].rotation.z = t * 0.85 + i;
    }

    for (const u of this.animatedUnits) {
      u.group.position.y = u.baseY + Math.abs(Math.sin(t * 2.3 + u.phase)) * 0.025;
      if (u.rightArm) {
        u.rightArm.rotation.x = Math.sin(t * 2.0 + u.phase) * 0.12;
      }
      if (u.horseHead) {
        u.horseHead.rotation.x = Math.sin(t * 1.8 + u.phase) * 0.1;
      }
    }

    // Realistic striding estate villagers with articulated swinging legs & arms!
    for (const w of this.walkers) {
      const cycle = 0.5 + 0.5 * Math.sin(t * w.speed + w.phase);
      const prevX = w.group.position.x;
      const prevZ = w.group.position.z;
      w.group.position.lerpVectors(w.pA, w.pB, cycle);
      const dx = w.group.position.x - prevX;
      const dz = w.group.position.z - prevZ;
      if (Math.hypot(dx, dz) > 0.0004) {
        w.group.rotation.y = Math.atan2(dx, dz);
      }
      const stride = Math.sin(t * 6.5 + w.phase);
      w.leftLeg.rotation.x = stride * 0.52;
      w.rightLeg.rotation.x = -stride * 0.52;
      w.leftArm.rotation.x = -stride * 0.42;
      w.rightArm.rotation.x = stride * 0.25;
      w.group.position.y = 0.08 + Math.abs(stride) * 0.03;
    }

    // Rising chimney smoke wisps
    for (const col of this.smokeColumns) {
      const attr = col.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let py = attr.getY(i) + dt * 0.55;
        let px = attr.getX(i) + dt * 0.14;
        if (py > col.origin.y + 2.8) {
          py = col.origin.y;
          px = col.origin.x + (Math.random() - 0.5) * 0.18;
        }
        attr.setY(i, py);
        attr.setX(i, px);
      }
      attr.needsUpdate = true;
    }

    if (this.hoverHighlightRing.visible) this.hoverHighlightRing.rotation.z = t * 0.7;

    for (let i = this.activeBursts.length - 1; i >= 0; i--) {
      const b = this.activeBursts[i];
      b.age += dt;
      const p = Math.min(1, b.age / b.duration);
      const s = 1 + p * 4.2;
      b.ring.scale.set(s, s, 1);
      (b.ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;

      const attr = b.particles.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < attr.count; k++) {
        attr.setX(k, attr.getX(k) + b.velocities[k * 3] * dt);
        attr.setY(k, attr.getY(k) + b.velocities[k * 3 + 1] * dt);
        attr.setZ(k, attr.getZ(k) + b.velocities[k * 3 + 2] * dt);
        b.velocities[k * 3 + 1] -= 7.5 * dt;
      }
      attr.needsUpdate = true;
      (b.particles.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - p);

      if (b.age >= b.duration) {
        this.scene.remove(b.group);
        this.clearGroup(b.group);
        this.activeBursts.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (sx !== 0 || sy !== 0) {
      this.camera.position.x -= sx;
      this.camera.position.y -= sy;
    }

    this.anchorFrameTick++;
    if (this.anchorFrameTick % 6 === 0) {
      this.projectAnchors();
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerCancel);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('webglcontextlost', this.onContextLost);
    el.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearGroup(this.macroGroup);
    this.clearGroup(this.microGroup);
    this.controls.dispose();
    this.renderer.dispose();
    if (el.parentElement) el.parentElement.removeChild(el);
  }
}
