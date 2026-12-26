#!/usr/bin/env bash
set -euo pipefail

echo "Generating & funding Stellar Testnet deployer identity (crownward-admin)..."
stellar keys generate crownward-admin --network testnet --fund || true

echo "Building Crownward Soroban contract..."
cd contracts/orbit-dominion
stellar contract build

WASM_PATH=$(ls target/wasm32v1-none/release/*.wasm target/wasm32-unknown-unknown/release/*.wasm 2>/dev/null | head -n 1)
echo "Deploying $WASM_PATH to Stellar Testnet..."
CONTRACT_ID=$(stellar contract deploy \
  --wasm "$WASM_PATH" \
  --source crownward-admin \
  --network testnet \
  --alias crownward)

echo "Deployed Contract ID: $CONTRACT_ID"

XLM_SAC=$(stellar contract id asset --asset native --network testnet)
ADMIN_ADDR=$(stellar keys address crownward-admin)

echo "Initializing 10x10 (100-territory) Crownward Grid..."
stellar contract invoke \
  --id "$CONTRACT_ID" \
  --source crownward-admin \
  --network testnet \
  -- initialize \
  --admin "$ADMIN_ADDR" \
  --payment_token "$XLM_SAC"

echo ""
echo "Ready! Add this to your .env file:"
echo "VITE_SOROBAN_CONTRACT_ID=$CONTRACT_ID"
