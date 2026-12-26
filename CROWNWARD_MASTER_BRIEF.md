# CROWNWARD — Comprehensive Technical, Gameplay, UI, Visual & Blockchain Brief
**Built for:** *Stellar Hacks: Full Orbit* (Stellar Testnet / Soroban)
**Genre:** 3D Isometric Medieval Territory Conquest Web3 RTS
**Stack:** React 18 · TypeScript · Vite 6 · Three.js (`GLTFLoader`, `SkeletonUtils`, `OrbitControls`, Custom GLSL Shaders, PMREM IBL) · `@stellar/stellar-sdk` · `@stellar/freighter-api` · Rust / `soroban-sdk`
**Live Dev Server:** `http://localhost:5179/` (configurable via Vite)

---

## 1. Executive Summary & Hackathon Alignment (*Stellar Hacks: Full Orbit*)

**Crownward** proves that fast, high-craft, visually rich 3D Web3 strategy gaming works seamlessly on **Stellar** using **Soroban smart contracts** as a transparent, verifiable online referee.

### How Crownward Directly Answers Hackathon Criteria
1. **Verifiable On-Chain Referee (Soroban Rust Contract):** Core territory claims (`claim_plot`), stronghold upgrades (`upgrade_stronghold`), Rock-Paper-Scissors combat resolution (`attack_plot`), and passive XLM yield harvesting (`harvest_yield`) are modeled cleanly in `contracts/orbit-dominion/src/lib.rs` (updated to `GRID_SIZE = 100` for 100 territories) and mirrored in `src/services/stellarGame.ts`.
2. **Zero-Friction Judge Testing (100 Territories + Dual Wallet Flow):**
   - **4× Expanded Map (10×10 = 100 Territories):** Gives hackathon reviewers dozens of claimable frontiers, resource caches, rival castles (Lv.1–Lv.5), and crimson NPC warlord fortresses so multiple judges can test claiming, scouting, gathering, and attacking repeatedly without exhausting the map.
   - **Honest Wallet UX + Friendbot Faucet:** Never fakes a wallet connection. Judges can play immediately in **Local Sandbox Mode**, connect their real **Freighter** browser extension, OR explicitly click **Create Testnet Keypair & Fund 10,000 XLM** to mint a real local Ed25519 Stellar Testnet keypair funded via **Stellar Friendbot** (`https://friendbot.stellar.org`) and submit live Testnet / Soroban transactions.
3. **Full Auditability:** Every claim, upgrade, attack, raid, and harvest writes to the live **Stellar On-Chain Battle & Event Log** with transaction mode badges (`SOROBAN`, `TESTNET`, or `SANDBOX`), Ledger sequence numbers (`L#...`), and clickable transaction hashes linking straight to **Stellar Expert Testnet** (`https://stellar.expert/explorer/testnet/tx/<hash>`).
4. **Honest MVP Disclosure:** Clearly distinguishes deterministic sandbox / pseudo-random ledger-seeded combat from production VRF/commit-reveal upgrade paths while providing real Testnet settlement & Soroban contract deployment tooling (`scripts/deploy-testnet.sh`).
5. **Studio-Grade 3D Visual Quality:** Rejects flat Web3 dashboard templates in favor of a sunlit, living two-layer 3D world powered by **166 sculpted CC0 KayKit `.gltf` architectural/nature models**, **5 rigged & skeletally animated `.glb` characters**, custom GLSL animated water with shoreline foam, Sobel-generated PBR normal maps, and bespoke illustrated Officer Card & RPG Bag artwork.

---

## 2. Repository & File Architecture

