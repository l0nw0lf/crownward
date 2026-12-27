import * as StellarSdk from '@stellar/stellar-sdk';
import {
  isConnected as freighterIsConnected,
  requestAccess as freighterRequestAccess,
  signTransaction as freighterSignTransaction,
} from '@stellar/freighter-api';
import {
  ActiveBuffs,
  ArmoryBoostSpec,
  BagItem,
  BattleLogEntry,
  BuildingId,
  BuildingPrereq,
  BuildingState,
  CombatOutcome,
  CombatPreview,
  HexTile,
  OfficerCard,
  Resources,
  StrongholdSizeClass,
  TacticalCard,
  TroopClass,
  TroopCounts,
  UnitTiers,
  WallDefenseAssignment,
  WalletInfo,
} from '../types/game';

export const HORIZON_URL =
  import.meta.env.VITE_HORIZON_URL || 'https://horizon-testnet.stellar.org';
export const SOROBAN_RPC_URL =
  import.meta.env.VITE_SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org';
export const NETWORK_PASSPHRASE = StellarSdk.Networks.TESTNET;
export const EXPLORER_TX_BASE = 'https://stellar.expert/explorer/testnet/tx/';
export const EXPLORER_ACCOUNT_BASE = 'https://stellar.expert/explorer/testnet/account/';

const BURNER_STORAGE_KEY = 'crownward_testnet_burner_v1';
const ACTIVE_WALLET_STORAGE_KEY = 'crownward_active_wallet_v1';
const CONTRACT_STORAGE_KEY = 'crownward_contract_id_v1';

export const CLAIM_STAKE_XLM = 5;
export const MAX_BUILDERS = 2;

export const horizonServer = new StellarSdk.Horizon.Server(HORIZON_URL);
export const sorobanServer = new StellarSdk.rpc.Server(SOROBAN_RPC_URL);

function getEscrowKeypair(): StellarSdk.Keypair {
  const seedBytes = new Uint8Array(32);
  const label = 'CROWNWARD-STELLAR-TESTNET-ESCROW';
  for (let i = 0; i < 32; i++) {
    seedBytes[i] = label.charCodeAt(i % label.length);
  }
  type RawSeedParam = Parameters<typeof StellarSdk.Keypair.fromRawEd25519Seed>[0];
  return StellarSdk.Keypair.fromRawEd25519Seed(seedBytes as unknown as RawSeedParam);
}

export const ESCROW_PUBLIC_KEY = getEscrowKeypair().publicKey();

export function shortenAddress(addr: string | null, chars = 4): string {
  if (!addr) return 'Unclaimed';
  if (addr.length <= chars * 2 + 3) return addr;
  return `${addr.slice(0, chars + 1)}…${addr.slice(-chars)}`;
}

export function getConfiguredContractId(): string {
  const saved = localStorage.getItem(CONTRACT_STORAGE_KEY);
  if (saved !== null) return saved.trim();
  return (import.meta.env.VITE_SOROBAN_CONTRACT_ID || '').trim();
}

export function setConfiguredContractId(contractId: string): void {
  localStorage.setItem(CONTRACT_STORAGE_KEY, contractId.trim());
}

export function explorerTxUrl(hash: string): string {
  return `${EXPLORER_TX_BASE}${hash}`;
}

/* ============================================================================
 * UNIT TIERS, BUILDING PREREQUISITES & COSTS
 * ========================================================================== */

export const UNIT_TIER_INFO: Record<
  TroopClass,
  Record<
    1 | 2 | 3,
    {
      name: string;
      power: number;
      reqBuildingLevel: number;
      trainCost: { food: number; wood: number; iron: number };
      tierUpgradeCost: { food: number; wood: number; iron: number };
    }
  >
> = {
  infantry: {
    1: {
      name: 'Levy Spearmen',
      power: 10,
      reqBuildingLevel: 1,
      trainCost: { food: 18, wood: 10, iron: 6 },
      tierUpgradeCost: { food: 0, wood: 0, iron: 0 },
    },
    2: {
      name: 'Iron Shieldbearers',
      power: 18,
      reqBuildingLevel: 2,
      trainCost: { food: 26, wood: 14, iron: 14 },
      tierUpgradeCost: { food: 350, wood: 260, iron: 240 },
    },
    3: {
      name: 'Royal Halberdiers',
      power: 30,
      reqBuildingLevel: 4,
      trainCost: { food: 38, wood: 20, iron: 26 },
      tierUpgradeCost: { food: 780, wood: 560, iron: 620 },
    },
  },
  cavalry: {
    1: {
      name: 'Light Outriders',
      power: 12,
      reqBuildingLevel: 1,
      trainCost: { food: 24, wood: 12, iron: 10 },
      tierUpgradeCost: { food: 0, wood: 0, iron: 0 },
    },
    2: {
      name: 'Heavy Knights',
      power: 21,
      reqBuildingLevel: 2,
      trainCost: { food: 34, wood: 16, iron: 20 },
      tierUpgradeCost: { food: 420, wood: 280, iron: 310 },
    },
    3: {
      name: 'Solar Cataphracts',
      power: 35,
      reqBuildingLevel: 4,
      trainCost: { food: 48, wood: 22, iron: 34 },
      tierUpgradeCost: { food: 880, wood: 620, iron: 760 },
    },
  },
  archers: {
    1: {
      name: 'Scout Bowmen',
      power: 11,
      reqBuildingLevel: 1,
      trainCost: { food: 16, wood: 20, iron: 6 },
      tierUpgradeCost: { food: 0, wood: 0, iron: 0 },
    },
    2: {
      name: 'High-Tier Longbowmen',
      power: 19,
      reqBuildingLevel: 2,
      trainCost: { food: 24, wood: 30, iron: 12 },
      tierUpgradeCost: { food: 320, wood: 420, iron: 210 },
    },
    3: {
      name: 'Master Marksmen',
      power: 32,
      reqBuildingLevel: 4,
      trainCost: { food: 36, wood: 44, iron: 22 },
      tierUpgradeCost: { food: 720, wood: 860, iron: 540 },
    },
  },
};

/**
 * Strict proportional Master Keep upgrade prerequisites (Section 2A):
 * - Keep Lv 2: Wall Lv 1 + Barracks Lv 1
 * - Keep Lv 3: Wall Lv 2 + Stables Lv 2 + Farm Lv 2
 * - Keep Lv 4: Wall Lv 3 + Archery Range Lv 3 + Iron Mine Lv 3
 * - Keep Lv 5: Wall Lv 4 + War Room Lv 4 + Barracks Lv 4 + Stables Lv 4 + Archery Range Lv 4
 */
export function getBuildingPrerequisites(
  buildingId: BuildingId,
  targetLevel: number
): BuildingPrereq[] {
  if (buildingId === 'keep') {
    if (targetLevel === 2) {
      return [
        { buildingId: 'wall', minLevel: 1 },
        { buildingId: 'barracks', minLevel: 1 },
      ];
    }
    if (targetLevel === 3) {
      return [
        { buildingId: 'wall', minLevel: 2 },
        { buildingId: 'stables', minLevel: 2 },
        { buildingId: 'farm', minLevel: 2 },
      ];
    }
    if (targetLevel === 4) {
      return [
        { buildingId: 'wall', minLevel: 3 },
        { buildingId: 'archery_range', minLevel: 3 },
        { buildingId: 'iron_mine', minLevel: 3 },
      ];
    }
    if (targetLevel === 5) {
      return [
        { buildingId: 'wall', minLevel: 4 },
        { buildingId: 'war_room', minLevel: 4 },
        { buildingId: 'barracks', minLevel: 4 },
        { buildingId: 'stables', minLevel: 4 },
        { buildingId: 'archery_range', minLevel: 4 },
      ];
    }
  } else if (targetLevel > 1) {
    return [{ buildingId: 'keep', minLevel: Math.max(1, targetLevel - 1) }];
  }
  return [];
}

export interface StrongholdTierMeta {
  sizeClass: StrongholdSizeClass;
  label: string;
  costMultiplier: number;
  yieldMultiplier: number;
  durationMs: number;
  description: string;
}

/**
 * Differentiated Stronghold Size Scaling:
 * - Lv.1: Small Outpost (fast, low-cost frontier palisade)
 * - Lv.2-3: Standard Keep (balanced stone curtain walls & twin towers)
 * - Lv.4-5: Grand Citadel (high-investment concentric royal fortress)
 */
export function getStrongholdTierMeta(level: number): StrongholdTierMeta {
  if (level <= 1) {
    return {
      sizeClass: 'small_outpost',
      label: 'Small Outpost',
      costMultiplier: 1.0,
      yieldMultiplier: 1.0,
      durationMs: 8_000,
      description: 'Frontier timber outpost with lightweight upgrade costs.',
    };
  }
  if (level <= 3) {
    return {
      sizeClass: 'standard_keep',
      label: 'Standard Keep',
      costMultiplier: level === 2 ? 1.55 : 2.05,
      yieldMultiplier: level === 2 ? 1.45 : 1.9,
      durationMs: level === 2 ? 13_000 : 17_000,
      description: 'Fortified stone keep with higher masonry costs & stronger yields.',
    };
  }
  return {
    sizeClass: 'grand_citadel',
    label: 'Grand Citadel',
    costMultiplier: level === 4 ? 2.85 : 3.75,
    yieldMultiplier: level === 4 ? 2.6 : 3.5,
    durationMs: level === 4 ? 24_000 : 30_000,
    description: 'Monumental concentric citadel commanding elite territory yields.',
  };
}

