import Ajv2020 from "ajv/dist/2020";
import levelSchema from "../../../level-authoring/schemas/level.schema.json";
import type {
  GridPosition,
  LevelAuthoringDto,
  TileAuthoringDto,
  SpringDirection,
  TileType,
  ValidationResult,
} from "./types";

const schemaValidator = new Ajv2020({ allErrors: true }).compile(levelSchema);

export const TILE_TYPES: TileType[] = [
  "Standard",
  "Start",
  "Hole",
  "Water",
  "Sand",
  "Spring",
];

export const SPRING_DIRECTIONS: SpringDirection[] = [
  "Up", "UpRight", "Right", "DownRight", "Down", "DownLeft", "Left", "UpLeft", "Random",
];

export function createEmptyLevel(width = 5, height = 5): LevelAuthoringDto {
  const tiles: TileAuthoringDto[] = [];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      tiles.push({
        x,
        y,
        type: "Standard",
        power: 1,
      });
    }
  }

  tiles[0].type = "Start";
  tiles[width * height - 1].type = "Hole";
  tiles[width * height - 1].power = 0;

  return {
    schemaVersion: 1,
    id: "adventure-001",
    name: "New Level",
    mode: "Adventure",
    difficulty: "Easy",
    width,
    height,
    startPosition: { x: 0, y: 0 },
    holePosition: { x: width - 1, y: height - 1 },
    levelPar: 5,
    tiles,
    metadata: {
      author: "",
      tags: [],
      notes: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  };
}

export function getTile(level: LevelAuthoringDto, position: GridPosition): TileAuthoringDto {
  const tile = level.tiles.find((entry) => entry.x === position.x && entry.y === position.y);
  if (!tile) {
    throw new Error(`Tile not found at (${position.x}, ${position.y})`);
  }
  return tile;
}

export function resizeLevel(level: LevelAuthoringDto, width: number, height: number): LevelAuthoringDto {
  const tiles: TileAuthoringDto[] = [];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const existing = level.tiles.find((entry) => entry.x === x && entry.y === y);
      tiles.push(
        existing ?? {
          x,
          y,
          type: "Standard",
          power: 1,
        },
      );
    }
  }

  const nextStart = clampPosition(level.startPosition, width, height);
  const nextHole = clampPosition(level.holePosition, width, height);

  const normalized = normalizeSpecialTiles({
    ...level,
    width,
    height,
    startPosition: nextStart,
    holePosition: nextHole,
    tiles,
  });

  return normalized;
}

export function normalizeLevelGrid(level: LevelAuthoringDto): LevelAuthoringDto {
  const tilesByPosition = new Map(level.tiles.map((tile) => [`${tile.x}:${tile.y}`, tile]));
  const tiles: TileAuthoringDto[] = [];

  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      tiles.push(
        tilesByPosition.get(`${x}:${y}`) ?? {
          x,
          y,
          type: "Standard",
          power: 1,
        },
      );
    }
  }

  return normalizeSpecialTiles({ ...level, tiles });
}

export function normalizeSpecialTiles(level: LevelAuthoringDto): LevelAuthoringDto {
  const tiles: TileAuthoringDto[] = level.tiles.map((tile) => {
    if (tile.x === level.startPosition.x && tile.y === level.startPosition.y) {
      return { ...tile, type: "Start", power: Math.max(1, tile.power) };
    }

    if (tile.x === level.holePosition.x && tile.y === level.holePosition.y) {
      return { ...tile, type: "Hole", power: 0 };
    }

    if (tile.type === "Start" || tile.type === "Hole") {
      return { ...tile, type: "Standard", power: Math.max(1, tile.power) };
    }

    return tile;
  });

  return { ...level, tiles };
}

