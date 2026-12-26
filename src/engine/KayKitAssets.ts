import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type AssetKey =
  // Macro & Stronghold Castles / Towers (4 team colors!)
  | 'castle_blue'
  | 'castle_red'
  | 'castle_yellow'
  | 'castle_green'
  | 'tower_A_blue'
  | 'tower_B_blue'
  | 'tower_base_blue'
  | 'tower_catapult_blue'
  | 'tower_A_red'
  | 'tower_B_red'
  | 'tower_A_yellow'
  | 'tower_A_green'
  | 'home_A_blue'
  | 'home_B_blue'
  | 'home_A_red'
  | 'home_A_yellow'
  | 'home_A_green'
  // Stronghold Functional Buildings (Blue Player Faction)
  | 'barracks_blue'
  | 'archeryrange_blue'
  | 'blacksmith_blue'
  | 'lumbermill_blue'
  | 'watermill_blue'
  | 'windmill_blue'
  | 'mine_blue'
  | 'market_blue'
  | 'tavern_blue'
  | 'church_blue'
  | 'well_blue'
  // Neutral Architecture (Walls, Gates, Bridges, Farms, Fences)
  | 'wall_straight'
  | 'wall_straight_gate'
  | 'wall_corner_outside'
  | 'wall_corner_gate'
  | 'bridge_A'
  | 'bridge_B'
  | 'grain'
  | 'scaffolding'
  | 'fence_wood'
  | 'fence_stone'
  // Hex Tiles & Nature
  | 'hex_grass'
  | 'hex_water'
  | 'trees_A_large'
  | 'trees_A_medium'
  | 'trees_B_large'
  | 'trees_B_medium'
  | 'tree_single_A'
  | 'tree_single_B'
  | 'mountain_A'
  | 'mountain_B'
  | 'hills_A_trees'
  | 'rock_A'
  | 'rock_B'
  | 'rock_C'
  | 'cloud_big'
  | 'cloud_small'
  | 'waterlily_A'
  | 'waterplant_A'
  // Props
  | 'barrel'
  | 'crate_big'
  | 'crate_open'
  | 'flag_blue'
  | 'flag_red'
  | 'flag_yellow'
  | 'flag_green'
  | 'resource_lumber'
  | 'resource_stone'
  | 'target'
  | 'tent'
  | 'weaponrack'
  | 'wheelbarrow'
  | 'bucket_arrows'
  // Rigged & Animated 3D Characters (.glb)
  | 'char_knight'
  | 'char_rogue_hooded'
  | 'char_rogue'
  | 'char_barbarian'
  | 'char_mage';

const HEX_BASE = '/assets/kaykit/hex';
const CHAR_BASE = '/assets/kaykit/chars';

