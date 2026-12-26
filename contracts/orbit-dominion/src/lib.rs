#![no_std]
//! Crownward — Soroban Smart Contract Referee
//! Built for Stellar Hacks: Full Orbit
//!
//! Exposes verifiable on-chain endpoints for the 10x10 (100-territory) 3D isometric strategy game:
//! - `initialize(admin, payment_token)`
//! - `get_plot(id)` / `get_all_plots()`
//! - `claim_plot(player, id)`
//! - `upgrade_stronghold(player, id, target_level)`
//! - `attack_plot(attacker, id, infantry, cavalry, archers, officer_id)`
//! - `harvest_yield(player, id)`

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Env, Vec,
};

const GRID_SIZE: u32 = 100;
const PLAYER_HOME_PLOT_ID: u32 = 43;
const CLAIM_COST_STROOPS: i128 = 50_000_000; // 5 XLM
const BASE_YIELD_PER_LEDGER: i128 = 150_000; // 0.015 XLM / ledger

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum GameError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidPlotId = 3,
    PlotAlreadyClaimed = 4,
    PlotUnclaimed = 5,
    NotPlotOwner = 6,
    CannotAttackOwnPlot = 7,
    InvalidLevel = 8,
    NoTroopsDeployed = 9,
    NoYieldToHarvest = 10,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plot {
    pub id: u32,
    pub owner: Option<Address>,
    pub stronghold_level: u32,
    pub infantry: u32,
    pub cavalry: u32,
    pub archers: u32,
    pub stake_stroops: i128,
    pub last_harvest_ledger: u32,
    pub total_battles: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BattleOutcome {
    pub plot_id: u32,
    pub attacker: Address,
    pub defender: Address,
    pub officer_id: u32,
    pub attacker_power: u32,
    pub defender_power: u32,
    pub rps_bonus_bps: i32,
    pub attacker_won: bool,
    pub ledger: u32,
}

#[contracttype]
pub enum DataKey {
    Admin,
    Token,
    Plot(u32),
}

#[contract]
pub struct OrbitDominionContract;

#[contractimpl]
impl OrbitDominionContract {
    /// Initializes the 10x10 (100-territory) Crownward referee contract.
    /// Uses lazy persistent storage so initialization stays well within Soroban's per-TX footprint limit,
    /// while explicitly seeding Plot #43 (Crownward Keep Lv.2) as the deployer's starting stronghold.
    pub fn initialize(env: Env, admin: Address, payment_token: Address) -> Result<(), GameError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(GameError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &payment_token);

        let ledger = env.ledger().sequence();
        let home_plot = Plot {
            id: PLAYER_HOME_PLOT_ID,
            owner: Some(admin),
            stronghold_level: 2,
            infantry: 50,
            cavalry: 40,
            archers: 45,
            stake_stroops: 150_000_000, // 15 XLM starter valuation
            last_harvest_ledger: ledger,
            total_battles: 0,
        };
        env.storage()
            .persistent()
            .set(&DataKey::Plot(PLAYER_HOME_PLOT_ID), &home_plot);
        Ok(())
    }

    pub fn get_plot(env: Env, id: u32) -> Result<Plot, GameError> {
        Self::assert_initialized(&env)?;
        Self::assert_valid_id(id)?;
        Ok(Self::load_or_default_plot(&env, id))
    }

    pub fn claim_plot(env: Env, player: Address, id: u32) -> Result<Plot, GameError> {
        Self::assert_initialized(&env)?;
        player.require_auth();
        Self::assert_valid_id(id)?;
        let mut plot = Self::load_or_default_plot(&env, id);
        if plot.owner.is_some() {
            return Err(GameError::PlotAlreadyClaimed);
        }

        let token_client = Self::token_client(&env)?;
        token_client.transfer(&player, &env.current_contract_address(), &CLAIM_COST_STROOPS);

        let ledger = env.ledger().sequence();
        plot.owner = Some(player.clone());
        plot.stronghold_level = 1;
        plot.infantry = 20;
        plot.cavalry = 10;
        plot.archers = 15;
        plot.stake_stroops = CLAIM_COST_STROOPS;
        plot.last_harvest_ledger = ledger;

        env.storage().persistent().set(&DataKey::Plot(id), &plot);
        env.events().publish(
            (symbol_short!("claim"), id),
            (player, CLAIM_COST_STROOPS, ledger),
        );
        Ok(plot)
    }

    pub fn upgrade_stronghold(
        env: Env,
        player: Address,
        id: u32,
        target_level: u32,
    ) -> Result<Plot, GameError> {
        Self::assert_initialized(&env)?;
        player.require_auth();
        Self::assert_valid_id(id)?;
        let mut plot = Self::load_or_default_plot(&env, id);
        match &plot.owner {
            Some(owner) if owner == &player => {}
            Some(_) => return Err(GameError::NotPlotOwner),
            None => return Err(GameError::PlotUnclaimed),
        }
        if target_level <= plot.stronghold_level || target_level > 5 {
            return Err(GameError::InvalidLevel);
        }

        let upgrade_stake = (target_level as i128) * 15_000_000;
        let token_client = Self::token_client(&env)?;
        token_client.transfer(&player, &env.current_contract_address(), &upgrade_stake);

        plot.stronghold_level = target_level;
        plot.stake_stroops += upgrade_stake;
        env.storage().persistent().set(&DataKey::Plot(id), &plot);
        env.events().publish(
            (symbol_short!("upgrade"), id),
            (player, target_level, upgrade_stake),
        );
        Ok(plot)
    }

    /// Rock-Paper-Scissors on-chain combat referee:
    /// Infantry counters Cavalry (+25%), Cavalry counters Archers (+25%), Archers counter Infantry (+25%).
    /// Officer IDs: 1=Infantry Captain, 2=Cavalry Knight, 3=Master Archer, 4=Quartermaster.
    /// Supports attacking both player-owned rival plots and unclaimed NPC/Rival warlord territories!
    pub fn attack_plot(
        env: Env,
        attacker: Address,
        id: u32,
        infantry: u32,
        cavalry: u32,
        archers: u32,
        officer_id: u32,
    ) -> Result<BattleOutcome, GameError> {
        Self::assert_initialized(&env)?;
        attacker.require_auth();
        Self::assert_valid_id(id)?;
        let total_sent = infantry + cavalry + archers;
        if total_sent == 0 {
            return Err(GameError::NoTroopsDeployed);
        }

        let mut plot = Self::load_or_default_plot(&env, id);
        let defender = match &plot.owner {
            Some(owner) if owner == &attacker => return Err(GameError::CannotAttackOwnPlot),
            Some(owner) => owner.clone(),
            None => {
                // NPC / Rival territory garrison seeded deterministically on first assault
                plot.stronghold_level = 1 + (id % 3);
                plot.infantry = 18 + (id % 5) * 6;
                plot.cavalry = 14 + (id % 4) * 6;
                plot.archers = 14 + (id % 3) * 7;
                env.current_contract_address()
            }
        };

        // Dominant-class Rock-Paper-Scissors bonus (+2500 bps / -1500 bps)
        let atk_dom = Self::dominant_class(infantry, cavalry, archers);
        let def_dom = Self::dominant_class(plot.infantry, plot.cavalry, plot.archers);
        let rps_bonus_bps: i32 = match (atk_dom, def_dom) {
            (1, 2) | (2, 3) | (3, 1) => 2_500,  // +25% counter advantage
            (2, 1) | (3, 2) | (1, 3) => -1_500, // -15% countered penalty
            _ => 0,
        };

        let officer_bonus_bps: i32 = match officer_id {
            1 if infantry >= cavalry && infantry >= archers => 1_800,
            2 if cavalry >= infantry && cavalry >= archers => 1_800,
            3 if archers >= infantry && archers >= cavalry => 1_800,
            _ => 600,
        };

        let raw_atk = total_sent * 12;
        let scaled_bps = (10_000 + rps_bonus_bps + officer_bonus_bps).max(4_000) as u64;
        let attacker_power = ((raw_atk as u64 * scaled_bps) / 10_000) as u32;
        let defender_power = ((plot.infantry + plot.cavalry + plot.archers) * 12)
            + (plot.stronghold_level * 120);

        let ledger = env.ledger().sequence();
        let total = (attacker_power as u64 + defender_power as u64).max(1);
        let win_bps = ((attacker_power as u64 * 10_000) / total).clamp(1_500, 9_000) as u32;
        let seed = (ledger as u64)
            .wrapping_mul(6364136223846793005)
            .wrapping_add(env.ledger().timestamp())
            .wrapping_add((id as u64) * 7919)
            .wrapping_add((officer_id as u64) * 131);
        let roll = ((seed ^ (seed >> 17)) % 10_000) as u32;
        let attacker_won = roll < win_bps;

        plot.total_battles += 1;
        if attacker_won {
            plot.owner = Some(attacker.clone());
            plot.infantry = (infantry * 7) / 10;
            plot.cavalry = (cavalry * 7) / 10;
            plot.archers = (archers * 7) / 10;
            plot.last_harvest_ledger = ledger;
        }
        env.storage().persistent().set(&DataKey::Plot(id), &plot);

        let outcome = BattleOutcome {
            plot_id: id,
            attacker,
            defender,
            officer_id,
            attacker_power,
            defender_power,
            rps_bonus_bps,
            attacker_won,
            ledger,
        };
        env.events()
            .publish((symbol_short!("battle"), id), outcome.clone());
        Ok(outcome)
    }

    pub fn harvest_yield(env: Env, player: Address, id: u32) -> Result<i128, GameError> {
        Self::assert_initialized(&env)?;
        player.require_auth();
        Self::assert_valid_id(id)?;
        let mut plot = Self::load_or_default_plot(&env, id);
        match &plot.owner {
            Some(owner) if owner == &player => {}
            Some(_) => return Err(GameError::NotPlotOwner),
            None => return Err(GameError::PlotUnclaimed),
        }

        let ledger = env.ledger().sequence();
        if ledger <= plot.last_harvest_ledger {
            return Err(GameError::NoYieldToHarvest);
        }
        let elapsed = (ledger - plot.last_harvest_ledger) as i128;
        let payout = elapsed * BASE_YIELD_PER_LEDGER * (plot.stronghold_level.max(1) as i128);
        plot.last_harvest_ledger = ledger;
        env.storage().persistent().set(&DataKey::Plot(id), &plot);

        let token_client = Self::token_client(&env)?;
        let bal = token_client.balance(&env.current_contract_address());
        let final_payout = payout.min(bal);
        if final_payout > 0 {
            token_client.transfer(&env.current_contract_address(), &player, &final_payout);
        }
        env.events().publish(
            (symbol_short!("harvest"), id),
            (player, final_payout, ledger),
        );
        Ok(final_payout)
    }

    pub fn get_all_plots(env: Env) -> Result<Vec<Plot>, GameError> {
        Self::assert_initialized(&env)?;
        let mut out = Vec::new(&env);
        for id in 0..GRID_SIZE {
            out.push_back(Self::load_or_default_plot(&env, id));
        }
        Ok(out)
    }

    fn dominant_class(inf: u32, cav: u32, arc: u32) -> u32 {
        if inf >= cav && inf >= arc {
            1
        } else if cav >= inf && cav >= arc {
            2
        } else {
            3
        }
    }

    fn assert_initialized(env: &Env) -> Result<(), GameError> {
        if !env.storage().instance().has(&DataKey::Admin) {
            return Err(GameError::NotInitialized);
        }
        Ok(())
    }

    fn assert_valid_id(id: u32) -> Result<(), GameError> {
        if id >= GRID_SIZE {
            return Err(GameError::InvalidPlotId);
        }
        Ok(())
    }

    fn load_or_default_plot(env: &Env, id: u32) -> Plot {
        env.storage()
            .persistent()
            .get(&DataKey::Plot(id))
            .unwrap_or(Plot {
                id,
                owner: None,
                stronghold_level: 0,
                infantry: 0,
                cavalry: 0,
                archers: 0,
                stake_stroops: 0,
                last_harvest_ledger: env.ledger().sequence(),
                total_battles: 0,
            })
    }

    fn token_client(env: &Env) -> Result<token::Client<'_>, GameError> {
        let addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(GameError::NotInitialized)?;
        Ok(token::Client::new(env, &addr))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger};

    fn setup() -> (
        Env,
        OrbitDominionContractClient<'static>,
        Address,
        Address,
        token::StellarAssetClient<'static>,
        token::Client<'static>,
    ) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|li| {
            li.sequence_number = 100;
            li.timestamp = 1_700_000_000;
        });

        let admin = Address::generate(&env);
        let player2 = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let token_admin = token::StellarAssetClient::new(&env, &sac.address());
        let token_client = token::Client::new(&env, &sac.address());

        token_admin.mint(&admin, &10_000_000_000);
        token_admin.mint(&player2, &10_000_000_000);

        let contract_id = env.register(OrbitDominionContract, ());
        let client = OrbitDominionContractClient::new(&env, &contract_id);
        client.initialize(&admin, &sac.address());

        (env, client, admin, player2, token_admin, token_client)
    }

    #[test]
    fn test_initialize_and_get_plot() {
        let (_env, client, admin, _p2, _ta, _tc) = setup();
        let home = client.get_plot(&43);
        assert_eq!(home.id, 43);
        assert_eq!(home.owner, Some(admin));
        assert_eq!(home.stronghold_level, 2);

        let empty = client.get_plot(&42);
        assert_eq!(empty.id, 42);
        assert_eq!(empty.owner, None);
        assert_eq!(empty.stronghold_level, 0);
    }

    #[test]
    fn test_claim_upgrade_harvest_flow() {
        let (env, client, admin, _p2, _ta, token_client) = setup();
        let before = token_client.balance(&admin);

        let claimed = client.claim_plot(&admin, &42);
        assert_eq!(claimed.owner, Some(admin.clone()));
        assert_eq!(claimed.stronghold_level, 1);
        assert_eq!(token_client.balance(&admin), before - CLAIM_COST_STROOPS);

        let upgraded = client.upgrade_stronghold(&admin, &42, &2);
        assert_eq!(upgraded.stronghold_level, 2);
        assert_eq!(upgraded.stake_stroops, CLAIM_COST_STROOPS + 30_000_000);

        // Advance 10 ledgers -> expect 10 * 150_000 * 2 = 3_000_000 stroops payout
        env.ledger().with_mut(|li| {
            li.sequence_number += 10;
        });
        let payout = client.harvest_yield(&admin, &42);
        assert_eq!(payout, 3_000_000);
    }

    #[test]
    fn test_attack_npc_and_rps_counter() {
        let (_env, client, admin, player2, _ta, _tc) = setup();

        // Player 2 claims plot 50 (default garrison: 20 Inf, 10 Cav, 15 Arc -> dominant = Infantry(1))
        client.claim_plot(&player2, &50);

        // Admin attacks with Archers dominant (3) -> Archers counter Infantry (+2500 bps!)
        let outcome = client.attack_plot(&admin, &50, &10, &10, &80, &3);
        assert_eq!(outcome.plot_id, 50);
        assert_eq!(outcome.rps_bonus_bps, 2_500);
        assert!(outcome.attacker_power > outcome.defender_power);

        // Admin also raids an unclaimed NPC warlord plot (plot 44)
        let npc_outcome = client.attack_plot(&admin, &44, &60, &20, &20, &1);
        assert_eq!(npc_outcome.plot_id, 44);
        assert!(npc_outcome.attacker_power > 0);
    }

    #[test]
    fn test_error_guards() {
        let (_env, client, admin, player2, _ta, _tc) = setup();
        assert_eq!(
            client.try_get_plot(&100),
            Err(Ok(GameError::InvalidPlotId))
        );
        assert_eq!(
            client.try_claim_plot(&player2, &43),
            Err(Ok(GameError::PlotAlreadyClaimed))
        );
        assert_eq!(
            client.try_attack_plot(&admin, &43, &50, &20, &20, &1),
            Err(Ok(GameError::CannotAttackOwnPlot))
        );
        assert_eq!(
            client.try_upgrade_stronghold(&player2, &43, &3),
            Err(Ok(GameError::NotPlotOwner))
        );
    }
}