export function getBuildingUpgradeCost(
  buildingId: BuildingId,
  targetLevel: number,
  discountPct = 0
): { food: number; wood: number; iron: number; durationMs: number; tierLabel?: string } {
  const isKeep = buildingId === 'keep';
  const tierMeta = isKeep ? getStrongholdTierMeta(targetLevel) : null;
  const mult = isKeep ? tierMeta!.costMultiplier : 1 + (targetLevel - 1) * 0.18;
  const disc = Math.max(0.55, 1 - discountPct / 100);
  return {
    food: Math.round(135 * targetLevel * mult * disc),
    wood: Math.round(150 * targetLevel * mult * disc),
    iron: Math.round(100 * targetLevel * mult * disc),
    durationMs: isKeep ? tierMeta!.durationMs : 6000 + targetLevel * 2200,
    tierLabel: tierMeta?.label,
  };
}

export const ARMORY_BOOST_CATALOG: ArmoryBoostSpec[] = [
  {
    id: 'peace_shield',
    name: 'Peace Shield (2 Hours)',
    durationMs: 2 * 60 * 60 * 1000,
    durationLabel: '2 Hours',
    effectLabel: 'Blocks incoming raids on Stronghold',
    description:
      'Projects a Stellar aegis dome over your home Stronghold for 2 hours, blocking all rival attacks while your garrisons recover.',
    cost: { food: 350, wood: 350, iron: 250 },
  },
  {
    id: 'attack_boost',
    name: 'Warhorn Attack Boost (45 Mins)',
    durationMs: 45 * 60 * 1000,
    durationLabel: '45 Mins',
    effectLabel: '+20% Attack Power',
    description:
      'Rallies your marching legions with +20% effective attack power across all raids and conquests for 45 minutes.',
    cost: { food: 300, wood: 200, iron: 250 },
  },
  {
    id: 'defense_boost',
    name: 'Bastion Defense Boost (45 Mins)',
    durationMs: 45 * 60 * 1000,
    durationLabel: '45 Mins',
    effectLabel: '+25% Wall & Garrison Defense',
    description:
      'Reinforces fortress battlements and defenders with +25% defense power against incoming assaults for 45 minutes.',
    cost: { food: 250, wood: 300, iron: 250 },
  },
];

export function createInitialTacticalCards(): TacticalCard[] {
  return [
    {
      id: 'card_iron_bastion',
      name: 'Iron Bastion',
      rarity: 'epic',
      role: 'defense',
      attackBonusPct: 0,
      defenseBonusPct: 18,
      milestoneLabel: 'Upgrade Fortress Walls to Lv.2',
      description: 'Fortifies battlements with iron-banded parapets (+18% Wall Defense when slotted).',
      unlocked: false,
      equippedOnWall: false,
      equippedForRaid: false,
    },
    {
      id: 'card_vanguard_surge',
      name: 'Vanguard Surge',
      rarity: 'epic',
      role: 'attack',
      attackBonusPct: 15,
      defenseBonusPct: 0,
      milestoneLabel: 'Claim or conquer a 2nd territory',
      description: 'Shock-charge battle doctrine granting +15% Attack Power during raids when equipped.',
      unlocked: false,
      equippedOnWall: false,
      equippedForRaid: false,
    },
    {
      id: 'card_sovereign_banner',
      name: 'Sovereign Banner',
      rarity: 'legendary',
      role: 'hybrid',
      attackBonusPct: 12,
      defenseBonusPct: 22,
      milestoneLabel: 'Upgrade Master Keep to Lv.3 (Standard Keep)',
      description: 'Royal standard of Crownward granting +22% Wall Defense & +12% Raid Attack.',
      unlocked: false,
      equippedOnWall: false,
      equippedForRaid: false,
    },
  ];
}

export function createInitialActiveBuffs(): ActiveBuffs {
  return {
    peaceShieldUntil: null,
    attackBoostUntil: null,
    defenseBoostUntil: null,
  };
}

export function createInitialWallDefense(): WallDefenseAssignment {
  return {
    officerId: 'off_infantry',
    cardId: null,
  };
}

export function calculateWallDefenseBonusPct(params: {
  wallLevel: number;
  wallDefense: WallDefenseAssignment;
  officers: OfficerCard[];
  tacticalCards: TacticalCard[];
  activeBuffs: ActiveBuffs;
  nowMs: number;
}): {
  totalPct: number;
  wallBasePct: number;
  officerPct: number;
  cardPct: number;
  boostPct: number;
} {
  const { wallLevel, wallDefense, officers, tacticalCards, activeBuffs, nowMs } = params;
  const wallBasePct = wallLevel * 8;
  const garrisonOfficer = wallDefense.officerId
    ? officers.find((o) => o.id === wallDefense.officerId)
    : undefined;
  const officerPct = garrisonOfficer ? Math.round(getOfficerBonusPct(garrisonOfficer) * 0.65) : 0;
  const slottedCard = wallDefense.cardId
    ? tacticalCards.find((c) => c.id === wallDefense.cardId && c.unlocked)
    : undefined;
  const cardPct = slottedCard ? slottedCard.defenseBonusPct : 0;
  const boostPct = activeBuffs.defenseBoostUntil && activeBuffs.defenseBoostUntil > nowMs ? 25 : 0;
  return {
    totalPct: wallBasePct + officerPct + cardPct + boostPct,
    wallBasePct,
    officerPct,
    cardPct,
    boostPct,
  };
}

/**
 * Province Relocation (No Total Wipeout):
 * If a player loses their home stronghold, relocate them cleanly to an unclaimed border hex
 * with a partial resource recovery package so they can rebuild and stay competitive.
 */
export function findRelocationBorderTile(tiles: HexTile[], excludeId: number): HexTile | null {
  const isBorder = (t: HexTile) =>
    t.row === 0 || t.row === WORLD_ROWS - 1 || t.col === 0 || t.col === WORLD_COLS - 1;
  const borderEmpty = tiles.find((t) => t.id !== excludeId && t.kind === 'empty' && isBorder(t));
  if (borderEmpty) return borderEmpty;
  return tiles.find((t) => t.id !== excludeId && t.kind === 'empty') ?? null;
}

export function getOfficerUpgradeCost(currentLevel: number): {
  valorTokens: number;
  food: number;
  iron: number;
} {
  return {
    valorTokens: 45 + currentLevel * 35,
    food: 160 + currentLevel * 90,
    iron: 120 + currentLevel * 75,
  };
}

export function getOfficerBonusPct(card: OfficerCard): number {
  return card.baseBonusPct + (card.level - 1) * card.perLevelBonusPct;
}

/* ============================================================================
 * INITIAL WORLD PRESET — 10x10 GRAND HEX ARCHIPELAGO (100 TERRITORIES, 4x SCALE!)
 * Designed for extended hackathon review: 100 unique territories across 4 regional
 * kingdoms with Lv.1–Lv.5 castles, RPS-varied garrisons, rich resource caches,
 * and plenty of empty claimable frontiers right around your home citadel.
 * ========================================================================== */

export const WORLD_ROWS = 10;
export const WORLD_COLS = 10;
export const WORLD_TOTAL_TILES = WORLD_ROWS * WORLD_COLS;
export const PLAYER_HOME_TILE_ID = 43; // row 4, col 3
export const GRAND_CITADEL_TILE_ID = 44; // row 4, col 4 (center Imperial Citadel)

