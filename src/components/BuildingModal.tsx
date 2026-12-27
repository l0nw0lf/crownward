import React, { useState } from 'react';
import {
  ArrowRight,
  Castle,
  CheckCircle2,
  Coins,
  FastForward,
  Hammer,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveBuffs,
  BuildingId,
  BuildingState,
  OfficerCard,
  Resources,
  TacticalCard,
  TroopClass,
  TroopCounts,
  UnitTiers,
  WallDefenseAssignment,
} from '../types/game';
import {
  MAX_BUILDERS,
  UNIT_TIER_INFO,
  calculateWallDefenseBonusPct,
  getBuildingPrerequisites,
  getBuildingUpgradeCost,
  getOfficerBonusPct,
  getStrongholdTierMeta,
} from '../services/stellarGame';

interface BuildingModalProps {
  building: BuildingState;
  allBuildings: Record<BuildingId, BuildingState>;
  resources: Resources;
  troops: TroopCounts;
  unitTiers: UnitTiers;
  officers: OfficerCard[];
  tacticalCards: TacticalCard[];
  wallDefense: WallDefenseAssignment;
  activeBuffs: ActiveBuffs;
  activeBuilders: number;
  builderDiscountPct: number;
  speedupCount: number;
  nowMs: number;
  onClose: () => void;
  onSelectOtherBuilding: (id: BuildingId) => void;
  onStartUpgrade: (id: BuildingId) => void;
  onUseSpeedup: () => void;
  onTrainTroops: (cls: TroopClass, count: number) => void;
  onUpgradeUnitTier: (cls: TroopClass) => void;
  onCollectBuilding: (id: BuildingId) => void;
  onOpenOfficers: () => void;
  onAssignWallOfficer: (officerId: string | null) => void;
  onAssignWallCard: (cardId: string | null) => void;
  onSimulateDefenseTest?: () => void;
}

