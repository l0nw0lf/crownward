# Crownward — 3D Isometric Medieval Conquest on Stellar

**Crownward** is a sunlit 3D isometric medieval territory conquest game built on **Stellar & Soroban**. Toggle seamlessly between a 5×5 floating hexagonal island Macro World Map and a spacious 13-building Micro Stronghold Courtyard surrounded by lush European woodland, with verifiable Stellar Testnet transactions and direct Stellar Expert audit links.

## Key Features
- **3D Isometric Citadel Board (Three.js + Custom Fresnel Shaders + Selective Bloom):**
  - 25 floating fortified strongholds on a sculpted obsidian-and-gold continent with pulsing arcane ley-lines, orbiting void monoliths, and rising starlight embers.
  - **Dynamic Stronghold Architecture:** Central keep height, tiering, gold cornices, and orbital crown halo scale dynamically with **Castle Defense Stake**.
  - **Dynamic Troop Aura & Fresnel Shield Dome:** Translucent hex-scan Fresnel shield intensity and orbiting troop aura particles scale with **Troop Power**.
  - **Juicy Combat & Yield VFX:** Orbital siege beams, expanding ground shockwaves, radial spark bursts, camera trauma shake, and golden harvest motes.
- **Stellar Blockchain & Wallet Architecture:**
  - Supports **Freighter Browser Wallet** (`@stellar/freighter-api`) AND **1-Click Instant Testnet Keypair** (`StellarSdk.Keypair.random()`) so judges can test live on-chain actions immediately without installing an extension.
  - Prominent **"Get Free Testnet XLM"** Friendbot button calls `https://friendbot.stellar.org` and logs the live funding hash.
  - **5-Second Live Ledger Sync:** Polls Stellar Testnet ledgers every 5 seconds to accrue passive yield per closed ledger and refresh live XLM balances.
- **Soroban Smart Contract Referee (`contracts/orbit-dominion/src/lib.rs`):**
  - Implements `initialize`, `claim_plot(player, id)`, `reinforce_plot(player, id, extra_stake)`, `harvest_yield(player, id)`, `attack_plot(attacker, id, stake)`, `get_plot`, `get_all_plots`, and `preview_yield`.
  - Ships with **Zero-Config Stellar Testnet Anchored Escrow Mode** out of the box (submitting real Testnet XLM stakes, memos, and payouts with clickable Stellar Expert links) and lets you bind any deployed Soroban Contract ID (`C...`) via `.env` or the in-app Contract Modal.
- **Hackathon Verification & Honest MVP Labeling:**
  - Live **On-Chain Event Log** with clickable transaction hashes linking straight to `https://stellar.expert/explorer/testnet/tx/<hash>`.
  - Transparent combat math modal showing Attacker Power, Defender Power, Win Threshold, and Ledger-Seeded Roll.
  - Dedicated **MVP · TESTNET** modal documenting the 48-hour scope and production upgrade roadmap (VRF / commit-reveal, SEP-41 USDC SAC, Passkey Smart Accounts).

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, click **Get Free Testnet XLM**, select any stronghold on the 5×5 board, and claim, reinforce, harvest, or besiege on live Stellar Testnet!

## Deploying the Soroban Smart Contract (Optional)

```bash
./scripts/deploy-testnet.sh
```

Copy the resulting `VITE_SOROBAN_CONTRACT_ID` into `.env` (or paste it directly into the in-app **Contract** modal).
