export type TileType =
  | "Standard"
  | "Start"
  | "Hole"
  | "Water"
  | "Sand"
  | "Spring";

export type SpringDirection = "Up" | "UpRight" | "Right" | "DownRight" | "Down" | "DownLeft" | "Left" | "UpLeft" | "Random";

export type Difficulty = "Easy" | "Medium" | "Hard";
export type GameMode = "Classic" | "Adventure";

export interface GridPosition {
  x: number;
  y: number;
}

export interface TileAuthoringDto {
  x: number;
  y: number;
  type: TileType;
  power: number;
  springDirection?: SpringDirection;
}

export interface LevelMetadataDto {
  author?: string;
  tags?: string[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LevelAuthoringDto {
  schemaVersion: 1;
  id: string;
  name: string;
  mode: GameMode;
  difficulty: Difficulty;
  width: number;
  height: number;
  startPosition: GridPosition;
  holePosition: GridPosition;
  levelPar: number;
  tiles: TileAuthoringDto[];
  metadata?: LevelMetadataDto;
}

export interface ValidationResult {
  errors: string[];
  warnings: string[];
}
