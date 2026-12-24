import React from "react";
import { View } from "react-native";
import Svg, {
  G,
  Rect,
  Path,
  Polyline,
  Circle,
  Text as Label,
} from "react-native-svg";
import Icon from "@expo/vector-icons/Ionicons";
import type { Part, Point, Song } from "./types";
import Art, { tint } from "./Art";
const coords = (points: Point[]) =>
  points.map((p) => p.longitude + "," + p.latitude).join(" ");
const place = (p: Point) => ({
  position: "absolute" as const,
  left: ((p.longitude / 370) * 100 + "%") as `${number}%`,
  top: ((p.latitude / 410) * 100 + "%") as `${number}%`,
});
const river = "M-16 425 Q-5 345 88 328 T250 292 Q340 250 398 287";
const roads = Array.from(
  { length: 23 },
  (_, i) => "M" + (i * 23 - 70) + " -120v700 M-120 " + (i * 30 - 80) + "h620",
).join(" ");
export type Piece = { song?: Song; points: Point[] };
export default function SampleMap({
  pieces,
  parts,
  selected,
  plan,
  drive,
}: {
  pieces: Piece[];
  parts: Part[];
  selected?: number;
  plan?: Point[];
  drive?: boolean;
}) {
  const dot =
    selected != null
      ? parts[selected].points[0]
      : (parts.at(-1)?.points.at(-1) ?? plan?.[0]);
  const end = plan?.at(-1);
  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 370 410"
        preserveAspectRatio="none"
      >
        <Rect width={370} height={410} fill="#e8eae9" />
        <G rotation={-18} origin="185,205">
          {Array.from({ length: 320 }, (_, i) => (
            <Rect
              key={i}
              x={(i % 20) * 24 - 50}
              y={Math.floor(i / 20) * 31 - 30}
              width={i % 3 === 1 ? 14 : 19}
              height={i % 4 === 0 ? 17 : 25}
              fill={i % 7 === 0 ? "#c8edc9" : "#f8f9f8"}
            />
          ))}
          <Path d={roads} stroke="#d9dddf" strokeWidth={6} />
          <Path d={roads} stroke="white" strokeWidth={4} />
          <Path
            d="M-100 111H520M-60 296H390M78 -100V490M279 -30V490"
            stroke="#a8ded2"
            strokeWidth={7}
          />
          <Path
            d="M-100 111H520M-60 296H390M78 -100V490M279 -30V490"
            stroke="#dcf7e9"
            strokeWidth={3}
          />
          <Path d="M135 175h52v100h-52zM282 189h68v81h-68z" fill="#c5ebc9" />
          <Label x="148" y="147" fill="#8e969c" fontSize="9">
            Oak Street
          </Label>
        </G>
        <Path d="M82 446L133 334L249 309L294 337L278 430Z" fill="#bbebba" />
        <Path
          d="M169 410Q240 372 274 330M134 354L300 379"
          stroke="#e0f4ca"
          fill="none"
          strokeWidth={4}
        />
        <Path
          d="M215 410Q203 398 234 383T254 366Q252 356 266 355"
          fill="none"
          stroke="#a8def5"
          strokeWidth={8}
        />
        <Path
          d="M2 92Q108 174 213 196L386 225M144 320L110 240L5 248M172 299L280 101L325 -20"
          fill="none"
          stroke="#cfd4d8"
          strokeWidth={6}
        />
        <Path
          d="M2 92Q108 174 213 196L386 225M144 320L110 240L5 248M172 299L280 101L325 -20"
          fill="none"
          stroke="#fff"
          strokeWidth={4}
        />
        <Path d={river} stroke="#9dddf4" strokeWidth={29} fill="none" />
        <Path
          d="M39 188Q65 236 97 310L141 430 M320 219L322 400"
          stroke="#bec8cd"
          strokeWidth={10}
          fill="none"
        />
        <Path
          d="M39 188Q65 236 97 310L141 430 M320 219L322 400"
          stroke="white"
          strokeWidth={7}
          fill="none"
        />
        {plan && (
          <Polyline
            points={coords(plan)}
            stroke="#303a58"
            strokeWidth={12}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
        )}
        {pieces.map((p, i) => (
          <Polyline
            key={i}
            points={coords(p.points)}
            stroke={tint(p.song)}
            strokeWidth={8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
        {parts.map((p, i) => (
          <Polyline
            key={i}
            points={coords(p.points)}
            stroke={tint(p.song)}
            strokeWidth={selected === i ? 12 : 7}
            strokeLinecap="round"
            fill="none"
            opacity={selected == null || selected === i ? 1 : 0.35}
          />
        ))}
        {end && (
          <Circle cx={end.longitude} cy={end.latitude} r={5} fill="#616f93" />
        )}
      </Svg>
      {pieces.slice(0, 6).map(
        (p, i) =>
          p.song && (
            <View
              key={i}
              style={[
                place(p.points[0]),
                {
                  marginTop: -44,
                  marginLeft: -18,
                  borderWidth: 2,
                  borderColor: "white",
                  borderRadius: 11,
                },
              ]}
            >
              <Art song={p.song} size={32} />
            </View>
          ),
      )}
      {end && (
        <View style={[place(end), { marginLeft: -21, marginTop: -53 }]}>
          <Icon name="location" color="#ed4135" size={46} />
          <Icon
            name="home"
            color="white"
            size={18}
            style={{ position: "absolute", top: 9, left: 14 }}
          />
        </View>
      )}
      {dot && (
        <View
          style={[
            place(dot),
            {
              marginLeft: -13,
              marginTop: -12,
              backgroundColor: "white",
              padding: 3,
              borderRadius: 14,
            },
          ]}
        >
          <Icon name={drive ? "car" : "walk"} size={20} color="#e53630" />
        </View>
      )}
    </View>
  );
}