const ASSET_URLS: Record<AssetKey, string> = {
  castle_blue: `${HEX_BASE}/buildings/blue/building_castle_blue.gltf`,
  castle_red: `${HEX_BASE}/buildings/red/building_castle_red.gltf`,
  castle_yellow: `${HEX_BASE}/buildings/yellow/building_castle_yellow.gltf`,
  castle_green: `${HEX_BASE}/buildings/green/building_castle_green.gltf`,
  tower_A_blue: `${HEX_BASE}/buildings/blue/building_tower_A_blue.gltf`,
  tower_B_blue: `${HEX_BASE}/buildings/blue/building_tower_B_blue.gltf`,
  tower_base_blue: `${HEX_BASE}/buildings/blue/building_tower_base_blue.gltf`,
  tower_catapult_blue: `${HEX_BASE}/buildings/blue/building_tower_catapult_blue.gltf`,
  tower_A_red: `${HEX_BASE}/buildings/red/building_tower_A_red.gltf`,
  tower_B_red: `${HEX_BASE}/buildings/red/building_tower_B_red.gltf`,
  tower_A_yellow: `${HEX_BASE}/buildings/yellow/building_tower_A_yellow.gltf`,
  tower_A_green: `${HEX_BASE}/buildings/green/building_tower_A_green.gltf`,
  home_A_blue: `${HEX_BASE}/buildings/blue/building_home_A_blue.gltf`,
  home_B_blue: `${HEX_BASE}/buildings/blue/building_home_B_blue.gltf`,
  home_A_red: `${HEX_BASE}/buildings/red/building_home_A_red.gltf`,
  home_A_yellow: `${HEX_BASE}/buildings/yellow/building_home_A_yellow.gltf`,
  home_A_green: `${HEX_BASE}/buildings/green/building_home_A_green.gltf`,

  barracks_blue: `${HEX_BASE}/buildings/blue/building_barracks_blue.gltf`,
  archeryrange_blue: `${HEX_BASE}/buildings/blue/building_archeryrange_blue.gltf`,
  blacksmith_blue: `${HEX_BASE}/buildings/blue/building_blacksmith_blue.gltf`,
  lumbermill_blue: `${HEX_BASE}/buildings/blue/building_lumbermill_blue.gltf`,
  watermill_blue: `${HEX_BASE}/buildings/blue/building_watermill_blue.gltf`,
  windmill_blue: `${HEX_BASE}/buildings/blue/building_windmill_blue.gltf`,
  mine_blue: `${HEX_BASE}/buildings/blue/building_mine_blue.gltf`,
  market_blue: `${HEX_BASE}/buildings/blue/building_market_blue.gltf`,
  tavern_blue: `${HEX_BASE}/buildings/blue/building_tavern_blue.gltf`,
  church_blue: `${HEX_BASE}/buildings/blue/building_church_blue.gltf`,
  well_blue: `${HEX_BASE}/buildings/blue/building_well_blue.gltf`,

  wall_straight: `${HEX_BASE}/buildings/neutral/wall_straight.gltf`,
  wall_straight_gate: `${HEX_BASE}/buildings/neutral/wall_straight_gate.gltf`,
  wall_corner_outside: `${HEX_BASE}/buildings/neutral/wall_corner_A_outside.gltf`,
  wall_corner_gate: `${HEX_BASE}/buildings/neutral/wall_corner_A_gate.gltf`,
  bridge_A: `${HEX_BASE}/buildings/neutral/building_bridge_A.gltf`,
  bridge_B: `${HEX_BASE}/buildings/neutral/building_bridge_B.gltf`,
  grain: `${HEX_BASE}/buildings/neutral/building_grain.gltf`,
  scaffolding: `${HEX_BASE}/buildings/neutral/building_scaffolding.gltf`,
  fence_wood: `${HEX_BASE}/buildings/neutral/fence_wood_straight.gltf`,
  fence_stone: `${HEX_BASE}/buildings/neutral/fence_stone_straight.gltf`,

  hex_grass: `${HEX_BASE}/tiles/base/hex_grass.gltf`,
  hex_water: `${HEX_BASE}/tiles/base/hex_water.gltf`,
  trees_A_large: `${HEX_BASE}/decoration/nature/trees_A_large.gltf`,
  trees_A_medium: `${HEX_BASE}/decoration/nature/trees_A_medium.gltf`,
  trees_B_large: `${HEX_BASE}/decoration/nature/trees_B_large.gltf`,
  trees_B_medium: `${HEX_BASE}/decoration/nature/trees_B_medium.gltf`,
  tree_single_A: `${HEX_BASE}/decoration/nature/tree_single_A.gltf`,
  tree_single_B: `${HEX_BASE}/decoration/nature/tree_single_B.gltf`,
  mountain_A: `${HEX_BASE}/decoration/nature/mountain_A_grass_trees.gltf`,
  mountain_B: `${HEX_BASE}/decoration/nature/mountain_B_grass_trees.gltf`,
  hills_A_trees: `${HEX_BASE}/decoration/nature/hills_A_trees.gltf`,
  rock_A: `${HEX_BASE}/decoration/nature/rock_single_A.gltf`,
  rock_B: `${HEX_BASE}/decoration/nature/rock_single_B.gltf`,
  rock_C: `${HEX_BASE}/decoration/nature/rock_single_C.gltf`,
  cloud_big: `${HEX_BASE}/decoration/nature/cloud_big.gltf`,
  cloud_small: `${HEX_BASE}/decoration/nature/cloud_small.gltf`,
  waterlily_A: `${HEX_BASE}/decoration/nature/waterlily_A.gltf`,
  waterplant_A: `${HEX_BASE}/decoration/nature/waterplant_A.gltf`,

  barrel: `${HEX_BASE}/decoration/props/barrel.gltf`,
  crate_big: `${HEX_BASE}/decoration/props/crate_A_big.gltf`,
  crate_open: `${HEX_BASE}/decoration/props/crate_open.gltf`,
  flag_blue: `${HEX_BASE}/decoration/props/flag_blue.gltf`,
  flag_red: `${HEX_BASE}/decoration/props/flag_red.gltf`,
  flag_yellow: `${HEX_BASE}/decoration/props/flag_yellow.gltf`,
  flag_green: `${HEX_BASE}/decoration/props/flag_green.gltf`,
  resource_lumber: `${HEX_BASE}/decoration/props/resource_lumber.gltf`,
  resource_stone: `${HEX_BASE}/decoration/props/resource_stone.gltf`,
  target: `${HEX_BASE}/decoration/props/target.gltf`,
  tent: `${HEX_BASE}/decoration/props/tent.gltf`,
  weaponrack: `${HEX_BASE}/decoration/props/weaponrack.gltf`,
  wheelbarrow: `${HEX_BASE}/decoration/props/wheelbarrow.gltf`,
  bucket_arrows: `${HEX_BASE}/decoration/props/bucket_arrows.gltf`,

  char_knight: `${CHAR_BASE}/Knight.glb`,
  char_rogue_hooded: `${CHAR_BASE}/Rogue_Hooded.glb`,
  char_rogue: `${CHAR_BASE}/Rogue.glb`,
  char_barbarian: `${CHAR_BASE}/Barbarian.glb`,
  char_mage: `${CHAR_BASE}/Mage.glb`,
};