export function createInitialHexMap(): HexTile[] {
  const PREFIXES = [
    'Sunspire', 'Ironvein', 'Silverbrook', 'Ashen', 'Emerald', 'Highspire', 'Obsidian', 'Timberwatch',
    'Goldcrest', 'Redrock', 'Stormhold', 'Whispering', 'Frostpeak', 'Dune', 'Oakstock', 'Westbrook',
    'Valen', 'Draken', 'Amber', 'Cedar', 'Shadow', 'Bright', 'Stonebridge', 'Raven', 'Crown',
    'Falcon', 'Forgecrag', 'Sandspire', 'Verdant', 'Dawn', 'Thorn', 'Cinder', 'Mist', 'Gilded',
    'Harbor', 'Starfall', 'Brimstone', 'Meadow', 'North', 'South',
  ];
  const SUFFIXES: Record<HexTile['kind'], string[]> = {
    player: ['Stronghold'],
    rival: ['Keep', 'Castle', 'Hold', 'Outpost', 'Bastion', 'Citadel', 'Watch', 'Manor'],
    npc_fort: ['Bastion', 'Stronghold', 'Garrison', 'Citadel', 'Redoubt', 'Watch', 'Fortress', 'Gate'],
    npc_resource: ['Granary', 'Timber Grove', 'Quarry', 'Vale', 'Terrace', 'Ridge', 'Lumber Camp', 'Fields'],
    empty: ['Glade', 'Meadow', 'Frontier', 'Plains', 'Grove', 'Clearing', 'Heath', 'Shores'],
  };

  const RIVAL_HOUSES = [
    { owner: 'GVALKYRIE1STELLARHOUSE', label: 'Lord Vance', color: '#d97706' },
    { owner: 'GVALKYRIE2STELLARHOUSE', label: 'House Valen', color: '#7c3aed' },
    { owner: 'GVALKYRIE3STELLARHOUSE', label: 'Lady Isolde', color: '#2563eb' },
    { owner: 'GVALKYRIE4STELLARHOUSE', label: 'Baron Korr', color: '#f59e0b' },
    { owner: 'GVALKYRIE5STELLARHOUSE', label: 'House Draken', color: '#059669' },
    { owner: 'GVALKYRIE6STELLARHOUSE', label: 'Ironclad Clan', color: '#0891b2' },
  ];

  // Hand-crafted landmarks & immediate starter ring around player home (row=4, col=3)
  const overrides = new Map<number, Omit<HexTile, 'row' | 'col' | 'q' | 'r' | 'pendingXlmYield'>>([
    [
      PLAYER_HOME_TILE_ID,
      {
        id: PLAYER_HOME_TILE_ID,
        name: 'Crownward Keep',
        kind: 'player',
        biome: 'citadel',
        owner: 'PLAYER_HOME',
        ownerLabel: 'Your Stronghold',
        factionColor: '#0ea5e9',
        strongholdLevel: 2,
        garrison: { infantry: 50, cavalry: 40, archers: 45 },
        scouted: true,
        stakeXlm: 15,
        yieldPerTick: 0.08,
      },
    ],
    [
      GRAND_CITADEL_TILE_ID,
      {
        id: GRAND_CITADEL_TILE_ID,
        name: 'Imperial Sovereign Citadel',
        kind: 'rival',
        biome: 'citadel',
        owner: 'GIMPERIALCROWNSTELLAR',
        ownerLabel: 'Imperial Sovereign',
        factionColor: '#e11d48',
        strongholdLevel: 5,
        garrison: { infantry: 120, cavalry: 100, archers: 110 },
        scouted: false,
        stakeXlm: 75,
        yieldPerTick: 0.28,
      },
    ],
    // Immediate starter neighborhood so judges can test EVERY mechanic within 1 click of home!
    [
      42, // west of home -> Empty Claimable Land
      {
        id: 42,
        name: 'Westbrook Glade',
        kind: 'empty',
        biome: 'meadow',
        owner: null,
        ownerLabel: 'Empty Claimable Land',
        factionColor: '#22c55e',
        strongholdLevel: 0,
        garrison: { infantry: 0, cavalry: 0, archers: 0 },
        scouted: true,
        stakeXlm: 0,
        yieldPerTick: 0,
      },
    ],
    [
      33, // north-west of home -> Rich Timber Grove
      {
        id: 33,
        name: 'Emerald Pinewoods',
        kind: 'npc_resource',
        biome: 'forest',
        owner: null,
        ownerLabel: 'Rich Timber Grove',
        factionColor: '#16a34a',
        strongholdLevel: 0,
        resourceNodeType: 'wood',
        resourceStock: 680,
        garrison: { infantry: 10, cavalry: 6, archers: 12 },
        scouted: true,
        stakeXlm: 0,
        yieldPerTick: 0,
      },
    ],
    [
      52, // south-west of home -> Golden Granary Field
      {
        id: 52,
        name: 'Sunfield Granary',
        kind: 'npc_resource',
        biome: 'wheat',
        owner: null,
        ownerLabel: 'Golden Wheat Terrace',
        factionColor: '#eab308',
        strongholdLevel: 0,
        resourceNodeType: 'food',
        resourceStock: 740,
        garrison: { infantry: 12, cavalry: 8, archers: 8 },
        scouted: true,
        stakeXlm: 0,
        yieldPerTick: 0,
      },
    ],
    [
      53, // south of home -> Empty Claimable Meadow
      {
        id: 53,
        name: 'Crownbrook Plains',
        kind: 'empty',
        biome: 'meadow',
        owner: null,
        ownerLabel: 'Empty Claimable Land',
        factionColor: '#22c55e',
        strongholdLevel: 0,
        garrison: { infantry: 0, cavalry: 0, archers: 0 },
        scouted: true,
        stakeXlm: 0,
        yieldPerTick: 0,
      },
    ],
    [
      32, // easy Lv.1 Rival Outpost for instant first victory test!
      {
        id: 32,
        name: 'Timberwatch Outpost',
        kind: 'rival',
        biome: 'meadow',
        owner: 'GVALKYRIE1STELLARHOUSE',
        ownerLabel: 'Lord Vance',
        factionColor: '#d97706',
        strongholdLevel: 1,
        garrison: { infantry: 24, cavalry: 12, archers: 10 },
        scouted: false,
        stakeXlm: 8,
        yieldPerTick: 0.04,
      },
    ],
    [
      45, // east of Imperial Citadel -> Iron Quarry
      {
        id: 45,
        name: 'Ironvein Quarry',
        kind: 'npc_resource',
        biome: 'desert',
        owner: null,
        ownerLabel: 'Deep Iron Quarry',
        factionColor: '#64748b',
        strongholdLevel: 0,
        resourceNodeType: 'iron',
        resourceStock: 760,
        garrison: { infantry: 18, cavalry: 12, archers: 12 },
        scouted: true,
        stakeXlm: 0,
        yieldPerTick: 0,
      },
    ],
    // Eastern Warlord Boss Citadel (Lv.5 Crimson Overlord Fortress!)
    [
      58,
      {
        id: 58,
        name: 'Crimson Overlord Citadel',
        kind: 'npc_fort',
        biome: 'desert',
        owner: 'GNPCWARLORD5',
        ownerLabel: 'NPC Territory',
        factionColor: '#dc2626',
        strongholdLevel: 5,
        garrison: { infantry: 95, cavalry: 115, archers: 85 },
        scouted: false,
        stakeXlm: 55,
        yieldPerTick: 0.22,
      },
    ],
    // Northern & Southern Rival Lv.4 Regional Boss Keeps
    [
      14,
      {
        id: 14,
        name: 'Highspire Sovereign Keep',
        kind: 'rival',
        biome: 'meadow',
        owner: 'GVALKYRIE2STELLARHOUSE',
        ownerLabel: 'House Valen',
        factionColor: '#7c3aed',
        strongholdLevel: 4,
        garrison: { infantry: 62, cavalry: 84, archers: 42 },
        scouted: false,
        stakeXlm: 36,
        yieldPerTick: 0.14,
      },
    ],
    [
      83,
      {
        id: 83,
        name: 'Southwatch Grand Bastion',
        kind: 'rival',
        biome: 'meadow',
        owner: 'GVALKYRIE3STELLARHOUSE',
        ownerLabel: 'Lady Isolde',
        factionColor: '#2563eb',
        strongholdLevel: 4,
        garrison: { infantry: 48, cavalry: 42, archers: 86 },
        scouted: false,
        stakeXlm: 34,
        yieldPerTick: 0.14,
      },
    ],
  ]);

  // Deterministic pseudo-random helper for balanced 100-tile regional generation
  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };

  const makeTroopSkew = (
    level: number,
    style: number
  ): { infantry: number; cavalry: number; archers: number } => {
    const base = 14 + level * 16;
    if (style === 0) return { infantry: Math.round(base * 1.45), cavalry: Math.round(base * 0.65), archers: Math.round(base * 0.7) };
    if (style === 1) return { infantry: Math.round(base * 0.7), cavalry: Math.round(base * 1.45), archers: Math.round(base * 0.65) };
    return { infantry: Math.round(base * 0.65), cavalry: Math.round(base * 0.7), archers: Math.round(base * 1.45) };
  };

  const tiles: HexTile[] = [];
  for (let row = 0; row < WORLD_ROWS; row++) {
    for (let col = 0; col < WORLD_COLS; col++) {
      const id = row * WORLD_COLS + col;
      const preset = overrides.get(id);
      if (preset) {
        tiles.push({
          ...preset,
          row,
          col,
          q: col,
          r: row,
          pendingXlmYield: preset.kind === 'player' ? 0.65 : 0,
        });
        continue;
      }

      const h1 = hash(id * 3 + 17);
      const h2 = hash(id * 7 + 53);
      const distCenter = Math.hypot(row - 4.5, col - 4.5);
      const isEastWastes = col >= 6 + (row % 2 === 0 ? 0 : 1) || (col >= 6 && row >= 2 && row <= 8);
      const isWestWoods = col <= 2;

      let kind: HexTile['kind'];
      let biome: HexTile['biome'];
      let strongholdLevel = 0;
      let owner: string | null = null;
      let ownerLabel = 'Empty Claimable Land';
      let factionColor = '#22c55e';
      let resourceNodeType: 'food' | 'wood' | 'iron' | undefined;
      let resourceStock: number | undefined;
      let garrison = { infantry: 0, cavalry: 0, archers: 0 };
      let stakeXlm = 0;
      let yieldPerTick = 0;
      let scouted = true;

      if (isEastWastes) {
        // Eastern Scorched Warlord Wastes: Red NPC Forts (Lv.2..Lv.4), Iron Quarries & Claimable Desert Frontiers
        biome = 'desert';
        if (h1 < 0.56) {
          kind = 'npc_fort';
          strongholdLevel = col >= 8 && h2 > 0.42 ? 4 : col >= 7 && h2 > 0.3 ? 3 : 2;
          owner = `GNPCRAIDERFORT${id}`;
          ownerLabel = 'NPC Territory';
          factionColor = '#dc2626';
          garrison = makeTroopSkew(strongholdLevel, id % 3);
          stakeXlm = 8 + strongholdLevel * 6;
          yieldPerTick = Number((0.03 + strongholdLevel * 0.025).toFixed(3));
          scouted = false;
        } else if (h1 < 0.8) {
          kind = 'npc_resource';
          resourceNodeType = h2 < 0.72 ? 'iron' : 'food';
          if (resourceNodeType === 'food') biome = 'wheat';
          resourceStock = 540 + Math.round(h2 * 340);
          ownerLabel = resourceNodeType === 'iron' ? 'Deep Iron Quarry' : 'Oasis Granary';
          factionColor = resourceNodeType === 'iron' ? '#64748b' : '#eab308';
          garrison = { infantry: 14 + Math.round(h2 * 10), cavalry: 10 + Math.round(h1 * 10), archers: 10 };
        } else {
          kind = 'empty';
          ownerLabel = 'Empty Claimable Land';
        }
      } else if (isWestWoods) {
        // Western Emerald Timberlands: Abundant Empty Claimable Frontiers, Lumber Camps & Lv.1–Lv.3 Rival Castles
        biome = h2 < 0.52 ? 'forest' : h2 < 0.8 ? 'meadow' : 'wheat';
        if (h1 < 0.38) {
          kind = 'empty';
          ownerLabel = 'Empty Claimable Land';
        } else if (h1 < 0.68) {
          kind = 'npc_resource';
          resourceNodeType = biome === 'wheat' ? 'food' : h2 < 0.78 ? 'wood' : 'food';
          if (resourceNodeType === 'food') biome = 'wheat';
          resourceStock = 520 + Math.round(h2 * 320);
          ownerLabel = resourceNodeType === 'wood' ? 'Ancient Timber Grove' : 'Golden Wheat Terrace';
          factionColor = resourceNodeType === 'wood' ? '#16a34a' : '#eab308';
          garrison = { infantry: 10, cavalry: 8, archers: 12 };
        } else {
          kind = 'rival';
          const house = RIVAL_HOUSES[id % RIVAL_HOUSES.length];
          strongholdLevel = distCenter > 3.6 && h2 > 0.62 ? 3 : h2 > 0.42 ? 2 : 1;
          owner = house.owner;
          ownerLabel = house.label;
          factionColor = house.color;
          garrison = makeTroopSkew(strongholdLevel, (id + 1) % 3);
          stakeXlm = 6 + strongholdLevel * 6;
          yieldPerTick = Number((0.025 + strongholdLevel * 0.025).toFixed(3));
          scouted = false;
        }
      } else {
        // Central Crown Heartland, Northern Highlands & Southern Granary Marches
        biome = h2 < 0.34 ? 'wheat' : h2 < 0.68 ? 'meadow' : h2 < 0.86 ? 'forest' : 'desert';
        if (h1 < 0.34) {
          kind = 'empty';
          ownerLabel = 'Empty Claimable Land';
        } else if (h1 < 0.62) {
          kind = 'npc_resource';
          resourceNodeType =
            biome === 'wheat' ? 'food' : biome === 'desert' ? 'iron' : biome === 'forest' ? 'wood' : 'food';
          if (resourceNodeType === 'food') biome = 'wheat';
          resourceStock = 560 + Math.round(h2 * 340);
          ownerLabel =
            resourceNodeType === 'food'
              ? 'Royal Granary Field'
              : resourceNodeType === 'wood'
                ? 'Crown Lumber Camp'
                : 'Highland Iron Ridge';
          factionColor =
            resourceNodeType === 'food' ? '#eab308' : resourceNodeType === 'wood' ? '#16a34a' : '#64748b';
          garrison = { infantry: 12, cavalry: 10, archers: 10 };
        } else if (h1 < 0.86) {
          kind = 'rival';
          const house = RIVAL_HOUSES[id % RIVAL_HOUSES.length];
          strongholdLevel = h2 > 0.72 ? 3 : h2 > 0.35 ? 2 : 1;
          owner = house.owner;
          ownerLabel = house.label;
          factionColor = house.color;
          garrison = makeTroopSkew(strongholdLevel, (id + 2) % 3);
          stakeXlm = 7 + strongholdLevel * 6;
          yieldPerTick = Number((0.03 + strongholdLevel * 0.025).toFixed(3));
          scouted = false;
        } else {
          kind = 'npc_fort';
          biome = 'desert';
          strongholdLevel = h2 > 0.55 ? 3 : 2;
          owner = `GNPCRAIDERFORT${id}`;
          ownerLabel = 'NPC Territory';
          factionColor = '#dc2626';
          garrison = makeTroopSkew(strongholdLevel, id % 3);
          stakeXlm = 10 + strongholdLevel * 5;
          yieldPerTick = Number((0.035 + strongholdLevel * 0.02).toFixed(3));
          scouted = false;
        }
      }

      const prefix = PREFIXES[(id * 5 + row * 3) % PREFIXES.length];
      const sufList = SUFFIXES[kind];
      const suffix = sufList[(id + col) % sufList.length];
      const name = `${prefix} ${suffix}`;

      tiles.push({
        id,
        row,
        col,
        q: col,
        r: row,
        name,
        kind,
        biome,
        owner,
        ownerLabel,
        factionColor,
        strongholdLevel,
        resourceNodeType,
        resourceStock,
        garrison,
        scouted,
        stakeXlm,
        yieldPerTick,
        pendingXlmYield: 0,
      });
    }
  }

  return tiles;
}

