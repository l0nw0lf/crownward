import React, { useEffect, useRef } from 'react';
import {
  BuildingId,
  BuildingState,
  GameFX,
  HexTile,
  ScreenAnchor,
  TroopCounts,
  UnitTiers,
  ViewMode,
} from '../types/game';
import { OrbitWorldEngine } from '../engine/OrbitWorldEngine';

interface WorldCanvasProps {
  viewMode: ViewMode;
  tiles: HexTile[];
  buildings: Record<BuildingId, BuildingState>;
  troops: TroopCounts;
  unitTiers: UnitTiers;
  selectedHexId: number | null;
  selectedBuildingId: BuildingId | null;
  latestFX: GameFX | null;
  resetSignal: number;
  onSelectHex: (tileId: number | null) => void;
  onSelectBuilding: (buildingId: BuildingId | null) => void;
  onHoverLabel: (info: { label: string; sub: string; x: number; y: number } | null) => void;
  onAnchorsUpdate: (anchors: Record<string, ScreenAnchor>) => void;
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  viewMode,
  tiles,
  buildings,
  troops,
  unitTiers,
  selectedHexId,
  selectedBuildingId,
  latestFX,
  resetSignal,
  onSelectHex,
  onSelectBuilding,
  onHoverLabel,
  onAnchorsUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OrbitWorldEngine | null>(null);

  // Keep latest callbacks in ref so the Three.js WebGLRenderer is created EXACTLY ONCE on mount
  const callbacksRef = useRef({
    onSelectHex,
    onSelectBuilding,
    onHoverLabel,
    onAnchorsUpdate,
  });
  callbacksRef.current = {
    onSelectHex,
    onSelectBuilding,
    onHoverLabel,
    onAnchorsUpdate,
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new OrbitWorldEngine(el, {
      onSelectHex: (id) => callbacksRef.current.onSelectHex(id),
      onSelectBuilding: (id) => callbacksRef.current.onSelectBuilding(id),
      onHoverLabel: (info) => callbacksRef.current.onHoverLabel(info),
      onAnchorsUpdate: (anchors) => callbacksRef.current.onAnchorsUpdate(anchors),
    });
    engineRef.current = engine;

    // Register initial state; engine lazily builds only the active view to protect mobile GPU VRAM
    engine.setViewMode(viewMode);
    engine.syncMacroMap(tiles, selectedHexId);
    engine.syncMicroStronghold(buildings, troops, unitTiers, selectedBuildingId);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setViewMode(viewMode);
  }, [viewMode]);

  useEffect(() => {
    engineRef.current?.syncMacroMap(tiles, selectedHexId);
  }, [tiles, selectedHexId]);

  useEffect(() => {
    engineRef.current?.syncMicroStronghold(buildings, troops, unitTiers, selectedBuildingId);
  }, [buildings, troops, unitTiers, selectedBuildingId]);

  useEffect(() => {
    if (latestFX) engineRef.current?.triggerFX(latestFX);
  }, [latestFX]);

  useEffect(() => {
    if (resetSignal > 0) engineRef.current?.resetCamera();
  }, [resetSignal]);

  return <div ref={containerRef} className="canvas-layer" />;
};
