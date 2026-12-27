import React, { useEffect, useState } from 'react';
import {
  Backpack,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  FastForward,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ScrollText,
  Shield,
  Sparkles,
  Star,
  Swords,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  ActiveBuffs,
  BagItem,
  BattleLogEntry,
  BoostId,
  ItemRarity,
  OfficerCard,
  Resources,
  TacticalCard,
  WalletInfo,
} from '../types/game';
import {
  ARMORY_BOOST_CATALOG,
  EXPLORER_ACCOUNT_BASE,
  checkFreighterInstalled,
  getOfficerBonusPct,
  getOfficerUpgradeCost,
  shortenAddress,
} from '../services/stellarGame';

const RARITY_COLORS: Record<ItemRarity, { border: string; badge: string; glow: string }> = {
  common: { border: '#94a3b8', badge: '#475569', glow: 'rgba(148,163,184,0.28)' },
  rare: { border: '#38bdf8', badge: '#0284c7', glow: 'rgba(56,189,248,0.38)' },
  epic: { border: '#c084fc', badge: '#7c3aed', glow: 'rgba(192,132,252,0.45)' },
  legendary: { border: '#facc15', badge: '#d97706', glow: 'rgba(250,204,21,0.52)' },
};

/* 1. ILLUSTRATED OFFICER CARDS + EARNABLE TACTICAL CARDS GALLERY */
export const OfficersModal: React.FC<{
  officers: OfficerCard[];
  tacticalCards: TacticalCard[];
  resources: Resources;
  onClose: () => void;
  onEquip: (id: string) => void;
  onUpgrade: (id: string) => void;
  onToggleTacticalWall: (cardId: string) => void;
  onToggleTacticalRaid: (cardId: string) => void;
}> = ({
  officers,
  tacticalCards,
  resources,
  onClose,
  onEquip,
  onUpgrade,
  onToggleTacticalWall,
  onToggleTacticalRaid,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="royal-panel modal-card" style={{ maxWidth: 880 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Users size={20} color="#fbbf24" /> Hall of Officers &amp; Command Cards
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="res-pill" style={{ borderColor: '#fde047' }}>
              <Sparkles size={13} color="#fde047" /> {resources.valorTokens} Valor Tokens
            </span>
            <button className="close-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="officer-gallery-grid">
          {officers.map((card) => {
            const upgCost = getOfficerUpgradeCost(card.level);
            const canAfford =
              card.level < card.maxLevel &&
              resources.valorTokens >= upgCost.valorTokens &&
              resources.food >= upgCost.food &&
              resources.iron >= upgCost.iron;
            const rarityStyle = RARITY_COLORS[card.rarity];

            return (
              <div
                key={card.id}
                className="hero-card-frame"
                style={{
                  borderColor: card.equipped ? '#38bdf8' : rarityStyle.border,
                  boxShadow: card.equipped
                    ? '0 0 0 2px #38bdf8, 0 14px 28px rgba(0,0,0,0.55)'
                    : `0 12px 26px rgba(0,0,0,0.48), 0 0 18px ${rarityStyle.glow}`,
                }}
              >
                {/* Illustrated Hero Portrait */}
                <div className="hero-portrait-wrap">
                  <img
                    src={card.portraitUrl}
                    alt={`${card.name} — ${card.title}`}
                    className="hero-portrait-img"
                  />
                  <div className="hero-portrait-vignette" />
                  <span
                    className="hero-rarity-tag"
                    style={{ background: rarityStyle.badge }}
                  >
                    {card.rarity}
                  </span>
                  {card.equipped && (
                    <span className="hero-equipped-ribbon">ACTIVE</span>
                  )}
                  <div className="hero-stars">
                    {Array.from({ length: Math.min(5, card.level) }).map((_, idx) => (
                      <Star key={idx} size={11} fill="#facc15" color="#fef08a" />
                    ))}
                  </div>
                  <div className="hero-portrait-title">
                    <div className="hero-name">{card.name}</div>
                    <div className="hero-role">
                      {card.title} · Lv.{card.level}
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="hero-card-body">
                  <div className="hero-ability-pill">
                    <strong>{card.abilityName}</strong>: +{getOfficerBonusPct(card)}%{' '}
                    {card.specialty === 'economy' ? 'Yield & Gather' : card.specialty}
                  </div>
                  <p className="hero-lore">"{card.lore}"</p>
                  <div className="hero-cost-row">
                    Next Lv: <strong>{upgCost.valorTokens} Valor</strong> · {upgCost.food}F · {upgCost.iron}I
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <button
                      className={`btn ${card.equipped ? 'btn-emerald' : 'btn-blue'}`}
                      style={{ flex: 1, padding: '6px 6px', fontSize: 11 }}
                      onClick={() => onEquip(card.id)}
                    >
                      {card.equipped ? (
                        <>
                          <CheckCircle2 size={12} /> Active
                        </>
                      ) : (
                        'Equip'
                      )}
                    </button>
                    <button
                      className="btn btn-gold"
                      style={{ flex: 1, padding: '6px 6px', fontSize: 11 }}
                      disabled={!canAfford}
                      onClick={() => onUpgrade(card.id)}
                    >
                      Level Up
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Earnable / Locked Tactical Relic Cards */}
        <div className="section-box" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#fef08a', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Shield size={15} color="#fbbf24" /> EARNABLE TACTICAL CARDS (MILESTONE UNLOCKS)
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {tacticalCards.filter((c) => c.unlocked).length} / {tacticalCards.length} Unlocked
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {tacticalCards.map((tc) => {
              const rStyle = RARITY_COLORS[tc.rarity];
              return (
                <div
                  key={tc.id}
                  className="parchment-card"
                  style={{
                    padding: 11,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    borderColor: tc.unlocked ? rStyle.border : 'rgba(148, 163, 184, 0.45)',
                    opacity: tc.unlocked ? 1 : 0.78,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 5 }}>
                      {tc.unlocked ? <Sparkles size={13} color="#b45309" /> : <Lock size={13} color="#64748b" />}
                      {tc.name}
                    </div>
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 99,
                        textTransform: 'uppercase',
                        background: tc.unlocked ? rStyle.badge : '#475569',
                        color: '#fff',
                      }}
                    >
                      {tc.unlocked ? tc.rarity : 'LOCKED'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, lineHeight: 1.4 }}>{tc.description}</div>
                  <div
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: tc.unlocked ? '#15803d' : '#b45309',
                      background: tc.unlocked ? 'rgba(22, 163, 74, 0.12)' : 'rgba(180, 83, 9, 0.12)',
                      padding: '4px 7px',
                      borderRadius: 6,
                    }}
                  >
                    {tc.unlocked ? `✓ Unlocked · ${tc.milestoneLabel}` : `Milestone: ${tc.milestoneLabel}`}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
                    {tc.defenseBonusPct > 0 && (
                      <button
                        type="button"
                        className={`btn ${tc.equippedOnWall ? 'btn-emerald' : 'btn-blue'}`}
                        style={{ flex: 1, padding: '5px 7px', fontSize: 10.5 }}
                        disabled={!tc.unlocked}
                        onClick={() => onToggleTacticalWall(tc.id)}
                      >
                        {tc.equippedOnWall ? 'Slotted on Walls' : `Slot Wall (+${tc.defenseBonusPct}%)`}
                      </button>
                    )}
                    {tc.attackBonusPct > 0 && (
                      <button
                        type="button"
                        className={`btn ${tc.equippedForRaid ? 'btn-emerald' : 'btn-gold'}`}
                        style={{ flex: 1, padding: '5px 7px', fontSize: 10.5 }}
                        disabled={!tc.unlocked}
                        onClick={() => onToggleTacticalRaid(tc.id)}
                      >
                        {tc.equippedForRaid ? 'Active in Raids' : `Equip Raid (+${tc.attackBonusPct}%)`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

function formatRemainingMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

/* 2. RPG-STYLE ROYAL TREASURY BAG + WAR SUPPLIES / TIMED BOOSTS ARMORY */
export const BagModal: React.FC<{
  items: BagItem[];
  resources: Resources;
  activeBuffs: ActiveBuffs;
  nowMs: number;
  onClose: () => void;
  onUseItem: (id: string) => void;
  onBuyBoost: (boostId: BoostId) => void;
}> = ({ items, resources, activeBuffs, nowMs, onClose, onUseItem, onBuyBoost }) => {
  const [tab, setTab] = useState<'vault' | 'armory'>('vault');
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id || '');
  const selectedItem = items.find((i) => i.id === selectedId) || items[0];
  const selRarity = selectedItem ? RARITY_COLORS[selectedItem.rarity] : RARITY_COLORS.common;

  // Pad grid to 9 slots for authentic RPG chest look
  const emptySlotCount = Math.max(0, 9 - items.length);

  const getBuffRemaining = (id: BoostId): number => {
    const until =
      id === 'peace_shield'
        ? activeBuffs.peaceShieldUntil
        : id === 'attack_boost'
          ? activeBuffs.attackBoostUntil
          : activeBuffs.defenseBoostUntil;
    return until && until > nowMs ? until - nowMs : 0;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="royal-panel modal-card" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Backpack size={20} color="#fbbf24" /> Royal Treasury Vault &amp; War Supplies
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Clean Tab Toggle: Inventory Vault vs. Timed War Supplies Armory */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn ${tab === 'vault' ? 'btn-gold' : 'btn-wood'}`}
            style={{ flex: 1 }}
            onClick={() => setTab('vault')}
          >
            <Backpack size={14} /> Inventory Vault
          </button>
          <button
            type="button"
            className={`btn ${tab === 'armory' ? 'btn-blue' : 'btn-wood'}`}
            style={{ flex: 1 }}
            onClick={() => setTab('armory')}
          >
            <Shield size={14} /> War Supplies &amp; Timed Boosts
          </button>
        </div>

        {tab === 'armory' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <span>Activate timed shields &amp; combat boosts using your Stronghold stores.</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: '#fef08a' }}>
                {Math.floor(resources.food)}F · {Math.floor(resources.wood)}W · {Math.floor(resources.iron)}I
              </span>
            </div>
            {ARMORY_BOOST_CATALOG.map((boost) => {
              const remMs = getBuffRemaining(boost.id);
              const isActive = remMs > 0;
              const canAfford =
                resources.food >= boost.cost.food &&
                resources.wood >= boost.cost.wood &&
                resources.iron >= boost.cost.iron;
              return (
                <div
                  key={boost.id}
                  className="section-box"
                  style={{
                    borderColor: isActive ? 'rgba(56, 189, 248, 0.7)' : 'rgba(217, 167, 65, 0.35)',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ fontWeight: 800, fontSize: 14, color: '#fef08a', display: 'flex', alignItems: 'center', gap: 7 }}>
                      {boost.id === 'peace_shield' ? (
                        <Shield size={16} color="#38bdf8" />
                      ) : boost.id === 'attack_boost' ? (
                        <Swords size={16} color="#f87171" />
                      ) : (
                        <Crown size={16} color="#4ade80" />
                      )}
                      {boost.name}
                    </div>
                    {isActive ? (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '3px 9px',
                          borderRadius: 99,
                          background: 'rgba(14, 165, 233, 0.25)',
                          color: '#7dd3fc',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <Clock size={12} /> ACTIVE · {formatRemainingMs(remMs)}
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 99,
                          background: 'rgba(250, 204, 21, 0.16)',
                          color: '#fde047',
                        }}
                      >
                        {boost.effectLabel}
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    {boost.description}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                      Cost: <strong style={{ color: '#fef08a' }}>{boost.cost.food}F</strong> ·{' '}
                      <strong style={{ color: '#86efac' }}>{boost.cost.wood}W</strong> ·{' '}
                      <strong>{boost.cost.iron}I</strong>
                    </span>
                    <button
                      type="button"
                      className={`btn ${isActive ? 'btn-blue' : 'btn-gold'}`}
                      disabled={!canAfford}
                      onClick={() => onBuyBoost(boost.id)}
                    >
                      <Sparkles size={13} />{' '}
                      {isActive ? `Extend +${boost.durationLabel}` : `Activate (${boost.durationLabel})`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bag-layout">
          {/* Left: Illustrated RPG Slot Grid */}
          <div className="bag-slot-grid">
            {items.map((item) => {
              const rStyle = RARITY_COLORS[item.rarity];
              const isSelected = item.id === selectedItem?.id;
              return (
                <button
                  key={item.id}
                  className={`bag-slot ${isSelected ? 'selected' : ''} ${item.quantity === 0 ? 'depleted' : ''}`}
                  style={{
                    borderColor: isSelected ? '#fef08a' : rStyle.border,
                    boxShadow: isSelected
                      ? `0 0 0 2px #fde047, 0 0 18px ${rStyle.glow}`
                      : `inset 0 0 14px ${rStyle.glow}`,
                  }}
                  onClick={() => setSelectedId(item.id)}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="bag-slot-img"
                    onError={(e) => {
                      // Fallback gracefully if relic image is still syncing
                      (e.currentTarget as HTMLImageElement).src = '/assets/items/builder-scroll.jpg';
                    }}
                  />
                  <span className="bag-slot-qty">×{item.quantity}</span>
                  <span className="bag-slot-rarity-dot" style={{ background: rStyle.border }} />
                </button>
              );
            })}

            {Array.from({ length: emptySlotCount }).map((_, idx) => (
              <div key={`empty-${idx}`} className="bag-slot empty" />
            ))}
          </div>

          {/* Right: Detailed Item Inspector Panel */}
          {selectedItem && (
            <div
              className="parchment-card bag-inspector"
              style={{ borderColor: selRarity.border }}
            >
              <div className="bag-inspector-art-wrap" style={{ borderColor: selRarity.border }}>
                <img
                  src={selectedItem.imageUrl}
                  alt={selectedItem.name}
                  className="bag-inspector-art"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/assets/items/builder-scroll.jpg';
                  }}
                />
                <span
                  className="hero-rarity-tag"
                  style={{ background: selRarity.badge }}
                >
                  {selectedItem.rarity}
                </span>
              </div>

              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16 }}>
                  {selectedItem.name}
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#92400e', marginTop: 2 }}>
                  Owned in Vault: ×{selectedItem.quantity}
                </div>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'rgba(120, 70, 20, 0.1)',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#1e3a8a',
                }}
              >
                {selectedItem.description}
              </div>

              <p style={{ fontSize: 11.5, fontStyle: 'italic', opacity: 0.82, lineHeight: 1.45 }}>
                "{selectedItem.flavorText}"
              </p>

              <button
                className={`btn ${selectedItem.kind === 'speedup' ? 'btn-blue' : 'btn-gold'}`}
                style={{ width: '100%', marginTop: 'auto', padding: '9px 12px' }}
                disabled={selectedItem.quantity <= 0}
                onClick={() => onUseItem(selectedItem.id)}
              >
                {selectedItem.kind === 'speedup' ? (
                  <>
                    <FastForward size={14} /> Activate Builder Speedup
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> Open / Consume Item
                  </>
                )}
              </button>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
};