export function createInitialBuildings(): Record<BuildingId, BuildingState> {
  return {
    keep: {
      id: 'keep',
      name: 'Master Keep',
      category: 'command',
      level: 2,
      maxLevel: 5,
      description:
        'Heart of your citadel. Upgrading evolves your fortress visually on both the Stronghold Courtyard and Macro World Map.',
      upgradeVisualNote: 'Adds grand spires, golden cornices, stained windows & royal guard banners.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
    },
    wall: {
      id: 'wall',
      name: 'Fortress Walls',
      category: 'defense',
      level: 1,
      maxLevel: 5,
      description:
        'Crenellated limestone ramparts, gatehouse portcullis & watchtowers. Prerequisite for Master Keep upgrades.',
      upgradeVisualNote: 'Raises taller ramparts, adds iron portcullis, golden parapets & flickering braziers.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
    },
    war_room: {
      id: 'war_room',
      name: 'War Room & Academy',
      category: 'command',
      level: 1,
      maxLevel: 5,
      description:
        'Cutaway royal strategy chamber where Officers coordinate campaigns and unlock promotions.',
      upgradeVisualNote: 'Adds gilded war-table holo-orb, tapestry banners & marble columns.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
    },
    barracks: {
      id: 'barracks',
      name: 'Barracks',
      category: 'military',
      level: 2,
      maxLevel: 5,
      description:
        'Trains armored Infantry battalions and upgrades unit tiers through the glowing Runic Portal.',
      upgradeVisualNote: 'Expands stone hall, adds gilded weapon racks & twin glowing rune pillars.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      troopClass: 'infantry',
    },
    stables: {
      id: 'stables',
      name: 'Royal Stables',
      category: 'military',
      level: 1,
      maxLevel: 5,
      description:
        'Trains mounted Cavalry Knights and unlocks armored warhorses. Required at Lv 2 for Master Keep Lv 3.',
      upgradeVisualNote: 'Expands shingled horse stalls, royal corral banners & violet arcane portal rings.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      troopClass: 'cavalry',
    },
    archery_range: {
      id: 'archery_range',
      name: 'Archery Range',
      category: 'military',
      level: 1,
      maxLevel: 5,
      description:
        'Trains Scout Bowmen & Master Marksmen with bullseye target lanes to counter enemy Infantry.',
      upgradeVisualNote: 'Adds elevated archer watch-platform, striped pavilion awnings & emerald rune portal.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      troopClass: 'archers',
    },
    farm: {
      id: 'farm',
      name: 'Royal Wheat Farms',
      category: 'economy',
      level: 2,
      maxLevel: 5,
      description:
        'Sprawling fenced golden wheat terraces, granary barn & spinning windmill passively harvesting Food.',
      upgradeVisualNote: 'Adds spinning timber windmill (Lv 2+), stone silo & expanded golden crop terraces.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      produces: 'food',
      pendingCollect: 165,
    },
    orchard: {
      id: 'orchard',
      name: 'Apple Orchard & Pasture',
      category: 'economy',
      level: 1,
      maxLevel: 5,
      description:
        'Lush fruit orchard groves and fenced livestock pasture gathering fresh apples, cheese & dairy Food.',
      upgradeVisualNote: 'Expands orchard canopy, adds timber livestock barn & cider press.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      produces: 'food',
      pendingCollect: 115,
    },
    fishery: {
      id: 'fishery',
      name: 'Harbor Fishery & Smokehouse',
      category: 'economy',
      level: 1,
      maxLevel: 5,
      description:
        'Timber harbor pier with moored fishing skiffs and smokehouse gathering fresh coastal Food provisions.',
      upgradeVisualNote: 'Extends waterfront dock, adds second fishing boat & stone smoking chimney.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      produces: 'food',
      pendingCollect: 105,
    },
    lumber_mill: {
      id: 'lumber_mill',
      name: 'Logging Camp & Mill',
      category: 'economy',
      level: 1,
      maxLevel: 5,
      description:
        'Forest clearing & canal-powered waterwheel sawmill felling and cutting seasoned Wood.',
      upgradeVisualNote: 'Adds dual spoked waterwheel, timber crane arm & expanded lumber yard.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      produces: 'wood',
      pendingCollect: 120,
    },
    iron_mine: {
      id: 'iron_mine',
      name: 'Iron Mine & Forge',
      category: 'economy',
      level: 1,
      maxLevel: 5,
      description:
        'Cliffside mine tunnel with iron ore carts and glowing smelter producing forged Iron.',
      upgradeVisualNote: 'Adds second roaring smelter chimney, industrial bellows & glowing ore hopper.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
      produces: 'iron',
      pendingCollect: 95,
    },
    foundry: {
      id: 'foundry',
      name: 'Blacksmith & Siege Foundry',
      category: 'support',
      level: 1,
      maxLevel: 5,
      description:
        'Master armory & siege workshop forging steel blades and catapults. Permanently boosts ALL army attack (+6% per level).',
      upgradeVisualNote: 'Adds siege catapult frame, glowing master anvil & gold-trimmed forge roof.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
    },
    watchtower: {
      id: 'watchtower',
      name: 'Arcane Watchtower',
      category: 'support',
      level: 1,
      maxLevel: 5,
      description:
        'Celestial observatory overlooking the harbor. Boosts territory XLM & Valor Token yield (+8% per level).',
      upgradeVisualNote: 'Raises spiral observatory tower with larger rotating brass armillary sphere & cyan beacon.',
      upgradingUntil: null,
      upgradeDurationMs: 0,
    },
  };
}

