import React from "react";
import { View, Image, Text } from "react-native";
import type { Song } from "./types";
export const palette = [
  "#fb1670",
  "#ee5517",
  "#095bc8",
  "#6022aa",
  "#004038",
  "#e6a923",
  "#149a9b",
];
export function tint(song?: Song | null) {
  if (!song) return "#919bb1";
  const index = song.id.startsWith("sample")
    ? Number(song.id.slice(6))
    : [...song.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return palette[index % palette.length];
}
export default function Art({
  song,
  size = 36,
}: {
  song: Song;
  size?: number;
}) {
  const box = { width: size, height: size, borderRadius: size * 0.22 };
  if (song.art)
    return (
      <Image source={{ uri: song.art }} style={box} resizeMode="contain" />
    );
  return (
    <View
      style={[
        box,
        {
          overflow: "hidden",
          backgroundColor: tint(song),
          justifyContent: "flex-end",
          alignItems: "center",
        },
      ]}
    >
      <View
        style={{
          position: "absolute",
          width: size * 0.68,
          height: size * 0.9,
          borderRadius: size,
          top: size * 0.21,
          backgroundColor: "#16092099",
          transform: [{ rotate: "35deg" }],
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size * 1.1,
          height: size * 0.22,
          top: size * 0.12,
          backgroundColor: "#ffffff35",
          transform: [{ rotate: "-19deg" }],
        }}
      />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          fontFamily: "Bold",
          paddingHorizontal: 2,
          paddingBottom: 3,
          color: "white",
          fontSize: size * 0.15,
        }}
      >
        {song.title.toUpperCase()}
      </Text>
    </View>
  );
}