```text
staller hackathon build/
├── index.html                           # App entry & fonts (Cinzel, Inter, JetBrains Mono)
├── package.json                         # Scripts (dev, build, preview) & dependencies
├── tsconfig.json / vite.config.ts       # TypeScript & Vite 6 configuration
├── .env.example                         # Optional VITE_HORIZON_URL, VITE_SOROBAN_RPC_URL, VITE_SOROBAN_CONTRACT_ID
├── scripts/deploy-testnet.sh            # Builds & deploys the Rust Soroban contract to Stellar Testnet
├── contracts/orbit-dominion/
│   ├── Cargo.toml                       # soroban-sdk Rust workspace crate
│   └── src/lib.rs                       # Soroban Smart Contract Referee (100 plots, RPS combat, yield)
├── public/assets/
│   ├── kaykit/hex/                      # 166 CC0 KayKit Medieval Hexagon Pack .gltf + .bin + texture atlases
│   │   ├── buildings/{blue,red,yellow,green,neutral}/
│   │   ├── decoration/{nature,props}/
│   │   └── tiles/base/
│   ├── kaykit/chars/                    # 5 rigged & animated CC0 KayKit Adventurer .glb models
│   │   ├── Knight.glb, Rogue_Hooded.glb, Rogue.glb, Barbarian.glb, Mage.glb
│   ├── officers/                        # 4 custom painted Officer portraits (sir-aldric, lady-seraphina, kaelen-voss, steward-orin)
│   ├── items/                           # 5 custom painted RPG Bag icons (food-crate, wood-bundle, iron-ingots, builder-scroll, valor-relic)
│   └── textures/                        # 4 seamless PBR textures (stone-wall, tudor-wall, cobblestone, meadow-grass)
├── screenshots/                         # Verified 1440x900 showcase renders of all views
└── src/
    ├── main.tsx                         # React root mount
    ├── styles.css                       # Royal strategy HUD, glass/parchment cards, RPG slots, badges
    ├── types/game.ts                    # Complete TypeScript domain types (HexTile, BuildingState, OfficerCard, BagItem, etc.)
    ├── services/stellarGame.ts          # Game data, 10x10 map generator, prerequisites, RPS math, Freighter/Burner/Friendbot & Soroban hooks
    ├── engine/
    │   ├── KayKitAssets.ts              # GLTFLoader + SkeletonUtils.clone + target-size normalization + AnimationMixer clip picker
    │   ├── RealisticMaterials.ts        # Sunlit PMREM IBL, Sobel normal-map synthesis, GLSL animated water shader, wind-sway foliage
    │   └── OrbitWorldEngine.ts          # Dual-layer 3D Three.js scene controller (Macro 10x10 Map + Micro 45x45 Stronghold + FX + Raycasting)
    └── components/
        ├── WorldCanvas.tsx              # Single-mount WebGL host (uses callbacksRef so WebGLRenderer is never recreated on React state ticks)
        ├── BuildingModal.tsx            # Building inspector, Keep prerequisites, Arcane Portal unit tier promotion, troop training, speedups
        ├── CombatModal.tsx              # Tactical RPS combat planner, free scouting, troop sliders, presets, Officer picker, battle result card
        └── DockDrawers.tsx              # Officers Gallery, 9-slot RPG Treasury Bag, Honest Wallet Modal, Battle Log, Command Briefing
```

---

## 3. Complete Two-Layer Gameplay Loop

Crownward seamlessly toggles with smooth camera transitions between two full 3D worlds:

### Layer A — Macro World Map (`10×10` Grand Hex Archipelago = 100 Territories)
- **Layout:** Deterministic, level-designed 100-tile floating archipelago over an animated turquoise GLSL ocean, divided into **4 regional kingdoms**:
  1. **Central Crown Heartland:** Contains your home stronghold **`Crownward Keep`** (`id: 43`, `row: 4, col: 3`, starts **Lv.2** on a moated island with blue border) directly beside the **`Imperial Sovereign Citadel`** (`id: 44`, `row: 4, col: 4`, **Lv.5** golden-crowned boss citadel), linked by sculpted KayKit stone bridges. Immediately bordering home are starter Empty Claimable Lands (`42`, `53`), Timber Grove (`33`), Golden Granary (`52`), Iron Quarry (`45`), and an easy Lv.1 Rival Outpost (`32`) so judges can test every mechanic in seconds.
  2. **Western Emerald Timberlands (`cols 0–2`):** Dense pine forests, abundant Empty Claimable Lands, Lumber Camps, Wheat Terraces, and Lv.1–Lv.3 Rival Castles.
  3. **Eastern Scorched Warlord Wastes (`cols 6–9`):** Desert cliffs & red-outlined **NPC Warlord Territories** scaling from `Lv.2` border bastions → `Lv.3` garrisons → `Lv.4` dread citadels → the **`Lv.5 Crimson Overlord Citadel`** (`id: 58`), interspersed with Deep Iron Quarries.
  4. **Northern Highlands & Southern Granary Marches:** Contested Lv.1–Lv.4 Rival Keeps across 6 named Houses (*Lord Vance, House Valen, Lady Isolde, Baron Korr, House Draken, Ironclad Clan*) with varied Infantry/Cavalry/Archer garrison skews.
