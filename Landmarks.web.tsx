import React, { useEffect, useState } from "react";
import Icon from "@expo/vector-icons/Ionicons";
import { readPlaces } from "./landmarks.mjs";
import { unproject } from "./openRoute.mjs";
import type { Point } from "./types";

const groups = [
  ["medical", "#d33d5d", "hospital clinic doctors pharmacy dentist"],
  ["bed", "#7950bf", "hotel hostel guest_house motel"],
  [
    "barbell",
    "#087f95",
    "fitness_centre gym sports_centre stadium swimming_pool",
  ],
  [
    "camera",
    "#7046b1",
    "museum theatre attraction monument memorial gallery arts_centre cinema viewpoint castle",
  ],
  ["leaf", "#188257", "park garden playground"],
  ["school", "#3b65b6", "school university college library"],
  ["restaurant", "#bc580b", "restaurant cafe fast_food food_court"],
  ["cart", "#297bad", "mall marketplace supermarket convenience bank"],
] as const;
type Mark = { x: number; y: number; name: string; kind: string; group: number };
type Props = {
  z: number;
  left: number;
  top: number;
  w: number;
  h: number;
  pin?: Point;
  origin?: Point;
  select: (p: Point, name: string) => void;
};
const cache = new Map<string, Mark[]>();
async function load(x: number, y: number, signal: AbortSignal) {
  const key = (((x % 16384) + 16384) % 16384) + "/" + y;
  let marks = cache.get(key);
  if (!marks) {
    const res = await fetch(
      "https://vector.openstreetmap.org/shortbread_v1/14/" + key + ".mvt",
      {
        signal,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "strict-origin-when-cross-origin",
      },
    );
    if (!res.ok) throw Error("Tile unavailable");
    marks = [];
    for (const p of readPlaces(await res.arrayBuffer())) {
      let group = groups.findIndex((g) => g[2].split(" ").includes(p.kind));
      if (group < 0 && /\b(gym|fitness)\b/i.test(p.name)) group = 2;
      if (group >= 0) marks.push({ ...p, group });
    }
    if (cache.size >= 28) cache.delete(cache.keys().next().value!);
    cache.set(key, marks);
  }
  return marks.map((p) => ({ ...p, x: p.x + x, y: p.y + y }));
}
export default function Landmarks({
  z,
  left,
  top,
  w,
  h,
  select,
  pin,
  origin,
}: Props) {
  const [items, setItems] = useState<Mark[]>([]);
  const scale = 256 * 2 ** (z - 14);
  const side = w >= 780 || (w > h && w >= 520);
  const minX = side ? Math.min(w * 0.46, 370) + 22 : 6;
  const minY = side ? 10 : 115;
  const maxY = h - (side ? 32 : 222);
  const x0 = Math.floor((left + minX) / scale),
    x1 = Math.floor((left + w) / scale);
  const y0 = Math.max(0, Math.floor((top + minY) / scale)),
    y1 = Math.min(16383, Math.floor((top + maxY) / scale));
  const enabled = z >= 14 && (x1 - x0 + 1) * (y1 - y0 + 1) <= 24;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const jobs: Promise<Mark[]>[] = [];
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++)
          jobs.push(load(x, y, controller.signal).catch(() => []));
      const points = (await Promise.all(jobs)).flat();
      if (!controller.signal.aborted) setItems(points);
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, x0, y0, x1, y1]);
  if (!enabled) return null;
  const visible = items
    .map((p) => ({ ...p, x: p.x * scale - left, y: p.y * scale - top }))
    .filter(
      (p) =>
        p.x > minX + 54 &&
        p.x < w - 58 &&
        p.y > minY + 20 &&
        p.y < maxY - 38 &&
        !(p.x > w - 112 && p.y < 280),
    );
  const chosen: Mark[] = [];const capacity=Math.min(18, Math.ceil((w * (maxY - minY)) / 22000));
  const dist = (p: Mark) =>
    Math.hypot(p.x - (w + minX) / 2, p.y - (minY + maxY) / 2);
  visible.sort((a, b) => dist(a) - dist(b));
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < groups.length; i++) {
      const candidate = visible.find(
        (p) =>
          p.group === i &&
          ![pin, origin].some((point) => {
            if (!point) return false;
            const pos = unproject(left + p.x, top + p.y, z);
            return (
              (Math.hypot(
                point.longitude - pos.longitude,
                point.latitude - pos.latitude,
              ) *
                256 *
                2 ** z) /
                360 <
              38
            );
          }) &&
          !chosen.some(
            (q) => Math.abs(q.x - p.x) < 116 && Math.abs(q.y - p.y) < 69,
          ),
      );
      if (candidate) chosen.push(candidate);
      if (chosen.length >= capacity)
        break;
    }
    if (chosen.length >= capacity)
      break;
  }
  return (
    <>
      {chosen.map((p) => {
        const [icon, color] = groups[p.group];
        return (
          <button
            type="button"
            className="landmark"
            key={p.x + ":" + p.y}
            aria-label={p.name + " · " + (p.kind || "fitness").replaceAll("_", " ")}
            style={{ left: p.x, top: p.y }}
            onClick={() => select(unproject(left + p.x, top + p.y, z), p.name)}
          >
            <span style={{ background: color }}>
              <Icon name={icon} size={15} color="#fff" />
            </span>
            <b style={{ color }}>{p.name}</b>
          </button>
        );
      })}
    </>
  );
}