interface CachedModel {
  gltf: GLTF;
  minY: number;
  size: THREE.Vector3;
}

const CHAR_KEYS: AssetKey[] = [
  'char_knight',
  'char_rogue_hooded',
  'char_rogue',
  'char_barbarian',
  'char_mage',
];

const COMPACT_CHAR_KEYS: AssetKey[] = ['char_knight', 'char_rogue_hooded'];

export class KayKitAssetLibrary {
  private loader = new GLTFLoader();
  private cache = new Map<AssetKey, CachedModel>();
  private loadingPromise: Promise<void> | null = null;
  public ready = false;
  public charactersReady = false;

  public async preloadAll(opts?: {
    compactMobile?: boolean;
    onCoreReady?: () => void;
    onCharsReady?: () => void;
  }): Promise<void> {
    if (this.ready && this.charactersReady) return;
    if (this.loadingPromise) return this.loadingPromise;

    const allKeys = Object.keys(ASSET_URLS) as AssetKey[];
    const charSet = new Set<AssetKey>(CHAR_KEYS);
    const coreKeys = allKeys.filter((k) => !charSet.has(k));
    const charKeys = opts?.compactMobile ? COMPACT_CHAR_KEYS : CHAR_KEYS;
    const CONCURRENCY = opts?.compactMobile ? 4 : 6;

    const loadOne = async (key: AssetKey) => {
      if (this.cache.has(key)) return;
      try {
        const gltf = await this.loader.loadAsync(ASSET_URLS[key]);
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              const std = m as THREE.MeshStandardMaterial;
              if (std && std.isMeshStandardMaterial) {
                std.roughness = Math.max(0.42, std.roughness ?? 0.72);
                std.metalness = Math.min(0.35, std.metalness ?? 0.08);
              }
            }
          }
        });
        gltf.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        this.cache.set(key, {
          gltf,
          minY: isFinite(box.min.y) ? box.min.y : 0,
          size,
        });
      } catch (err) {
        console.warn(`[KayKitAssets] Failed to load ${key}:`, err);
      }
    };

    const runPool = async (batch: AssetKey[]) => {
      let cursor = 0;
      const worker = async () => {
        while (cursor < batch.length) {
          const idx = cursor++;
          await loadOne(batch[idx]);
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, batch.length) }, () => worker())
      );
    };

    this.loadingPromise = (async () => {
      // Stage 1: Fast lightweight .gltf architecture/tiles/nature (~2.5 MB) so upgraded buildings appear immediately
      await runPool(coreKeys);
      this.ready = true;
      opts?.onCoreReady?.();

      // Stage 2: Rigged .glb characters (2 rigs on mobile to stay well within iOS/Android VRAM, all 5 on desktop)
      await runPool(charKeys);
      this.charactersReady = true;
      opts?.onCharsReady?.();
    })();

    return this.loadingPromise;
  }

  public has(key: AssetKey): boolean {
    return this.cache.has(key);
  }

  public getSize(key: AssetKey): THREE.Vector3 | null {
    return this.cache.get(key)?.size ?? null;
  }

  /**
   * Spawns a cloned static KayKit building/prop/tree sitting flush on y = targetY.
   * Supports explicit `scale`, or auto-fit via `targetWidth` (max XZ footprint) or `targetHeight`.
   */
  public spawnStatic(
    key: AssetKey,
    opts?: {
      x?: number;
      y?: number;
      z?: number;
      scale?: number;
      targetWidth?: number;
      targetHeight?: number;
      rotY?: number;
      userData?: Record<string, unknown>;
    }
  ): THREE.Group | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    const clone = entry.gltf.scene.clone(true);

    let s = opts?.scale ?? 1;
    if (opts?.targetHeight && entry.size.y > 0.001) {
      s = opts.targetHeight / entry.size.y;
    } else if (opts?.targetWidth) {
      const footprint = Math.max(entry.size.x, entry.size.z, 0.001);
      s = opts.targetWidth / footprint;
    }

    clone.scale.setScalar(s);
    clone.position.y = -entry.minY * s;

    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.userData = {
          ...(opts?.userData ?? {}),
          sharedAsset: true,
        };
      }
    });

    wrapper.add(clone);
    wrapper.position.set(opts?.x ?? 0, opts?.y ?? 0, opts?.z ?? 0);
    wrapper.rotation.y = opts?.rotY ?? 0;
    return wrapper;
  }

  /**
   * Spawns a rigged & animated KayKit Adventurer character (.glb) using SkeletonUtils.clone
   * and auto-starts a matching skeletal animation clip (Idle, Walk, Combat, etc.).
   */
  public spawnAnimatedCharacter(
    key: 'char_knight' | 'char_rogue_hooded' | 'char_rogue' | 'char_barbarian' | 'char_mage',
    opts?: {
      x?: number;
      y?: number;
      z?: number;
      scale?: number;
      targetHeight?: number;
      rotY?: number;
      animHint?: 'idle' | 'walk' | 'combat';
      timeOffset?: number;
    }
  ): { group: THREE.Group; mixer: THREE.AnimationMixer | null } | null {
    // Gracefully alias compact mobile character requests to loaded core rigs
    const fallbackKey: AssetKey =
      key === 'char_barbarian' || key === 'char_mage' ? 'char_knight' : 'char_rogue_hooded';
    const entry = this.cache.get(key) ?? this.cache.get(fallbackKey);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    const clone = SkeletonUtils.clone(entry.gltf.scene);

    let s = opts?.scale ?? 0.65;
    if (opts?.targetHeight) {
      const refH = Math.max(1.2, entry.size.y || 2.2);
      s = opts.targetHeight / refH;
    }
    clone.scale.setScalar(s);
    // KayKit .glb characters have their root pivot at the soles of their feet (y=0);
    // only lift if bind-pose minY is meaningfully below ground.
    const liftY = entry.minY < -0.05 ? -entry.minY * s : 0;
    clone.position.y = liftY;

    clone.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { ...mesh.userData, sharedAsset: true };
      }
    });

    wrapper.add(clone);
    wrapper.position.set(opts?.x ?? 0, opts?.y ?? 0, opts?.z ?? 0);
    wrapper.rotation.y = opts?.rotY ?? 0;

    let mixer: THREE.AnimationMixer | null = null;
    const clips = entry.gltf.animations;
    if (clips && clips.length > 0) {
      mixer = new THREE.AnimationMixer(clone);
      const hint = opts?.animHint ?? 'idle';
      const preferredNames =
        hint === 'walk'
          ? ['Walking_A', 'Walking_B', 'Running_A', 'Walk']
          : hint === 'combat'
            ? ['1H_Melee_Idle', '2H_Melee_Idle', 'Idle_Combat', 'Cheer', 'Idle']
            : ['Idle', 'Idle_A', 'Cheer'];

      let chosen = clips[0];
      for (const name of preferredNames) {
        const hit = clips.find((c) => c.name.toLowerCase().includes(name.toLowerCase()));
        if (hit) {
          chosen = hit;
          break;
        }
      }
      const action = mixer.clipAction(chosen);
      action.play();
      if (opts?.timeOffset) {
        mixer.update(opts.timeOffset);
      }
    }

    return { group: wrapper, mixer };
  }
}