- **Territory Types & Actions:**
  - **Empty Claimable Land:** Spend `5 XLM` (`CLAIM_STAKE_XLM`) via `claim_plot` to erect a Lv.1 stronghold that passively earns XLM yield every 5 seconds.
  - **NPC Resource Nodes (`food`, `wood`, `iron`):** Either **Gather Resources** directly (boosted by Steward Orin's economy multiplier) or **Raid NPC** for a larger combat plunder + Valor Tokens.
  - **Rival Strongholds & NPC Territories (`Lv.1–Lv.5`):** **Scout** (free intel revealing exact Infantry/Cavalry/Archer garrison counts) and **Launch Attack / Raid NPC** via the Tactical RPS Combat Modal. Victory flips ownership to the player, updates the 3D castle color to Royal Blue, awards Food/Wood/Iron + Valor Tokens, and starts passive XLM yield on that tile.
  - **Own Strongholds:** Click **Enter Stronghold** to fly into your 45×45 fortress courtyard, or click **Harvest XLM** (`harvest_yield`) to claim accumulated yield.

### Layer B — Micro Stronghold Courtyard (`45×45` Fortified Medieval Estate — 13 Buildings)
Inside your castle walls sit **13 spatially separated, clickable, visually evolving 3D buildings** (max **Lv.5** each), with **2 concurrent Builder slots** (`MAX_BUILDERS = 2`):

| # | Building | Category | Starting Lv | Function & Passive Bonus |
|---|---|---|---|---|
| 1 | **Master Keep** | Command | Lv.2 | Core citadel. Upgrading Lv.1→5 visibly evolves your 3D castle on **both** the Stronghold Courtyard AND the Macro World Map (`id: 43`). |
| 2 | **Fortress Walls** | Defense | Lv.1 | Continuous 45×45 perimeter walls, Grand Main Gatehouse, Harbor Stone Arch Bridge & corner bastions. Required prerequisite for Keep upgrades. |
| 3 | **War Room & Academy** | Command | Lv.1 | Sculpted KayKit Royal Academy Hall (`church_blue`) + open command dais with miniature 3D war table & 4 Officers. Opens Officer management; Lv.4 required for Keep Lv.5. |
| 4 | **Barracks** | Military | Lv.2 | Trains **Infantry** (`Levy Spearmen` T1 → `Iron Shieldbearers` T2 → `Royal Halberdiers` T3). Animated KayKit Knights stand in formation outside. |
| 5 | **Royal Stables** | Military | Lv.1 | Trains **Cavalry** (`Light Outriders` T1 → `Heavy Knights` T2 → `Solar Cataphracts` T3). Armored warhorses + Barbarian commander outside. |
| 6 | **Archery Range** | Military | Lv.1 | Trains **Archers** (`Scout Bowmen` T1 → `High-Tier Longbowmen` T2 → `Master Marksmen` T3). Bullseye targets + animated Hooded Rangers outside. |
| 7 | **Royal Wheat Farms** | Economy | Lv.2 | Passively produces **Food** every 5s (`level × 22 × economyBoost`, caps at 999 pending). Windmill + sculpted grain fields. |
| 8 | **Apple Orchard & Pasture** | Economy | Lv.1 | Passively produces **Food** every 5s (`level × 18 × economyBoost`). Crimson apple trees, timber lodge, fenced sheep pasture. |
| 9 | **Harbor Fishery & Smokehouse** | Economy | Lv.1 | Passively produces **Food** every 5s (`level × 16 × economyBoost`). Waterfront smokehouse, pier, curved sailboats, water lilies. |
| 10 | **Logging Camp & Mill** | Economy | Lv.1 | Passively produces **Wood** every 5s (`level × 20 × economyBoost`). KayKit watermill + lumbermill + timber stacks. |
| 11 | **Iron Mine & Forge** | Economy | Lv.1 | Passively produces **Iron** every 5s (`level × 18 × economyBoost`). Mountain outcrop, mine adit, glowing forge light, chimney smoke. |
| 12 | **Blacksmith & Siege Foundry** | Support | Lv.1 | Permanently boosts **ALL Army Attack Power by `+6%` per level** (up to +30% at Lv.5). |
| 13 | **Arcane Watchtower** | Support | Lv.1 | Permanently boosts **Territory XLM & Valor Token Yield by `+8%` per level** (up to +40% at Lv.5). |

#### Proportional Master Keep Bottleneck (Anti-Rush Gating)
Players cannot blindly rush Master Keep levels; each tier enforces strict supporting infrastructure prerequisites (clickable directly inside `BuildingModal` to jump straight to missing buildings!):
- **Keep Lv.2 requires:** Fortress Walls Lv.1 + Barracks Lv.1
- **Keep Lv.3 requires:** Fortress Walls Lv.2 + Royal Stables Lv.2 + Royal Wheat Farms Lv.2
- **Keep Lv.4 requires:** Fortress Walls Lv.3 + Archery Range Lv.3 + Iron Mine & Forge Lv.3
- **Keep Lv.5 requires:** Fortress Walls Lv.4 + War Room & Academy Lv.4 + Barracks Lv.4 + Royal Stables Lv.4 + Archery Range Lv.4
- **All other buildings (Lv.2–Lv.5):** Require Master Keep at `targetLevel - 1`.

#### Unit Tier Promotions (Arcane Portal System)
Each military wing has a glowing runic portal dais in 3D and an **Arcane Portal · Unit Tier Upgrade** panel inside `BuildingModal`:
- **Tier 1 → Tier 2:** Requires that military building at **Lv.2** (Power jumps ~1.8×: Inf `10→18`, Cav `12→21`, Arc `11→19`).
- **Tier 2 → Tier 3:** Requires that military building at **Lv.4** (Power jumps ~3×: Inf `30`, Cav `35`, Arc `32`).

---

## 4. Tactical Combat Math, Officer Cards & RPG Treasury Bag

### Rock-Paper-Scissors Combat Formula (`calculateCombatPreview` & `contracts/orbit-dominion/src/lib.rs`)
- Dominant troop class is determined when one class makes up `≥ 40%` of deployed troops:
  - **Infantry counters Cavalry:** `+25%` power bonus
  - **Cavalry counters Archers:** `+25%` power bonus
  - **Archers counter Infantry:** `+25%` power bonus
  - **Countered match-up:** `-15%` penalty; Balanced mix: `0%`
- **Effective Attacker Power:**
  `attackerRawPower × (1 + (rpsModifierPct + officerBonusPct + foundryBonusPct) / 100)`
  - `foundryBonusPct = foundry.level × 6%`
  - `officerBonusPct = officerBonus × max(0.35, matchingTroopRatio)` (or flat `+6%` for Steward Orin)
- **Defender Power:** `defenderTroopPower (scaled by Fort Tier 1–3) + strongholdLevel × 180`
- **Win Probability:** `clamp(12%, 95%, effectiveAttackerPower / (effectiveAttackerPower + defenderRawPower))`
- **Outcome:** Deterministic ledger-seeded roll resolves victory/defeat, applies proportional casualties, awards Food/Wood/Iron + Valor Tokens on win, flips tile ownership on the 3D map, triggers particle bursts + camera shake, and logs a Stellar Expert TX link.

### 4 Illustrated Officer Cards (`createInitialOfficers`)
| Officer | Title & Rarity | Starting Lv | Ability & Scaling |
|---|---|---|---|
| **Sir Aldric** | Infantry Captain (Epic) | Lv.2 (Equipped) | **Phalanx Bulwark:** `+20%` base (`+5%`/lv) Infantry ATK/DEF |
| **Lady Seraphina** | Cavalry Knight (Legendary) | Lv.1 | **Thunder Lance Charge:** `+20%` base (`+6%`/lv) Cavalry ATK & March Speed |
| **Kaelen Voss** | Master Archer (Epic) | Lv.1 | **Skyfall Volley:** `+20%` base (`+5%`/lv) Archer ATK & Range |
| **Steward Orin** | Quartermaster (Rare) | Lv.1 | **Royal Logistics & Discount:** `+15%` base (`+4%`/lv) Passive Gathering Speed **AND** Building Upgrade Cost Discount (capped at 45% off) |

*Upgrade Cost Formula:* `valorTokens = 45 + lv × 35`, `food = 160 + lv × 90`, `iron = 120 + lv × 75` (max Lv.10).

### 9-Slot RPG Treasury Vault (`createInitialBag`)
- **Royal Granary Crate (Common, ×2):** `+500 Food`
- **Seasoned Timber Bundle (Common, ×2):** `+500 Wood`
- **Forged Ingot Chest (Rare, ×2):** `+400 Iron`
- **Arcane Builder Scroll (Epic, ×3):** Instantly finishes all active building upgrade timers
- **Soroban Conquest Relic (Legendary, ×1):** `+120 Valor Tokens` for promoting Officer Cards

---

## 5. Complete Interface & Button-by-Button Reference

### A. Top Royal HUD Bar (`App.tsx`)
1. **Crownward Brand & View Toggle Pill (`WORLD MAP (10×10 HEX · 100 TILES)` / `STRONGHOLD LV.X`):** Clicking toggles smoothly between Macro World Map and Micro Stronghold Courtyard. Displays live synced Stellar Ledger number (`L#6,446,...`).
2. **Resource & Empire Telemetry Pills:** Live counters for **Food**, **Wood**, **Iron**, **Active Builders (`0/2`)**, **Total Empire Power (`PWR`)** (`buildings + army + officers + ownedTiles × 350`), and **Stellar Testnet XLM Balance (`0.0 XLM`)**.
3. **Wallet Action Buttons:**
   - *Disconnected:* **`Connect Wallet`** → opens `WalletConnectModal`.
   - *Connected:* **`Fund Testnet XLM`** (calls Stellar Friendbot for 10,000 free Testnet XLM) + **`Freighter / Burner: G...`** pill (opens `WalletConnectModal` to copy address, inspect on Stellar Expert, top up, or disconnect).

### B. World 3D Overlay Layer (`world-overlay-layer`)
- **Macro View:**
  - Clickable floating pins (`You · Lv.2`, `Imperial · Lv.5`, `NPC Citadel · Lv.4/5`, compact `Lv.2/3` red flame pins) + hover tooltips showing territory name, owner, and level/stock.
  - Clicking ANY of the 100 hex tiles highlights it with a golden hex ring and opens the **Contextual Floating Action Ribbon** anchored near the tile:
    - *Empty Tile:* **`Claim Territory (5 XLM)`**
    - *NPC Resource Node:* **`Gather Resources`** | **`Raid NPC`**
    - *Rival / NPC Fort:* **`Scout`** (reveals troops & opens Combat Modal) | **`Launch Attack` / `Raid NPC`**
    - *Own Tile:* **`Enter Stronghold`** | **`+X.XX XLM` (Harvest Yield)**
- **Micro View:**
  - Clickable **Building Nameplates** (`Master Keep Lv.2`, `Barracks Lv.2 · 🔨 8s` while upgrading) above all 13 buildings.
  - Floating **Golden One-Click Collect Bubbles** (`+429`, `+534`, etc.) bobbing above all 5 economy buildings (`farm`, `orchard`, `fishery`, `lumber_mill`, `iron_mine`) whenever `pendingCollect ≥ 15` — clicking harvests immediately with golden particle burst FX!

### C. Bottom-Left Garrison HUD Card
- Displays live Standing Garrison counts & Unit Tiers (`🛡 Infantry (T1)`, `🐎 Cavalry (T1)`, `🏹 Archers (T1)`), **`Territories: X/100`**, and **`Valor`** token balance.

### D. Bottom Action Dock (6 Buttons)
1. **`Officers`:** Opens `OfficersModal` (4 illustrated hero cards with rarity glow, stars, lore, **`Equip` / `Active`**, and **`Level Up`** buttons).
2. **`Bag` (with total item count badge):** Opens `BagModal` (9-slot RPG grid on left + illustrated Item Inspector panel on right with **`Open / Consume Item`** or **`Activate Builder Speedup`**).
3. **`Enter Stronghold` / `World Hex Map` (Primary Center Toggle):** Animates camera between Macro 10×10 Archipelago and Micro 45×45 Stronghold.
4. **`Battle Log` (with TX count badge):** Opens `BattleLogModal` listing every Claim, Upgrade, Attack, Raid, and Harvest with `SOROBAN` / `TESTNET` / `SANDBOX` status, Ledger `#`, and clickable **Stellar Expert** links.
5. **`Briefing`:** Re-opens `CommandBriefingModal` (onboarding guide + **`Connect Stellar Wallet`** + **`Enter the Realm (Sandbox Ready)`**).
6. **`Reset`:** Smoothly recenters the 3D isometric camera back to the default overview angle for whichever view is active.

### E. Deep Interactive Modals
- **`BuildingModal.tsx` (opened by clicking any of the 13 Stronghold buildings or their nameplates):**
  - Shows building level, visual evolution preview, and active passive bonus (`Foundry` ATK%, `Watchtower` Yield%).
  - *Economy buildings:* **`Collect`** button.
  - *War Room:* **`Manage Officers`** shortcut button.
  - *Military buildings (`Barracks`, `Stables`, `Archery Range`):* **Arcane Portal · Unit Tier Upgrade** card (**`Promote to Tier 2/3`**) + **Train Troops** selector (`+5`, `+10`, `+25`, `+50` + **`Train`** button).
  - *Upgrade Footer:* Displays strict prerequisite badges (clicking an unmet prerequisite jumps directly to that building's modal!), Quartermaster discount badge, Food/Wood/Iron costs, **`Upgrade to Level X`** button, and **`Use Builder Speedup (×N)`** button when an upgrade timer is active.
- **`CombatModal.tsx` (opened from Rival / NPC Action Ribbon):**
  - Displays RPS counter triangle banner, Enemy Garrison Intel panel (**`Scout Enemy Troops (Free)`** button), 4 quick troop presets (**`Max Army`**, **`Inf Focus`**, **`Cav Focus`**, **`Arc Focus`**), 3 individual troop sliders, 4 illustrated Officer Card selectors, live **Power Clash & Win Chance %** preview bar, and **`Launch Attack`** button.
  - Transitions into the **Victory / Assault Repelled Outcome Card** showing ledger number, tactical counter applied, casualties, spoils, **`Verify on Stellar Expert`** link, and **`Return to Map`**.
- **`WalletConnectModal` (in `DockDrawers.tsx`):**
  - Detects Freighter via `@stellar/freighter-api` (`Extension Detected` vs `Not Installed` + link to `freighter.app`).
  - Offers explicit **`Connect Freighter`** OR **`Create Testnet Keypair & Fund 10,000 XLM`** (Built-In Testnet Burner Wallet stored in `localStorage` under `crownward_testnet_burner_v1`).
  - Once connected: displays full `G...` public key, XLM balance, **`Copy Address`**, **`Stellar Expert`** account link, **`Fund 10k Testnet XLM`**, and **`Disconnect`**.

---

## 6. 3D Visuals, Lighting, Shaders & Asset Pipeline

- **Renderer (`OrbitWorldEngine.ts`):** `WebGLRenderer` with `ACESFilmicToneMapping`, `PCFSoftShadowMap` (`2048×2048` shadow map), `SRGBColorSpace`, golden-hour `DirectionalLight`, `HemisphereLight`, cool sky rim light, `FogExp2`, and procedural sunlit **PMREM IBL (`createSunlitIBL`)** for realistic metallic sheen on armor & roofs.
- **Custom GLSL Water & PBR Materials (`RealisticMaterials.ts`):**
  - Seamless custom GLSL animated water shader with multi-wave normals, Fresnel sky reflection, specular sun glints, and animated foam crests — used across the `420×420` Macro ocean, moated citadels, recessed Stronghold harbor cove, outbound river, and Town Square fountain.
  - Real seamless 2D PBR textures (`/assets/textures/stone-wall.jpg`, `tudor-wall.jpg`, `cobblestone.jpg`, `meadow-grass.jpg`) automatically converted into **Sobel Normal Maps** in-memory at startup, plus procedural tiled slate & terracotta shingle normals and GPU vertex wind-sway foliage.
- **Real CC0 3D Asset Loader (`KayKitAssets.ts`):**
  - Loads **166 KayKit Medieval Hexagon Pack `.gltf` models** (team-colored `blue`/`red`/`yellow`/`green` castles, towers, military halls, windmills, mines, lumbermills, watermills, blacksmiths, markets, church academy, stone bridges, grain fields, pine/deciduous forest clusters, clouds, water lilies, and props) and **5 rigged `.glb` Adventurer characters** (`Knight`, `Rogue_Hooded`, `Rogue`, `Barbarian`, `Mage`).
  - Uses **`SkeletonUtils.clone`** + **`AnimationMixer`** to drive genuine skeletal walk cycles (`Walking_A`) for patrolling citizens and combat/idle loops for garrison knights, archers, and War Room officers.
  - Auto-fits every spawned asset via `targetWidth` / `targetHeight` bounding-box normalization, places feet/foundations flush on `y`, marks shared geometries with `userData.sharedAsset = true` so scene rebuilds never dispose cached GPU buffers, and registers invisible raycast proxy hitboxes (`registerBuildingHitBox`) for rock-solid clicking.
- **Stronghold Architectural Highlights:**
  - Expanded **`45×45`** perimeter walls (`48×48` terrain) with a **7-unit sunlit grassy clearing** before the surrounding woodland begins (zero forest encroachment).
  - Genuinely **recessed Harbor Cove** (`riverbed y = -1.55`, water `y = -0.32`, carved L-shaped terrain slabs so waves never clip into grass), spanned by twin sculpted KayKit **Stone Arch Bridges (`bridge_B`)** with a central stone pier, flanking guard towers, 3 bridge-deck knights, sculpted curved wooden medieval sailboats with billowing sails, and floating water lilies.
  - Upgraded **War Room & Academy** combining KayKit `church_blue` with an open stone command dais, miniature 3D KayKit castles & mountains on the strategy table, and 4 animated Officers.
  - Sculpted **Octagonal Royal Plaza Fountain** with stepped stone coping, turquoise animated water, two-tier chalice, 4 golden water spouts, glowing blue-gold crown finial, and 4 stone benches.
- **WebGL Stability Pattern (`WorldCanvas.tsx`):** `OrbitWorldEngine` initializes **once on mount (`[]`)** and reads latest React handlers via `callbacksRef`, preventing WebGL context exhaustion during 1Hz upgrade timers and 20Hz anchor projection updates.

---

## 7. Stellar & Soroban Backend Architecture

### Three-Tier Execution Pipeline (`executeStellarHook` in `src/services/stellarGame.ts`)
Every major action (`claim_plot`, `upgrade_stronghold`/`upgrade_building`, `attack_plot`, `harvest_yield`) flows through a unified executor with 3 transparent modes:

1. **`soroban` Mode (Deployed Soroban Contract):**
   - Active when wallet is connected/funded AND `VITE_SOROBAN_CONTRACT_ID` (or `localStorage['crownward_contract_id_v1']`) contains a valid `C...` Soroban contract address.
   - Builds `new StellarSdk.Contract(contractId).call(method, ...ScValArgs)`, runs `sorobanServer.prepareTransaction(tx)`, signs via Freighter or local Ed25519 burner keypair, submits via `sorobanServer.sendTransaction`, and polls `sorobanServer.getTransaction` until `SUCCESS`.
2. **`testnet` Mode (Live Stellar Testnet Anchored Settlement):**
   - Active whenever a judge connects & funds Freighter or the Built-In Testnet Burner Wallet (even without a custom `C...` contract ID configured).
   - Auto-funds a deterministic Testnet Escrow account (`ESCROW_PUBLIC_KEY`) via Friendbot if needed, builds a real Stellar Testnet XLM payment transaction with structured on-chain memo (`CW:CLAIM:P42:5XLM`, `CW:UPG:P43:LV3`, `CW:ATK:P44:O1`, `CW:HARV:P43`), signs via Freighter/Burner, submits to Horizon Testnet (`https://horizon-testnet.stellar.org`), and returns a **real verifiable Stellar Expert Testnet transaction hash & ledger**.
3. **`local` Mode (Zero-Friction Sandbox Fallback):**
   - Active before any wallet is connected/funded so anyone opening the URL can immediately play the entire 3D game loop without being gated by a wallet popup. Logs entries clearly labeled `SANDBOX`.

### Soroban Rust Smart Contract (`contracts/orbit-dominion/src/lib.rs`)
- **Constants:** `GRID_SIZE: u32 = 100`, `CLAIM_COST_STROOPS = 50_000_000` (5 XLM), `BASE_YIELD_PER_LEDGER = 150_000` (0.015 XLM/ledger).
- **Persistent State:** `Plot { id, owner, stronghold_level, infantry, cavalry, archers, stake_stroops, last_harvest_ledger, total_battles }`.
- **Exposed Endpoints:**
  - `initialize(env, admin, payment_token)` — seeds all 100 plots (`0..100`)
  - `claim_plot(env, player, id)` — transfers 5 XLM stake, assigns ownership + starter garrison, emits `("claim", id)` event
  - `upgrade_stronghold(env, player, id, target_level)` — validates ownership & Lv `1..5`, stakes `target_level × 1.5 XLM`, emits `("upgrade", id)`
  - `attack_plot(env, attacker, id, infantry, cavalry, archers, officer_id)` — computes on-chain Rock-Paper-Scissors bonus (`+2500 bps` / `-1500 bps`), Officer specialty bonus (`+1800 bps`), ledger+timestamp pseudo-random roll, flips ownership & updates garrison on win, emits `("battle", id)` with full `BattleOutcome`
  - `harvest_yield(env, player, id)` — computes `(ledger - last_harvest_ledger) × BASE_YIELD_PER_LEDGER × stronghold_level`, pays out from contract, emits `("harvest", id)`
  - `get_plot(env, id)` / `get_all_plots(env)` — read-only state sync endpoints

---

## 8. Running, Building & Judge Demo Flow

- **Start locally:** `npm install && npm run dev` (or `npx vite --port 5179`)
- **Production build:** `npm run build` (`tsc && vite build` — verified 0 errors)
- **Deploy Soroban contract (optional):** `bash scripts/deploy-testnet.sh` → paste resulting `C...` ID into `.env` (`VITE_SOROBAN_CONTRACT_ID=C...`)

### Recommended 90-Second Judge Walkthrough
1. **Command Briefing:** Click **`Enter the Realm`** (or **`Connect Stellar Wallet`** → **`Create Testnet Keypair & Fund 10,000 XLM`** for live on-chain Testnet transactions).
2. **Explore the 10×10 Archipelago (100 Tiles):** Pan & zoom across the 4 kingdoms; click an adjacent Empty Land → **`Claim Territory (5 XLM)`** to watch a new blue castle rise with particle FX and log a Stellar Expert TX.
3. **Tactical RPS Combat:** Click a nearby Rival/NPC Fort → **`Scout`** → switch preset to counter their dominant troop type (`+25% Bonus!`) → pick the matching illustrated Officer Card → **`Launch Attack`**.
4. **Enter Stronghold (`45×45` Fortress):** Click **`Enter Stronghold`** → tap floating **`+Food/+Wood/+Iron`** bubbles → click **Barracks** to promote Unit Tier or train troops → click **Master Keep** to see strict prerequisite gating & start an upgrade → use an **Arcane Builder Scroll** from **`Bag`** to finish it instantly and watch your castle evolve on the Macro Map!
5. **Verify On-Chain:** Open **`Battle Log`** and click any Stellar Expert Testnet transaction hash.