export const BuildingModal: React.FC<BuildingModalProps> = ({
  building,
  allBuildings,
  resources,
  troops,
  unitTiers,
  officers,
  tacticalCards,
  wallDefense,
  activeBuffs,
  activeBuilders,
  builderDiscountPct,
  speedupCount,
  nowMs,
  onClose,
  onSelectOtherBuilding,
  onStartUpgrade,
  onUseSpeedup,
  onTrainTroops,
  onUpgradeUnitTier,
  onCollectBuilding,
  onOpenOfficers,
  onAssignWallOfficer,
  onAssignWallCard,
  onSimulateDefenseTest,
}) => {
  const [trainQty, setTrainQty] = useState<number>(10);

  const isMax = building.level >= building.maxLevel;
  const nextLevel = building.level + 1;
  const prereqs = isMax ? [] : getBuildingPrerequisites(building.id, nextLevel);
  const cost = isMax ? null : getBuildingUpgradeCost(building.id, nextLevel, builderDiscountPct);
  const keepTierMeta = building.id === 'keep' ? getStrongholdTierMeta(building.level) : null;
  const nextKeepTierMeta =
    building.id === 'keep' && !isMax ? getStrongholdTierMeta(nextLevel) : null;
  const wallDefStats =
    building.id === 'wall'
      ? calculateWallDefenseBonusPct({
          wallLevel: building.level,
          wallDefense,
          officers,
          tacticalCards,
          activeBuffs,
          nowMs,
        })
      : null;

  const prereqsMet = prereqs.every(
    (p) => allBuildings[p.buildingId].level >= p.minLevel
  );
  const canAffordUpgrade =
    Boolean(cost) &&
    resources.food >= cost!.food &&
    resources.wood >= cost!.wood &&
    resources.iron >= cost!.iron;

  const isUpgrading = Boolean(building.upgradingUntil && building.upgradingUntil > nowMs);
  const remainingSec = isUpgrading
    ? Math.max(0, Math.ceil((building.upgradingUntil! - nowMs) / 1000))
    : 0;

  const troopClass = building.troopClass;
  const currentTier = troopClass ? unitTiers[troopClass] : null;
  const nextTier = currentTier && currentTier < 3 ? ((currentTier + 1) as 2 | 3) : null;
  const currentUnitSpec = troopClass && currentTier ? UNIT_TIER_INFO[troopClass][currentTier] : null;
  const nextUnitSpec = troopClass && nextTier ? UNIT_TIER_INFO[troopClass][nextTier] : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="royal-panel modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Castle size={20} color="#fbbf24" />
            <span>
              {building.name}{' '}
              <span style={{ fontSize: 13, color: '#7dd3fc', fontFamily: 'var(--font-mono)' }}>
                Lv. {building.level} / {building.maxLevel}
              </span>
            </span>
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {building.description}
        </p>

        {/* Visual Upgrade Evolution Preview */}
        <div
          style={{
            padding: '7px 10px',
            borderRadius: 8,
            background: 'rgba(250, 204, 21, 0.1)',
            border: '1px solid rgba(250, 204, 21, 0.35)',
            fontSize: 11.5,
            color: '#fef08a',
          }}
        >
          <strong>Visual Evolution:</strong> {building.upgradeVisualNote}
          {building.id === 'foundry' && (
            <span style={{ color: '#4ade80', marginLeft: 8 }}>
              (Active Bonus: +{building.level * 6}% All Army Power)
            </span>
          )}
          {building.id === 'watchtower' && (
            <span style={{ color: '#7dd3fc', marginLeft: 8 }}>
              (Active Bonus: +{building.level * 8}% Territory Yield)
            </span>
          )}
          {keepTierMeta && (
            <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span
                style={{
                  background: 'rgba(14, 165, 233, 0.22)',
                  border: '1px solid rgba(56, 189, 248, 0.5)',
                  borderRadius: 99,
                  padding: '2px 8px',
                  fontSize: 10.5,
                  fontWeight: 800,
                  color: '#7dd3fc',
                }}
              >
                CLASS: {keepTierMeta.label.toUpperCase()} ({keepTierMeta.yieldMultiplier}× Yield)
              </span>
              {nextKeepTierMeta && (
                <span style={{ fontSize: 11, color: '#cbd5e1' }}>
                  Next: <strong style={{ color: '#fde047' }}>{nextKeepTierMeta.label}</strong> (
                  {nextKeepTierMeta.costMultiplier}× scale)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Wall Defense Garrison Slots (Fortress Walls Only) */}
        {building.id === 'wall' && wallDefStats && (
          <div className="section-box" style={{ gap: 10, borderColor: 'rgba(56, 189, 248, 0.45)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#7dd3fc', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Shield size={15} color="#38bdf8" /> WALL DEFENSE SLOTS
              </div>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: '#4ade80',
                  background: 'rgba(34, 197, 94, 0.16)',
                  border: '1px solid rgba(74, 222, 128, 0.4)',
                  borderRadius: 99,
                  padding: '2px 9px',
                }}
              >
                TOTAL WALL DEF: +{wallDefStats.totalPct}%
              </span>
            </div>

            <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <span>Walls: +{wallDefStats.wallBasePct}%</span>
              <span>Officer: +{wallDefStats.officerPct}%</span>
              <span>Card: +{wallDefStats.cardPct}%</span>
              {wallDefStats.boostPct > 0 && (
                <span style={{ color: '#7dd3fc', fontWeight: 700 }}>
                  Defense Boost: +{wallDefStats.boostPct}%
                </span>
              )}
            </div>

            {/* Slot 1: Wall Garrison Officer */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#fef08a' }}>
                SLOT 1 · WALL COMMANDER (OFFICER)
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {officers.map((off) => {
                  const active = wallDefense.officerId === off.id;
                  const wallContribution = Math.round(getOfficerBonusPct(off) * 0.65);
                  return (
                    <button
                      key={off.id}
                      type="button"
                      className={`btn ${active ? 'btn-blue' : 'btn-wood'}`}
                      style={{ padding: '5px 8px', fontSize: 11 }}
                      onClick={() => onAssignWallOfficer(active ? null : off.id)}
                    >
                      {off.name} (+{wallContribution}%)
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Slot 2: Tactical Defense Card */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#fef08a' }}>
                SLOT 2 · TACTICAL FORTIFICATION CARD
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {tacticalCards
                  .filter((c) => c.defenseBonusPct > 0)
                  .map((card) => {
                    const active = wallDefense.cardId === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        className={`btn ${active ? 'btn-gold' : 'btn-wood'}`}
                        style={{ padding: '5px 9px', fontSize: 11, opacity: card.unlocked ? 1 : 0.6 }}
                        disabled={!card.unlocked}
                        onClick={() => onAssignWallCard(active ? null : card.id)}
                        title={card.unlocked ? card.description : `Unlock: ${card.milestoneLabel}`}
                      >
                        {!card.unlocked && <Lock size={11} />}
                        {card.name} (+{card.defenseBonusPct}% DEF)
                      </button>
                    );
                  })}
              </div>
              {tacticalCards.some((c) => c.defenseBonusPct > 0 && !c.unlocked) && (
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  Locked defense cards unlock automatically via Walls Lv.2 &amp; Master Keep Lv.3 milestones.
                </div>
              )}
            </div>

            {onSimulateDefenseTest && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Test your Wall Slots &amp; Peace Shield against an incoming rival siege (includes Province Relocation if breached):
                </span>
                <button
                  type="button"
                  className="btn btn-crimson"
                  style={{ padding: '5px 10px', fontSize: 11, flexShrink: 0 }}
                  onClick={onSimulateDefenseTest}
                >
                  <Swords size={12} /> Test Siege
                </button>
              </div>
            )}
          </div>
        )}

        {/* Economy Building Quick Collect */}
        {building.produces && (
          <div className="section-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fef08a' }}>
                  PASSIVE {building.produces.toUpperCase()} PRODUCTION
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Output: <strong>+{building.level * 22} {building.produces}</strong> / 5s · Ready:{' '}
                  <strong style={{ color: '#4ade80' }}>
                    {Math.floor(building.pendingCollect || 0)}
                  </strong>
                </div>
              </div>
              <button
                className="btn btn-gold"
                disabled={(building.pendingCollect || 0) < 1}
                onClick={() => onCollectBuilding(building.id)}
              >
                <Coins size={14} /> Collect
              </button>
            </div>
          </div>
        )}

        {/* War Room Quick Link to Officer Cards */}
        {building.id === 'war_room' && (
          <div className="section-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fef08a' }}>
                  OFFICER COMMAND ACADEMY
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Assign &amp; level up your 4 starter Officers to boost combat and gathering.
                </div>
              </div>
              <button className="btn btn-blue" onClick={onOpenOfficers}>
                <Users size={14} /> Manage Officers
              </button>
            </div>
          </div>
        )}

        {/* Military Building: Arcane Upgrade Portal (Unit Tiers T1 -> T2 -> T3) + Troop Training */}
        {troopClass && currentUnitSpec && currentTier && (
          <>
            {/* Unit Tier Arcane Portal Upgrade (Image 3 style!) */}
            <div className="parchment-card" style={{ padding: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13.5 }}>
                  ARCANE PORTAL · UNIT TIER UPGRADE
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    background: '#1e3a8a',
                    color: '#fff',
                    padding: '2px 8px',
                    borderRadius: 99,
                  }}
                >
                  TIER {currentTier} / 3
                </span>
              </div>

              {nextUnitSpec && nextTier ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'rgba(120, 80, 30, 0.1)',
                      padding: '8px 10px',
                      borderRadius: 8,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{currentUnitSpec.name}</div>
                      <div style={{ fontSize: 11, opacity: 0.8 }}>
                        Power: {currentUnitSpec.power} / unit
                      </div>
                    </div>
                    <ArrowRight size={18} color="#b45309" />
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 800, fontSize: 12.5, color: '#1d4ed8' }}>
                        {nextUnitSpec.name}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#15803d' }}>
                        Power: {nextUnitSpec.power} / unit
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      fontSize: 11.5,
                    }}
                  >
                    <div>
                      <div>
                        Cost: <strong>{nextUnitSpec.tierUpgradeCost.food}F</strong> ·{' '}
                        <strong>{nextUnitSpec.tierUpgradeCost.wood}W</strong> ·{' '}
                        <strong>{nextUnitSpec.tierUpgradeCost.iron}I</strong>
                      </div>
                      {building.level < nextUnitSpec.reqBuildingLevel && (
                        <div style={{ color: '#b91c1c', fontWeight: 700, marginTop: 2 }}>
                          Requires {building.name} Lv. {nextUnitSpec.reqBuildingLevel}
                        </div>
                      )}
                    </div>
                    <button
                      className="btn btn-blue"
                      disabled={
                        building.level < nextUnitSpec.reqBuildingLevel ||
                        resources.food < nextUnitSpec.tierUpgradeCost.food ||
                        resources.wood < nextUnitSpec.tierUpgradeCost.wood ||
                        resources.iron < nextUnitSpec.tierUpgradeCost.iron
                      }
                      onClick={() => onUpgradeUnitTier(troopClass)}
                    >
                      <Sparkles size={14} /> Promote to Tier {nextTier}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, fontWeight: 700, color: '#15803d' }}>
                  Max Tier Reached! {currentUnitSpec.name} (Power {currentUnitSpec.power}/unit)
                </div>
              )}
            </div>

            {/* Train Troops Section */}
            <div className="section-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fef08a' }}>
                  TRAIN {currentUnitSpec.name.toUpperCase()}
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: '#7dd3fc' }}>
                  Current Garrison: {troops[troopClass]}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {[5, 10, 25, 50].map((q) => (
                  <button
                    key={q}
                    className={`btn ${trainQty === q ? 'btn-gold' : 'btn-wood'}`}
                    style={{ flex: 1, padding: '5px 8px' }}
                    onClick={() => setTrainQty(q)}
                  >
                    +{q}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 11.5,
                  color: 'var(--text-muted)',
                }}
              >
                <span>
                  Cost:{' '}
                  <strong style={{ color: '#fef08a' }}>
                    {currentUnitSpec.trainCost.food * trainQty} Food
                  </strong>{' '}
                  ·{' '}
                  <strong style={{ color: '#fdba74' }}>
                    {currentUnitSpec.trainCost.wood * trainQty} Wood
                  </strong>{' '}
                  ·{' '}
                  <strong style={{ color: '#cbd5e1' }}>
                    {currentUnitSpec.trainCost.iron * trainQty} Iron
                  </strong>
                </span>
                <button
                  className="btn btn-emerald"
                  disabled={
                    resources.food < currentUnitSpec.trainCost.food * trainQty ||
                    resources.wood < currentUnitSpec.trainCost.wood * trainQty ||
                    resources.iron < currentUnitSpec.trainCost.iron * trainQty
                  }
                  onClick={() => onTrainTroops(troopClass, trainQty)}
                >
                  <Swords size={14} /> Train {trainQty}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Building Upgrade Section with Strict Proportional Prerequisites */}
        <div className="section-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fef08a' }}>
              {isMax
                ? 'MAXIMUM STRONGHOLD TIER REACHED'
                : `UPGRADE TO LEVEL ${nextLevel}`}
            </div>
            {building.id === 'keep' && !isMax && (
              <span style={{ fontSize: 10.5, color: '#7dd3fc', fontFamily: 'var(--font-mono)' }}>
                upgrade_stronghold()
              </span>
            )}
          </div>

          {isUpgrading ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 12.5, color: '#fde047', fontWeight: 600 }}>
                <Hammer size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Builders working... {remainingSec}s remaining
              </div>
              {speedupCount > 0 && (
                <button className="btn btn-gold" onClick={onUseSpeedup}>
                  <FastForward size={14} /> Instant Finish ({speedupCount} left)
                </button>
              )}
            </div>
          ) : !isMax && cost ? (
            <>
              {prereqs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                    REQUIRED PREREQUISITES:
                  </div>
                  {prereqs.map((p) => {
                    const targetB = allBuildings[p.buildingId];
                    const ok = targetB.level >= p.minLevel;
                    return (
                      <div key={p.buildingId} className={`prereq-row ${ok ? 'ok' : 'locked'}`}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {ok ? <CheckCircle2 size={14} /> : <Lock size={14} />}
                          {targetB.name} Lv. {p.minLevel} (Current: Lv. {targetB.level})
                        </span>
                        {!ok && (
                          <button
                            className="btn btn-wood"
                            style={{ padding: '3px 8px', fontSize: 10.5 }}
                            onClick={() => onSelectOtherBuilding(p.buildingId)}
                          >
                            Go Build
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  marginTop: 4,
                }}
              >
                <div>
                  Cost: <strong style={{ color: '#fef08a' }}>{cost.food} Food</strong> ·{' '}
                  <strong style={{ color: '#fdba74' }}>{cost.wood} Wood</strong> ·{' '}
                  <strong style={{ color: '#cbd5e1' }}>{cost.iron} Iron</strong>
                  <div style={{ fontSize: 10.5, marginTop: 2 }}>
                    Build time: {Math.round(cost.durationMs / 1000)}s · Builders: {activeBuilders}/
                    {MAX_BUILDERS}
                  </div>
                </div>
                <button
                  className="btn btn-gold"
                  disabled={!prereqsMet || !canAffordUpgrade || activeBuilders >= MAX_BUILDERS}
                  onClick={() => onStartUpgrade(building.id)}
                >
                  <Shield size={14} /> Upgrade Lv.{nextLevel}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