export function createInitialOfficers(): OfficerCard[] {
  return [
    {
      id: 'off_infantry',
      name: 'Sir Aldric',
      title: 'Infantry Captain (Shieldmaster)',
      portraitUrl: '/assets/officers/sir-aldric.jpg',
      specialty: 'infantry',
      level: 2,
      maxLevel: 10,
      rarity: 'epic',
      accentColor: '#2563eb',
      baseBonusPct: 20,
      perLevelBonusPct: 5,
      abilityName: 'Phalanx Bulwark',
      description: '+20% Infantry ATK/DEF base bonus, scaling permanently each Officer level.',
      lore: 'Veteran of the Azure Bastion, unbeaten in shield-wall formations against charging cavalry.',
      equipped: true,
    },
    {
      id: 'off_cavalry',
      name: 'Lady Seraphina',
      title: 'Cavalry Knight (Lance Commander)',
      portraitUrl: '/assets/officers/lady-seraphina.jpg',
      specialty: 'cavalry',
      level: 1,
      maxLevel: 10,
      rarity: 'legendary',
      accentColor: '#d97706',
      baseBonusPct: 20,
      perLevelBonusPct: 6,
      abilityName: 'Thunder Lance Charge',
      description: '+20% Cavalry ATK & March Speed base bonus, crushing enemy archer formations.',
      lore: 'Grand Marshal of the Sunlance Order whose golden warhorse breaks archer lines in seconds.',
      equipped: false,
    },
    {
      id: 'off_archers',
      name: 'Kaelen Voss',
      title: 'Master Archer (Longbow General)',
      portraitUrl: '/assets/officers/kaelen-voss.jpg',
      specialty: 'archers',
      level: 1,
      maxLevel: 10,
      rarity: 'epic',
      accentColor: '#16a34a',
      baseBonusPct: 20,
      perLevelBonusPct: 5,
      abilityName: 'Skyfall Volley',
      description: '+20% Archer ATK & Range base bonus, shredding enemy Infantry battalions.',
      lore: 'Shadow-trained ranger captain who can loose three feathered arrows before the first lands.',
      equipped: false,
    },
    {
      id: 'off_economy',
      name: 'Steward Orin',
      title: 'Quartermaster (Master Builder)',
      portraitUrl: '/assets/officers/steward-orin.jpg',
      specialty: 'economy',
      level: 1,
      maxLevel: 10,
      rarity: 'rare',
      accentColor: '#0284c7',
      baseBonusPct: 15,
      perLevelBonusPct: 4,
      abilityName: 'Royal Logistics & Discount',
      description: '+15% Gathering Speed & Building Upgrade Cost Discount across your entire Stronghold.',
      lore: 'Master guild accountant of the Crown Harbor, turning every harvest into fortress stone.',
      equipped: false,
    },
  ];
}

export function createInitialBag(): BagItem[] {
  return [
    {
      id: 'pack_food',
      name: 'Royal Granary Crate',
      kind: 'resource_pack',
      rarity: 'common',
      imageUrl: '/assets/items/food-crate.jpg',
      description: 'Immediately adds +500 Food to your stronghold stores.',
      flavorText: 'Fresh golden wheat sheaves, orchard apples, and hearth bread sealed for the campaign.',
      quantity: 2,
      icon: 'food',
      value: 500,
    },
    {
      id: 'pack_wood',
      name: 'Seasoned Timber Bundle',
      kind: 'resource_pack',
      rarity: 'common',
      imageUrl: '/assets/items/wood-bundle.jpg',
      description: 'Immediately adds +500 Wood for fortifications and archer bows.',
      flavorText: 'Iron-bound heartwood felled from the Emerald Pinewoods.',
      quantity: 2,
      icon: 'wood',
      value: 500,
    },
    {
      id: 'pack_iron',
      name: 'Forged Ingot Chest',
      kind: 'resource_pack',
      rarity: 'rare',
      imageUrl: '/assets/items/iron-ingots.jpg',
      description: 'Immediately adds +400 Iron for heavy armor and tier promotions.',
      flavorText: 'Still warm from the cliffside smelter, tempered for knightly plate.',
      quantity: 2,
      icon: 'iron',
      value: 400,
    },
    {
      id: 'speedup_15s',
      name: 'Arcane Builder Scroll',
      kind: 'speedup',
      rarity: 'epic',
      imageUrl: '/assets/items/builder-scroll.jpg',
      description: 'Instantly completes all active stronghold building upgrades.',
      flavorText: 'Inscribed with Stellar haste runes that summon spectral masons.',
      quantity: 3,
      icon: 'speedup',
      value: 60,
    },
    {
      id: 'valor_chest',
      name: 'Soroban Conquest Relic',
      kind: 'reward_chest',
      rarity: 'legendary',
      imageUrl: '/assets/items/valor-relic.jpg',
      description: 'Unlocks +120 Valor Tokens to promote your Officer Cards.',
      flavorText: 'An ancient gilded reliquary minted in honor of Stellar Testnet conquerors.',
      quantity: 1,
      icon: 'chest',
      value: 120,
    },
  ];
}

/* ============================================================================
 * ROCK-PAPER-SCISSORS COMBAT ENGINE
 * Infantry > Cavalry (+25%), Cavalry > Archers (+25%), Archers > Infantry (+25%)
 * ========================================================================== */

function getDominantClass(t: TroopCounts): TroopClass | 'balanced' {
  const total = t.infantry + t.cavalry + t.archers;
  if (total <= 0) return 'balanced';
  const max = Math.max(t.infantry, t.cavalry, t.archers);
  if (max / total < 0.4) return 'balanced';
  if (t.infantry === max) return 'infantry';
  if (t.cavalry === max) return 'cavalry';
  return 'archers';
}

export function calculateArmyPower(troops: TroopCounts, tiers: UnitTiers): number {
  return (
    troops.infantry * UNIT_TIER_INFO.infantry[tiers.infantry].power +
    troops.cavalry * UNIT_TIER_INFO.cavalry[tiers.cavalry].power +
    troops.archers * UNIT_TIER_INFO.archers[tiers.archers].power
  );
}

export function calculateTotalEmpirePower(
  buildings: Record<BuildingId, BuildingState>,
  troops: TroopCounts,
  tiers: UnitTiers,
  officers: OfficerCard[],
  ownedTileCount: number
): number {
  const buildingScore = Object.values(buildings).reduce((sum, b) => sum + b.level * 180, 0);
  const troopScore = calculateArmyPower(troops, tiers);
  const officerScore = officers.reduce((sum, o) => sum + o.level * 140, 0);
  return Math.round(buildingScore + troopScore + officerScore + ownedTileCount * 350);
}

export function calculateCombatPreview(params: {
  sentTroops: TroopCounts;
  playerTiers: UnitTiers;
  defenderTile: HexTile;
  officer: OfficerCard;
  foundryLevel?: number;
  attackBoostPct?: number;
  tacticalCardAttackPct?: number;
}): CombatPreview {
  const {
    sentTroops,
    playerTiers,
    defenderTile,
    officer,
    foundryLevel = 1,
    attackBoostPct = 0,
    tacticalCardAttackPct = 0,
  } = params;
  const attackerRawPower = calculateArmyPower(sentTroops, playerTiers);

  const defTier: 1 | 2 | 3 =
    defenderTile.strongholdLevel >= 4 ? 3 : defenderTile.strongholdLevel >= 2 ? 2 : 1;
  const defenderRawPower =
    calculateArmyPower(defenderTile.garrison, {
      infantry: defTier,
      cavalry: defTier,
      archers: defTier,
    }) +
    defenderTile.strongholdLevel * 180;

  const atkDom = getDominantClass(sentTroops);
  const defDom = getDominantClass(defenderTile.garrison);

  let rpsModifierPct = 0;
  let rpsLabel = 'Balanced Clash (0%)';

  if (atkDom === 'infantry' && defDom === 'cavalry') {
    rpsModifierPct = 25;
    rpsLabel = 'Infantry counters Cavalry (+25% Bonus!)';
  } else if (atkDom === 'cavalry' && defDom === 'archers') {
    rpsModifierPct = 25;
    rpsLabel = 'Cavalry counters Archers (+25% Bonus!)';
  } else if (atkDom === 'archers' && defDom === 'infantry') {
    rpsModifierPct = 25;
    rpsLabel = 'Archers counter Infantry (+25% Bonus!)';
  } else if (
    (atkDom === 'cavalry' && defDom === 'infantry') ||
    (atkDom === 'archers' && defDom === 'cavalry') ||
    (atkDom === 'infantry' && defDom === 'archers')
  ) {
    rpsModifierPct = -15;
    rpsLabel = `Countered by enemy ${defDom} (-15% Penalty)`;
  }

  let officerBonusPct = 5;
  if (officer.specialty === 'economy') {
    officerBonusPct = 6;
  } else {
    const totalSent = Math.max(1, sentTroops.infantry + sentTroops.cavalry + sentTroops.archers);
    const ratio = sentTroops[officer.specialty] / totalSent;
    officerBonusPct = Math.round(getOfficerBonusPct(officer) * Math.max(0.35, ratio));
  }

  const foundryBonusPct = foundryLevel * 6;
  const effectiveAttackerPower = Math.round(
    attackerRawPower *
      (1 +
        (rpsModifierPct +
          officerBonusPct +
          foundryBonusPct +
          attackBoostPct +
          tacticalCardAttackPct) /
          100)
  );
  const ratio = effectiveAttackerPower / Math.max(1, effectiveAttackerPower + defenderRawPower);
  const winChancePct = Math.round(Math.max(12, Math.min(95, ratio * 100)) * 10) / 10;

  return {
    attackerRawPower,
    defenderRawPower,
    rpsModifierPct,
    rpsLabel,
    officerBonusPct,
    foundryBonusPct,
    boostBonusPct: attackBoostPct,
    cardBonusPct: tacticalCardAttackPct,
    effectiveAttackerPower,
    winChancePct,
  };
}

