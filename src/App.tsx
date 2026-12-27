import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  BookOpen,
  Castle,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Eye,
  Flame,
  Hammer,
  Loader2,
  Map as MapIcon,
  Pickaxe,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trees,
  Users,
  Wallet,
  Wheat,
  X,
} from 'lucide-react';
import {
  ActiveBuffs,
  BagItem,
  BattleLogEntry,
  BoostId,
  BuildingId,
  BuildingState,
  CombatOutcome,
  GameFX,
  HexTile,
  OfficerCard,
  Resources,
  ScreenAnchor,
  TacticalCard,
  TroopClass,
  TroopCounts,
  UnitTiers,
  ViewMode,
  WallDefenseAssignment,
  WalletInfo,
} from './types/game';
import {
  ARMORY_BOOST_CATALOG,
  CLAIM_STAKE_XLM,
  MAX_BUILDERS,
  PLAYER_HOME_TILE_ID,
  UNIT_TIER_INFO,
  WORLD_COLS,
  WORLD_ROWS,
  WORLD_TOTAL_TILES,
  calculateArmyPower,
  calculateTotalEmpirePower,
  calculateWallDefenseBonusPct,
  connectFreighter,
  createInitialActiveBuffs,
  createInitialBag,
  createInitialBuildings,
  createInitialHexMap,
  createInitialOfficers,
  createInitialTacticalCards,
  createInitialWallDefense,
  explorerTxUrl,
  fetchLatestLedger,
  fetchOnChainPlots,
  fetchXlmBalance,
  findRelocationBorderTile,
  formatSorobanError,
  fundWithFriendbot,
  getBuildingPrerequisites,
  getBuildingUpgradeCost,
  getOfficerBonusPct,
  getOfficerUpgradeCost,
  getOrCreateJudgeKeypair,
  getStrongholdTierMeta,
  initializeWalletSession,
  loadActiveWalletSession,
  loadWalletUserState,
  resolveBattleOutcome,
  saveActiveWalletSession,
  saveWalletUserState,
  shortenAddress,
  stellarGameService,
} from './services/stellarGame';
import { WorldCanvas } from './components/WorldCanvas';
import { BuildingModal } from './components/BuildingModal';
import { CombatModal } from './components/CombatModal';
import {
  BagModal,
  BattleLogModal,
  CommandBriefingModal,
  OfficersModal,
  WalletConnectModal,
} from './components/DockDrawers';

