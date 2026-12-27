export type Point = { latitude: number; longitude: number };
export type Song = {
  id: string;
  title: string;
  artist: string;
  ms: number;
  art?: string;
};
export type Playback = { song: Song; progress: number; playing: boolean };
export type Part = {
  song: Song | null;
  start: number;
  end: number;
  points: Point[];
  progress?: number;
};
export type Mode = "WALK" | "DRIVE";
export type Trip = {
  simulated?: boolean;
  id: number;
  name: string;
  mode: Mode;
  demo: boolean;
  parts: Part[];
  finished?: number;
};
export type Step = {
  end: Point;
  ms: number;
  meters: number;
  instruction: string;
  maneuver: string;
};
export type Route = {
  points: Point[];
  ms: number;
  meters: number;
  origin: Point;
  steps: Step[];
};
export type Source = { id: string; name: string };
export type SavedRoute = {
  simulated?: boolean;
  id: string;
  name: string;
  mode: Mode;
  demo: boolean;
  route: Route;
  playlist: Source | null;
};