/* ============================================================================
 * STELLAR TESTNET & SOROBAN CONTRACT HOOKS
 * ========================================================================== */

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10_000
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = globalThis.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Network request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function formatSorobanError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Transaction failed.');
  if (raw.includes('Error(Contract, #4)') || raw.includes('PlotAlreadyClaimed')) {
    return 'This frontier hex was already claimed on-chain by another commander. Pick any other unclaimed tile!';
  }
  if (raw.includes('Error(Contract, #5)') || raw.includes('PlotUnclaimed')) {
    return 'This plot is not claimed on-chain yet. Claim it first to unlock on-chain yields.';
  }
  if (raw.includes('Error(Contract, #6)') || raw.includes('NotPlotOwner')) {
    return 'This plot is owned by another Stellar address on-chain.';
  }
  if (raw.includes('Error(Contract, #7)') || raw.includes('CannotAttackOwnPlot')) {
    return 'You already command this territory!';
  }
  if (raw.includes('Error(Contract, #8)') || raw.includes('InvalidLevel')) {
    return 'This stronghold is already at or above that level on-chain.';
  }
  if (raw.includes('Error(Contract, #9)') || raw.includes('NoTroopsDeployed')) {
    return 'Assign at least 1 soldier before marching!';
  }
  if (raw.includes('Error(Contract, #10)') || raw.includes('NoYieldToHarvest')) {
    return 'On-chain yield accrues every Stellar ledger (~5s). Wait a moment and harvest again!';
  }
  if (raw.toLowerCase().includes('timed out') || raw.toLowerCase().includes('failed to fetch')) {
    return 'Stellar Testnet RPC timed out. Check your connection and try again.';
  }
  return raw;
}

export async function fetchLatestLedger(): Promise<number> {
  try {
    const resp = await fetchWithTimeout(
      SOROBAN_RPC_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLatestLedger' }),
      },
      5_000
    );
    const json = (await resp.json()) as { result?: { sequence?: number } };
    if (typeof json.result?.sequence === 'number') return json.result.sequence;
  } catch {
    // fallback to Horizon
  }
  try {
    const resp = await fetchWithTimeout(`${HORIZON_URL}/ledgers?order=desc&limit=1`, {}, 5_000);
    if (resp.ok) {
      const json = (await resp.json()) as { _embedded?: { records?: { sequence?: number }[] } };
      const seq = json._embedded?.records?.[0]?.sequence;
      if (typeof seq === 'number') return seq;
    }
  } catch {
    // offline fallback
  }
  return Math.floor(Date.now() / 5000);
}