interface ToastMsg {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export const App: React.FC = () => {
  // Synchronously read any saved active wallet session + its wallet-linked empire on render 0
  // so browser refresh NEVER flashes starter guest state or overwrites saved progress!
  const initialSessionRef = useRef<{
    session: ReturnType<typeof loadActiveWalletSession>;
    saved: ReturnType<typeof loadWalletUserState>;
  } | null>(null);
  if (initialSessionRef.current === null) {
    const session = loadActiveWalletSession();
    const saved = session ? loadWalletUserState(session.publicKey) : null;
    initialSessionRef.current = { session, saved };
  }
  const bootSaved = initialSessionRef.current.saved;

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return sessionStorage.getItem('crownward_view_mode') === 'micro' ? 'micro' : 'macro';
    } catch {
      return 'macro';
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('crownward_view_mode', viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);
  const [tiles, setTiles] = useState<HexTile[]>(() => bootSaved?.tiles ?? createInitialHexMap());
  const [buildings, setBuildings] = useState<Record<BuildingId, BuildingState>>(
    () => bootSaved?.buildings ?? createInitialBuildings()
  );
  const [resources, setResources] = useState<Resources>(
    () =>
      bootSaved?.resources ?? {
        food: 1850,
        wood: 1650,
        iron: 1150,
        valorTokens: 240,
      }
  );
  const [troops, setTroops] = useState<TroopCounts>(
    () =>
      bootSaved?.troops ?? {
        infantry: 50,
        cavalry: 40,
        archers: 45,
      }
  );
  const [unitTiers, setUnitTiers] = useState<UnitTiers>(
    () =>
      bootSaved?.unitTiers ?? {
        infantry: 1,
        cavalry: 1,
        archers: 1,
      }
  );
  const [officers, setOfficers] = useState<OfficerCard[]>(
    () => bootSaved?.officers ?? createInitialOfficers()
  );
  const [tacticalCards, setTacticalCards] = useState<TacticalCard[]>(
    () => bootSaved?.tacticalCards ?? createInitialTacticalCards()
  );
  const [wallDefense, setWallDefense] = useState<WallDefenseAssignment>(
    () => bootSaved?.wallDefense ?? createInitialWallDefense()
  );
  const [activeBuffs, setActiveBuffs] = useState<ActiveBuffs>(
    () => bootSaved?.activeBuffs ?? createInitialActiveBuffs()
  );
  const [homeTileId, setHomeTileId] = useState<number>(
    () => bootSaved?.homeTileId ?? PLAYER_HOME_TILE_ID
  );
  const [claimedXlmDelta, setClaimedXlmDelta] = useState<number>(
    () => bootSaved?.claimedXlmDelta ?? 0
  );
  const [bag, setBag] = useState<BagItem[]>(() => bootSaved?.bag ?? createInitialBag());
  const [battleLog, setBattleLog] = useState<BattleLogEntry[]>(() => bootSaved?.battleLog ?? []);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const onChainXlmRef = useRef<number>(0);
  const claimedXlmDeltaRef = useRef<number>(claimedXlmDelta);
  claimedXlmDeltaRef.current = claimedXlmDelta;
  const homeTileIdRef = useRef<number>(homeTileId);
  homeTileIdRef.current = homeTileId;

  const [ledger, setLedger] = useState<number>(6441000);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [wallet, setWallet] = useState<WalletInfo>({
    connected: false,
    mode: null,
    publicKey: null,
    xlmBalance: 0,
    funded: false,
  });

  const [selectedHexId, setSelectedHexId] = useState<number | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<BuildingId | null>(null);
  const [combatTileId, setCombatTileId] = useState<number | null>(null);
  const [combatOutcome, setCombatOutcome] = useState<CombatOutcome | null>(null);

  const [activeDrawer, setActiveDrawer] = useState<'officers' | 'bag' | 'log' | null>(null);
  const [showWalletModal, setShowWalletModal] = useState<boolean>(false);
  const [showBriefing, setShowBriefing] = useState<boolean>(false);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(loadActiveWalletSession())
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [friendbotBusy, setFriendbotBusy] = useState<boolean>(false);
  const [friendbotStatus, setFriendbotStatus] = useState<string | null>(null);
  const [friendbotError, setFriendbotError] = useState<string | null>(null);

  const isRealmUnlocked = Boolean(
    wallet.connected && wallet.publicKey && wallet.funded && wallet.xlmBalance > 0
  );

  const [anchors, setAnchors] = useState<Record<string, ScreenAnchor>>({});
  const [hoverLabel, setHoverLabel] = useState<{
    label: string;
    sub: string;
    x: number;
    y: number;
  } | null>(null);
  const [latestFX, setLatestFX] = useState<GameFX | null>(null);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  const [garrisonOpen, setGarrisonOpen] = useState<boolean>(false);
  const activeDrawerRef = useRef<'officers' | 'bag' | 'log' | null>(null);
  activeDrawerRef.current = activeDrawer;
  const hydratedWalletRef = useRef<string | null>(
    initialSessionRef.current.session?.publicKey ?? null
  );

  // Auto-restore last connected Stellar Testnet wallet session on page refresh & hydrate its empire
  useEffect(() => {
    const savedSession = loadActiveWalletSession();
    if (!savedSession) {
      setRestoringSession(false);
      return;
    }
    let alive = true;
    const savedState = loadWalletUserState(savedSession.publicKey);
    if (savedState) {
      setTiles(savedState.tiles);
      setBuildings(savedState.buildings);
      setResources(savedState.resources);
      setTroops(savedState.troops);
      setUnitTiers(savedState.unitTiers);
      setOfficers(savedState.officers);
      setBag(savedState.bag);
      setBattleLog(savedState.battleLog);
      setUnreadCount(0);
    }
    hydratedWalletRef.current = savedSession.publicKey;

    void (async () => {
      try {
        const init = await initializeWalletSession(savedSession.publicKey, 7_000);
        if (!alive) return;
        onChainXlmRef.current = init.balance;
        const effectiveBalance = Math.max(
          0,
          Number((init.balance + claimedXlmDeltaRef.current).toFixed(2))
        );
        setWallet({
          connected: true,
          mode: savedSession.mode,
          publicKey: savedSession.publicKey,
          xlmBalance: init.funded ? effectiveBalance : 0,
          funded: init.funded,
        });
      } catch {
        if (!alive) return;
        // Keep session connected in unfunded state so user can retry Horizon check or claim Friendbot
        setWallet({
          connected: true,
          mode: savedSession.mode,
          publicKey: savedSession.publicKey,
          xlmBalance: 0,
          funded: false,
        });
      } finally {
        if (alive) setRestoringSession(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // Wallet-linked persistence: hydrate saved empire mapped to `crownward_user_${connectedAddress}`
  useEffect(() => {
    const addr = wallet.connected ? wallet.publicKey : null;
    if (!addr) {
      hydratedWalletRef.current = null;
      return;
    }
    if (hydratedWalletRef.current === addr) return;
    const saved = loadWalletUserState(addr);
    if (saved) {
      setHomeTileId(saved.homeTileId);
      setClaimedXlmDelta(saved.claimedXlmDelta);
      claimedXlmDeltaRef.current = saved.claimedXlmDelta;
      setTiles(saved.tiles);
      setBuildings(saved.buildings);
      setResources(saved.resources);
      setTroops(saved.troops);
      setUnitTiers(saved.unitTiers);
      setOfficers(saved.officers);
      setTacticalCards(saved.tacticalCards);
      setWallDefense(saved.wallDefense);
      setActiveBuffs(saved.activeBuffs);
      setBag(saved.bag);
      setBattleLog(saved.battleLog);
      setUnreadCount(0);
      if (onChainXlmRef.current > 0) {
        setWallet((w) => ({
          ...w,
          xlmBalance: Math.max(
            0,
            Number((onChainXlmRef.current + saved.claimedXlmDelta).toFixed(2))
          ),
        }));
      }
    }
    hydratedWalletRef.current = addr;
  }, [wallet.connected, wallet.publicKey]);

  // Persist full wallet-linked realm state to `crownward_user_${connectedAddress}`
  useEffect(() => {
    const addr = wallet.connected ? wallet.publicKey : null;
    if (!addr || hydratedWalletRef.current !== addr) return;
    saveWalletUserState(addr, {
      homeTileId,
      claimedXlmDelta,
      tiles,
      buildings,
      resources,
      troops,
      unitTiers,
      officers,
      tacticalCards,
      wallDefense,
      activeBuffs,
      bag,
      battleLog,
    });
  }, [
    wallet.connected,
    wallet.publicKey,
    homeTileId,
    claimedXlmDelta,
    tiles,
    buildings,
    resources,
    troops,
    unitTiers,
    officers,
    tacticalCards,
    wallDefense,
    activeBuffs,
    bag,
    battleLog,
  ]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const pushToast = useCallback((kind: ToastMsg['kind'], text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const appendLog = useCallback((entry: BattleLogEntry) => {
    setBattleLog((prev) => [entry, ...prev].slice(0, 50));
    if (activeDrawerRef.current !== 'log') {
      setUnreadCount((c) => c + 1);
    }
  }, []);

  const triggerFX = useCallback(
    (view: ViewMode, targetId: number | BuildingId, color: string, kind: GameFX['kind']) => {
      setLatestFX({ id: `${Date.now()}-${Math.random()}`, view, targetId, color, kind });
    },
    []
  );

  // Quartermaster (Steward Orin) passive gathering multiplier & building cost discount
  const quartermasterBonusPct = useMemo(() => {
    const qm = officers.find((o) => o.specialty === 'economy');
    return qm ? getOfficerBonusPct(qm) : 0;
  }, [officers]);

  const economyBoostMult = useMemo(
    () => 1 + quartermasterBonusPct / 100,
    [quartermasterBonusPct]
  );

  // 1-second timer: completes active building upgrades and updates Macro Map Castle Level!
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      setBuildings((prev) => {
        let changed = false;
        const next: Record<BuildingId, BuildingState> = { ...prev };
        for (const key of Object.keys(prev) as BuildingId[]) {
          const b = prev[key];
          if (b.upgradingUntil && now >= b.upgradingUntil) {
            changed = true;
            const newLv = Math.min(b.maxLevel, b.level + 1);
            next[key] = { ...b, level: newLv, upgradingUntil: null };

            if (key === 'keep') {
              // Immediately transform player's 3D castle level & yield scaling on the Macro World Map!
              const tierMeta = getStrongholdTierMeta(newLv);
              const curHomeId = homeTileIdRef.current;
              setTiles((prevTiles) =>
                prevTiles.map((t) =>
                  t.id === curHomeId
                    ? {
                        ...t,
                        strongholdLevel: newLv,
                        yieldPerTick: Number((0.05 * tierMeta.yieldMultiplier).toFixed(3)),
                      }
                    : t
                )
              );
              pushToast(
                'success',
                `Master Keep reached Level ${newLv} (${tierMeta.label})! Your 3D castle evolved on the World Map.`
              );
            } else {
              pushToast('success', `${b.name} upgraded to Level ${newLv}!`);
            }
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pushToast]);

  // 8-second tick: passive Farm / Waterwheel / Iron Mine accumulation + non-overlapping Stellar ledger sync
  useEffect(() => {
    let alive = true;
    let inFlight = false;
    const sync = async () => {
      if (inFlight || (typeof document !== 'undefined' && document.hidden)) return;
      inFlight = true;
      try {
        const latest = await fetchLatestLedger();
        if (!alive) return;
        setLedger((prev) => (latest > prev ? latest : prev + 1));

        setBuildings((prev) => ({
          ...prev,
          farm: {
            ...prev.farm,
            pendingCollect: Math.min(
              999,
              (prev.farm.pendingCollect || 0) + Math.round(prev.farm.level * 22 * economyBoostMult)
            ),
          },
          orchard: {
            ...prev.orchard,
            pendingCollect: Math.min(
              999,
              (prev.orchard.pendingCollect || 0) +
                Math.round(prev.orchard.level * 18 * economyBoostMult)
            ),
          },
          fishery: {
            ...prev.fishery,
            pendingCollect: Math.min(
              999,
              (prev.fishery.pendingCollect || 0) +
                Math.round(prev.fishery.level * 16 * economyBoostMult)
            ),
          },
          lumber_mill: {
            ...prev.lumber_mill,
            pendingCollect: Math.min(
              999,
              (prev.lumber_mill.pendingCollect || 0) +
                Math.round(prev.lumber_mill.level * 20 * economyBoostMult)
            ),
          },
          iron_mine: {
            ...prev.iron_mine,
            pendingCollect: Math.min(
              999,
              (prev.iron_mine.pendingCollect || 0) +
                Math.round(prev.iron_mine.level * 16 * economyBoostMult)
            ),
          },
        }));

        setTiles((prev) =>
          prev.map((t) =>
            t.kind === 'player'
              ? {
                  ...t,
                  pendingXlmYield: Number((t.pendingXlmYield + t.yieldPerTick).toFixed(3)),
                }
              : t
          )
        );

        if (wallet.publicKey) {
          try {
            const bal = await fetchXlmBalance(wallet.publicKey, 6_000);
            if (alive) {
              onChainXlmRef.current = bal.balance;
              const effectiveBalance = Math.max(
                0,
                Number((bal.balance + claimedXlmDeltaRef.current).toFixed(2))
              );
              setWallet((w) =>
                w.publicKey === wallet.publicKey
                  ? {
                      ...w,
                      xlmBalance: bal.funded ? effectiveBalance : 0,
                      funded: bal.funded,
                    }
                  : w
              );
            }
          } catch {
            // ignore transient poll error
          }
        }
      } finally {
        inFlight = false;
      }
    };

    void sync();
    const id = window.setInterval(sync, 8000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [economyBoostMult, wallet.publicKey]);

  // Sync live on-chain plot ownership from Soroban so already-claimed plots show up accurately on the World Map
  useEffect(() => {
    let alive = true;
    const syncChainPlots = async () => {
      const chainPlots = await fetchOnChainPlots();
      if (!alive || chainPlots.length === 0) return;
      const byId = new Map(chainPlots.map((p) => [p.id, p]));
      setTiles((prev) =>
        prev.map((t) => {
          const cp = byId.get(t.id);
          if (!cp || !cp.owner) return t;
          // Keep starter Plot #43 as the player's local Stronghold view even when seeded to deployer on-chain
          if (t.id === PLAYER_HOME_TILE_ID) return t;
          if (wallet.publicKey && cp.owner === wallet.publicKey) {
            return {
              ...t,
              kind: 'player',
              owner: cp.owner,
              ownerLabel: 'Your Territory',
              factionColor: '#0ea5e9',
              strongholdLevel: Math.max(t.strongholdLevel, cp.strongholdLevel, 1),
              yieldPerTick: Math.max(t.yieldPerTick, 0.04),
            };
          }
          // Mark any empty frontier hex already claimed by another player on-chain as an occupied Rival outpost
          if (t.kind === 'empty') {
            return {
              ...t,
              kind: 'rival',
              owner: cp.owner,
              ownerLabel: `Lord ${shortenAddress(cp.owner)}`,
              factionColor: '#f59e0b',
              strongholdLevel: Math.max(1, cp.strongholdLevel),
              stakeXlm: CLAIM_STAKE_XLM,
            };
          }
          return t;
        })
      );
    };
    void syncChainPlots();
    return () => {
      alive = false;
    };
  }, [wallet.publicKey]);

  // Wallet: Fast Built-In Testnet Burner creation + Friendbot (with clear step feedback & strict timeouts!)
  const handleCreateBurnerAndFund = useCallback(async () => {
    setFriendbotBusy(true);
    setFriendbotError(null);
    setFriendbotStatus('Checking local Testnet keypair...');
    try {
      const kp = getOrCreateJudgeKeypair();
      const targetPub = kp.publicKey();

      // Fast path: if this browser's keypair is already funded on Stellar Testnet, connect immediately (<1s)!
      try {
        const existing = await initializeWalletSession(targetPub, 4_500);
        if (!existing.needsFunding) {
          onChainXlmRef.current = existing.balance;
          const saved = loadWalletUserState(targetPub);
          const delta = saved?.claimedXlmDelta ?? 0;
          saveActiveWalletSession({ mode: 'burner', publicKey: targetPub });
          setWallet({
            connected: true,
            mode: 'burner',
            publicKey: targetPub,
            xlmBalance: Math.max(0, Number((existing.balance + delta).toFixed(2))),
            funded: true,
          });
          setShowWalletModal(false);
          pushToast('success', `Demo Testnet Wallet unlocked (${(existing.balance + delta).toFixed(1)} XLM).`);
          return;
        }
      } catch {
        // Proceed straight to Friendbot if pre-check timed out or returned 404
      }

      setFriendbotStatus('Requesting 10,000 XLM from Stellar Friendbot...');
      pushToast('info', 'Requesting 10,000 free XLM from Stellar Friendbot...');
      const res = await fundWithFriendbot(targetPub);

      // Re-fetch live Horizon Testnet balance to confirm funds before unlocking the realm
      setFriendbotStatus('Verifying live Horizon Testnet balance...');
      let balance = 10000;
      try {
        const init = await initializeWalletSession(targetPub, 5_500);
        if (init.funded && init.balance > 0) balance = init.balance;
      } catch {
        // Friendbot returned HTTP 200; background poller refreshes exact Horizon balance
      }

      onChainXlmRef.current = balance;
      const saved = loadWalletUserState(targetPub);
      const delta = saved?.claimedXlmDelta ?? 0;
      saveActiveWalletSession({ mode: 'burner', publicKey: targetPub });
      setWallet({
        connected: true,
        mode: 'burner',
        publicKey: targetPub,
        xlmBalance: Math.max(0, Number((balance + delta).toFixed(2))),
        funded: true,
      });

      if (res.alreadyFunded) {
        pushToast('success', `Demo Testnet Wallet unlocked (${balance.toFixed(1)} XLM).`);
      } else {
        appendLog({
          id: `fb-${Date.now()}`,
          action: 'FRIENDBOT',
          title: 'Demo Testnet Wallet Funded',
          summary: `Friendbot credited ${shortenAddress(targetPub)} with 10,000 Testnet XLM.`,
          txHash: res.txHash,
          explorerUrl: explorerTxUrl(res.txHash),
          ledger,
          timestamp: Date.now(),
          onChainMode: 'testnet',
        });
        pushToast('success', `10,000 Testnet XLM received! Realm unlocked.`);
      }
      setShowWalletModal(false);
    } catch (err: unknown) {
      const msg = formatSorobanError(err);
      setFriendbotError(msg);
      pushToast('error', msg);
    } finally {
      setFriendbotBusy(false);
      setFriendbotStatus(null);
    }
  }, [appendLog, ledger, pushToast]);

  const handleFundExistingWallet = useCallback(async () => {
    if (!wallet.publicKey) {
      setShowWalletModal(true);
      return;
    }
    setFriendbotBusy(true);
    setFriendbotError(null);
    setFriendbotStatus('Claiming 10,000 XLM from Stellar Friendbot...');
    try {
      pushToast('info', 'Requesting 10,000 free Testnet XLM from Stellar Friendbot...');
      const res = await fundWithFriendbot(wallet.publicKey);
      setFriendbotStatus('Verifying live Horizon Testnet balance...');
      let balance = 10000;
      try {
        const init = await initializeWalletSession(wallet.publicKey, 6_000);
        if (init.funded && init.balance > 0) balance = init.balance;
      } catch {
        // Friendbot succeeded; use confirmed 10,000 XLM and let poller sync exact balance
      }
      onChainXlmRef.current = balance;
      const saved = loadWalletUserState(wallet.publicKey);
      const delta = saved?.claimedXlmDelta ?? claimedXlmDeltaRef.current;
      const effectiveBal = Math.max(0, Number((balance + delta).toFixed(2)));
      setWallet((w) => ({ ...w, xlmBalance: effectiveBal, funded: true }));
      if (res.alreadyFunded) {
        pushToast('success', `Wallet funded (${balance.toFixed(1)} XLM). Realm unlocked!`);
      } else {
        appendLog({
          id: `fb-${Date.now()}`,
          action: 'FRIENDBOT',
          title: 'Testnet Wallet Funded',
          summary: `Friendbot credited ${shortenAddress(wallet.publicKey)} with 10,000 Testnet XLM.`,
          txHash: res.txHash,
          explorerUrl: explorerTxUrl(res.txHash),
          ledger,
          timestamp: Date.now(),
          onChainMode: 'testnet',
        });
        pushToast('success', '10,000 Testnet XLM received via Friendbot! Realm unlocked.');
      }
      setShowWalletModal(false);
    } catch (err: unknown) {
      const msg = formatSorobanError(err);
      setFriendbotError(msg);
      pushToast('error', msg);
    } finally {
      setFriendbotBusy(false);
      setFriendbotStatus(null);
    }
  }, [wallet.publicKey, appendLog, ledger, pushToast]);

  const handleDisconnectWallet = () => {
    saveActiveWalletSession(null);
    hydratedWalletRef.current = null;
    setWallet({
      connected: false,
      mode: null,
      publicKey: null,
      xlmBalance: 0,
      funded: false,
    });
    setSelectedHexId(null);
    setSelectedBuildingId(null);
    setCombatTileId(null);
    setActiveDrawer(null);
    setShowBriefing(false);
    setViewMode('macro');
    setHomeTileId(PLAYER_HOME_TILE_ID);
    setClaimedXlmDelta(0);
    claimedXlmDeltaRef.current = 0;
    onChainXlmRef.current = 0;
    setTiles(createInitialHexMap());
    setBuildings(createInitialBuildings());
    setResources({ food: 1850, wood: 1650, iron: 1150, valorTokens: 240 });
    setTroops({ infantry: 50, cavalry: 40, archers: 45 });
    setUnitTiers({ infantry: 1, cavalry: 1, archers: 1 });
    setOfficers(createInitialOfficers());
    setTacticalCards(createInitialTacticalCards());
    setWallDefense(createInitialWallDefense());
    setActiveBuffs(createInitialActiveBuffs());
    setBag(createInitialBag());
    setBattleLog([]);
    setUnreadCount(0);
    setFriendbotError(null);
    setShowWalletModal(false);
    pushToast('info', 'Wallet disconnected. Your progress remains saved to your Stellar address.');
  };

  const handleConnectFreighter = async () => {
    setFriendbotBusy(true);
    setFriendbotError(null);
    setFriendbotStatus('Connecting Freighter & checking Horizon balance...');
    try {
      const pub = await connectFreighter();
      const init = await initializeWalletSession(pub, 7_000);
      onChainXlmRef.current = init.balance;
      const saved = loadWalletUserState(pub);
      const delta = saved?.claimedXlmDelta ?? 0;
      const effectiveBal = Math.max(0, Number((init.balance + delta).toFixed(2)));
      saveActiveWalletSession({ mode: 'freighter', publicKey: pub });
      setWallet({
        connected: true,
        mode: 'freighter',
        publicKey: pub,
        xlmBalance: effectiveBal,
        funded: init.funded,
      });
      if (!init.needsFunding) {
        setShowWalletModal(false);
        pushToast('success', `Freighter connected (${init.balance.toFixed(1)} XLM). Realm unlocked!`);
      } else {
        pushToast(
          'info',
          `Freighter connected with 0 XLM. Click "Claim 10,000 Free Testnet XLM" to unlock the realm.`
        );
      }
    } catch (err: unknown) {
      const msg = formatSorobanError(err);
      setFriendbotError(msg);
      pushToast('error', msg);
    } finally {
      setFriendbotBusy(false);
      setFriendbotStatus(null);
    }
  };

  /* ============================================================================
   * MACRO WORLD MAP ACTIONS
   * ========================================================================== */

  const handleClaimTerritory = async (tile: HexTile) => {
    if (!isRealmUnlocked) {
      setShowWalletModal(true);
      return;
    }
    setBusyAction('claim');
    try {
      const receipt = await stellarGameService.claim_plot(wallet, tile.id, ledger);
      setLedger(receipt.ledger);
      setTiles((prev) =>
        prev.map((t) =>
          t.id === tile.id
            ? {
                ...t,
                kind: 'player',
                owner: wallet.publicKey || 'PLAYER_HOME',
                ownerLabel: 'Your Territory',
                factionColor: '#0ea5e9',
                strongholdLevel: 1,
                stakeXlm: CLAIM_STAKE_XLM,
                yieldPerTick: 0.04,
                pendingXlmYield: 0,
              }
            : t
        )
      );
      triggerFX('macro', tile.id, '#38bdf8', 'claim');
      appendLog({
        id: `claim-${Date.now()}`,
        action: 'CLAIM',
        title: `Claimed ${tile.name}`,
        summary: `Staked ${CLAIM_STAKE_XLM} XLM to establish a Lv.1 Wooden Outpost on Hex #${tile.id}.`,
        txHash: receipt.txHash,
        explorerUrl: receipt.explorerUrl,
        ledger: receipt.ledger,
        timestamp: Date.now(),
        onChainMode: receipt.onChainMode,
      });
      if (wallet.publicKey) {
        void fetchXlmBalance(wallet.publicKey, 6_000)
          .then((bal) => setWallet((w) => ({ ...w, xlmBalance: bal.balance })))
          .catch(() => {});
      }
      pushToast('success', `Claimed ${tile.name}! Wooden Outpost (Lv.1) raised.`);
    } catch (err: unknown) {
      const msg = formatSorobanError(err);
      if (msg.includes('already claimed on-chain')) {
        setTiles((prev) =>
          prev.map((t) =>
            t.id === tile.id && t.kind === 'empty'
              ? {
                  ...t,
                  kind: 'rival',
                  ownerLabel: 'Rival Commander',
                  factionColor: '#f59e0b',
                  strongholdLevel: 1,
                  stakeXlm: CLAIM_STAKE_XLM,
                }
              : t
          )
        );
      }
      pushToast('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGatherNode = async (tile: HexTile) => {
    if (!isRealmUnlocked) {
      setShowWalletModal(true);
      return;
    }
    if (!tile.resourceNodeType) return;
    const baseGain = Math.min(tile.resourceStock || 0, Math.round(240 * economyBoostMult));
    if (baseGain <= 0) {
      pushToast('info', 'This resource node is depleted. Raid an NPC fort or check another node!');
      return;
    }
    const rType = tile.resourceNodeType;
    setResources((prev) => ({
      ...prev,
      [rType]: prev[rType] + baseGain,
      valorTokens: prev.valorTokens + 15,
    }));
    setTiles((prev) =>
      prev.map((t) =>
        t.id === tile.id ? { ...t, resourceStock: Math.max(0, (t.resourceStock || 0) - baseGain) } : t
      )
    );
    triggerFX('macro', tile.id, '#facc15', 'collect');
    pushToast('success', `Gathered +${baseGain} ${rType.toUpperCase()} & +15 Valor Tokens!`);
  };

  const handleHarvestXlm = async (tile: HexTile) => {
    if (!isRealmUnlocked) {
      setShowWalletModal(true);
      return;
    }
    if (tile.pendingXlmYield < 0.05) {
      pushToast('info', 'XLM yield is still accumulating. Wait a few seconds!');
      return;
    }
    setBusyAction('harvest');
    try {
      const accrued = tile.pendingXlmYield;
      const receipt = await stellarGameService.harvest_yield(
        wallet,
        tile.id,
        ledger,
        accrued,
        tile.strongholdLevel
      );
      const reward = receipt.harvestYield ?? {
        xlm: Number(accrued.toFixed(2)),
        food: 120 * Math.max(1, tile.strongholdLevel),
        wood: 100 * Math.max(1, tile.strongholdLevel),
        iron: 75 * Math.max(1, tile.strongholdLevel),
        valorTokens: 25 + Math.max(1, tile.strongholdLevel) * 10,
      };
      setLedger(receipt.ledger);

      const nextTiles = tiles.map((t) =>
        t.id === tile.id ? { ...t, pendingXlmYield: 0 } : t
      );
      const nextResources: Resources = {
        food: resources.food + reward.food,
        wood: resources.wood + reward.wood,
        iron: resources.iron + reward.iron,
        valorTokens: resources.valorTokens + reward.valorTokens,
      };
      const nextDelta = Number((claimedXlmDeltaRef.current + reward.xlm).toFixed(2));
      claimedXlmDeltaRef.current = nextDelta;

      const logEntry: BattleLogEntry = {
        id: `harv-${Date.now()}`,
        action: 'HARVEST',
        title: `Harvested ${tile.name}`,
        summary: `Collected +${reward.xlm.toFixed(2)} XLM, +${reward.food}F / +${reward.wood}W / +${reward.iron}I & +${reward.valorTokens} Valor.`,
        txHash: receipt.txHash,
        explorerUrl: receipt.explorerUrl,
        ledger: receipt.ledger,
        timestamp: Date.now(),
        onChainMode: receipt.onChainMode,
      };
      const nextLog = [logEntry, ...battleLog].slice(0, 50);

      // Update React balances atomically & persist immediately to crownward_user_${addr} so polling/reload never reverts
      setTiles(nextTiles);
      setResources(nextResources);
      setClaimedXlmDelta(nextDelta);
      setBattleLog(nextLog);
      if (activeDrawerRef.current !== 'log') {
        setUnreadCount((c) => c + 1);
      }
      setWallet((prev) => {
        const base = onChainXlmRef.current > 0 ? onChainXlmRef.current : prev.xlmBalance;
        return {
          ...prev,
          xlmBalance: Number((base + nextDelta).toFixed(2)),
        };
      });

      if (wallet.publicKey) {
        saveWalletUserState(wallet.publicKey, {
          homeTileId,
          claimedXlmDelta: nextDelta,
          tiles: nextTiles,
          buildings,
          resources: nextResources,
          troops,
          unitTiers,
          officers,
          tacticalCards,
          wallDefense,
          activeBuffs,
          bag,
          battleLog: nextLog,
        });
      }

      triggerFX('macro', tile.id, '#fde047', 'collect');
      pushToast(
        'success',
        `Harvested +${reward.xlm.toFixed(2)} XLM, +${reward.food}F / +${reward.wood}W / +${reward.iron}I & +${reward.valorTokens} Valor!`
      );
    } catch (err: unknown) {
      pushToast('error', formatSorobanError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleScoutTile = (tileId: number) => {
    setTiles((prev) => prev.map((t) => (t.id === tileId ? { ...t, scouted: true } : t)));
    pushToast('info', 'Scouts returned! Enemy Infantry / Cavalry / Archer formation revealed.');
  };

  const handleLaunchAttack = async (
    tile: HexTile,
    sentTroops: TroopCounts,
    officer: OfficerCard,
    attackStake: number
  ) => {
    if (!isRealmUnlocked) {
      setShowWalletModal(true);
      return;
    }
    const safeStake = Math.max(1, Math.min(500, Math.round(Number(attackStake) || 2)));
    setBusyAction('attack');
    try {
      const receipt = await stellarGameService.attack_plot(
        wallet,
        tile.id,
        sentTroops,
        officer,
        ledger,
        safeStake
      );
      setLedger(receipt.ledger);

      const curAttackBoostPct =
        activeBuffs.attackBoostUntil && activeBuffs.attackBoostUntil > Date.now() ? 20 : 0;
      const curCardAttackPct = tacticalCards
        .filter((c) => c.unlocked && c.equippedForRaid)
        .reduce((sum, c) => sum + c.attackBonusPct, 0);

      const outcome = resolveBattleOutcome({
        tile,
        sentTroops,
        playerTiers: unitTiers,
        officer,
        receipt,
        attackStake: safeStake,
        foundryLevel: buildings.foundry.level,
        attackBoostPct: curAttackBoostPct,
        tacticalCardAttackPct: curCardAttackPct,
      });

      // Deduct troop losses
      setTroops((prev) => ({
        infantry: Math.max(0, prev.infantry - outcome.losses.infantry),
        cavalry: Math.max(0, prev.cavalry - outcome.losses.cavalry),
        archers: Math.max(0, prev.archers - outcome.losses.archers),
      }));

      // Award loot
      setResources((prev) => ({
        food: prev.food + (outcome.loot.food || 0),
        wood: prev.wood + (outcome.loot.wood || 0),
        iron: prev.iron + (outcome.loot.iron || 0),
        valorTokens: prev.valorTokens + (outcome.loot.valorTokens || 0),
      }));

      // Fair Combat Escrow Settlement: persist net XLM delta so polling never reverts it
      const nextDelta = Number((claimedXlmDeltaRef.current + outcome.netXlmDelta).toFixed(2));
      claimedXlmDeltaRef.current = nextDelta;
      setClaimedXlmDelta(nextDelta);
      setWallet((prev) => {
        const base = onChainXlmRef.current > 0 ? onChainXlmRef.current : prev.xlmBalance;
        return {
          ...prev,
          xlmBalance: Math.max(0, Number((base + nextDelta).toFixed(2))),
        };
      });

      // If victory on Rival or NPC Fort, transfer ownership!
      if (outcome.victory && tile.kind !== 'npc_resource') {
        setTiles((prev) =>
          prev.map((t) =>
            t.id === tile.id
              ? {
                  ...t,
                  kind: 'player',
                  owner: wallet.publicKey || 'PLAYER_HOME',
                  ownerLabel: 'Your Territory',
                  factionColor: '#0ea5e9',
                  stakeXlm: safeStake,
                  yieldPerTick: Math.max(0.05, t.strongholdLevel * 0.03),
                  scouted: true,
                }
              : t
          )
        );
      }

      triggerFX(
        'macro',
        tile.id,
        outcome.victory ? '#38bdf8' : '#ef4444',
        outcome.victory ? 'attack-win' : 'attack-lose'
      );

      appendLog({
        id: `atk-${Date.now()}`,
        action: tile.kind.startsWith('npc') ? 'RAID' : 'ATTACK',
        title: outcome.victory ? `Conquered ${tile.name}` : `Repelled at ${tile.name}`,
        summary: `${outcome.escrowSummary} · ${officer.name} (${sentTroops.infantry}I/${sentTroops.cavalry}C/${sentTroops.archers}A)`,
        txHash: receipt.txHash,
        explorerUrl: receipt.explorerUrl,
        ledger: receipt.ledger,
        timestamp: Date.now(),
        onChainMode: receipt.onChainMode,
        victory: outcome.victory,
        rpsNote: outcome.rpsSummary,
      });

      setCombatOutcome(outcome);
    } catch (err: unknown) {
      pushToast('error', formatSorobanError(err));
    } finally {
      setBusyAction(null);
    }
  };

  /* ============================================================================
   * MICRO STRONGHOLD ACTIONS
   * ========================================================================== */

  const activeBuilders = useMemo(
    () =>
      Object.values(buildings).filter((b) => b.upgradingUntil && b.upgradingUntil > nowMs).length,
    [buildings, nowMs]
  );

  const handleStartUpgrade = async (buildingId: BuildingId) => {
    if (!isRealmUnlocked) {
      setShowWalletModal(true);
      return;
    }
    const b = buildings[buildingId];
    const targetLv = b.level + 1;
    if (targetLv > b.maxLevel) return;

    const prereqs = getBuildingPrerequisites(buildingId, targetLv);
    if (!prereqs.every((p) => buildings[p.buildingId].level >= p.minLevel)) {
      pushToast('error', 'Build prerequisites are not yet met!');
      return;
    }
    if (activeBuilders >= MAX_BUILDERS) {
      pushToast('error', 'All builders are busy! Use an Arcane Builder Scroll from your Bag.');
      return;
    }

    const cost = getBuildingUpgradeCost(buildingId, targetLv, quartermasterBonusPct);
    if (resources.food < cost.food || resources.wood < cost.wood || resources.iron < cost.iron) {
      pushToast('error', 'Not enough Food, Wood, or Iron for this upgrade.');
      return;
    }

    // Deduct resources & start builder
    setResources((prev) => ({
      ...prev,
      food: prev.food - cost.food,
      wood: prev.wood - cost.wood,
      iron: prev.iron - cost.iron,
    }));

    setBuildings((prev) => ({
      ...prev,
      [buildingId]: {
        ...prev[buildingId],
        upgradingUntil: Date.now() + cost.durationMs,
        upgradeDurationMs: cost.durationMs,
      },
    }));
    triggerFX('micro', buildingId, '#fbbf24', 'upgrade');

    // If Master Keep, also record upgrade_stronghold on Stellar/Soroban!
    if (buildingId === 'keep') {
      try {
        const ownedOnChainTile = wallet.publicKey
          ? tiles.find((t) => t.owner === wallet.publicKey && t.strongholdLevel < targetLv)
          : undefined;
        const targetPlotId = ownedOnChainTile ? ownedOnChainTile.id : PLAYER_HOME_TILE_ID;
        const receipt = await stellarGameService.upgrade_stronghold(
          wallet,
          targetPlotId,
          targetLv,
          ledger
        );
        setLedger(receipt.ledger);
        appendLog({
          id: `upg-${Date.now()}`,
          action: 'UPGRADE',
          title: `Master Keep → Level ${targetLv}`,
          summary: `Initiated Stronghold expansion to Lv.${targetLv} on Hex #${targetPlotId} via Stellar.`,
          txHash: receipt.txHash,
          explorerUrl: receipt.explorerUrl,
          ledger: receipt.ledger,
          timestamp: Date.now(),
          onChainMode: receipt.onChainMode,
        });
      } catch (err: unknown) {
        pushToast('error', formatSorobanError(err));
      }
    } else {
      pushToast('info', `${b.name} upgrade to Lv.${targetLv} started (${Math.round(cost.durationMs / 1000)}s).`);
    }
  };

  const handleUseSpeedup = () => {
    const scroll = bag.find((i) => i.id === 'speedup_15s');
    if (!scroll || scroll.quantity <= 0) return;

    setBag((prev) =>
      prev.map((i) => (i.id === 'speedup_15s' ? { ...i, quantity: i.quantity - 1 } : i))
    );
    setBuildings((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next) as BuildingId[]) {
        if (next[k].upgradingUntil) {
          next[k] = { ...next[k], upgradingUntil: Date.now() - 10 };
        }
      }
      return next;
    });
    pushToast('success', 'Arcane Builder Scroll used — all active upgrades finished immediately!');
  };

  const handleCollectBuilding = (buildingId: BuildingId) => {
    const b = buildings[buildingId];
    if (!b.produces || !b.pendingCollect || b.pendingCollect < 1) return;
    const amt = Math.floor(b.pendingCollect);
    const resKey = b.produces;
    setResources((prev) => ({ ...prev, [resKey]: prev[resKey] + amt }));
    setBuildings((prev) => ({
      ...prev,
      [buildingId]: { ...prev[buildingId], pendingCollect: 0 },
    }));
    triggerFX('micro', buildingId, '#fde047', 'collect');
    pushToast('success', `Collected +${amt} ${resKey.toUpperCase()} from ${b.name}!`);
  };

  const handleTrainTroops = (cls: TroopClass, qty: number) => {
    const spec = UNIT_TIER_INFO[cls][unitTiers[cls]];
    const fCost = spec.trainCost.food * qty;
    const wCost = spec.trainCost.wood * qty;
    const iCost = spec.trainCost.iron * qty;
    if (resources.food < fCost || resources.wood < wCost || resources.iron < iCost) {
      pushToast('error', 'Insufficient resources to train these troops.');
      return;
    }
    setResources((prev) => ({
      ...prev,
      food: prev.food - fCost,
      wood: prev.wood - wCost,
      iron: prev.iron - iCost,
    }));
    setTroops((prev) => ({ ...prev, [cls]: prev[cls] + qty }));
    const bId: BuildingId =
      cls === 'infantry' ? 'barracks' : cls === 'cavalry' ? 'stables' : 'archery_range';
    triggerFX('micro', bId, '#38bdf8', 'train');
    pushToast('success', `Trained +${qty} ${spec.name}! Visible garrison strengthened.`);
  };

  const handleUpgradeUnitTier = (cls: TroopClass) => {
    const curTier = unitTiers[cls];
    if (curTier >= 3) return;
    const nextTier = (curTier + 1) as 2 | 3;
    const spec = UNIT_TIER_INFO[cls][nextTier];
    const bId: BuildingId =
      cls === 'infantry' ? 'barracks' : cls === 'cavalry' ? 'stables' : 'archery_range';
    if (buildings[bId].level < spec.reqBuildingLevel) {
      pushToast('error', `Upgrade ${buildings[bId].name} to Lv.${spec.reqBuildingLevel} first.`);
      return;
    }
    const c = spec.tierUpgradeCost;
    if (resources.food < c.food || resources.wood < c.wood || resources.iron < c.iron) {
      pushToast('error', 'Insufficient resources for Arcane Portal Tier upgrade.');
      return;
    }
    setResources((prev) => ({
      ...prev,
      food: prev.food - c.food,
      wood: prev.wood - c.wood,
      iron: prev.iron - c.iron,
    }));
    setUnitTiers((prev) => ({ ...prev, [cls]: nextTier }));
    triggerFX('micro', bId, '#a855f7', 'upgrade');
    pushToast('success', `Arcane Portal awakened! ${spec.name} (Tier ${nextTier}) unlocked!`);
  };

  /* ============================================================================
   * OFFICERS & BAG ACTIONS
   * ========================================================================== */

  const handleEquipOfficer = (id: string) => {
    setOfficers((prev) => prev.map((o) => ({ ...o, equipped: o.id === id })));
    const found = officers.find((o) => o.id === id);
    if (found) pushToast('info', `${found.name} assigned as Active Commander.`);
  };

  const handleUpgradeOfficer = (id: string) => {
    const card = officers.find((o) => o.id === id);
    if (!card || card.level >= card.maxLevel) return;
    const cost = getOfficerUpgradeCost(card.level);
    if (
      resources.valorTokens < cost.valorTokens ||
      resources.food < cost.food ||
      resources.iron < cost.iron
    ) {
      pushToast('error', 'Not enough Valor Tokens or resources to promote this Officer.');
      return;
    }
    setResources((prev) => ({
      ...prev,
      valorTokens: prev.valorTokens - cost.valorTokens,
      food: prev.food - cost.food,
      iron: prev.iron - cost.iron,
    }));
    setOfficers((prev) =>
      prev.map((o) => (o.id === id ? { ...o, level: o.level + 1 } : o))
    );
    pushToast('success', `${card.name} promoted to Level ${card.level + 1}!`);
  };

  const handleUseBagItem = (id: string) => {
    const item = bag.find((i) => i.id === id);
    if (!item || item.quantity <= 0) return;

    if (item.kind === 'speedup') {
      if (activeBuilders === 0) {
        pushToast('info', 'No buildings are currently upgrading.');
        return;
      }
      handleUseSpeedup();
      return;
    }

    setBag((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity: i.quantity - 1 } : i))
    );

    if (item.icon === 'food') {
      setResources((r) => ({ ...r, food: r.food + item.value }));
      pushToast('success', `Opened ${item.name}: +${item.value} Food!`);
    } else if (item.icon === 'wood') {
      setResources((r) => ({ ...r, wood: r.wood + item.value }));
      pushToast('success', `Opened ${item.name}: +${item.value} Wood!`);
    } else if (item.icon === 'iron') {
      setResources((r) => ({ ...r, iron: r.iron + item.value }));
      pushToast('success', `Opened ${item.name}: +${item.value} Iron!`);
    } else if (item.icon === 'chest') {
      setResources((r) => ({ ...r, valorTokens: r.valorTokens + item.value }));
      pushToast('success', `Opened ${item.name}: +${item.value} Valor Tokens!`);
    }
  };

  /* ============================================================================
   * DERIVED METRICS
   * ========================================================================== */

  const ownedTileCount = useMemo(
    () => tiles.filter((t) => t.kind === 'player').length,
    [tiles]
  );

  // Auto-unlock Earnable Tactical Cards when players hit real empire milestones!
  useEffect(() => {
    if (!isRealmUnlocked) return;
    setTacticalCards((prev) => {
      let changed = false;
      const unlockedNames: string[] = [];
      const next = prev.map((c) => {
        if (c.unlocked) return c;
        const hitMilestone =
          (c.id === 'card_iron_bastion' && buildings.wall.level >= 2) ||
          (c.id === 'card_vanguard_surge' && ownedTileCount >= 2) ||
          (c.id === 'card_sovereign_banner' && buildings.keep.level >= 3);
        if (hitMilestone) {
          changed = true;
          unlockedNames.push(c.name);
          return { ...c, unlocked: true };
        }
        return c;
      });
      if (changed && unlockedNames.length > 0) {
        pushToast('success', `Milestone Unlocked! Earned Tactical Card: ${unlockedNames.join(', ')}!`);
      }
      return changed ? next : prev;
    });
  }, [isRealmUnlocked, buildings.wall.level, buildings.keep.level, ownedTileCount, pushToast]);

  const handleAssignWallOfficer = (officerId: string | null) => {
    setWallDefense((prev) => ({ ...prev, officerId }));
    const off = officerId ? officers.find((o) => o.id === officerId) : null;
    pushToast(
      'info',
      off ? `${off.name} stationed on Fortress Walls.` : 'Wall Commander slot cleared.'
    );
  };

  const handleAssignWallCard = (cardId: string | null) => {
    setWallDefense((prev) => ({ ...prev, cardId }));
    setTacticalCards((prev) =>
      prev.map((c) => ({ ...c, equippedOnWall: Boolean(cardId && c.id === cardId) }))
    );
    const card = cardId ? tacticalCards.find((c) => c.id === cardId) : null;
    pushToast(
      'info',
      card ? `${card.name} slotted on Fortress Walls (+${card.defenseBonusPct}% DEF).` : 'Wall tactical card removed.'
    );
  };

  const handleToggleTacticalWall = (cardId: string) => {
    const card = tacticalCards.find((c) => c.id === cardId);
    if (!card || !card.unlocked) return;
    const nextId = wallDefense.cardId === cardId ? null : cardId;
    handleAssignWallCard(nextId);
  };

  const handleToggleTacticalRaid = (cardId: string) => {
    const card = tacticalCards.find((c) => c.id === cardId);
    if (!card || !card.unlocked) return;
    const nextEquipped = !card.equippedForRaid;
    setTacticalCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, equippedForRaid: nextEquipped } : c))
    );
    pushToast(
      'info',
      nextEquipped
        ? `${card.name} equipped for Raids (+${card.attackBonusPct}% ATK).`
        : `${card.name} unequipped from Raids.`
    );
  };

  const handleBuyBoost = (boostId: BoostId) => {
    if (!isRealmUnlocked) {
      setShowWalletModal(true);
      return;
    }
    const spec = ARMORY_BOOST_CATALOG.find((b) => b.id === boostId);
    if (!spec) return;
    if (
      resources.food < spec.cost.food ||
      resources.wood < spec.cost.wood ||
      resources.iron < spec.cost.iron
    ) {
      pushToast('error', `Insufficient resources for ${spec.name}.`);
      return;
    }
    const now = Date.now();
    setResources((prev) => ({
      ...prev,
      food: prev.food - spec.cost.food,
      wood: prev.wood - spec.cost.wood,
      iron: prev.iron - spec.cost.iron,
    }));
    setActiveBuffs((prev) => {
      if (boostId === 'peace_shield') {
        const base = prev.peaceShieldUntil && prev.peaceShieldUntil > now ? prev.peaceShieldUntil : now;
        return { ...prev, peaceShieldUntil: base + spec.durationMs };
      }
      if (boostId === 'attack_boost') {
        const base = prev.attackBoostUntil && prev.attackBoostUntil > now ? prev.attackBoostUntil : now;
        return { ...prev, attackBoostUntil: base + spec.durationMs };
      }
      const base = prev.defenseBoostUntil && prev.defenseBoostUntil > now ? prev.defenseBoostUntil : now;
      return { ...prev, defenseBoostUntil: base + spec.durationMs };
    });
    appendLog({
      id: `boost-${Date.now()}`,
      action: 'BOOST',
      title: `Activated ${spec.name}`,
      summary: `${spec.effectLabel} for ${spec.durationLabel} (${spec.cost.food}F / ${spec.cost.wood}W / ${spec.cost.iron}I).`,
      txHash: `boost-${boostId}-${Date.now()}`,
      explorerUrl: `https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX`,
      ledger,
      timestamp: Date.now(),
      onChainMode: 'testnet',
    });
    pushToast('success', `${spec.name} active! ${spec.effectLabel}.`);
  };

  // Defense Test & Province Relocation (No Total Wipeout):
  // Tests active Peace Shield + Wall Defense Slots vs an incoming rival siege;
  // if breached, automatically relocates player to an unclaimed border hex with a recovery package!
  const handleSimulateDefenseTest = () => {
    if (!isRealmUnlocked) return;
    const now = Date.now();
    if (activeBuffs.peaceShieldUntil && activeBuffs.peaceShieldUntil > now) {
      pushToast('success', 'Peace Shield active! Incoming rival siege was completely blocked.');
      appendLog({
        id: `def-${Date.now()}`,
        action: 'BOOST',
        title: 'Peace Shield Blocked Siege',
        summary: 'Your 2-Hour Stellar Peace Shield deflected an incoming warlord raid with 0 losses.',
        txHash: `shield-${Date.now()}`,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX`,
        ledger,
        timestamp: now,
        onChainMode: 'testnet',
      });
      return;
    }

    const wallDef = calculateWallDefenseBonusPct({
      wallLevel: buildings.wall.level,
      wallDefense,
      officers,
      tacticalCards,
      activeBuffs,
      nowMs: now,
    });
    const playerDefPower = Math.round(
      (calculateArmyPower(troops, unitTiers) + buildings.keep.level * 220) *
        (1 + wallDef.totalPct / 100)
    );
    const rivalSiegePower = 1850 + buildings.keep.level * 280;

    if (playerDefPower >= rivalSiegePower) {
      const escrowShare = 3.5;
      const nextDelta = Number((claimedXlmDeltaRef.current + escrowShare).toFixed(2));
      claimedXlmDeltaRef.current = nextDelta;
      setClaimedXlmDelta(nextDelta);
      setWallet((prev) => ({
        ...prev,
        xlmBalance: Number(
          ((onChainXlmRef.current > 0 ? onChainXlmRef.current : prev.xlmBalance) + nextDelta).toFixed(2)
        ),
      }));
      setResources((prev) => ({ ...prev, valorTokens: prev.valorTokens + 40 }));
      appendLog({
        id: `defwin-${Date.now()}`,
        action: 'ATTACK',
        title: 'Stronghold Defense Victorious',
        summary: `Walls (+${wallDef.totalPct}% DEF) repelled siege (${playerDefPower} vs ${rivalSiegePower})! Awarded +${escrowShare.toFixed(1)} XLM attacker escrow share.`,
        txHash: `defend-${Date.now()}`,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX`,
        ledger,
        timestamp: now,
        onChainMode: 'testnet',
        victory: true,
      });
      pushToast(
        'success',
        `Siege repelled (${playerDefPower} vs ${rivalSiegePower} PWR, +${wallDef.totalPct}% Wall DEF)! Earned +${escrowShare.toFixed(1)} XLM escrow split.`
      );
      return;
    }

    // Breached -> Automatic Province Relocation to an unclaimed border hex with recovery package & 30m Grace Shield!
    const oldHomeId = homeTileIdRef.current;
    const borderTarget = findRelocationBorderTile(tiles, oldHomeId);
    if (!borderTarget) {
      pushToast('info', 'Your walls absorbed the siege and held the perimeter!');
      return;
    }
    const keepLv = buildings.keep.level;
    setTiles((prev) =>
      prev.map((t) => {
        if (t.id === oldHomeId) {
          return {
            ...t,
            kind: 'rival',
            owner: 'RIVAL_WARLORD',
            ownerLabel: 'Rival Conqueror',
            factionColor: '#ef4444',
            pendingXlmYield: 0,
          };
        }
        if (t.id === borderTarget.id) {
          return {
            ...t,
            kind: 'player',
            owner: wallet.publicKey || 'PLAYER_HOME',
            ownerLabel: 'Your Stronghold (Relocated)',
            factionColor: '#0ea5e9',
            strongholdLevel: keepLv,
            yieldPerTick: Number((0.05 * getStrongholdTierMeta(keepLv).yieldMultiplier).toFixed(3)),
            pendingXlmYield: 0.25,
            scouted: true,
          };
        }
        return t;
      })
    );
    setHomeTileId(borderTarget.id);
    homeTileIdRef.current = borderTarget.id;
    setResources((prev) => ({
      food: prev.food + 600,
      wood: prev.wood + 600,
      iron: prev.iron + 450,
      valorTokens: prev.valorTokens + 30,
    }));
    setActiveBuffs((prev) => ({
      ...prev,
      peaceShieldUntil: Math.max(prev.peaceShieldUntil ?? 0, now) + 30 * 60 * 1000,
    }));
    setSelectedBuildingId(null);
    setViewMode('macro');
    setSelectedHexId(borderTarget.id);
    appendLog({
      id: `reloc-${Date.now()}`,
      action: 'RELOCATE',
      title: `Province Relocated → ${borderTarget.name}`,
      summary: `Stronghold breached (${playerDefPower} vs ${rivalSiegePower}). Relocated safely to border Hex #${borderTarget.id} with +600F/+600W/+450I recovery & 30m Grace Shield.`,
      txHash: `relocate-${borderTarget.id}-${Date.now()}`,
      explorerUrl: `https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX`,
      ledger,
      timestamp: now,
      onChainMode: 'testnet',
    });
    pushToast(
      'info',
      `Province Relocated to border hex ${borderTarget.name}! +600F/+600W/+450I recovery & 30m Grace Shield granted.`
    );
  };

  const activeAttackBoostPct =
    activeBuffs.attackBoostUntil && activeBuffs.attackBoostUntil > nowMs ? 20 : 0;
  const activeDefenseBoostPct =
    activeBuffs.defenseBoostUntil && activeBuffs.defenseBoostUntil > nowMs ? 25 : 0;
  const activePeaceShieldRem =
    activeBuffs.peaceShieldUntil && activeBuffs.peaceShieldUntil > nowMs
      ? activeBuffs.peaceShieldUntil - nowMs
      : 0;
  const activeAttackRem =
    activeBuffs.attackBoostUntil && activeBuffs.attackBoostUntil > nowMs
      ? activeBuffs.attackBoostUntil - nowMs
      : 0;
  const activeDefenseRem =
    activeBuffs.defenseBoostUntil && activeBuffs.defenseBoostUntil > nowMs
      ? activeBuffs.defenseBoostUntil - nowMs
      : 0;
  const tacticalCardAttackPct = useMemo(
    () =>
      tacticalCards
        .filter((c) => c.unlocked && c.equippedForRaid)
        .reduce((sum, c) => sum + c.attackBonusPct, 0),
    [tacticalCards]
  );

  const fmtCountdown = (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const totalPower = useMemo(
    () =>
      calculateTotalEmpirePower(buildings, troops, unitTiers, officers, ownedTileCount),
    [buildings, troops, unitTiers, officers, ownedTileCount]
  );

  const selectedHex = useMemo(
    () => (selectedHexId !== null ? tiles.find((t) => t.id === selectedHexId) ?? null : null),
    [tiles, selectedHexId]
  );

  const combatTile = useMemo(
    () => (combatTileId !== null ? tiles.find((t) => t.id === combatTileId) ?? null : null),
    [tiles, combatTileId]
  );

  const speedupCount = bag.find((b) => b.id === 'speedup_15s')?.quantity || 0;
  const totalBagItems = bag.reduce((sum, i) => sum + i.quantity, 0);

  const isMobile = viewport.w < 640;
  const selectedHexAnchor = selectedHex ? anchors[`hex_${selectedHex.id}`] : null;
  const ribbonHalfW = Math.min(165, Math.floor((viewport.w - 24) / 2));
  const ribbonX = isMobile
    ? viewport.w / 2
    : selectedHexAnchor
      ? Math.max(ribbonHalfW + 12, Math.min(viewport.w - ribbonHalfW - 12, selectedHexAnchor.x))
      : viewport.w / 2;
  const ribbonY = isMobile
    ? viewport.h - 116
    : selectedHexAnchor
      ? Math.max(175, Math.min(viewport.h - 135, selectedHexAnchor.y - 16))
      : viewport.h * 0.42;

  return (
    <div className="game-shell">
      {/* FULL-BLEED SUNLIT 3D TWO-LAYER CANVAS */}
      <WorldCanvas
        viewMode={viewMode}
        tiles={tiles}
        buildings={buildings}
        troops={troops}
        unitTiers={unitTiers}
        selectedHexId={selectedHexId}
        selectedBuildingId={selectedBuildingId}
        latestFX={latestFX}
        resetSignal={resetSignal}
        onSelectHex={(id) => {
          if (!isRealmUnlocked) return;
          setSelectedHexId(id);
        }}
        onSelectBuilding={(id) => {
          if (!isRealmUnlocked) return;
          setSelectedBuildingId(id);
        }}
        onHoverLabel={(info) => {
          if (!isRealmUnlocked) {
            setHoverLabel(null);
            return;
          }
          setHoverLabel(info);
        }}
        onAnchorsUpdate={setAnchors}
      />

      {/* 3D-PROJECTED WORLD OVERLAYS (Hidden while Wallet Gate locks the realm) */}
      <div
        className="world-overlay-layer"
        style={!isRealmUnlocked ? { pointerEvents: 'none', visibility: 'hidden' } : undefined}
      >
        {viewMode === 'macro' &&
          tiles.map((t) => {
            const a = anchors[`hex_${t.id}`];
            if (!a || !a.visible) return null;
            // Keep 100-tile archipelago labels ultra-clean: full banner on Boss Forts (Lv.4-5) & selected tile, compact badge on Lv.1-3!
            const isSelected = selectedHexId === t.id;
            if (t.kind === 'npc_fort') {
              const verbose = t.strongholdLevel >= 4 || isSelected;
              return (
                <button
                  key={t.id}
                  className="npc-territory-tag"
                  style={{
                    left: a.x,
                    top: a.y - 6,
                    padding: verbose ? undefined : '2px 7px 2px 4px',
                    fontSize: verbose ? undefined : 10,
                  }}
                  onClick={() => setSelectedHexId(t.id)}
                >
                  <span className="npc-crest-dot">
                    <Flame size={10} />
                  </span>
                  {verbose ? `NPC Citadel · Lv.${t.strongholdLevel}` : `Lv.${t.strongholdLevel}`}
                </button>
              );
            }
            if (t.kind === 'player' || t.kind === 'rival') {
              const showRival = t.kind === 'player' || t.strongholdLevel >= 3 || isSelected;
              if (!showRival) return null;
              return (
                <button
                  key={t.id}
                  className={`castle-level-chip ${t.kind === 'player' ? 'player' : ''}`}
                  style={{ left: a.x, top: a.y - 6 }}
                  onClick={() => setSelectedHexId(t.id)}
                >
                  <Castle size={11} />
                  {t.kind === 'player'
                    ? `You · Lv.${t.strongholdLevel}${t.id === homeTileId && activePeaceShieldRem > 0 ? ' · 🛡' : ''}`
                    : t.strongholdLevel >= 5
                      ? `Imperial · Lv.${t.strongholdLevel}`
                      : `Lv.${t.strongholdLevel}`}
                </button>
              );
            }
            return null;
          })}

        {viewMode === 'micro' &&
          (Object.values(buildings) as BuildingState[]).map((b) => {
            const a = anchors[`bld_${b.id}`];
            if (!a || !a.visible) return null;
            const upgrading = Boolean(b.upgradingUntil && b.upgradingUntil > nowMs);
            const remSec = upgrading
              ? Math.max(1, Math.ceil((b.upgradingUntil! - nowMs) / 1000))
              : 0;
            return (
              <React.Fragment key={b.id}>
                {/* One-Click Collect Resource Bubbles above Farms, Mill, and Iron Mine */}
                {b.produces && (b.pendingCollect || 0) >= 15 && (
                  <button
                    className="collect-bubble"
                    style={{ left: a.x, top: a.y - 8 }}
                    onClick={() => handleCollectBuilding(b.id)}
                    title={`Click to collect ${b.produces}`}
                  >
                    {b.produces === 'food' ? (
                      <Wheat size={13} />
                    ) : b.produces === 'wood' ? (
                      <Trees size={13} />
                    ) : (
                      <Pickaxe size={13} />
                    )}
                    +{Math.floor(b.pendingCollect || 0)}
                  </button>
                )}

                {/* Building Nameplate + Level / Active Upgrade Timer */}
                <button
                  className="building-label-chip"
                  style={{ left: a.x, top: a.y }}
                  onClick={() => setSelectedBuildingId(b.id)}
                >
                  {b.name} Lv.{b.level}
                  {upgrading ? ` · 🔨 ${remSec}s` : ''}
                </button>
              </React.Fragment>
            );
          })}
      </div>

      {/* TOP STRATEGY HUD BAR */}
      <header className="royal-panel top-bar">
        <div className="brand-box">
          <div className="crest-icon">
            <Crown size={19} />
          </div>
          <div>
            <div className="brand-name">CROWNWARD</div>
            <div className="brand-meta">
              <button
                className="view-badge"
                style={{ cursor: isRealmUnlocked ? 'pointer' : 'not-allowed' }}
                disabled={!isRealmUnlocked}
                onClick={() => {
                  if (!isRealmUnlocked) return;
                  setSelectedBuildingId(null);
                  setViewMode((m) => (m === 'macro' ? 'micro' : 'macro'));
                }}
                title="Switch between World Map and Stronghold"
              >
                {viewMode === 'macro' ? (
                  <>
                    WORLD MAP ({WORLD_ROWS}×{WORLD_COLS}
                    <span className="hide-xs"> HEX · {WORLD_TOTAL_TILES} TILES</span>)
                  </>
                ) : (
                  `STRONGHOLD LV.${buildings.keep.level}`
                )}
              </button>
              <span className="hide-xs" style={{ fontFamily: 'var(--font-mono)' }}>L#{ledger.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Live Resource Counters + Active Builders + Total Power */}
        <div className="resource-strip">
          <div className="res-pill" title="Food">
            <Wheat size={14} color="#facc15" />
            <span>{Math.floor(resources.food).toLocaleString()}</span>
          </div>
          <div className="res-pill" title="Wood">
            <Trees size={14} color="#4ade80" />
            <span>{Math.floor(resources.wood).toLocaleString()}</span>
          </div>
          <div className="res-pill" title="Iron">
            <Pickaxe size={14} color="#cbd5e1" />
            <span>{Math.floor(resources.iron).toLocaleString()}</span>
          </div>
          <div className="res-pill" title="Active Builders">
            <Hammer size={14} color="#fb923c" />
            <span>
              {activeBuilders}/{MAX_BUILDERS}
            </span>
          </div>
          <div className="res-pill" title="Total Empire Power" style={{ borderColor: '#fde047' }}>
            <Shield size={14} color="#38bdf8" />
            <span className="res-label">PWR</span>
            <span style={{ color: '#fef08a' }}>{totalPower.toLocaleString()}</span>
          </div>
          <div className="res-pill" title="Stellar Testnet XLM Balance">
            <Coins size={14} color="#7dd3fc" />
            <span style={{ color: '#7dd3fc' }}>
              {wallet.connected ? `${wallet.xlmBalance.toFixed(1)} XLM` : '0.0 XLM'}
            </span>
          </div>
        </div>

        {/* Honest Wallet & Friendbot Actions */}
        <div className="wallet-actions">
          {wallet.connected ? (
            <>
              <button
                className="btn btn-gold"
                disabled={friendbotBusy}
                onClick={() => void handleFundExistingWallet()}
                title="Request 10,000 Free Stellar Testnet XLM via Friendbot"
              >
                {friendbotBusy ? (
                  <>
                    <Loader2 size={14} className="spin" /> Funding...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> Fund Testnet XLM
                  </>
                )}
              </button>
              <button
                className="btn btn-blue"
                onClick={() => setShowWalletModal(true)}
                title="Manage Connected Stellar Wallet"
              >
                <Wallet size={14} />
                {wallet.mode === 'freighter' ? 'Freighter' : 'Burner'}:{' '}
                {shortenAddress(wallet.publicKey, 3)}
              </button>
            </>
          ) : (
            <button
              className="btn btn-gold"
              onClick={() => setShowWalletModal(true)}
              title="Connect Freighter or Built-In Stellar Testnet Keypair"
            >
              <Wallet size={14} /> Connect Wallet
            </button>
          )}
        </div>
      </header>

      {/* ACTIVE TIMED BUFFS & PEACE SHIELD COUNTDOWN STRIP */}
      {isRealmUnlocked && (activePeaceShieldRem > 0 || activeAttackRem > 0 || activeDefenseRem > 0) && (
        <div className="active-buffs-strip">
          {activePeaceShieldRem > 0 && (
            <button
              type="button"
              className="buff-pill shield"
              onClick={() => setActiveDrawer('bag')}
              title="Peace Shield blocks incoming attacks on your Stronghold"
            >
              <Shield size={12} /> Shield {fmtCountdown(activePeaceShieldRem)}
            </button>
          )}
          {activeAttackRem > 0 && (
            <button
              type="button"
              className="buff-pill attack"
              onClick={() => setActiveDrawer('bag')}
              title="Attack Boost (+20% Attack Power)"
            >
              <Swords size={12} /> ATK +20% · {fmtCountdown(activeAttackRem)}
            </button>
          )}
          {activeDefenseRem > 0 && (
            <button
              type="button"
              className="buff-pill defense"
              onClick={() => setActiveDrawer('bag')}
              title={`Defense Boost (+${activeDefenseBoostPct}% Wall & Garrison Defense)`}
            >
              <Castle size={12} /> DEF +25% · {fmtCountdown(activeDefenseRem)}
            </button>
          )}
        </div>
      )}

      {/* TOAST FEEDBACK */}
      {toast && (
        <div className={`toast-pill ${toast.kind}`}>
          {toast.kind === 'error' ? (
            <AlertTriangle size={15} />
          ) : toast.kind === 'success' ? (
            <CheckCircle2 size={15} />
          ) : (
            <Sparkles size={15} />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* CONTEXTUAL FLOATING ACTION RIBBON (MACRO WORLD MAP) */}
      {viewMode === 'macro' && selectedHex && (
        <div
          className="royal-panel action-ribbon"
          style={{ left: ribbonX, top: ribbonY }}
        >
          <div className="ribbon-header">
            <div>
              <div className="ribbon-title">{selectedHex.name}</div>
              <div className="ribbon-sub">
                {selectedHex.ownerLabel}
                {selectedHex.strongholdLevel > 0 ? ` · Stronghold Lv.${selectedHex.strongholdLevel}` : ''}
                {selectedHex.resourceNodeType
                  ? ` · ${selectedHex.resourceStock} ${selectedHex.resourceNodeType.toUpperCase()}`
                  : ''}
              </div>
            </div>
            <button
              className="close-btn"
              style={{ width: 24, height: 24 }}
              onClick={() => setSelectedHexId(null)}
            >
              <X size={13} />
            </button>
          </div>

          <div className="ribbon-buttons">
            {selectedHex.kind === 'empty' && (
              <button
                className="btn btn-emerald"
                style={{ flex: 1 }}
                disabled={busyAction !== null}
                onClick={() => void handleClaimTerritory(selectedHex)}
              >
                <Castle size={14} /> Claim Territory ({CLAIM_STAKE_XLM} XLM)
              </button>
            )}

            {selectedHex.kind === 'npc_resource' && (
              <>
                <button
                  className="btn btn-gold"
                  style={{ flex: 1 }}
                  onClick={() => void handleGatherNode(selectedHex)}
                >
                  <Coins size={14} /> Gather Resources
                </button>
                <button
                  className="btn btn-crimson"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setCombatOutcome(null);
                    setCombatTileId(selectedHex.id);
                  }}
                >
                  <Swords size={14} /> Raid NPC
                </button>
              </>
            )}

            {(selectedHex.kind === 'rival' || selectedHex.kind === 'npc_fort') && (
              <>
                <button
                  className="btn btn-blue"
                  style={{ flex: 1 }}
                  onClick={() => {
                    handleScoutTile(selectedHex.id);
                    setCombatOutcome(null);
                    setCombatTileId(selectedHex.id);
                  }}
                >
                  <Eye size={14} /> Scout
                </button>
                <button
                  className="btn btn-crimson"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setCombatOutcome(null);
                    setCombatTileId(selectedHex.id);
                  }}
                >
                  <Swords size={14} />{' '}
                  {selectedHex.kind === 'npc_fort' ? 'Raid NPC' : 'Launch Attack'}
                </button>
              </>
            )}

            {selectedHex.kind === 'player' && (
              <>
                <button
                  className="btn btn-blue"
                  style={{ flex: 1 }}
                  onClick={() => setViewMode('micro')}
                >
                  <Castle size={14} /> Enter Stronghold
                </button>
                <button
                  className="btn btn-gold"
                  disabled={busyAction !== null}
                  onClick={() => void handleHarvestXlm(selectedHex)}
                >
                  <Sparkles size={14} /> +{selectedHex.pendingXlmYield.toFixed(2)} XLM
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* HOVER TOOLTIP */}
      {hoverLabel && (
        <div className="hover-tooltip" style={{ left: hoverLabel.x, top: hoverLabel.y }}>
          <div style={{ fontWeight: 700, color: '#fef08a' }}>{hoverLabel.label}</div>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{hoverLabel.sub}</div>
        </div>
      )}

      {/* BOTTOM-LEFT GARRISON SUMMARY PILL (EXPANDS ON DESKTOP, COMPACT TOGGLE ON MOBILE) */}
      <div
        className={`royal-panel army-mini-hud ${garrisonOpen ? 'expanded' : ''}`}
        onClick={() => {
          if (viewport.w <= 1240) setGarrisonOpen((o) => !o);
        }}
        role={viewport.w <= 1240 ? 'button' : undefined}
        title={viewport.w <= 1240 ? 'Tap to expand/collapse garrison stats' : undefined}
      >
        <div className="army-mini-title">
          STANDING GARRISON
        </div>
        <div className="army-mini-counts">
          <span>🛡 {troops.infantry} (T{unitTiers.infantry})</span>
          <span>🐎 {troops.cavalry} (T{unitTiers.cavalry})</span>
          <span>🏹 {troops.archers} (T{unitTiers.archers})</span>
        </div>
        <div className="army-mini-meta">
          Territories: <strong style={{ color: '#7dd3fc' }}>{ownedTileCount}/{WORLD_TOTAL_TILES}</strong> · Valor:{' '}
          <strong style={{ color: '#fde047' }}>{resources.valorTokens}</strong>
        </div>
      </div>

      {/* BOTTOM ACTION DOCK (Strictly locked until funded wallet enters the realm) */}
      <nav
        className="royal-panel bottom-dock"
        aria-label="Command Action Dock"
        style={!isRealmUnlocked ? { pointerEvents: 'none', opacity: 0.45 } : undefined}
      >
        <button
          className={`dock-btn ${activeDrawer === 'officers' ? 'active' : ''}`}
          disabled={!isRealmUnlocked}
          onClick={() => isRealmUnlocked && setActiveDrawer('officers')}
        >
          <Users size={18} color="#fde047" />
          <span>Officers</span>
        </button>

        <button
          className={`dock-btn ${activeDrawer === 'bag' ? 'active' : ''}`}
          disabled={!isRealmUnlocked}
          onClick={() => isRealmUnlocked && setActiveDrawer('bag')}
        >
          <Backpack size={18} color="#fbbf24" />
          <span>Bag</span>
          {totalBagItems > 0 && <span className="dock-badge">{totalBagItems}</span>}
        </button>

        {/* Smooth Camera Transition Toggle between Macro Map & Micro Stronghold */}
        <button
          className={`dock-btn primary-toggle ${viewMode === 'micro' ? 'in-micro' : ''}`}
          disabled={!isRealmUnlocked}
          onClick={() => {
            if (!isRealmUnlocked) return;
            setSelectedBuildingId(null);
            setViewMode((m) => (m === 'macro' ? 'micro' : 'macro'));
          }}
        >
          {viewMode === 'macro' ? (
            <>
              <Castle size={19} />
              <span>
                <span className="hide-xs">Enter </span>Stronghold
              </span>
            </>
          ) : (
            <>
              <MapIcon size={19} />
              <span>
                World <span className="hide-xs">Hex </span>Map
              </span>
            </>
          )}
        </button>

        <button
          className={`dock-btn ${activeDrawer === 'log' ? 'active' : ''}`}
          disabled={!isRealmUnlocked}
          onClick={() => {
            if (!isRealmUnlocked) return;
            setActiveDrawer('log');
            setUnreadCount(0);
          }}
        >
          <ScrollText size={18} color="#7dd3fc" />
          <span>Battle Log</span>
          {unreadCount > 0 && <span className="dock-badge">{unreadCount}</span>}
        </button>

        <button
          className="dock-btn"
          disabled={!isRealmUnlocked}
          onClick={() => isRealmUnlocked && setShowBriefing(true)}
        >
          <BookOpen size={18} color="#d6c8b2" />
          <span>Briefing</span>
        </button>

        <button
          className="dock-btn dock-reset-btn"
          disabled={!isRealmUnlocked}
          onClick={() => isRealmUnlocked && setResetSignal((n) => n + 1)}
          title="Recenter Isometric Camera"
        >
          <RotateCcw size={17} color="#d6c8b2" />
          <span>Reset</span>
        </button>
      </nav>

      {/* BUILDING UPGRADE / TRAINING MODAL (MICRO VIEW) */}
      {selectedBuildingId && (
        <BuildingModal
          building={buildings[selectedBuildingId]}
          allBuildings={buildings}
          resources={resources}
          troops={troops}
          unitTiers={unitTiers}
          officers={officers}
          tacticalCards={tacticalCards}
          wallDefense={wallDefense}
          activeBuffs={activeBuffs}
          activeBuilders={activeBuilders}
          builderDiscountPct={quartermasterBonusPct}
          speedupCount={speedupCount}
          nowMs={nowMs}
          onClose={() => setSelectedBuildingId(null)}
          onSelectOtherBuilding={(id) => setSelectedBuildingId(id)}
          onStartUpgrade={(id) => void handleStartUpgrade(id)}
          onUseSpeedup={handleUseSpeedup}
          onTrainTroops={handleTrainTroops}
          onUpgradeUnitTier={handleUpgradeUnitTier}
          onCollectBuilding={handleCollectBuilding}
          onOpenOfficers={() => {
            setSelectedBuildingId(null);
            setActiveDrawer('officers');
          }}
          onAssignWallOfficer={handleAssignWallOfficer}
          onAssignWallCard={handleAssignWallCard}
          onSimulateDefenseTest={handleSimulateDefenseTest}
        />
      )}

      {/* TACTICAL RPS COMBAT MODAL */}
      {combatTile && (
        <CombatModal
          tile={combatTile}
          playerTroops={troops}
          playerTiers={unitTiers}
          officers={officers}
          foundryLevel={buildings.foundry.level}
          attackBoostPct={activeAttackBoostPct}
          tacticalCardAttackPct={tacticalCardAttackPct}
          busy={busyAction === 'attack'}
          outcome={combatOutcome}
          onClose={() => {
            setCombatTileId(null);
            setCombatOutcome(null);
          }}
          onScout={handleScoutTile}
          onLaunchAttack={(tile, sent, off, stake) => void handleLaunchAttack(tile, sent, off, stake)}
        />
      )}

      {/* BOTTOM DOCK DRAWERS */}
      {activeDrawer === 'officers' && (
        <OfficersModal
          officers={officers}
          tacticalCards={tacticalCards}
          resources={resources}
          onClose={() => setActiveDrawer(null)}
          onEquip={handleEquipOfficer}
          onUpgrade={handleUpgradeOfficer}
          onToggleTacticalWall={handleToggleTacticalWall}
          onToggleTacticalRaid={handleToggleTacticalRaid}
        />
      )}

      {activeDrawer === 'bag' && (
        <BagModal
          items={bag}
          resources={resources}
          activeBuffs={activeBuffs}
          nowMs={nowMs}
          onClose={() => setActiveDrawer(null)}
          onUseItem={handleUseBagItem}
          onBuyBoost={handleBuyBoost}
        />
      )}

      {activeDrawer === 'log' && (
        <BattleLogModal logs={battleLog} onClose={() => setActiveDrawer(null)} />
      )}

      {/* MANDATORY WALLET GATE LOCK SCREEN (non-dismissible until funded) & WALLET MANAGER */}
      {(!isRealmUnlocked || showWalletModal) && (
        <WalletConnectModal
          wallet={wallet}
          mandatory={!isRealmUnlocked}
          restoringSession={restoringSession}
          friendbotBusy={friendbotBusy}
          friendbotStatus={friendbotStatus}
          friendbotError={friendbotError}
          onClose={() => {
            if (isRealmUnlocked) setShowWalletModal(false);
          }}
          onConnectFreighter={handleConnectFreighter}
          onCreateBurnerAndFund={handleCreateBurnerAndFund}
          onFundExisting={handleFundExistingWallet}
          onDisconnect={handleDisconnectWallet}
        />
      )}

      {/* COMMAND BRIEFING OVERLAY (accessible once realm is unlocked) */}
      {isRealmUnlocked && showBriefing && (
        <CommandBriefingModal
          onEnter={() => setShowBriefing(false)}
          onOpenWallet={() => setShowWalletModal(true)}
        />
      )}
    </div>
  );
};