export function validateLevel(value: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!schemaValidator(value)) {
    return {
      errors: (schemaValidator.errors ?? []).map(
        ({ instancePath, message }) => `${instancePath || "Level"} ${message ?? "is invalid"}.`,
      ),
      warnings,
    };
  }

  const level = value as unknown as LevelAuthoringDto;
  const seen = new Set<string>();
  if (!level.id.trim()) errors.push("Level id is required.");
  if (!level.name.trim()) errors.push("Level name is required.");
  if (!isWithin(level.startPosition, level.width, level.height)) errors.push("Start position is out of bounds.");
  if (!isWithin(level.holePosition, level.width, level.height)) errors.push("Hole position is out of bounds.");
  if (level.startPosition.x === level.holePosition.x && level.startPosition.y === level.holePosition.y) {
    errors.push("Start and hole positions must be different.");
  }

  for (const tile of level.tiles) {
    const key = `${tile.x}:${tile.y}`;
    if (seen.has(key)) errors.push(`Duplicate tile at (${tile.x}, ${tile.y}).`);
    seen.add(key);

    if (!isWithin(tile, level.width, level.height)) errors.push(`Tile (${tile.x}, ${tile.y}) is out of bounds.`);
    if (tile.type === "Hole" && tile.power !== 0) {
      errors.push(`Hole tile at (${tile.x}, ${tile.y}) must have power 0.`);
    }

    if (tile.type === "Spring") {
      if (tile.power < 1) errors.push(`Spring tile at (${tile.x}, ${tile.y}) needs launch distance 1 or greater.`);
      const directions = tile.springDirection === "Random" ? FIXED_SPRING_DIRECTIONS : [tile.springDirection ?? "Up"];
      const hasInBoundsLaunch = directions.some((direction) => {
        const vector = DIRECTION_VECTORS[direction];
        return isWithin({ x: tile.x + vector.x * tile.power, y: tile.y + vector.y * tile.power }, level.width, level.height);
      });
      if (!hasInBoundsLaunch) errors.push(`Spring tile at (${tile.x}, ${tile.y}) launches out of bounds.`);
    }

    if (tile.type === "Start" && (tile.x !== level.startPosition.x || tile.y !== level.startPosition.y)) {
      errors.push(`Start tile at (${tile.x}, ${tile.y}) does not match startPosition.`);
    }

    if (tile.type === "Hole" && (tile.x !== level.holePosition.x || tile.y !== level.holePosition.y)) {
      errors.push(`Hole tile at (${tile.x}, ${tile.y}) does not match holePosition.`);
    }
  }

  if (level.tiles.length < level.width * level.height) {
    warnings.push("Missing cells will be filled as Standard tiles with power 1.");
  }

  return { errors, warnings };
}

type SolverState = GridPosition & {
  modifier: number;
  strokes: number;
  path: GridPosition[];
  strokeNumbers: number[];
};
type TileState = Pick<TileAuthoringDto, "type" | "power"> & { springDirection?: SpringDirection };
type LandingOutcome = { position: GridPosition; modifier: number; path: GridPosition[] };
type FixedSpringDirection = Exclude<SpringDirection, "Random">;