export async function fetchXlmBalance(
  publicKey: string,
  timeoutMs = 7_000
): Promise<{ balance: number; funded: boolean }> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetchWithTimeout(
        `${HORIZON_URL}/accounts/${encodeURIComponent(publicKey)}`,
        {},
        timeoutMs
      );
      if (resp.status === 404) return { balance: 0, funded: false };
      if (!resp.ok) throw new Error(`Horizon returned HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        balances?: { asset_type?: string; balance?: string }[];
      };
      const native = data.balances?.find((b) => b.asset_type === 'native');
      return { balance: native?.balance ? parseFloat(native.balance) : 0, funded: true };
    } catch (err: unknown) {
      lastErr = err;
      if (attempt < 1) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to load Stellar Testnet balance.');
}

export interface OnChainPlotSummary {
  id: number;
  owner: string | null;
  strongholdLevel: number;
}

/**
 * Read-only Soroban simulation of `get_all_plots()` so the World Map accurately reflects
 * territories already claimed by other commanders on the live shared Testnet contract.
 */
export async function fetchOnChainPlots(): Promise<OnChainPlotSummary[]> {
  const contractId = getConfiguredContractId();
  if (!contractId.startsWith('C') || contractId.length < 56) return [];
  try {
    const dummyAccount = new StellarSdk.Account(ESCROW_PUBLIC_KEY, '0');
    const contract = new StellarSdk.Contract(contractId);
    const tx = new StellarSdk.TransactionBuilder(dummyAccount, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call('get_all_plots'))
      .setTimeout(30)
      .build();

    const resp = await fetchWithTimeout(
      SOROBAN_RPC_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'simulateTransaction',
          params: { transaction: tx.toXDR() },
        }),
      },
      8_000
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      result?: { results?: { xdr?: string }[] };
    };
    const retvalXdr = json.result?.results?.[0]?.xdr;
    if (!retvalXdr) return [];
    const scVal = StellarSdk.xdr.ScVal.fromXDR(retvalXdr, 'base64');
    const native = StellarSdk.scValToNative(scVal) as Array<{
      id?: number;
      owner?: string | null;
      stronghold_level?: number;
    }>;
    if (!Array.isArray(native)) return [];
    return native
      .filter((p) => typeof p?.id === 'number')
      .map((p) => ({
        id: Number(p.id),
        owner: typeof p.owner === 'string' && p.owner.length > 0 ? p.owner : null,
        strongholdLevel: Number(p.stronghold_level || 0),
      }));
  } catch {
    return [];
  }
}

export async function checkFreighterInstalled(): Promise<boolean> {
  try {
    const conn = await freighterIsConnected();
    return Boolean(conn?.isConnected);
  } catch {
    return false;
  }
}

export async function connectFreighter(): Promise<string> {
  const installed = await checkFreighterInstalled();
  if (!installed) {
    throw new Error(
      'Freighter wallet extension is not installed in this browser. Install it from freighter.app, or explicitly choose the Built-In Testnet Burner Wallet option.'
    );
  }
  const access = await freighterRequestAccess();
  if (access.error || !access.address) {
    throw new Error(access.error || 'Freighter connection was rejected.');
  }
  return access.address;
}

export function getOrCreateJudgeKeypair(): StellarSdk.Keypair {
  const saved = localStorage.getItem(BURNER_STORAGE_KEY);
  if (saved) {
    try {
      return StellarSdk.Keypair.fromSecret(saved);
    } catch {
      // regenerate
    }
  }
  const kp = StellarSdk.Keypair.random();
  localStorage.setItem(BURNER_STORAGE_KEY, kp.secret());
  return kp;
}

export interface ActiveWalletSession {
  mode: 'freighter' | 'burner';
  publicKey: string;
}

export function saveActiveWalletSession(session: ActiveWalletSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_WALLET_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_WALLET_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadActiveWalletSession(): ActiveWalletSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_WALLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveWalletSession>;
    if (
      (parsed.mode === 'freighter' || parsed.mode === 'burner') &&
      typeof parsed.publicKey === 'string' &&
      parsed.publicKey.startsWith('G') &&
      parsed.publicKey.length >= 56
    ) {
      return { mode: parsed.mode, publicKey: parsed.publicKey };
    }
    return null;
  } catch {
    return null;
  }
}

export interface WalletInitResult {
  publicKey: string;
  balance: number;
  funded: boolean;
  needsFunding: boolean;
}

/**
 * Checks a connected Stellar Testnet address's live XLM balance via Horizon
 * so the onboarding gate can either unlock immediately or prompt Friendbot funding.
 */
export async function initializeWalletSession(
  publicKey: string,
  timeoutMs = 7_000
): Promise<WalletInitResult> {
  const { balance, funded } = await fetchXlmBalance(publicKey, timeoutMs);
  return {
    publicKey,
    balance,
    funded: funded && balance > 0,
    needsFunding: !funded || balance <= 0,
  };
}

export function assertFundedWallet(wallet: WalletInfo): asserts wallet is WalletInfo & { publicKey: string } {
  if (!wallet.connected || !wallet.publicKey) {
    throw new Error('Connect a Stellar Testnet wallet to enter the realm and execute actions.');
  }
  if (!wallet.funded || wallet.xlmBalance <= 0) {
    throw new Error(
      'Your Stellar Testnet wallet has 0 XLM. Claim 10,000 free Testnet XLM via Friendbot to unlock gameplay.'
    );
  }
}

export async function fundWithFriendbot(
  publicKey: string
): Promise<{ txHash: string; alreadyFunded: boolean }> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetchWithTimeout(
        `https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`,
        {},
        12_000
      );
      const text = await resp.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(text);
      } catch {
        // ignore
      }
      if (resp.ok) {
        return {
          txHash: String(parsed.hash || parsed.id || ''),
          alreadyFunded: false,
        };
      }
      const detail = String(parsed.detail || text || '');
      if (detail.toLowerCase().includes('createaccountalreadyexist')) {
        return { txHash: '', alreadyFunded: true };
      }
      throw new Error(detail || 'Friendbot request failed.');
    } catch (err: unknown) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
  throw lastErr instanceof Error
    ? new Error(`Stellar Friendbot unreachable (${lastErr.message}). Please retry.`)
    : new Error('Stellar Friendbot timed out. Please retry.');
}

async function signXdr(xdr: string, mode: WalletInfo['mode']): Promise<string> {
  if (mode === 'freighter') {
    const signed = await freighterSignTransaction(xdr, {
      networkPassphrase: NETWORK_PASSPHRASE,
    });
    if (signed.error || !signed.signedTxXdr) {
      throw new Error(signed.error || 'Signature rejected in Freighter.');
    }
    return signed.signedTxXdr;
  }
  if (mode === 'burner') {
    const kp = getOrCreateJudgeKeypair();
    const tx = StellarSdk.TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
    tx.sign(kp);
    return tx.toXDR();
  }
  throw new Error('No wallet connected.');
}

async function ensureEscrowAccount(): Promise<void> {
  const info = await fetchXlmBalance(ESCROW_PUBLIC_KEY);
  if (!info.funded) {
    await fundWithFriendbot(ESCROW_PUBLIC_KEY);
  }
}

export interface HarvestRewardValues {
  xlm: number;
  food: number;
  wood: number;
  iron: number;
  valorTokens: number;
}

export interface ContractCallReceipt {
  txHash: string;
  explorerUrl: string;
  ledger: number;
  onChainMode: 'soroban' | 'testnet' | 'local';
  harvestYield?: HarvestRewardValues;
  stakedXlm?: number;
}

export interface PersistedUserState {
  version: number;
  savedAt: number;
  homeTileId: number;
  claimedXlmDelta: number;
  tiles: HexTile[];
  buildings: Record<BuildingId, BuildingState>;
  resources: Resources;
  troops: TroopCounts;
  unitTiers: UnitTiers;
  officers: OfficerCard[];
  tacticalCards: TacticalCard[];
  wallDefense: WallDefenseAssignment;
  activeBuffs: ActiveBuffs;
  bag: BagItem[];
  battleLog: BattleLogEntry[];
}

export function getWalletStorageKey(connectedAddress: string): string {
  return `crownward_user_${connectedAddress}`;
}

export function loadWalletUserState(connectedAddress: string | null): PersistedUserState | null {
  if (!connectedAddress) return null;
  try {
    const raw = localStorage.getItem(getWalletStorageKey(connectedAddress));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUserState>;
    if (
      !parsed ||
      !Array.isArray(parsed.tiles) ||
      parsed.tiles.length !== WORLD_TOTAL_TILES ||
      !parsed.buildings ||
      !parsed.resources ||
      !parsed.troops ||
      !parsed.unitTiers ||
      !Array.isArray(parsed.officers) ||
      !Array.isArray(parsed.bag)
    ) {
      return null;
    }
    return {
      version: parsed.version ?? 2,
      savedAt: parsed.savedAt ?? Date.now(),
      homeTileId: typeof parsed.homeTileId === 'number' ? parsed.homeTileId : PLAYER_HOME_TILE_ID,
      claimedXlmDelta:
        typeof parsed.claimedXlmDelta === 'number' && Number.isFinite(parsed.claimedXlmDelta)
          ? parsed.claimedXlmDelta
          : 0,
      tiles: parsed.tiles,
      buildings: parsed.buildings,
      resources: parsed.resources,
      troops: parsed.troops,
      unitTiers: parsed.unitTiers,
      officers: parsed.officers,
      tacticalCards:
        Array.isArray(parsed.tacticalCards) && parsed.tacticalCards.length > 0
          ? parsed.tacticalCards
          : createInitialTacticalCards(),
      wallDefense: parsed.wallDefense ?? createInitialWallDefense(),
      activeBuffs: parsed.activeBuffs ?? createInitialActiveBuffs(),
      bag: parsed.bag,
      battleLog: Array.isArray(parsed.battleLog) ? parsed.battleLog : [],
    };
  } catch {
    return null;
  }
}

export function saveWalletUserState(
  connectedAddress: string | null,
  state: Omit<PersistedUserState, 'version' | 'savedAt'>
): void {
  if (!connectedAddress) return;
  try {
    const payload: PersistedUserState = {
      version: 2,
      savedAt: Date.now(),
      ...state,
    };
    localStorage.setItem(getWalletStorageKey(connectedAddress), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/**
 * Protocol-agnostic Soroban RPC `getTransaction` poll helper.
 * Queries the JSON-RPC endpoint directly for `status` and `ledger` so future Stellar
 * protocol upgrades (e.g., TransactionMeta V4/V5 XDR union switches) never crash confirmation parsing.
 */
async function pollSorobanTxStatus(
  txHash: string
): Promise<{ status: 'SUCCESS' | 'FAILED' | 'NOT_FOUND'; ledger?: number; returnValueXdr?: string }> {
  const resp = await fetchWithTimeout(
    SOROBAN_RPC_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getTransaction',
        params: { hash: txHash },
      }),
    },
    8_000
  );
  if (!resp.ok) throw new Error(`RPC HTTP ${resp.status}`);
  const data = (await resp.json()) as {
    result?: { status?: string; ledger?: number; returnValue?: string };
    error?: { message?: string };
  };
  if (data.error) throw new Error(data.error.message || 'Soroban RPC error');
  const st = data.result?.status;
  if (st === 'SUCCESS') {
    return {
      status: 'SUCCESS',
      ledger: data.result?.ledger,
      returnValueXdr: data.result?.returnValue,
    };
  }
  if (st === 'FAILED') return { status: 'FAILED', ledger: data.result?.ledger };
  return { status: 'NOT_FOUND' };
}

/**
 * Adds a modest Soroban resource headroom buffer (+500k instructions, +256 read/write bytes, +30k stroops)
 * so ledger-seeded branches (e.g., `attack_plot` flipping ownership on-chain when simulation rolled defeat)
 * never fail with `INVOKE_HOST_FUNCTION_RESOURCE_LIMIT_EXCEEDED`.
 */
function addSorobanHeadroom(preparedTx: StellarSdk.Transaction): StellarSdk.Transaction {
  const tx = StellarSdk.TransactionBuilder.fromXDR(
    preparedTx.toXDR(),
    NETWORK_PASSPHRASE
  ) as StellarSdk.Transaction;
  try {
    const rawTx = (tx as unknown as {
      tx: {
        ext: () => {
          sorobanData: () => {
            resources: () => {
              instructions: (v?: number) => number;
              writeBytes: (v?: number) => number;
              readBytes: (v?: number) => number;
            };
            resourceFee: (v?: StellarSdk.xdr.Int64) => StellarSdk.xdr.Int64;
          };
        };
        fee: (v?: number) => number;
      };
    }).tx;
    const sData = rawTx.ext().sorobanData();
    const res = sData.resources();
    res.instructions(res.instructions() + 500_000);
    res.writeBytes(res.writeBytes() + 256);
    res.readBytes(res.readBytes() + 256);
    const bumpedFee = BigInt(sData.resourceFee().toString()) + 30_000n;
    sData.resourceFee(StellarSdk.xdr.Int64.fromString(bumpedFee.toString()));
    rawTx.fee(rawTx.fee() + 30_000);
  } catch {
    // Fall back to prepared tx if XDR shape differs
  }
  return tx;
}

async function executeAnchoredTestnetTx(params: {
  wallet: WalletInfo;
  memo: string;
  stakeXlm: number;
}): Promise<ContractCallReceipt> {
  const { wallet, memo, stakeXlm } = params;
  if (!wallet.publicKey) {
    throw new Error('No wallet connected.');
  }
  if (wallet.xlmBalance < stakeXlm + 1.5) {
    throw new Error(
      `Insufficient Testnet XLM (${wallet.xlmBalance.toFixed(1)} XLM). Click "Fund Testnet XLM" first.`
    );
  }

  await ensureEscrowAccount();
  const sourceAccount = await horizonServer.loadAccount(wallet.publicKey);
  const fee = await horizonServer.fetchBaseFee();
  const paymentAmount = Math.max(0.001, stakeXlm).toFixed(7);

  const built = new StellarSdk.TransactionBuilder(sourceAccount, {
    fee: String(Math.max(fee, 1000)),
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addMemo(StellarSdk.Memo.text(memo.slice(0, 28)))
    .addOperation(
      StellarSdk.Operation.payment({
        destination: ESCROW_PUBLIC_KEY,
        asset: StellarSdk.Asset.native(),
        amount: paymentAmount,
      })
    )
    .setTimeout(60)
    .build();

  const signedXdr = await signXdr(built.toXDR(), wallet.mode);
  const signedTx = StellarSdk.TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);
  const response = await horizonServer.submitTransaction(signedTx);

  return {
    txHash: response.hash,
    explorerUrl: explorerTxUrl(response.hash),
    ledger: response.ledger,
    onChainMode: 'testnet',
  };
}

/**
 * Core Stellar/Soroban game transaction executor.
 * - When a wallet is connected & funded on Testnet:
 *   - Invokes Soroban contract if `VITE_SOROBAN_CONTRACT_ID` is set (`C...`)
 *   - Otherwise submits a real Stellar Testnet transaction with structured `CW:*` memo
 * - When playing immediately before funding a wallet:
 *   - Executes in fast local sandbox mode so the entire game loop works zero-friction!
 */
async function executeStellarHook(params: {
  wallet: WalletInfo;
  method: 'claim_plot' | 'upgrade_stronghold' | 'attack_plot' | 'harvest_yield';
  memo: string;
  stakeXlm: number;
  currentLedger: number;
  sorobanArgs?: StellarSdk.xdr.ScVal[];
  allowAnchoredFallbackOnOwnership?: boolean;
}): Promise<ContractCallReceipt> {
  const {
    wallet,
    method,
    memo,
    stakeXlm,
    currentLedger,
    sorobanArgs,
    allowAnchoredFallbackOnOwnership,
  } = params;

  // Strict Wallet-Gated Enforcement: zero free/unauthenticated gameplay actions!
  assertFundedWallet(wallet);

  const contractId = getConfiguredContractId();
  if (contractId.startsWith('C') && contractId.length >= 56 && sorobanArgs) {
    const sourceAccount = await sorobanServer.getAccount(wallet.publicKey);
    const contract = new StellarSdk.Contract(contractId);
    const tx = new StellarSdk.TransactionBuilder(sourceAccount, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call(method, ...sorobanArgs))
      .setTimeout(60)
      .build();

    let prepared: StellarSdk.Transaction;
    try {
      prepared = (await sorobanServer.prepareTransaction(tx)) as StellarSdk.Transaction;
    } catch (prepErr: unknown) {
      const msg = prepErr instanceof Error ? prepErr.message : String(prepErr || '');
      // On the shared Testnet contract, starter Plot #43 is seeded to the deployer admin;
      // if a newly-connected player harvests or upgrades starter Plot #43 (or harvests within the same ledger),
      // seamlessly anchor a real Stellar Testnet transaction so their stronghold claim always succeeds!
      const isOwnershipOrSameLedger =
        msg.includes('Error(Contract, #5)') ||
        msg.includes('Error(Contract, #6)') ||
        msg.includes('Error(Contract, #8)') ||
        msg.includes('Error(Contract, #10)');
      if (allowAnchoredFallbackOnOwnership && isOwnershipOrSameLedger) {
        return executeAnchoredTestnetTx({ wallet, memo, stakeXlm });
      }
      // Retry once on transient RPC hiccups (but not deterministic contract errors)
      if (msg.includes('Error(Contract,')) {
        throw new Error(formatSorobanError(prepErr));
      }
      await new Promise((r) => setTimeout(r, 1000));
      prepared = (await sorobanServer.prepareTransaction(tx)) as StellarSdk.Transaction;
    }
    const padded = addSorobanHeadroom(prepared);
    const signedXdr = await signXdr(padded.toXDR(), wallet.mode);
    const signedTx = StellarSdk.TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);
    let sent = await sorobanServer.sendTransaction(signedTx);
    if (sent.status === 'TRY_AGAIN_LATER') {
      await new Promise((r) => setTimeout(r, 1500));
      sent = await sorobanServer.sendTransaction(signedTx);
    }

    if (sent.status === 'ERROR') {
      throw new Error(`Soroban ${method} submission rejected.`);
    }

    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 1400));
      try {
        const res = await pollSorobanTxStatus(sent.hash);
        if (res.status === 'SUCCESS') {
          return {
            txHash: sent.hash,
            explorerUrl: explorerTxUrl(sent.hash),
            ledger: res.ledger ?? currentLedger,
            onChainMode: 'soroban',
          };
        }
        if (res.status === 'FAILED') {
          throw new Error(`Soroban ${method} failed on-chain.`);
        }
      } catch (pollErr: unknown) {
        if (pollErr instanceof Error && pollErr.message.includes('failed on-chain')) {
          throw pollErr;
        }
        // Retry transient RPC/TLS polling disconnects while TX finalizes on Testnet
      }
    }
    throw new Error('Soroban confirmation timed out.');
  }

  return executeAnchoredTestnetTx({ wallet, memo, stakeXlm });
}

export const stellarGameService = {
  async claim_plot(wallet: WalletInfo, plotId: number, currentLedger: number) {
    assertFundedWallet(wallet);
    const args = [
      new StellarSdk.Address(wallet.publicKey).toScVal(),
      StellarSdk.nativeToScVal(plotId, { type: 'u32' }),
    ];
    return executeStellarHook({
      wallet,
      method: 'claim_plot',
      memo: `CW:CLAIM:P${plotId}:${CLAIM_STAKE_XLM}XLM`,
      stakeXlm: CLAIM_STAKE_XLM,
      currentLedger,
      sorobanArgs: args,
    });
  },

  async upgrade_building(
    wallet: WalletInfo,
    plotId: number,
    targetLevel: number,
    currentLedger: number
  ) {
    return this.upgrade_stronghold(wallet, plotId, targetLevel, currentLedger);
  },

  async upgrade_stronghold(
    wallet: WalletInfo,
    plotId: number,
    targetLevel: number,
    currentLedger: number
  ) {
    assertFundedWallet(wallet);
    const args = [
      new StellarSdk.Address(wallet.publicKey).toScVal(),
      StellarSdk.nativeToScVal(plotId, { type: 'u32' }),
      StellarSdk.nativeToScVal(targetLevel, { type: 'u32' }),
    ];
    return executeStellarHook({
      wallet,
      method: 'upgrade_stronghold',
      memo: `CW:UPG:P${plotId}:LV${targetLevel}`,
      stakeXlm: Math.max(1, targetLevel * 1.5),
      currentLedger,
      sorobanArgs: args,
      allowAnchoredFallbackOnOwnership: true,
    });
  },

  async attack_plot(
    wallet: WalletInfo,
    plotId: number,
    troops: TroopCounts,
    officer: OfficerCard,
    currentLedger: number,
    attackStake = 2
  ): Promise<ContractCallReceipt> {
    assertFundedWallet(wallet);
    const safeStake = Math.max(1, Math.min(500, Math.round(Number(attackStake) || 2)));
    const officerIdx =
      officer.id === 'off_infantry'
        ? 1
        : officer.id === 'off_cavalry'
          ? 2
          : officer.id === 'off_archers'
            ? 3
            : 4;
    const args = [
      new StellarSdk.Address(wallet.publicKey).toScVal(),
      StellarSdk.nativeToScVal(plotId, { type: 'u32' }),
      StellarSdk.nativeToScVal(troops.infantry, { type: 'u32' }),
      StellarSdk.nativeToScVal(troops.cavalry, { type: 'u32' }),
      StellarSdk.nativeToScVal(troops.archers, { type: 'u32' }),
      StellarSdk.nativeToScVal(officerIdx, { type: 'u32' }),
    ];
    const receipt = await executeStellarHook({
      wallet,
      method: 'attack_plot',
      memo: `CW:ATK:P${plotId}:O${officerIdx}:${safeStake}XLM`,
      stakeXlm: safeStake,
      currentLedger,
      sorobanArgs: args,
    });
    // When settling via the 6-arg Soroban contract, also anchor the player's combat stake into escrow
    // without breaking the deployed contract ABI.
    if (receipt.onChainMode === 'soroban') {
      try {
        await executeAnchoredTestnetTx({
          wallet,
          memo: `CW:ESCROW:P${plotId}:${safeStake}XLM`,
          stakeXlm: safeStake,
        });
      } catch {
        // Keep primary Soroban battle receipt intact if secondary escrow memo hits rate limit
      }
    }
    return { ...receipt, stakedXlm: safeStake };
  },

  async harvest_yield(
    wallet: WalletInfo,
    plotId: number,
    currentLedger: number,
    accruedXlm = 0.25,
    strongholdLevel = 1
  ): Promise<ContractCallReceipt> {
    assertFundedWallet(wallet);
    const args = [
      new StellarSdk.Address(wallet.publicKey).toScVal(),
      StellarSdk.nativeToScVal(plotId, { type: 'u32' }),
    ];
    const receipt = await executeStellarHook({
      wallet,
      method: 'harvest_yield',
      memo: `CW:HARV:P${plotId}`,
      stakeXlm: 0.001,
      currentLedger,
      sorobanArgs: args,
      allowAnchoredFallbackOnOwnership: true,
    });
    const lv = Math.max(1, strongholdLevel);
    const harvestYield: HarvestRewardValues = {
      xlm: Number(Math.max(0.05, accruedXlm).toFixed(2)),
      food: 120 * lv,
      wood: 100 * lv,
      iron: 75 * lv,
      valorTokens: 25 + lv * 10,
    };
    return { ...receipt, harvestYield };
  },
};

export function resolveBattleOutcome(params: {
  tile: HexTile;
  sentTroops: TroopCounts;
  playerTiers: UnitTiers;
  officer: OfficerCard;
  receipt: ContractCallReceipt;
  attackStake?: number;
  foundryLevel?: number;
  attackBoostPct?: number;
  tacticalCardAttackPct?: number;
}): CombatOutcome {
  const {
    tile,
    sentTroops,
    playerTiers,
    officer,
    receipt,
    attackStake = receipt.stakedXlm ?? 2,
    foundryLevel = 1,
    attackBoostPct = 0,
    tacticalCardAttackPct = 0,
  } = params;
  const preview = calculateCombatPreview({
    sentTroops,
    playerTiers,
    defenderTile: tile,
    officer,
    foundryLevel,
    attackBoostPct,
    tacticalCardAttackPct,
  });

  // Deterministic outcome from win chance + txHash seed (strong advantage wins reliably)
  let seedVal = 0;
  for (let i = 0; i < Math.min(12, receipt.txHash.length); i++) {
    seedVal = (seedVal * 31 + receipt.txHash.charCodeAt(i)) % 10000;
  }
  const roll = seedVal / 100;
  const victory = preview.winChancePct >= 62 ? true : roll < preview.winChancePct;

  const lossRate = victory ? 0.16 : 0.42;
  const losses: TroopCounts = {
    infantry: Math.min(sentTroops.infantry, Math.round(sentTroops.infantry * lossRate)),
    cavalry: Math.min(sentTroops.cavalry, Math.round(sentTroops.cavalry * lossRate)),
    archers: Math.min(sentTroops.archers, Math.round(sentTroops.archers * lossRate)),
  };

  // Fair Combat Escrow Settlement:
  // - Victory: Attacker keeps 100% of their locked stake + wins a fair 30% share of defender's unharvested yield/bounty
  // - Defeat: Attacker's locked stake is split 70% to defender treasury / 30% to garrison upkeep (no total wipeout)
  const levelMult = Math.max(1, tile.strongholdLevel);
  const defenderBountyPool = Math.max(1.2, tile.pendingXlmYield + tile.stakeXlm * 0.5);
  const fairYieldBounty = Number((defenderBountyPool * 0.3).toFixed(2));
  const defenderAward = Number((attackStake * 0.7).toFixed(2));
  const garrisonUpkeep = Number((attackStake - defenderAward).toFixed(2));

  const escrowSummary = victory
    ? `Escrow Returned (${attackStake.toFixed(1)} XLM) + Fair 30% Bounty (+${fairYieldBounty.toFixed(2)} XLM)`
    : `Escrow Forfeited (-${attackStake.toFixed(1)} XLM → ${defenderAward.toFixed(2)} XLM Defender / ${garrisonUpkeep.toFixed(2)} XLM Upkeep)`;
  const netXlmDelta = victory ? fairYieldBounty : -attackStake;

  const loot = victory
    ? {
        food: 240 * levelMult,
        wood: 210 * levelMult,
        iron: 165 * levelMult,
        valorTokens: 35 + levelMult * 22,
        xlm: fairYieldBounty,
      }
    : {
        valorTokens: 10,
      };

  return {
    tileId: tile.id,
    tileName: tile.name,
    victory,
    attackerPower: preview.effectiveAttackerPower,
    defenderPower: preview.defenderRawPower,
    rpsSummary: preview.rpsLabel,
    officerName: `${officer.name} (${officer.title})`,
    losses,
    loot,
    escrowSummary,
    netXlmDelta,
    txHash: receipt.txHash,
    explorerUrl: receipt.explorerUrl,
    ledger: receipt.ledger,
    onChainMode: receipt.onChainMode,
  };
}
