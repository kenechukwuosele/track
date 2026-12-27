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
  onPlace?:(point:Point,name:string)=>void;
  onPin?: (point: Point) => void;
};
import React, { useState } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import { fit, project, unproject } from "./openRoute.mjs";
import { tint } from "./Art";

const headers = {
  "User-Agent": "TrackJourneys/1.0 (com.trackjourneys.mobile)",
};
export default function OpenMap({
  origin,
  pin,
  onPin,
  plan,
  parts,
  pieces,
  selected,
}: Props) {
  const [{ width, height }, size] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(15);
  const [failed, setFailed] = useState(false);
  const focus = selected == null ? undefined : parts[selected];
  const path = focus?.points ?? plan ?? parts.flatMap((p) => p.points);
  const frame = origin
    ? { center: origin, z: zoom }
    : path.length && width && height
      ? fit(path, width, height)
      : undefined;
  function draw(center: Point, z: number) {
    const mid = project(center, z),
      left = mid.x - width / 2,
      top = mid.y - height / 2;
    const xy = (p: Point) => {
      const { x, y } = project(p, z);
      return [x - left, y - top];
    };
    const line = (points: Point[]) =>
      points.map((p) => xy(p).join(",")).join(" ");
    const tiles = [];
    const n = 2 ** z;
    for (let x = Math.floor(left / 256); x * 256 < left + width; x++) {
      for (
        let y = Math.max(0, Math.floor(top / 256));
        y < n && y * 256 < top + height;
        y++
      ) {
        const uri = `https://tile.openstreetmap.org/${z}/${((x % n) + n) % n}/${y}.png`;
        tiles.push(
          <Image
            key={uri + x}
            source={{ uri, headers, cache: "force-cache" }}
            onError={() => setFailed(true)}
            style={{
              position: "absolute",
              left: x * 256 - left,
              top: y * 256 - top,
              width: 256,
              height: 256,
            }}
          />,
        );
      }
    }
    const dot = (p: Point | undefined, fill: string) =>
      p && (
        <Circle
          cx={xy(p)[0]}
          cy={xy(p)[1]}
          r={7}
          stroke="white"
          strokeWidth={2}
          fill={fill}
        />
      );
    return (
      <>
        <Pressable
          style={{ flex: 1 }}
          disabled={!onPin}
          onPress={({ nativeEvent: e }) =>
            onPin?.(unproject(left + e.locationX, top + e.locationY, z))
          }
        >
          <View pointerEvents="none" style={{ flex: 1 }}>
            {tiles}
            <Svg width={width} height={height}>
              {plan && (
                <Polyline
                  points={line(plan)}
                  stroke="#343C54"
                  strokeWidth={8}
                  fill="none"
                />
              )}
              {pieces?.map((p, i) => (
                <Polyline
                  key={"song" + i}
                  points={line(p.points)}
                  stroke={tint(p.song)}
                  strokeWidth={5}
                  fill="none"
                />
              ))}
              {parts.map(
                (p, i) =>
                  p.points.length > 1 && (
                    <Polyline
                      key={i}
                      points={line(p.points)}
                      stroke={tint(p.song)}
                      strokeWidth={i === selected ? 10 : 5}
                      fill="none"
                    />
                  ),
              )}
              {dot(pin ?? plan?.at(-1), "#d64132")}
              {dot(
                origin ??
                  focus?.points[0] ??
                  parts.at(-1)?.points.at(-1) ??
                  plan?.[0],
                "#1479e5",
              )}
            </Svg>
          </View>
        </Pressable>
        {onPin && (
          <View
            style={{
              position: "absolute",
              right: 8,
              top: 8,
              backgroundColor: "white",
              borderRadius: 12,
            }}
          >
            {[1, -1].map((d) => (
              <Pressable
                key={d}
                accessibilityLabel={d > 0 ? "Zoom in" : "Zoom out"}
                onPress={() => setZoom(Math.min(18, Math.max(3, z + d)))}
              >
                <Text
                  style={{
                    fontSize: 24,
                    textAlign: "center",
                    width: 44,
                    lineHeight: 44,
                  }}
                >
                  {d > 0 ? "+" : "−"}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {failed && (
          <Text
            onPress={() => {
              setFailed(false);
              setZoom(z === 15 ? 14 : 15);
            }}
            style={{
              position: "absolute",
              left: 8,
              bottom: 26,
              backgroundColor: "white",
            }}
          >
            Map tiles unavailable
          </Text>
        )}
        <Text
          onPress={() =>
            Linking.openURL("https://www.openstreetmap.org/copyright")
          }
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            padding: 3,
            backgroundColor: "white",
            fontSize: 11,
          }}
        >
          © OpenStreetMap contributors
        </Text>
      </>
    );
  }
  return (
    <View
      style={{ flex: 1, backgroundColor: "#e8eee9", overflow: "hidden" }}
      onLayout={(e) => size(e.nativeEvent.layout)}
    >
      {frame && width > 0 && height > 0 ? draw(frame.center, frame.z) : null}
    </View>
  );
}