/* 3. MANDATORY WALLET GATE & STELLAR WALLET MANAGEMENT MODAL */
export const WalletConnectModal: React.FC<{
  wallet: WalletInfo;
  mandatory?: boolean;
  restoringSession?: boolean;
  friendbotBusy: boolean;
  friendbotStatus?: string | null;
  friendbotError?: string | null;
  onClose: () => void;
  onConnectFreighter: () => Promise<void>;
  onCreateBurnerAndFund: () => Promise<void>;
  onFundExisting: () => Promise<void>;
  onDisconnect: () => void;
}> = ({
  wallet,
  mandatory = false,
  restoringSession = false,
  friendbotBusy,
  friendbotStatus,
  friendbotError,
  onClose,
  onConnectFreighter,
  onCreateBurnerAndFund,
  onFundExisting,
  onDisconnect,
}) => {
  const [freighterDetected, setFreighterDetected] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void checkFreighterInstalled().then(setFreighterDetected);
  }, []);

  const handleCopy = () => {
    if (!wallet.publicKey) return;
    void navigator.clipboard.writeText(wallet.publicKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const needsFunding = Boolean(
    wallet.connected && wallet.publicKey && (!wallet.funded || wallet.xlmBalance <= 0)
  );

  return (
    <div
      className="modal-backdrop"
      style={mandatory ? { background: 'rgba(6, 11, 20, 0.84)', zIndex: 90 } : undefined}
      onClick={mandatory ? undefined : onClose}
    >
      <div
        className="royal-panel modal-card"
        style={{
          maxWidth: 560,
          borderColor: mandatory ? 'rgba(250, 204, 21, 0.72)' : undefined,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title">
            {mandatory ? (
              <>
                <Shield size={21} color="#fbbf24" /> Connect Wallet to Enter the Realm
              </>
            ) : (
              <>
                <Wallet size={20} color="#fbbf24" /> Stellar Testnet Wallet
              </>
            )}
          </div>
          {!mandatory && (
            <button className="close-btn" onClick={onClose}>
              <X size={16} />
            </button>
          )}
        </div>

        {restoringSession ? (
          <div
            className="section-box"
            style={{ alignItems: 'center', textAlign: 'center', padding: '24px 16px', gap: 10 }}
          >
            <Loader2 size={26} color="#fbbf24" className="spin" />
            <div style={{ fontWeight: 700, fontSize: 14, color: '#fef08a' }}>
              Restoring Stellar Testnet Session...
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Verifying live Testnet XLM balance via Horizon &amp; loading your saved realm.
            </div>
          </div>
        ) : wallet.connected && wallet.publicKey ? (
          <div className="section-box" style={{ gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: wallet.mode === 'freighter' ? '#0284c7' : '#d97706',
                  color: '#fff',
                }}
              >
                {wallet.mode === 'freighter'
                  ? 'CONNECTED: FREIGHTER WALLET'
                  : 'CONNECTED: DEMO TESTNET WALLET'}
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  fontWeight: 800,
                  color: needsFunding ? '#f87171' : '#7dd3fc',
                }}
              >
                {wallet.xlmBalance.toFixed(2)} XLM
              </span>
            </div>

            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(0,0,0,0.35)',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                wordBreak: 'break-all',
                color: '#fef3c7',
              }}
            >
              {wallet.publicKey}
            </div>

            {needsFunding && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'rgba(180, 83, 9, 0.22)',
                  border: '1px solid rgba(250, 204, 21, 0.55)',
                  fontSize: 12,
                  color: '#fef3c7',
                  lineHeight: 1.45,
                }}
              >
                <strong>Testnet XLM Required to Unlock the Realm:</strong> Your connected address
                currently holds <strong>0.00 Testnet XLM</strong>. Claim free Stellar Testnet XLM
                via Friendbot below to activate live Soroban gameplay.
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn btn-gold"
                style={needsFunding ? { flex: '1 1 100%', padding: '10px 14px', fontSize: 13 } : undefined}
                disabled={friendbotBusy}
                onClick={() => void onFundExisting()}
              >
                {friendbotBusy ? (
                  <>
                    <Loader2 size={14} className="spin" />{' '}
                    {friendbotStatus || 'Funding 10,000 Testnet XLM...'}
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> Claim 10,000 Free Testnet XLM
                  </>
                )}
              </button>
              <button className="btn btn-wood" onClick={handleCopy}>
                <Copy size={13} /> {copied ? 'Copied!' : 'Copy Address'}
              </button>
              <a
                href={`${EXPLORER_ACCOUNT_BASE}${wallet.publicKey}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-blue"
                style={{ textDecoration: 'none' }}
              >
                Stellar Expert <ExternalLink size={13} />
              </a>
              <button className="btn btn-crimson" onClick={onDisconnect}>
                <LogOut size={13} /> {needsFunding ? 'Switch Wallet' : 'Disconnect'}
              </button>
            </div>

            {friendbotError && (
              <div
                style={{
                  fontSize: 11.5,
                  color: '#fecaca',
                  background: 'rgba(127, 29, 29, 0.45)',
                  border: '1px solid rgba(248, 113, 113, 0.5)',
                  borderRadius: 8,
                  padding: '7px 10px',
                  lineHeight: 1.4,
                }}
              >
                {friendbotError}
              </div>
            )}
          </div>
        ) : (
          <>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Every conquest, castle upgrade, and yield harvest in <strong style={{ color: '#fef08a' }}>Crownward</strong>{' '}
              settles live on <strong style={{ color: '#7dd3fc' }}>Stellar Testnet (Soroban)</strong>.
              Connect a funded Testnet wallet to unlock the realm and save progress to your address:
            </p>

            {/* Option 1: Real Stellar Wallet (Freighter) */}
            <div className="section-box" style={{ gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Wallet size={17} color="#38bdf8" /> 1. Connect Real Wallet (Freighter)
                </div>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background:
                      freighterDetected === true
                        ? 'rgba(34,197,94,0.22)'
                        : 'rgba(245,158,11,0.22)',
                    color: freighterDetected === true ? '#4ade80' : '#fde047',
                  }}
                >
                  {freighterDetected === null
                    ? 'Checking...'
                    : freighterDetected
                      ? 'Extension Detected'
                      : 'Not Installed'}
                </span>
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                Connect your Freighter Stellar Testnet wallet. We automatically verify your XLM
                balance via Horizon and offer one-click Friendbot funding if your balance is 0.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-blue"
                  disabled={!freighterDetected || friendbotBusy}
                  onClick={() => void onConnectFreighter()}
                >
                  <Wallet size={14} /> Connect Real Wallet (Freighter)
                </button>
                {!freighterDetected && (
                  <a
                    href="https://www.freighter.app/"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-wood"
                    style={{ textDecoration: 'none' }}
                  >
                    Install Freighter <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>

            {/* Option 2: Automated Demo Testnet Wallet */}
            <div
              className="section-box"
              style={{ borderColor: 'rgba(250, 204, 21, 0.55)', gap: 8 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#fef08a', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <KeyRound size={17} color="#fbbf24" /> 2. Create &amp; Fund Demo Testnet Wallet
                </div>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background: 'rgba(250,204,21,0.2)',
                    color: '#fde047',
                  }}
                >
                  INSTANT · NO EXTENSION
                </span>
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                Generates a real Ed25519 Stellar Testnet keypair stored in your browser and
                automatically funds it with <strong>10,000 free Testnet XLM</strong> via Stellar
                Friendbot so you can enter the realm immediately.
              </p>
              <button
                className="btn btn-gold"
                style={{ width: '100%', padding: '10px 14px' }}
                disabled={friendbotBusy}
                onClick={() => void onCreateBurnerAndFund()}
              >
                {friendbotBusy ? (
                  <>
                    <Loader2 size={14} className="spin" />{' '}
                    {friendbotStatus || 'Creating & Funding via Friendbot...'}
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> Create &amp; Fund Demo Testnet Wallet
                  </>
                )}
              </button>
              {friendbotError && (
                <div
                  style={{
                    fontSize: 11.5,
                    color: '#fecaca',
                    background: 'rgba(127, 29, 29, 0.45)',
                    border: '1px solid rgba(248, 113, 113, 0.5)',
                    borderRadius: 8,
                    padding: '7px 10px',
                    lineHeight: 1.4,
                  }}
                >
                  {friendbotError}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/* 4. BATTLE LOG / STELLAR ON-CHAIN FEED MODAL */
export const BattleLogModal: React.FC<{
  logs: BattleLogEntry[];
  onClose: () => void;
}> = ({ logs, onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="royal-panel modal-card" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <ScrollText size={20} color="#fbbf24" /> Stellar On-Chain Battle &amp; Event Log
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {logs.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
            No actions logged yet. Claim a hex tile, upgrade your Master Keep, raid an NPC fort, or
            connect your Stellar Testnet wallet to verify live Stellar Expert transactions.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {logs.map((entry) => (
              <div key={entry.id} className="section-box" style={{ gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 5,
                        background:
                          entry.action === 'ATTACK' || entry.action === 'RAID'
                            ? 'rgba(239, 68, 68, 0.25)'
                            : 'rgba(14, 165, 233, 0.25)',
                        color: '#fef08a',
                      }}
                    >
                      {entry.action}
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>{entry.title}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontFamily: 'var(--font-mono)',
                        color: entry.onChainMode === 'local' ? '#fbbf24' : '#4ade80',
                      }}
                    >
                      {entry.onChainMode === 'local'
                        ? 'SANDBOX'
                        : entry.onChainMode.toUpperCase()}{' '}
                      · L#{entry.ledger}
                    </span>
                    <a
                      href={entry.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="tx-link"
                    >
                      {shortenAddress(entry.txHash, 5)} <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{entry.summary}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* 5. COMMAND BRIEFING INTRO OVERLAY */
export const CommandBriefingModal: React.FC<{
  onEnter: () => void;
  onOpenWallet: () => void;
}> = ({ onEnter, onOpenWallet }) => {
  return (
    <div className="modal-backdrop">
      <div className="royal-panel modal-card" style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <div className="modal-title">
            <Crown size={22} color="#fde047" /> COMMAND BRIEFING — CROWNWARD
          </div>
        </div>

        <p style={{ fontSize: 13, color: '#fef9ef', lineHeight: 1.55 }}>
          Welcome, Commander. Lead your citadel across a sunlit <strong>10×10 Hexagonal Archipelago (100 Territories)</strong>{' '}
          powered by <strong>Stellar &amp; Soroban</strong>. Build a living 13-building stronghold,
          promote painted Officer Cards, and conquer territories using Rock-Paper-Scissors tactics.
        </p>

        <div className="briefing-grid">
          <div className="section-box">
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fde047', display: 'flex', gap: 6, alignItems: 'center' }}>
              <Shield size={15} /> TWO-LAYER 3D REALM
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.48 }}>
              Toggle smoothly between the <strong>Macro Hex Map</strong> (100 interactive territories: claim frontiers, raid NPC warlords,
              besiege rival keeps) and your <strong>Micro Stronghold</strong> (13 visually-evolving 3D buildings,
              Arcane Portals, Windmills, Siege Foundry, and floating Collect bubbles).
            </p>
          </div>

          <div className="section-box">
            <div style={{ fontSize: 12, fontWeight: 800, color: '#7dd3fc', display: 'flex', gap: 6, alignItems: 'center' }}>
              <Swords size={15} /> RPS COMBAT &amp; OFFICERS
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.48 }}>
              Scout targets first! <strong>Infantry &gt; Cavalry</strong>,{' '}
              <strong>Cavalry &gt; Archers</strong>, and <strong>Archers &gt; Infantry</strong> (+25%
              counter bonus). Level up your 4 illustrated Officer Cards to multiply power and yield.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            className="btn btn-blue"
            onClick={() => {
              onEnter();
              onOpenWallet();
            }}
          >
            <Wallet size={15} /> Connect Stellar Wallet
          </button>
          <button className="btn btn-gold" onClick={onEnter}>
            Enter the Realm (Sandbox Ready)
          </button>
        </div>
      </div>
    </div>
  );
};
