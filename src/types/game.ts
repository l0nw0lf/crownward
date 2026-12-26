export type ViewMode = 'macro' | 'micro';

export type HexTileKind = 'player' | 'rival' | 'npc_fort' | 'npc_resource' | 'empty';
export type ResourceType = 'food' | 'wood' | 'iron';
export type TroopClass = 'infantry' | 'cavalry' | 'archers';
export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BuildingId =
  | 'keep'
  | 'wall'
  | 'war_room'
  | 'barracks'
  | 'stables'
  | 'archery_range'
  | 'farm'
  | 'orchard'
  | 'fishery'
  | 'lumber_mill'
  | 'iron_mine'
  | 'foundry'
  | 'watchtower';

export interface Resources {
  food: number;
  wood: number;
  iron: number;
  valorTokens: number;
}

export interface TroopCounts {
  infantry: number;
  cavalry: number;
  archers: number;
}

export interface UnitTiers {
  infantry: 1 | 2 | 3;
  cavalry: 1 | 2 | 3;
  archers: 1 | 2 | 3;
}

export interface HexTile {
  id: number;
  row: number;
  col: number;
  q: number;
  r: number;
  name: string;
  kind: HexTileKind;
  biome: 'meadow' | 'wheat' | 'desert' | 'forest' | 'citadel';
  owner: string | null;
  ownerLabel: string;
  factionColor: string;
  strongholdLevel: number;
  resourceNodeType?: ResourceType;
  resourceStock?: number;
  garrison: TroopCounts;
  scouted: boolean;
  stakeXlm: number;
  yieldPerTick: number;
  pendingXlmYield: number;
}

export interface BuildingState {
  id: BuildingId;
  name: string;
  category: 'command' | 'military' | 'economy' | 'defense' | 'support';
  level: number;
  maxLevel: number;
  description: string;
  upgradeVisualNote: string;
  upgradingUntil: number | null;
  upgradeDurationMs: number;
  pendingCollect?: number;
  produces?: ResourceType;
  troopClass?: TroopClass;
}

export interface BuildingPrereq {
  buildingId: BuildingId;
  minLevel: number;
}

export interface OfficerCard {
  id: string;
  name: string;
  title: string;
  portraitUrl: string;
  specialty: TroopClass | 'economy';
  level: number;
  maxLevel: number;
  rarity: 'epic' | 'legendary' | 'rare';
  accentColor: string;
  baseBonusPct: number;
  perLevelBonusPct: number;
  abilityName: string;
  description: string;
  lore: string;
  equipped: boolean;
}

export interface BagItem {
  id: string;
  name: string;
  kind: 'resource_pack' | 'speedup' | 'reward_chest';
  rarity: ItemRarity;
  imageUrl: string;
  description: string;
  flavorText: string;
  quantity: number;
  icon: 'food' | 'wood' | 'iron' | 'speedup' | 'chest';
  value: number;
}

export interface BattleLogEntry {
  id: string;
  action: 'CLAIM' | 'UPGRADE' | 'ATTACK' | 'RAID' | 'GATHER' | 'HARVEST' | 'OFFICER' | 'FRIENDBOT';
  title: string;
  summary: string;
  txHash: string;
  explorerUrl: string;
  ledger: number;
  timestamp: number;
  onChainMode: 'soroban' | 'testnet' | 'local';
  victory?: boolean;
  rpsNote?: string;
}

export interface CombatPreview {
  attackerRawPower: number;
  defenderRawPower: number;
  rpsModifierPct: number;
  rpsLabel: string;
  officerBonusPct: number;
  foundryBonusPct: number;
  effectiveAttackerPower: number;
  winChancePct: number;
}

export interface CombatOutcome {
  tileId: number;
  tileName: string;
  victory: boolean;
  attackerPower: number;
  defenderPower: number;
  rpsSummary: string;
  officerName: string;
  losses: TroopCounts;
  loot: Partial<Resources> & { xlm?: number };
  txHash: string;
  explorerUrl: string;
  ledger: number;
  onChainMode: 'soroban' | 'testnet' | 'local';
}

export interface WalletInfo {
  connected: boolean;
  mode: 'freighter' | 'burner' | null;
  publicKey: string | null;
  xlmBalance: number;
  funded: boolean;
}

export interface ScreenAnchor {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface GameFX {
  id: string;
  view: ViewMode;
  targetId: number | BuildingId;
  color: string;
  kind: 'claim' | 'attack-win' | 'attack-lose' | 'upgrade' | 'collect' | 'train';
}
