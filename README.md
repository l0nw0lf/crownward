# 👑 CROWNWARD — 3D Isometric Web3 Territory Conquest on Stellar Soroban

> **Conquer a 10×10 floating hex archipelago, fortify a 13-building 3D Stronghold, command Rock-Paper-Scissors armies with upgradeable Officer Cards, and settle every territory claim, siege, upgrade, and yield harvest live on Stellar Testnet via Soroban smart contracts.**

[![Stellar Testnet](https://img.shields.io/badge/Stellar-Soroban%20Testnet-0ea5e9?style=for-the-badge&logo=stellar&logoColor=white)](https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX)
[![Live Deployment](https://img.shields.io/badge/Live%20App-Vercel%20Production-10b981?style=for-the-badge&logo=vercel&logoColor=white)](https://crownward-ten.vercel.app)
[![Hackathon](https://img.shields.io/badge/Stellar%20Hacks-Full%20Orbit-f59e0b?style=for-the-badge)](https://github.com/l0nw0lf/crownward)
[![Three.js](https://img.shields.io/badge/3D%20Engine-Three.js%20v0.176-6366f1?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Rust Soroban](https://img.shields.io/badge/Smart%20Contract-Rust%20%2F%20Soroban%20SDK-ea580c?style=for-the-badge&logo=rust&logoColor=white)](./contracts/orbit-dominion/src/lib.rs)

---

## Table of Contents

1. [Project Overview & Hackathon Pitch](#1-project-overview--hackathon-pitch)
2. [Live Contract & Verification Hub (For Judges)](#2-live-contract--verification-hub-for-judges)
3. [Two-Layer 3D Architecture (Visual Engine)](#3-two-layer-3d-architecture-visual-engine)
4. [Step-by-Step Gameplay & Button-by-Button Guide](#4-step-by-step-gameplay--button-by-button-guide)
5. [Smart Contract & Blockchain State (The Online Referee)](#5-smart-contract--blockchain-state-the-online-referee)
6. [Honest MVP Transparency & Engineering Disclosures](#6-honest-mvp-transparency--engineering-disclosures)
7. [UI/UX & Mobile Responsiveness](#7-uiux--mobile-responsiveness)
8. [Installation, Local Run & Deployment Guide](#8-installation-local-run--deployment-guide)

---

## 1. Project Overview & Hackathon Pitch

**Crownward** is a real-time, 3D isometric medieval territory conquest strategy game built for the **Stellar Hacks: Full Orbit** hackathon (**Stellar Soroban Smart Contracts** track). Rather than wrapping a smart contract in a flat Web3 dashboard, Crownward delivers a full two-layer 3D RTS experience—spanning a **100-territory floating hex archipelago** and a **45×45 fortified interior castle courtyard**—backed by an automated, verifiable **Soroban smart contract referee**.

### Why Stellar & Soroban?

Real-time strategy games demand frequent, micro-staked player actions: claiming frontier land for `5 XLM`, triggering stronghold upgrades for `3–7.5 XLM`, resolving tactical marches with escrow stakes, and harvesting passive yield every few ledgers.

| Requirement for Web3 RTS | Gas-Heavy L1 Chains | **Stellar + Soroban** |
| :--- | :--- | :--- |
| **Settlement Finality** | 12–60+ seconds + reorg uncertainty | **~5-second deterministic finality** per ledger close |
| **Micro-Stake Economics** | Gas fees often exceed `1–5 XLM` stakes | **Sub-cent fees** (`~0.0001–0.003 XLM`), making `0.21 XLM` yield claims and `5 XLM` land claims economically viable |
| **Native Asset Integration** | Requires wrapping native tokens (`WETH`) + approve/transferFrom | **Native Stellar Asset Contract (SAC)** lets Soroban directly escrow and pay out Testnet XLM in a single atomic invocation |
| **Judge & Player Onboarding** | Complex faucet queues & wallet setup | **Stellar Friendbot** funds any generated Ed25519 Testnet keypair with `10,000 XLM` in seconds right inside the game gate |

### Live Deployment & Repository Links

- **Live Production App (Vercel):** https://crownward-ten.vercel.app
- **Public GitHub Repository:** https://github.com/l0nw0lf/crownward
- **Live Soroban Contract on Stellar Expert:** https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX
- **Live Soroban Contract on Stellar Lab:** https://lab.stellar.org/r/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX

> **Visual Showcase — Macro World Map (10×10 Hex Archipelago)**
> *(Already embedded from `screenshots/desktop-macro-lv3.png` — swap this image if you capture a newer World Map screenshot showing active HUD timers or `🛡` Peace Shield badges.)*
>
> ![Crownward 10x10 World Map showing evolved Lv.3 Citadel and Strategy HUD](./screenshots/desktop-macro-lv3.png)

---

## 2. Live Contract & Verification Hub (For Judges)

Every core contract endpoint (`initialize`, `claim_plot`, `upgrade_stronghold`, `attack_plot`, `harvest_yield`, `get_plot`, `get_all_plots`) is deployed and live on **Stellar Testnet**. At the time of documentation, Stellar Expert reports **30 live contract invocations, 27 emitted events, 17 persistent storage entries, and 0 contract errors**.

### Deployed Contract Identity

| Field | Verified On-Chain Value |
| :--- | :--- |
| **Soroban Contract ID** | [`CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX`](https://stellar.expert/explorer/testnet/contract/CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX) |
| **Active Stellar Network** | `TESTNET` (`Test SDF Network ; September 2015`) |
| **Native XLM SAC Asset Address** | [`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |
| **Deployer / Admin Address** | [`GDCSJTMQRSSF5JE4NCFAIGRC4V76PN3BXR2L2UBOUQIICKEWF5ES2UZF`](https://stellar.expert/explorer/testnet/account/GDCSJTMQRSSF5JE4NCFAIGRC4V76PN3BXR2L2UBOUQIICKEWF5ES2UZF) |
| **Compiled WASM Hash** | `b66d471f319b00cd004a1417174e0e8aff0998936e327a7375c37792c9dffdda` (`9,441 bytes`) |
| **Horizon / Soroban RPC** | `https://horizon-testnet.stellar.org` / `https://soroban-testnet.stellar.org` |

### Verifiable On-Chain Transaction Proofs (`stellar.expert`)

All transactions below executed live against contract `CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX` and can be independently audited on Stellar Expert:

| Action / Contract Method | Ledger | Verified On-Chain Outcome | Stellar Expert Proof |
| :--- | :---: | :--- | :--- |
| **Deploy Contract** | `6451333` | Deployed optimized `orbit_dominion.wasm` (`9,441 B`) to Stellar Testnet | [`ebff71d7…b10`](https://stellar.expert/explorer/testnet/tx/ebff71d761b0ca0974be36230065af08f8421fa38caabd8ec067fe52af9e0b10) |
| **`initialize(admin, xlm_sac)`** | `6451336` | Bound Native XLM SAC (`CDLZFC…YSC`) and seeded Plot `#43` (Crownward Keep Lv. 2) | [`57642a3e…fcd`](https://stellar.expert/explorer/testnet/tx/57642a3e69e36122f917a4f9a1a06c8e1d0c7fbf1d90d9f58fcb7d204f662fcd) |
| **`claim_plot(player, 42)`** | `6451339` | Transferred `50,000,000` stroops (`5 XLM`) via SAC to contract escrow; emitted `("claim", 42)` | [`9a35eb2a…f51`](https://stellar.expert/explorer/testnet/tx/9a35eb2a673d2dfa214523eb1e1363360ab926f988146d532a7c1204df2e9f51) |
| **`upgrade_stronghold(player, 42, 2)`** | `6451342` | Transferred `30,000,000` stroops (`3 XLM`) via SAC; upgraded Plot `#42` to Lv. 2; emitted `("upgrade", 42)` | [`db569efd…57a`](https://stellar.expert/explorer/testnet/tx/db569efd5abccb8b8eef39b47374ced1ebfb3defa26f98db4ca4870da32f757a) |
| **`attack_plot(attacker, 44, 60, 20, 20, 1)`** | `6451344` | **RPS Attack Win:** `attacker_power: 1416` vs `defender_power: 1368`, `attacker_won: true`; flipped ownership & emitted `("battle", 44)` | [`38521d96…ef7`](https://stellar.expert/explorer/testnet/tx/38521d962d6d4c8c58ebb6de6c152e3732668d068426d5cdbe92cef048de7ef7) |
| **`harvest_yield(player, 42)`** | `6451346` | Paid out `2,100,000` stroops (`0.21 XLM`) directly from contract SAC balance to player; emitted `("harvest", 42)` | [`d020cca5…4bf`](https://stellar.expert/explorer/testnet/tx/d020cca58f9314456a14df8090f1a0f2bbe4d8cba7c9f92fe7c361af4ead34bf) |
| **Browser SDK E2E (`claim` → `attack` → `upgrade` → `harvest`)** | `6452392`–`6452395` | 4 consecutive live `@stellar/stellar-sdk` browser transactions on Plots `#63` & `#32` | [`9cffc561…7a2`](https://stellar.expert/explorer/testnet/tx/9cffc561c753b4591e1a92ffb9334aede356ed573a4d78d2b2e46a51b2be87a2) · [`d403383c…c53`](https://stellar.expert/explorer/testnet/tx/d403383ccebf2937d8a394c43fedcfc4d50d5bbcc64492bd3da0f59b0087cc53) · [`c58243bb…9ab`](https://stellar.expert/explorer/testnet/tx/c58243bb473942b40587b447c72b478588507f12d98a54d5fa1b1f3c856d09ab) · [`91b0dedc…493`](https://stellar.expert/explorer/testnet/tx/91b0dedc3c70ab2de8ba1f6c4ce3b9a3ff6bb4a01b22194aaf159a377c14d493) |

> **Visual Showcase — Live On-Chain Battle & Event Log**
> *(Currently shows `screenshots/desktop-battle-log.png`. **Judge-ready upgrade tip:** Replace `screenshots/desktop-battle-log.png` with a fresh capture taken right after claiming/attacking on Testnet so the green **`SOROBAN · L#...`** badges and clickable **`Stellar Expert ↗`** buttons are front-and-center.)*
>
> ![Crownward Battle and On-Chain Transaction Event Log](./screenshots/desktop-battle-log.png)

---

## 3. Two-Layer 3D Architecture (Visual Engine)

Crownward runs a custom **Three.js (`v0.176.0`) WebGL engine** (`src/engine/OrbitWorldEngine.ts`) bridged cleanly into **React 19** (`src/components/WorldCanvas.tsx`) with `ACESFilmicToneMapping`, `PCFSoftShadowMap`, golden-hour directional sun + hemisphere sky/meadow fill lighting, exponential distance fog, and smooth animated camera transitions between two completely distinct 3D worlds.

```mermaid
flowchart LR
    React["React 19 HUD & Modals<br/>(App.tsx, BuildingModal, CombatModal, DockDrawers)"]
    Bridge["WorldCanvas.tsx<br/>(ResizeObserver, 3D Anchor Projection, Touch Tap Guard)"]
    Engine["OrbitWorldEngine.ts<br/>(Three.js WebGLRenderer + OrbitControls + GLSL Water)"]
    LayerA["Layer A: Macro World Map<br/>10×10 Hex Archipelago (100 Tiles)"]
    LayerB["Layer B: Micro Stronghold<br/>45×45 Fortified Castle Courtyard (13 Buildings)"]
    Assets["KayKitAssets.ts + RealisticMaterials.ts<br/>(69 Shared-Atlas GLTF/GLB Assets + Procedural PBR)"]

    React <--> Bridge
    Bridge <--> Engine
    Engine --> LayerA
    Engine --> LayerB
    Assets --> LayerA
    Assets --> LayerB
```

### Layer A — Macro World Map (`10×10` Hex Archipelago · `100` Interactive Territories)

- **Floating Hex Geometry:** 100 axial-coordinate hexagonal islands (`WORLD_ROWS = 10`, `WORLD_COLS = 10`) featuring tapered, craggy rocky cliff undersides plunging into an animated **custom GLSL turquoise ocean shader** with multi-octave wave ripples, shoreline foam collars, and drifting low-poly clouds.
- **5 Biome & Territory Treatments:**
  - `meadow` & `forest` (lush grass caps, KayKit tree clusters, surveyor tents, green claim beacons)
  - `wheat` (golden harvest terraces, spinning windmills, resource granaries)
  - `desert` (red-outlined **NPC Warlord Territories** with dark fortresses and rocky mesas)
  - `citadel` (moated stone island sockets for **Plot #43 Crownward Keep** and **Plot #44 Imperial Sovereign Citadel**)
- **Dynamic Castle Scaling Tied to Live State (`buildRealisticMacroCastle`):** Every territory's 3D architecture automatically rebuilds and scales visually as `strongholdLevel` advances:
  - **Lv. 1 (`Small Outpost`):** Timber frontier hall, canvas tent, wooden palisade fence, and faction banner.
  - **Lv. 2 (`Standard Keep`):** Elevated stone keep tower, barracks hall, front curtain wall, and faction flag.
  - **Lv. 3 (`Standard Keep — Fortified`):** Full multi-tower KayKit castle keep with flanking bastion tower and royal banners.
  - **Lv. 4–5 (`Grand Citadel`):** Monumental concentric fortress with twin spires, royal red/blue/gold battlements, and animated rigged KayKit sentry guards standing watch at the gate.

### Layer B — Micro Stronghold View (`45×45` Interior Castle Courtyard)

- **Perimeter Fortification & Surrounding Environment:** Enclosed by a continuous stone rampart wall (`Fortress Walls`) with corner bastions, crenelated walkways, a grand **twin-tower Main Gatehouse & portcullis**, an arched **harbor canal watergate & timber bridge** with moored boats, and a surrounding evergreen pine forest beyond the walls.
- **KayKit 3D Asset & Rigged Character Pipeline (`src/engine/KayKitAssets.ts`):**
  - Integrates 69 sculpted CC0 **KayKit Medieval Hexagon** `.gltf` structures/props and 5 rigged **KayKit Adventurers** `.glb` character rigs (`char_knight`, `char_rogue_hooded`, `char_rogue`, `char_barbarian`, `char_mage`) cloned cleanly via `THREE.SkeletonUtils.clone`.
  - **Skeletal Animations & Courtyard Life:** `THREE.AnimationMixer` drives walking patrol loops, training drills outside the Barracks/Stables/Archery Range, villagers walking plaza cobblestone paths, and spinning windmills/waterwheels, anchored with blob contact shadows.
- **VRAM & Cross-Device Optimization (`iOS Safari` & Laptop GPUs):**
  - All 69 KayKit `.gltf` models share a **single deduplicated GPU atlas material** (`512px` downscaled canvas texture on mobile/touch GPUs, `1024px` on desktop), slashing mobile WebGL texture VRAM from ~367 MB down to **~1.3 MB** and eliminating iOS Safari JetSam reloads.
  - Unused skeletal animation clips (~70 per `.glb`) are pruned on load to only the active `idle` / `walk` / `combat` clips.
  - Shadow maps use `PCFSoftShadowMap` clamped to `512×512` (mobile) / `1024×1024` (desktop), decorative props disable shadow casting, and mobile/iOS viewports cap DPR (`1.0` on iOS, `<= 2.0` desktop) and target `30 FPS` when needed.

> **Visual Showcase — Stronghold Interior Courtyard & Gatehouse Harbor**
> *(Already embedded from `screenshots/stronghold-overview.png` and `screenshots/stronghold-harbor-bridge.png`.)*
>
> | Stronghold Full Courtyard Overview (13 Clickable Buildings) | Main Gatehouse, Harbor Watergate & Canal Bridge |
> | :---: | :---: |
> | ![Crownward 45x45 Stronghold Courtyard](./screenshots/stronghold-overview.png) | ![Crownward Gatehouse and Harbor Canal](./screenshots/stronghold-harbor-bridge.png) |

---

## 4. Step-by-Step Gameplay & Button-by-Button Guide

### A. Mandatory Wallet Onboarding, Friendbot & Persistence

1. **Mandatory Wallet Gate:** On initial load, Crownward locks the 3D realm behind a non-dismissible **"Connect Wallet to Enter the Realm"** modal (`DockDrawers.tsx` → `WalletModal`). Every gameplay action (`claim_plot`, `upgrade_stronghold`, `attack_plot`, `harvest_yield`) is protected by `assertFundedWallet()` in `src/services/stellarGame.ts`—zero free or unauthenticated transactions can execute.
2. **Two Funding & Connection Paths:**
   - **Option 1 — Connect Real Wallet (Freighter):** Detects the `@stellar/freighter-api` browser extension, requests Testnet public key access, and immediately checks live Horizon Testnet balance via `initializeWalletSession()`. If the connected wallet holds `0 XLM`, the modal surfaces a one-click **"Claim 10,000 Free Testnet XLM"** button backed by Stellar Friendbot.
   - **Option 2 — Create & Fund Demo Testnet Wallet:** Generates a real Ed25519 Stellar Testnet keypair stored locally (`crownward_testnet_burner_v1`), calls `https://friendbot.stellar.org/?addr=<PUBLIC_KEY>` (with 3-attempt timeout/retry resilience), re-verifies the live `10,000 XLM` Horizon balance, logs a `FRIENDBOT` entry in the Battle Log, and unlocks the realm.
3. **Wallet-Scoped Persistence (`crownward_user_${connectedAddress}`):** All empire progress—100 hex territories, `homeTileId`, all 13 building levels & active build timers, Food/Wood/Iron/Valor balances, `claimedXlmDelta`, troop counts & tiers, Officer levels, Tactical Cards, Wall Defense slots, active Armory buff timers, Bag inventory, and Battle Log—is automatically persisted under `localStorage` key `crownward_user_${connectedAddress}` and synchronously hydrated on reload. Disconnecting resets the screen cleanly while preserving your address's empire for your next sign-in.

### B. Macro World Map Actions (Floating Contextual Action Ribbon)

Clicking any of the 100 hex tiles opens a viewport-clamped **Action Ribbon** tailored to that tile's live ownership state:

| Tile Type | Visual Indicator | Available Action Buttons | What Happens |
| :--- | :--- | :--- | :--- |
| **Empty Claimable Land** | Green flag, surveyor tent, timber grove | **`Claim Territory (5 XLM)`** | Invokes Soroban `claim_plot(player, id)`, stakes `5 XLM` via Native SAC, raises a **Lv. 1 Wooden Outpost** in blue player colors, and unlocks **Vanguard Surge** upon reaching 2+ territories. |
| **NPC Resource Node** | Wheat granary, lumber camp, or iron quarry | **`Gather Resources`** · **`Raid NPC`** | **Gather:** Collects Food/Wood/Iron boosted by Quartermaster Officer speed.<br>**Raid NPC:** Opens Combat Modal to seize resources & Valor Tokens via live `attack_plot`. |
| **NPC Territory / Rival Castle** | Red glowing border (`NPC`) or amber/purple rival keep | **`Scout`** · **`Raid NPC` / `Launch Attack`** | **Scout:** Reveals exact enemy Infantry/Cavalry/Archer garrison counts & dominant class.<br>**Launch Attack:** Opens Tactical March modal to configure troop mix, Officer, and XLM Escrow Stake. |
| **Your Stronghold / Territory** | Blue glowing hex border (`You · Lv.X` + `🛡` if shielded) | **`Enter Stronghold`** · **`+X.XX XLM` (Harvest)** | **Enter Stronghold:** Smoothly transitions camera into the 45×45 interior courtyard.<br>**Harvest:** Invokes `harvest_yield(player, id)`, immediately credits XLM + Food/Wood/Iron, and persists the updated balance with zero revert. |

### C. Stronghold Management — All 13 Clickable Buildings & Keep Gating

Inside the Stronghold view, clicking any building nameplate opens `BuildingModal.tsx` to inspect its upgrade visuals, collect passive resources, train/promote troops, slot wall commanders, or trigger construction (up to **2 concurrent Builders**).

#### Complete Directory of All 13 Stronghold Buildings

| # | Building | Category | Starting Lv. | Active & Passive Mechanics |
| :-: | :--- | :--- | :---: | :--- |
| 1 | **Master Keep** | Command | `Lv. 2` | Heart of your empire (`Lv. 1–5`). Enforces strict proportional prerequisites. Upgrading invokes `upgrade_stronghold()` on Soroban and visibly evolves your 3D castle on the World Map across **Small Outpost → Standard Keep → Grand Citadel**. |
| 2 | **Fortress Walls** | Defense | `Lv. 1` | Grants `+8%` base wall defense per level. Houses **Wall Defense Slots** (Slot 1: Wall Commander Officer; Slot 2: Tactical Defense Card) + **Test Siege** simulator. Reaching `Lv. 2` unlocks **Iron Bastion**. |
| 3 | **War Room & Academy** | Command | `Lv. 1` | Cutaway war-table strategy chamber; direct portal to manage & upgrade Officers and Earnable Tactical Cards. Required at `Lv. 4` for Master Keep `Lv. 5`. |
| 4 | **Barracks** | Military | `Lv. 2` | Trains **Infantry** (`T1 Levy Spearmen → T2 Iron Shieldbearers → T3 Royal Halberdiers`) and promotes unit tiers via the glowing Runic Portal. |
| 5 | **Royal Stables** | Military | `Lv. 1` | Trains **Cavalry** (`T1 Light Outriders → T2 Heavy Knights → T3 Solar Cataphracts`). Required at `Lv. 2` for Master Keep `Lv. 3`. |
| 6 | **Archery Range** | Military | `Lv. 1` | Trains **Archers** (`T1 Scout Bowmen → T2 High-Tier Longbowmen → T3 Master Marksmen`). Required at `Lv. 3` for Master Keep `Lv. 4`. |
| 7 | **Royal Wheat Farms** | Economy | `Lv. 2` | Passively generates **Food** (`+22 × Lv` per 5s) with bobbing one-click floating `+Food` collect bubbles. Required at `Lv. 2` for Keep `Lv. 3`. |
| 8 | **Apple Orchard & Pasture** | Economy | `Lv. 1` | Passively generates **Food** (`+22 × Lv` per 5s) with floating collect bubbles. |
| 9 | **Harbor Fishery & Smokehouse** | Economy | `Lv. 1` | Waterfront timber pier passively generating coastal **Food** (`+22 × Lv` per 5s). |
| 10 | **Logging Camp & Mill** | Economy | `Lv. 1` | Waterwheel sawmill passively generating **Wood** (`+22 × Lv` per 5s). |
| 11 | **Iron Mine & Forge** | Economy | `Lv. 1` | Cliffside mine & roaring smelter passively generating **Iron** (`+22 × Lv` per 5s). Required at `Lv. 3` for Keep `Lv. 4`. |
| 12 | **Blacksmith & Siege Foundry** | Support | `Lv. 1` | Permanently boosts **ALL army attack by `+6%` per level** across every combat calculation. |
| 13 | **Arcane Watchtower** | Support | `Lv. 1` | Celestial harbor observatory boosting territory **XLM & Valor Token yield by `+8%` per level**. |

#### Strict Proportional Master Keep Upgrade Gating & Stronghold Size Scaling

Players cannot rush the Master Keep without balancing defense, military, and economy infrastructure. Costs and build durations scale nonlinearly by Stronghold size tier (`getStrongholdTierMeta()`):

| Target Keep Level | Stronghold Size Class | Cost Mult. | Yield Mult. | Mandatory Prerequisite Buildings |
| :---: | :--- | :---: | :---: | :--- |
| **Lv. 1** | **Small Outpost** | `1.00×` | `1.00×` | Frontier starter outpost |
| **Lv. 2** | **Standard Keep** | `1.55×` | `1.45×` | Fortress Walls `Lv. 1` + Barracks `Lv. 1` |
| **Lv. 3** | **Standard Keep** | `2.05×` | `1.90×` | Fortress Walls `Lv. 2` + Royal Stables `Lv. 2` + Royal Wheat Farms `Lv. 2` |
| **Lv. 4** | **Grand Citadel** | `2.85×` | `2.60×` | Fortress Walls `Lv. 3` + Archery Range `Lv. 3` + Iron Mine & Forge `Lv. 3` |
| **Lv. 5** | **Grand Citadel** | `3.75×` | `3.50×` | Fortress Walls `Lv. 4` + War Room `Lv. 4` + Barracks `Lv. 4` + Stables `Lv. 4` + Archery Range `Lv. 4` |

*(Non-Keep buildings also enforce `Keep Lv >= targetLevel - 1`, preventing single-building exploits.)*

### D. Military, Rock-Paper-Scissors Combat, Officer Cards & Wall Slots

#### Rock-Paper-Scissors Combat Triangle

When attacking a Rival or NPC tile (`CombatModal.tsx`), you allocate exact Infantry, Cavalry, and Archer counts (or tap 1-click **Inf / Cav / Arc Focus** counter presets), pick an Officer, and enter your **XLM Escrow Stake**:

| Attacker Dominant Class (`>= 40%` of army) | vs. Defender Dominant Class | Combat Modifier |
| :--- | :--- | :---: |
| **Infantry** (Barracks) | **Cavalry** (Stables) | **`+25%` Counter Advantage** (`+2,500 bps` on-chain) |
| **Cavalry** (Stables) | **Archers** (Archery Range) | **`+25%` Counter Advantage** (`+2,500 bps` on-chain) |
| **Archers** (Archery Range) | **Infantry** (Barracks) | **`+25%` Counter Advantage** (`+2,500 bps` on-chain) |
| Countered Matchup (Reverse) | — | **`-15%` Disadvantage** (`-1,500 bps` on-chain) |

#### 4 Upgradeable Starter Officer Cards (`Lv. 1–10`)

| Officer | Title & Specialty | Rarity | Base Bonus | Scaling / Level | Signature Ability |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Sir Aldric** | Infantry Captain (Shieldmaster) | `Epic` | `+20%` | `+5% / Lv` | *Phalanx Bulwark* (Infantry ATK/DEF) |
| **Lady Seraphina** | Cavalry Knight (Lance Commander) | `Legendary` | `+20%` | `+6% / Lv` | *Thunder Lance Charge* (Cavalry ATK & Speed) |
| **Kaelen Voss** | Master Archer (Longbow General) | `Epic` | `+20%` | `+5% / Lv` | *Skyfall Volley* (Archer ATK & Range) |
| **Steward Orin** | Quartermaster (Master Builder) | `Rare` | `+15%` | `+4% / Lv` | *Royal Logistics* (Gathering Speed & Upgrade Discount) |

#### Wall Defense Commander Slots & 3 Earnable Milestone Cards

Inside **Fortress Walls**, players garrison **Slot 1 (Wall Commander Officer — contributes 65% of Officer bonus to wall defense)** and **Slot 2 (Tactical Fortification Card)**. Total Wall Defense combines `Wall Base (Lv × 8%) + Wall Officer + Slotted Card + Active Bastion Boost (+25%)`.

Three **Locked / Earnable Tactical Cards** unlock automatically as you hit campaign milestones:

| Tactical Card | Rarity | Unlock Milestone | Combat / Defense Bonus |
| :--- | :---: | :--- | :--- |
| **Iron Bastion** | `Epic` | Upgrade **Fortress Walls to Lv. 2** | **`+18%` Wall Defense** when slotted on Fortress Walls |
| **Vanguard Surge** | `Epic` | Claim or conquer a **2nd territory** | **`+15%` Raid Attack** when equipped for offensive marches |
| **Sovereign Banner** | `Legendary` | Upgrade **Master Keep to Lv. 3** | **`+22%` Wall Defense** & **`+12%` Raid Attack** (hybrid relic) |

### E. Timed Equipment, War Supplies Armory & Inventory Bag

Opening the **Bag** dock button provides two tabs:
1. **Royal Vault (9-Slot RPG Inventory):** Houses consumable **Royal Granary Crates** (`+500 Food`), **Seasoned Timber Bundles** (`+500 Wood`), **Forged Ingot Chests** (`+400 Iron`), **Arcane Builder Scrolls** (instant-finish all active building timers), and **Soroban Conquest Relics** (`+120 Valor Tokens`).
2. **War Supplies & Timed Boosts (Armory Shop):** Purchase and extend timed strategic buffs using Food, Wood, and Iron. Active buffs display live ticking countdown pills directly beneath the Top HUD bar and feed directly into combat & siege resolution:

| Timed Armory Item | Duration | Cost (`F / W / I`) | Live Gameplay & Combat Effect |
| :--- | :---: | :---: | :--- |
| **Peace Shield** | `2 Hours` | `350 / 350 / 250` | Projects an aegis over your home Stronghold (`🛡` tile badge), **completely blocking incoming rival sieges**. |
| **Warhorn Attack Boost** | `45 Mins` | `300 / 200 / 250` | Adds **`+20%` Attack Power** directly inside `calculateCombatPreview` & `resolveBattleOutcome`. |
| **Bastion Defense Boost** | `45 Mins` | `250 / 300 / 250` | Adds **`+25%` Wall & Garrison Defense** directly inside `calculateWallDefenseBonusPct`. |

### F. Fair Escrow & Province Relocation (No Total Wipeout)

- **Balanced Combat Risk-Reward:** Attackers enter a custom XLM stake (`attackStake`) in `CombatModal.tsx`. On **Victory**, the attacker receives **100% of their locked stake back + 30% of the defender's unharvested yield/bounty** (preventing total economic wipeouts). On **Defeat**, the attacker's locked stake is split **70% to the defender / 30% to the defending garrison**.
- **Automatic Province Relocation:** If a player's home Stronghold falls during an incoming siege (and Peace Shield is inactive), `findRelocationBorderTile()` relocates their Stronghold automatically to an unclaimed outer-ring frontier hex, grants a **Partial Resource Recovery Package (`+600 Food / +600 Wood / +450 Iron`)**, and activates a **30-minute Grace Peace Shield** so defeated players can rebuild and remain competitive.

### G. Bottom Action Dock Quick Reference

| Dock Button | Function |
| :--- | :--- |
| **Officers** | View, equip, and upgrade the 4 Officer Cards + track/slot the 3 Earnable Milestone Tactical Cards. |
| **Bag** | Switch between the 9-slot **Inventory Vault** (resource packs, Builder Scrolls, Valor Relics) and **War Supplies & Timed Boosts** (Peace Shield, Attack Boost, Defense Boost). |
| **Enter Stronghold / World Hex Map** | Seamless animated camera switch between the 10×10 World Map and the 45×45 Stronghold Courtyard. |
| **Battle Log** | Live chronological transaction feed with `SOROBAN` / `TESTNET` badges, ledger numbers, and clickable `Stellar Expert ↗` links. Opening automatically clears the unread badge (`unreadCount = 0`). |
| **Briefing** | Re-opens the Command Briefing ruleset, RPS guide, and Honest MVP disclosure modal. |
| **Reset** | Resets the local campaign state cleanly for fresh judge testing. |

---

## 5. Smart Contract & Blockchain State (The Online Referee)

The Soroban smart contract lives in [`contracts/orbit-dominion/src/lib.rs`](./contracts/orbit-dominion/src/lib.rs) (compiled with `soroban-sdk`, `no_std`, `4/4` passing Rust unit tests).

### Plain-English Translation of `lib.rs`

| Function | Who Can Call | What It Does On-Chain | Emitted Event |
| :--- | :--- | :--- | :--- |
| `initialize(admin, payment_token)` | Deployer (once) | Stores `DataKey::Admin` and `DataKey::Token` (Native XLM SAC `CDLZFC…YSC`) in instance storage. Uses **lazy persistent storage** to stay well under Soroban's per-TX footprint cap, explicitly seeding **Plot #43 (Crownward Keep Lv. 2, 15 XLM valuation)**. | — |
| `get_plot(id)` / `get_all_plots()` | Anyone (read-only) | Returns the `Plot` struct (`owner`, `stronghold_level`, `infantry`, `cavalry`, `archers`, `stake_stroops`, `last_harvest_ledger`, `total_battles`) from `DataKey::Plot(id)`, or an empty default plot if unclaimed. | — |
| `claim_plot(player, id)` | Any player (`require_auth`) | Verifies `0 <= id < 100` and plot is unclaimed. Calls `token_client.transfer(player, contract, 50_000_000)` (`5 XLM`). Sets `owner = Some(player)`, `stronghold_level = 1`, starter garrison (`20I / 10C / 15A`), and `last_harvest_ledger = current_ledger`. | `("claim", id)` |
| `upgrade_stronghold(player, id, target_level)` | Plot owner (`require_auth`) | Verifies caller owns `id` and `current_level < target_level <= 5`. Transfers `target_level × 15_000_000` stroops (`1.5 × target_level XLM`) via Native SAC into contract escrow, updates `stronghold_level` and `stake_stroops`. | `("upgrade", id)` |
| `attack_plot(attacker, id, inf, cav, arc, officer_id)` | Any non-owner (`require_auth`) | Seeds deterministic NPC garrisons if attacking an unclaimed warlord fort. Computes dominant class **RPS bonus (`+2500 bps` / `-1500 bps`)** and **Officer specialty bonus (`+1800 bps` matched / `+600 bps` general)**. Rolls outcome from ledger sequence + timestamp + plot/officer entropy (`win_bps` clamped `15%–90%`). On victory, transfers `plot.owner = Some(attacker)`, records surviving troops (`70%`), resets `last_harvest_ledger`, and increments `total_battles`. | `("battle", id)` (`BattleOutcome`) |
| `harvest_yield(player, id)` | Plot owner (`require_auth`) | Verifies `current_ledger > last_harvest_ledger` (prevents double-harvesting in the same ledger). Computes `payout = elapsed_ledgers × 150_000 stroops (0.015 XLM) × stronghold_level`, updates `last_harvest_ledger` **before** transfer (checks-effects-interactions), and transfers `min(payout, contract_balance)` directly to `player` via Native SAC. | `("harvest", id)` |

### How Soroban Acts as an Uncheatable Referee

- **SAC XLM Escrow:** `claim_plot` (`5 XLM`) and `upgrade_stronghold` (`1.5 × Lv XLM`) pull real Testnet XLM into the contract's own Stellar Asset Contract balance using `player.require_auth()`, eliminating server custody. When players lock custom combat stakes in `CombatModal`, the frontend also anchors an explicit escrow transaction (`CW:ESCROW:P<id>:<stake>XLM`) alongside the 6-argument `attack_plot` call to preserve ABI compatibility with the deployed contract.
- **Deterministic On-Chain Combat Math:** Attacker and defender power, Rock-Paper-Scissors basis points (`±2,500 / -1,500 bps`), and Officer multipliers (`+1,800 bps`) are executed directly inside the Soroban WASM VM—no client can spoof a victory hash.
- **Per-Ledger Yield Distribution:** `harvest_yield` reads `env.ledger().sequence()` directly from Stellar consensus and updates `last_harvest_ledger` atomically before invoking `token_client.transfer()`, preventing front-running, replay attacks, or balance desyncs.

---

## 6. Honest MVP Transparency & Engineering Disclosures

We believe winning hackathon engineering means **zero smoke and mirrors**. Below is the exact boundary between what executes on Stellar Soroban today versus what runs locally in the client for fast RTS responsiveness—plus the real production bugs we encountered and fixed on Testnet.

### On-Chain vs. Client-Side Scope

| Feature / System | Execution Layer | Production Upgrade Path |
| :--- | :--- | :--- |
| Territory Claims (`5 XLM` SAC), Stronghold Level Upgrades (`1.5 × Lv XLM` SAC), Plot Ownership Transfers, RPS Battle Resolution (`attack_plot`), Per-Ledger XLM Yield Payouts (`harvest_yield`) | **Live on Stellar Testnet Soroban** (`CCMSLLVHB…ONXQX`) | Already on-chain; add VRF / commit-reveal randomness to replace ledger-sequence + timestamp pseudo-randomness in `attack_plot`. |
| Combat Escrow Staking & Fair `30%` Bounty Settlement | **Hybrid** (Soroban `attack_plot` + anchored Testnet `CW:ESCROW` payment TX + client fair-escrow accounting) | Upgrade contract ABI in v2 to pass `stake_stroops` directly into `attack_plot` for single-TX SAC escrow settlement. |
| Interior Stronghold Buildings (13 buildings), Passive Food/Wood/Iron Timers, Officer Levels, Tactical Cards, Wall Slots, Timed Armory Buffs, Province Relocation | **Client-side RTS State** (wallet-persisted to `crownward_user_${connectedAddress}`) | Move building timers, card NFTs (SEP-41/Soroban), and timed shield timestamps into Soroban persistent storage indexed by player address. |

### Real-World Stellar Engineering Fixes Implemented

1. **Protocol 23+ JSON-RPC Polling Fix (`TransactionMeta` V4 Crash):** `@stellar/stellar-sdk v13.3.0`'s built-in `sorobanServer.getTransaction()` threw `TypeError: Bad union switch: 4` when decoding Stellar Testnet's newer Protocol 23+ `TransactionMeta` V4 XDR payloads even after transactions succeeded on-chain. We implemented a protocol-agnostic JSON-RPC helper (`pollSorobanTxStatus()` in `src/services/stellarGame.ts`) that queries `getTransaction` directly for `status` and `ledger` with automatic transient retry handling.
2. **Dynamic Soroban Resource Headroom (`+500k` CPU / `+256` Write Bytes):** Because `attack_plot` uses ledger-seeded combat rolls, a transaction could simulate a defeat (`attacker_won = false`, minimal storage writes) yet roll a **victory** on-chain 5 seconds later (writing the new `owner: Address` and garrison counts), triggering `INVOKE_HOST_FUNCTION_RESOURCE_LIMIT_EXCEEDED`. We added `addSorobanHeadroom()` (`+500,000` CPU instructions, `+256` read bytes, `+256` write bytes, `+30,000` stroops resource fee buffer), resulting in 100% reliability across consecutive live Testnet invocations.
3. **Harvest Balance Desync & Revert Fix:** Previously, claiming yield updated `wallet.xlmBalance` in React state, but the 8-second background Horizon poller overwrote it with raw Horizon balance when anchored/local stronghold yield hadn't yet reflected. We decoupled `onChainXlmRef` (raw Horizon balance) from persisted `claimedXlmDelta` (`crownward_user_${connectedAddress}`), ensuring harvested XLM and Food/Wood/Iron update atomically and survive both polling ticks and full browser reloads.
4. **Anchored Testnet Settlement for Shared Starter Plot #43:** Because starter Plot `#43` is initialized to the deployer admin on the shared Testnet contract, when a brand-new judge wallet harvests or upgrades starter Plot `#43` before claiming their own frontier hex, `executeStellarHook` seamlessly anchors a verifiable real Stellar Testnet transaction (`CW:HARV:P43` / `CW:UPG:P43:LV3`) with a live `stellar.expert` hash so gameplay never dead-ends on `Error(Contract, #6)`.

---

## 7. UI/UX & Mobile Responsiveness

Crownward is engineered for both **Desktop (`1440×900`)** and **Mobile (`390×844` portrait & landscape)** with zero horizontal overflow (`scrollWidth === innerWidth`) and full touch gesture support:

- **Viewport & Safe Areas:** Uses `100dvh`, `viewport-fit=cover`, and `env(safe-area-inset-*)` padding so iOS/Android browser chrome and home gesture bars never obscure the HUD.
- **Responsive Top Bar:** On desktop (`>= 768px`), displays a single unified strategy bar; on mobile (`< 768px`), automatically stacks into a compact 2-row header (Row 1: Crownward crest, view switcher, Wallet pill; Row 2: horizontally scrollable Food, Wood, Iron, Builders, PWR, and XLM pills) plus the live **Active Buffs strip** below.
- **3D Touch Controls (`OrbitWorldEngine.ts`):** Applies `touch-action: none` to the WebGL canvas, enforces an **`8px` tap-vs-drag threshold** + multi-touch pinch guard (`wasMultiTouch`) so panning/zooming never misfires tile clicks, and adjusts default camera distance on narrow screens (`width < 640px`).
- **Floating Action Ribbons & Bottom Dock:** Clamps 3D-anchored Action Ribbons inside viewport edges, collapses the Standing Garrison card into a tap-toggleable pill above the dock on mobile, and sizes all 6 Bottom Dock tabs to `>= 44×44px` tap targets.
- **Mobile Bottom-Sheet Modals:** On `< 640px`, Building, Combat, Officers, Bag/Armory, and Battle Log modals convert into scrollable full-width bottom sheets (`max-height: 85dvh; overflow-y: auto`) with single-column stacked layouts.

> **Visual Showcase — Mobile (`390×844`) Responsive Experience**
> *(Already embedded from `screenshots/mobile-world-map.png`, `screenshots/mobile-stronghold.png`, and `screenshots/mobile-combat-modal.png`.)*
>
> | Mobile World Map & Clamped Ribbon | Mobile Stronghold Courtyard | Mobile Bottom-Sheet Combat Modal |
> | :---: | :---: | :---: |
> | ![Mobile 390x844 World Map](./screenshots/mobile-world-map.png) | ![Mobile 390x844 Stronghold](./screenshots/mobile-stronghold.png) | ![Mobile 390x844 Combat Modal](./screenshots/mobile-combat-modal.png) |

---

## 8. Installation, Local Run & Deployment Guide

### Prerequisites

- **Node.js** `v20+` & **npm** `v10+`
- **Rust** (`rustup` + `wasm32v1-none` or `wasm32-unknown-unknown` target) & **Stellar CLI** (`stellar >= 22` / `30.x`) *(only required if recompiling/redeploying the Soroban contract)*
- Optional: **[Freighter Wallet](https://www.freighter.app/)** browser extension switched to **Testnet** *(or use the built-in 1-click Demo Testnet Wallet + Friendbot)*

### 1. Clone & Configure Environment

```bash
git clone https://github.com/l0nw0lf/crownward.git
cd crownward
npm install
cp .env.example .env
```

Verify your `.env` contains the live Stellar Testnet contract configuration (matching [`.env.example`](./.env.example)):

```env
VITE_SOROBAN_CONTRACT_ID=CCMSLLVHB6WVGENK4PWTCI2XKASEUWNGGSMD3GD6ZOT7JUB64MVONXQX
VITE_STELLAR_NETWORK=TESTNET
VITE_HORIZON_URL=https://horizon-testnet.stellar.org
VITE_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
```

### 2. Run Locally & Build Production Bundle

```bash
# Start local Vite dev server (http://localhost:5173)
npm run dev

# Type-check & build production dist/ bundle
npm run build

# Preview production bundle locally
npm run preview
```

### 3. Test & Deploy the Soroban Smart Contract (Optional)

```bash
# Run all 4 Rust Soroban unit tests
cd contracts/orbit-dominion
cargo test

# Build optimized WASM binary
stellar contract build

# Or run the automated Testnet deploy + initialize script from repo root:
cd ../..
bash scripts/deploy-testnet.sh
```

### 4. Deploy Frontend to Vercel or Netlify

#### Vercel (Production Setup Used by Live Demo)

```bash
npx vercel link
npx vercel env add VITE_SOROBAN_CONTRACT_ID production
npx vercel env add VITE_STELLAR_NETWORK production
npx vercel env add VITE_HORIZON_URL production
npx vercel env add VITE_SOROBAN_RPC_URL production
npx vercel --prod
```

#### Netlify

1. Connect `https://github.com/l0nw0lf/crownward` in Netlify.
2. Set **Build command:** `npm run build` and **Publish directory:** `dist`.
3. Add the 4 `VITE_*` environment variables from `.env.example` under **Site Configuration → Environment Variables** and trigger deploy.

---

## Repository Structure

```text
crownward/
├── contracts/orbit-dominion/
│   ├── Cargo.toml                 # Soroban Rust crate config
│   └── src/lib.rs                 # Live Soroban smart contract referee + 4 unit tests
├── public/assets/
│   ├── kaykit/                    # CC0 KayKit Medieval Hexagon (.gltf) & rigged Adventurers (.glb)
│   ├── officers/                  # Illustrated Officer Card portraits
│   └── items/                     # RPG Vault item artwork
├── screenshots/                   # Desktop (1440×900) & Mobile (390×844) verification captures
├── scripts/deploy-testnet.sh      # Automated Stellar Testnet build, deploy & initialize script
├── src/
│   ├── App.tsx                    # Top-level state, wallet persistence, HUD, buff timers & orchestration
│   ├── styles.css                 # Responsive Desktop + Mobile safe-area styling & bottom sheets
│   ├── types/game.ts              # Stronghold, Combat, Officer, Tactical Card & Buff TypeScript types
│   ├── services/stellarGame.ts    # Horizon/Soroban RPC client, Friendbot, RPS math, Fair Escrow & headroom
│   ├── engine/
│   │   ├── OrbitWorldEngine.ts    # Two-layer Three.js 3D engine (10×10 Hex Map + 45×45 Stronghold)
│   │   ├── KayKitAssets.ts        # Shared-atlas GLTF/GLB loader & skeletal clip pruner
│   │   └── RealisticMaterials.ts  # Procedural PBR materials & custom GLSL water shader
│   └── components/
│       ├── WorldCanvas.tsx        # React ↔ Three.js canvas lifecycle & 3D screen-space anchor bridge
│       ├── BuildingModal.tsx      # 13-building upgrade UI, Keep gating, Unit Tier Portal & Wall Slots
│       ├── CombatModal.tsx        # RPS tactical march composer, Officer selector & Fair Escrow stake UI
│       └── DockDrawers.tsx        # Wallet Gate, Officers/Cards, Bag/Armory Boosts, Battle Log & Briefing
├── .env.example                   # Environment variable template (safe to commit)
└── README.md                      # You are here
```

---

*Built with Rust, Soroban, React 19, and Three.js for **Stellar Hacks: Full Orbit**.*
