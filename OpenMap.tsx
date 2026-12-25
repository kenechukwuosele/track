import type { Part, Point } from "./types";
import type { Piece } from "./SampleMap";
export type Props = {
  parts: Part[];
  plan?: Point[];
  selected?: number;
  pieces?: Piece[];
  origin?: Point;
  locate?: () => void;
  pin?: Point;
  focus?: Point;
  onPin?: (point: Point) => void;
};
// Metro resolves the interactive web implementation only for browser builds.
export default function OpenMap(_: Props) {
  return null;
}