const FIXED_SPRING_DIRECTIONS: FixedSpringDirection[] = [
  "Up", "UpRight", "Right", "DownRight", "Down", "DownLeft", "Left", "UpLeft",
];
const DIRECTIONS = [
  [0, 1], [0, -1], [-1, 0], [1, 0],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;
const DIRECTION_VECTORS: Record<FixedSpringDirection, GridPosition> = {
  Up: { x: 0, y: 1 },
  UpRight: { x: 1, y: 1 },
  Right: { x: 1, y: 0 },
  DownRight: { x: 1, y: -1 },
  Down: { x: 0, y: -1 },
  DownLeft: { x: -1, y: -1 },
  Left: { x: -1, y: 0 },
  UpLeft: { x: -1, y: 1 },
};

// shortcut: mirrors PuzzleSolver.cs; keep transitions in sync when game movement rules change.
function createNextStatesResolver(level: LevelAuthoringDto) {
  const tiles = new Map(level.tiles.map((tile) => [`${tile.x}:${tile.y}`, tile]));
  const tileAt = (x: number, y: number): TileState => {
    if (x === level.holePosition.x && y === level.holePosition.y) {
      return { type: "Hole" as TileType, power: 0 };
    }
    if (x === level.startPosition.x && y === level.startPosition.y) {
      return { type: "Start" as TileType, power: tiles.get(`${x}:${y}`)?.power ?? 1 };
    }
    return tiles.get(`${x}:${y}`) ?? { type: "Standard" as TileType, power: 1 };
  };
  const inBounds = (x: number, y: number) => x >= 0 && x < level.width && y >= 0 && y < level.height;

  const resolveLanding = (position: GridPosition, triggeredSprings: Set<string>, path: GridPosition[] = []): LandingOutcome[] => {
    if (!inBounds(position.x, position.y)) return [];
    const nextPath = [...path, position];
    const tile = tileAt(position.x, position.y);
    if (tile.type === "Water") return [];
    if (tile.type === "Hole") return [{ position, modifier: 0, path: nextPath }];

    if (tile.type === "Spring") {
      const key = `${position.x}:${position.y}`;
      if (triggeredSprings.has(key)) return [{ position, modifier: 0, path: nextPath }];
      const activated = new Set(triggeredSprings).add(key);
      const direction = tile.springDirection ?? "Up";
      const options = direction === "Random" ? FIXED_SPRING_DIRECTIONS : [direction];
      const destinations = options
        .map((option) => {
          const vector = DIRECTION_VECTORS[option];
          return { x: position.x + vector.x * tile.power, y: position.y + vector.y * tile.power };
        })
        .filter((target) => inBounds(target.x, target.y));

      if (destinations.length === 0) return [{ position, modifier: 0, path: nextPath }];
      return destinations.flatMap((target) => resolveLanding(target, activated, nextPath));
    }

    return [{
      position,
      modifier: level.mode === "Adventure" && tile.type === "Sand" ? -1 : 0,
      path: nextPath,
    }];
  };

  return (current: SolverState): SolverState[] => {
    const currentTile = tileAt(current.x, current.y);
    if (currentTile.power <= 0 || currentTile.type === "Water") return [];
    const power = Math.max(1, currentTile.power + current.modifier);
    const nextStates: SolverState[] = [];

    for (const [dx, dy] of DIRECTIONS) {
      const landing = { x: current.x + dx * power, y: current.y + dy * power };
      for (const outcome of resolveLanding(landing, new Set())) {
        nextStates.push({
          ...outcome.position,
          modifier: outcome.modifier,
          strokes: current.strokes + 1,
          path: [...current.path, ...outcome.path],
          strokeNumbers: [...current.strokeNumbers, ...outcome.path.map(() => current.strokes + 1)],
        });
      }
    }

    return nextStates;
  };
}

export function solveLevel(level: LevelAuthoringDto): {
  isSolvable: boolean;
  shortestPathStrokes: number;
  shortestPath: GridPosition[];
  shortestPathStrokeNumbers: number[];
} {
  const getNextStates = createNextStatesResolver(level);
  const start: SolverState = {
    ...level.startPosition,
    modifier: 0,
    strokes: 0,
    path: [level.startPosition],
    strokeNumbers: [0],
  };
  const keyOf = (state: SolverState) => `${state.x}:${state.y}:${state.modifier}`;
  const queue = [start];
  const visited = new Set([keyOf(start)]);

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    if (current.x === level.holePosition.x && current.y === level.holePosition.y) {
      return {
        isSolvable: true,
        shortestPathStrokes: current.strokes,
        shortestPath: current.path,
        shortestPathStrokeNumbers: current.strokeNumbers,
      };
    }

    for (const next of getNextStates(current)) {
      const key = keyOf(next);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push(next);
    }
  }

  return { isSolvable: false, shortestPathStrokes: -1, shortestPath: [], shortestPathStrokeNumbers: [] };
}

export function validatePlayableLevel(level: LevelAuthoringDto): ValidationResult & {
  solvable?: boolean;
  shortestPathStrokes?: number;
  shortestPath?: GridPosition[];
  shortestPathStrokeNumbers?: number[];
} {
  const validation = validateLevel(level);
  if (validation.errors.length > 0) return validation;

  const solution = solveLevel(level);
  if (!solution.isSolvable) {
    return { ...validation, errors: [...validation.errors, "No playable route from start to hole."], solvable: false };
  }
  if (solution.shortestPathStrokes > level.levelPar) {
    return {
      ...validation,
      errors: [...validation.errors, `Shortest route is ${solution.shortestPathStrokes} strokes, exceeding par (${level.levelPar}).`],
      solvable: false,
      shortestPathStrokes: solution.shortestPathStrokes,
      shortestPath: solution.shortestPath,
      shortestPathStrokeNumbers: solution.shortestPathStrokeNumbers,
    };
  }
  return {
    ...validation,
    solvable: true,
    shortestPathStrokes: solution.shortestPathStrokes,
    shortestPath: solution.shortestPath,
    shortestPathStrokeNumbers: solution.shortestPathStrokeNumbers,
  };
}

function clampPosition(position: GridPosition, width: number, height: number): GridPosition {
  return {
    x: Math.min(Math.max(position.x, 0), width - 1),
    y: Math.min(Math.max(position.y, 0), height - 1),
  };
}

function isWithin(position: GridPosition, width: number, height: number): boolean {
  return position.x >= 0 && position.x < width && position.y >= 0 && position.y < height;
}
