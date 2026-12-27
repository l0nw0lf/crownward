import React, { useMemo, useState } from 'react';
import {
  Coins,
  Eye,
  ExternalLink,
  Loader2,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  CombatOutcome,
  HexTile,
  OfficerCard,
  TroopCounts,
  UnitTiers,
} from '../types/game';
import { calculateCombatPreview, getOfficerBonusPct } from '../services/stellarGame';

interface CombatModalProps {
  tile: HexTile;
  playerTroops: TroopCounts;
  playerTiers: UnitTiers;
  officers: OfficerCard[];
  foundryLevel: number;
  attackBoostPct: number;
  tacticalCardAttackPct: number;
  busy: boolean;
  outcome: CombatOutcome | null;
  onClose: () => void;
  onScout: (tileId: number) => void;
  onLaunchAttack: (
    tile: HexTile,
    troops: TroopCounts,
    officer: OfficerCard,
    attackStake: number
  ) => void;
}

export const CombatModal: React.FC<CombatModalProps> = ({
  tile,
  playerTroops,
  playerTiers,
  officers,
  foundryLevel,
  attackBoostPct,
  tacticalCardAttackPct,
  busy,
  outcome,
  onClose,
  onScout,
  onLaunchAttack,
}) => {
  const [infantry, setInfantry] = useState(Math.min(playerTroops.infantry, Math.ceil(playerTroops.infantry * 0.8)));
  const [cavalry, setCavalry] = useState(Math.min(playerTroops.cavalry, Math.ceil(playerTroops.cavalry * 0.8)));
  const [archers, setArchers] = useState(Math.min(playerTroops.archers, Math.ceil(playerTroops.archers * 0.8)));
  const [officerId, setOfficerId] = useState(
    officers.find((o) => o.equipped)?.id || officers[0].id
  );
  const [attackStake, setAttackStake] = useState<number>(
    Math.max(2, Math.round(tile.stakeXlm || 2))
  );

  const selectedOfficer = officers.find((o) => o.id === officerId) || officers[0];
  const sentTroops: TroopCounts = { infantry, cavalry, archers };
  const totalSent = infantry + cavalry + archers;

  const preview = useMemo(
    () =>
      calculateCombatPreview({
        sentTroops,
        playerTiers,
        defenderTile: tile,
        officer: selectedOfficer,
        foundryLevel,
        attackBoostPct,
        tacticalCardAttackPct,
      }),
    [
      infantry,
      cavalry,
      archers,
      playerTiers,
      tile,
      selectedOfficer,
      foundryLevel,
      attackBoostPct,
      tacticalCardAttackPct,
    ]
  );

  const applyPreset = (mode: 'all' | 'inf' | 'cav' | 'arc') => {
    if (mode === 'all') {
      setInfantry(playerTroops.infantry);
      setCavalry(playerTroops.cavalry);
      setArchers(playerTroops.archers);
    } else if (mode === 'inf') {
      setInfantry(playerTroops.infantry);
      setCavalry(Math.floor(playerTroops.cavalry * 0.25));
      setArchers(Math.floor(playerTroops.archers * 0.25));
      setOfficerId('off_infantry');
    } else if (mode === 'cav') {
      setInfantry(Math.floor(playerTroops.infantry * 0.25));
      setCavalry(playerTroops.cavalry);
      setArchers(Math.floor(playerTroops.archers * 0.25));
      setOfficerId('off_cavalry');
    } else {
      setInfantry(Math.floor(playerTroops.infantry * 0.25));
      setCavalry(Math.floor(playerTroops.cavalry * 0.25));
      setArchers(playerTroops.archers);
      setOfficerId('off_archers');
    }
  };

  if (outcome) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="royal-panel modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div
              className="modal-title"
              style={{ color: outcome.victory ? '#4ade80' : '#fca5a5' }}
            >
              {outcome.victory ? <Trophy size={22} color="#facc15" /> : <Shield size={22} color="#ef4444" />}
              {outcome.victory ? 'VICTORY! TERRITORY CONQUERED' : 'ASSAULT REPELLED'}
            </div>
            <button className="close-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>

          <div className="section-box">
            <div style={{ fontSize: 13, fontWeight: 700, color: '#fef08a' }}>
              Battle of {outcome.tileName} · Ledger #{outcome.ledger}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Commander: <strong style={{ color: '#fff' }}>{outcome.officerName}</strong>
              <br />
              Tactical Counter: <strong style={{ color: '#7dd3fc' }}>{outcome.rpsSummary}</strong>
              <br />
              Power Clash: <strong>{outcome.attackerPower}</strong> vs{' '}
              <strong>{outcome.defenderPower}</strong>
            </div>
            <div style={{ fontSize: 12, color: '#fca5a5' }}>
              Casualties: -{outcome.losses.infantry} Inf · -{outcome.losses.cavalry} Cav · -
              {outcome.losses.archers} Arc
            </div>
            {outcome.victory && (
              <div style={{ fontSize: 12.5, color: '#4ade80', fontWeight: 700 }}>
                War Spoils: +{outcome.loot.food || 0} Food · +{outcome.loot.wood || 0} Wood · +
                {outcome.loot.iron || 0} Iron · +{outcome.loot.valorTokens || 0} Valor Tokens
              </div>
            )}
            <div
              style={{
                fontSize: 11.5,
                color: outcome.victory ? '#7dd3fc' : '#fde68a',
                padding: '6px 9px',
                borderRadius: 7,
                background: 'rgba(15, 23, 42, 0.55)',
                border: '1px solid rgba(125, 211, 252, 0.25)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {outcome.escrowSummary}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <a
              href={outcome.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-blue"
              style={{ flex: 1, textDecoration: 'none' }}
            >
              Verify on Stellar Expert <ExternalLink size={14} />
            </a>
            <button className="btn btn-gold" onClick={onClose}>
              Return to Map
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="royal-panel modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Swords size={20} color="#ef4444" />
            <span>
              Tactical March · {tile.name}{' '}
              {tile.strongholdLevel > 0 ? `(Lv.${tile.strongholdLevel})` : ''}
            </span>
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Rock-Paper-Scissors Counter Banner */}
        <div
          style={{
            padding: '7px 10px',
            borderRadius: 8,
            background: 'rgba(14, 165, 233, 0.16)',
            border: '1px solid rgba(56, 189, 248, 0.45)',
            fontSize: 11.5,
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 6,
            color: '#e0f2fe',
          }}
        >
          <span>🛡 Infantry &gt; Cavalry (+25%)</span>
          <span>🐎 Cavalry &gt; Archers (+25%)</span>
          <span>🏹 Archers &gt; Infantry (+25%)</span>
        </div>

        {/* Enemy Garrison Intel */}
        <div className="section-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#fca5a5' }}>
              DEFENDING GARRISON ({tile.ownerLabel})
            </div>
            {!tile.scouted && (
              <button className="btn btn-blue" style={{ padding: '4px 9px', fontSize: 11 }} onClick={() => onScout(tile.id)}>
                <Eye size={13} /> Scout Enemy Troops (Free)
              </button>
            )}
          </div>
          {tile.scouted ? (
            <div style={{ display: 'flex', gap: 14, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>
              <span>🛡 Infantry: <strong>{tile.garrison.infantry}</strong></span>
              <span>🐎 Cavalry: <strong>{tile.garrison.cavalry}</strong></span>
              <span>🏹 Archers: <strong>{tile.garrison.archers}</strong></span>
            </div>
          ) : (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Formation hidden. Click <strong>Scout Enemy Troops</strong> to reveal their mix and pick
              a +25% counter!
            </div>
          )}
        </div>

        {/* Troop Mix Sliders */}
        <div className="section-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#fef08a' }}>
              SELECT TROOP COMPOSITION
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <button className="btn btn-wood" style={{ padding: '3px 7px', fontSize: 10.5 }} onClick={() => applyPreset('all')}>
                Max Army
              </button>
              <button className="btn btn-wood" style={{ padding: '3px 7px', fontSize: 10.5 }} onClick={() => applyPreset('inf')}>
                Inf Focus
              </button>
              <button className="btn btn-wood" style={{ padding: '3px 7px', fontSize: 10.5 }} onClick={() => applyPreset('cav')}>
                Cav Focus
              </button>
              <button className="btn btn-wood" style={{ padding: '3px 7px', fontSize: 10.5 }} onClick={() => applyPreset('arc')}>
                Arc Focus
              </button>
            </div>
          </div>

          <div className="slider-row">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>🛡 Infantry (Tier {playerTiers.infantry})</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                {infantry} / {playerTroops.infantry}
              </span>
            </div>
            <input
              type="range"
              className="slider-input"
              min={0}
              max={playerTroops.infantry}
              value={infantry}
              onChange={(e) => setInfantry(Number(e.target.value))}
            />
          </div>

          <div className="slider-row">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>🐎 Cavalry (Tier {playerTiers.cavalry})</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                {cavalry} / {playerTroops.cavalry}
              </span>
            </div>
            <input
              type="range"
              className="slider-input"
              min={0}
              max={playerTroops.cavalry}
              value={cavalry}
              onChange={(e) => setCavalry(Number(e.target.value))}
            />
          </div>

          <div className="slider-row">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>🏹 Archers (Tier {playerTiers.archers})</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                {archers} / {playerTroops.archers}
              </span>
            </div>
            <input
              type="range"
              className="slider-input"
              min={0}
              max={playerTroops.archers}
              value={archers}
              onChange={(e) => setArchers(Number(e.target.value))}
            />
          </div>
        </div>

        {/* Assign 1 Officer Card (with Painted Portrait Thumbnails!) */}
        <div className="section-box">
          <div style={{ fontSize: 12, fontWeight: 700, color: '#fef08a' }}>
            ASSIGN COMMANDING OFFICER CARD
          </div>
          <div className="combat-officer-grid">
            {officers.map((off) => {
              const active = off.id === selectedOfficer.id;
              return (
                <button
                  key={off.id}
                  className="parchment-card"
                  style={{
                    padding: 0,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    textAlign: 'left',
                    borderColor: active ? '#38bdf8' : '#b88b3a',
                    boxShadow: active ? '0 0 0 2px #38bdf8' : undefined,
                  }}
                  onClick={() => setOfficerId(off.id)}
                >
                  <img
                    src={off.portraitUrl}
                    alt={off.name}
                    style={{ width: '100%', height: 74, objectFit: 'cover', objectPosition: 'top', display: 'block' }}
                  />
                  <div style={{ padding: '6px 7px' }}>
                    <div style={{ fontSize: 11, fontWeight: 800, lineHeight: 1.15 }}>{off.name}</div>
                    <div style={{ fontSize: 9.5, opacity: 0.78 }}>{off.title}</div>
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#b45309', marginTop: 3 }}>
                      Lv.{off.level} · +{getOfficerBonusPct(off)}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Combat Escrow Stake (XLM locked on Stellar / Soroban) */}
        <div className="section-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#fef08a', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Coins size={14} color="#7dd3fc" /> COMBAT ESCROW STAKE (XLM)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {[2, 5, 10, 25].map((presetStake) => (
                <button
                  key={presetStake}
                  type="button"
                  className={`btn ${attackStake === presetStake ? 'btn-gold' : 'btn-wood'}`}
                  style={{ padding: '3px 7px', fontSize: 10.5 }}
                  onClick={() => setAttackStake(presetStake)}
                >
                  {presetStake} XLM
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 2 }}>
            <input
              type="number"
              aria-label="Combat Escrow Stake (XLM)"
              min={1}
              max={500}
              step={1}
              value={attackStake}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                setAttackStake(Number.isFinite(parsed) ? Math.max(1, Math.min(500, Math.round(parsed))) : 1);
              }}
              style={{
                width: 110,
                padding: '6px 10px',
                borderRadius: 8,
                border: '1.5px solid rgba(250, 204, 21, 0.55)',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#7dd3fc',
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                fontWeight: 700,
              }}
            />
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
              Fair Escrow: Win to reclaim 100% stake + <strong style={{ color: '#4ade80' }}>30%</strong> defender yield bounty.
              If repelled, stake splits 70/30 to defender &amp; garrison.
            </span>
          </div>
        </div>

        {/* Live Combat Projection */}
        <div
          className="section-box"
          style={{
            borderColor:
              preview.rpsModifierPct > 0
                ? 'rgba(34, 197, 94, 0.55)'
                : 'rgba(217, 167, 65, 0.35)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, flexWrap: 'wrap', gap: 6 }}>
            <span style={{ color: '#7dd3fc', fontWeight: 700 }}>
              {tile.scouted ? preview.rpsLabel : 'Scout target to confirm RPS matchup'}
            </span>
            <span style={{ color: '#fde047', fontWeight: 700 }}>
              Officer +{preview.officerBonusPct}%
              {preview.boostBonusPct > 0 ? ` · Boost +${preview.boostBonusPct}%` : ''}
              {preview.cardBonusPct > 0 ? ` · Card +${preview.cardBonusPct}%` : ''}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 12.5,
            }}
          >
            <span>
              Your Effective Power:{' '}
              <strong style={{ fontFamily: 'var(--font-mono)', color: '#4ade80' }}>
                {preview.effectiveAttackerPower}
              </strong>
            </span>
            <span>
              Win Est.:{' '}
              <strong style={{ fontFamily: 'var(--font-mono)', color: '#fef08a' }}>
                {tile.scouted ? `${preview.winChancePct}%` : '???'}
              </strong>
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            Soroban: attack_plot(troops, {selectedOfficer.id}, {attackStake} XLM)
          </span>
          <button
            className="btn btn-crimson"
            disabled={busy || totalSent === 0 || attackStake < 1}
            onClick={() => onLaunchAttack(tile, sentTroops, selectedOfficer, attackStake)}
          >
            {busy ? (
              <>
                <Loader2 size={14} className="spin" /> Settling On-Chain...
              </>
            ) : (
              <>
                <Sparkles size={14} /> Launch Attack ({totalSent} Troops · {attackStake} XLM)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
