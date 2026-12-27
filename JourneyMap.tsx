import React, { useEffect, useRef, useState } from "react";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "./NativeMap";
import type { Part, Point } from "./types";
import SampleMap, { Piece } from "./SampleMap";
import Art, { tint } from "./Art";
import { Platform } from "react-native";
import OpenMap from "./OpenMap";
import { communityMap } from "./mapProvider";
export const color = (p: Part, i: number) => tint(p.song);
type Props = {
  demo: boolean;
  parts: Part[];
  plan?: Point[];
  selected?: number;
  pieces?: Piece[];
  drive?: boolean;
};
export default function JourneyMap({
  demo,
  parts,
  plan,
  selected,
  pieces = [],
  drive,
}: Props) {
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const focus = selected != null ? parts[selected] : undefined;
  const dot = focus?.points[0] ?? parts.at(-1)?.points.at(-1) ?? plan?.[0];
  useEffect(() => {
    if (!ready || demo) return;
    const points = focus?.points ?? plan ?? parts.flatMap((p) => p.points);
    if (points.length > 1)
      map.current?.fitToCoordinates(points, {
        edgePadding: { top: 112, left: 42, right: 42, bottom: 50 },
        animated: true,
      });
    else if (points.length)
      map.current?.animateToRegion({
        ...points[0],
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      });
  }, [ready, plan, selected, demo]);
  if (demo) return <SampleMap {...{ parts, plan, selected, pieces, drive }} />;
  if (Platform.OS === "web" || communityMap)
    return <OpenMap {...{ parts, plan, selected, pieces }} />;
  return (
    <MapView
      style={{ flex: 1 }}
      ref={map}
      provider={PROVIDER_GOOGLE}
      onMapReady={() => setReady(true)}
      toolbarEnabled={false}
    >
      {plan && (
        <Polyline coordinates={plan} strokeWidth={11} strokeColor="#343C54" />
      )}
      {pieces.map((p, i) => (
        <Polyline
          key={"line" + i}
          coordinates={p.points}
          strokeWidth={7}
          strokeColor={tint(p.song)}
          zIndex={2}
        />
      ))}
      {pieces.slice(0, 10).map(
        (p, i) =>
          p.song && (
            <Marker
              key={p.song.id + i}
              coordinate={p.points[0]}
              anchor={{ x: 0.5, y: 1.35 }}
              title={p.song.title}
            >
              <Art song={p.song} size={36} />
            </Marker>
          ),
      )}
      {plan && (
        <Marker coordinate={plan[plan.length - 1]} title="Destination" />
      )}
      {parts.map((p, i) =>
        p.points.length > 1 ? (
          <Polyline
            key={i}
            coordinates={p.points}
            strokeColor={color(p, i)}
            strokeWidth={selected === i ? 11 : 6}
            zIndex={3}
          />
        ) : null,
      )}
      {dot && (
        <Marker
          coordinate={dot}
          pinColor="#1479E5"
          title={focus?.song?.title ?? "My location"}
        />
      )}
    </MapView>
  );
}
