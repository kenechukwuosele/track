import { googlePreview } from "./mapProvider";
import GoogleMap from "./GoogleMap.web";
import Landmarks from "./Landmarks.web";
import React, { useEffect, useRef, useState } from "react";
import { fit, project, unproject } from "./openRoute.mjs";
import { tint } from "./Art";
import type { Props } from "./OpenMap";
import type { Point } from "./types";
export default function OpenMap(props: Props) { return googlePreview && !((window as any).trackTestCall && props.onPin && !(window as any).trackUnlocked?.()) ? <GoogleMap {...props} /> : <CommunityMap {...props} />; }
function CommunityMap({
  parts,
  plan,
  pieces = [],
  selected,
  origin,
  pin,
  focus,
  onPin,onPlace,
  locate,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<{ z: number; center: Point }>();
  const [failed, fail] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<
    { distance: number; z: number; cx: number; cy: number } | undefined
  >(undefined);
  const drag = useRef<{
    x: number;
    y: number;
    cx: number;
    cy: number;
    moved: boolean;
  } | null>(null);
  useEffect(() => {
    const el = wrap.current!;
    const measure = () => resize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  useEffect(() => setView(undefined), [selected, origin, focus]);
  const [showStart, setShowStart] = useState(false);
  useEffect(() => setShowStart(false), [focus]);
  const target = focus && !showStart ? focus : origin;
  const { w, h } = size;
  const selectedPart = selected == null ? undefined : parts[selected];
  const points = selectedPart?.points ?? plan ?? parts.flatMap((p) => p.points);
  const fix =
    origin ??
    selectedPart?.points[0] ??
    parts.at(-1)?.points.at(-1) ??
    plan?.[0];
  const dest = pin ?? plan?.at(-1);
  const camera =
    view ??
    (target
      ? { center: target, z: 16 }
      : points.length && w && h
        ? fit(points, w, h)
        : onPin
          ? { center: pin ?? { latitude: 51.505, longitude: -0.116 }, z: 14 }
          : undefined);
  if (!camera || !w || !h) return <div ref={wrap} style={{ flex: 1 }} />;
  const { z, center } = camera;
  const mid = project(center, z);
  if (onPin && !view && target) {
    if (w >= 780 || (w > h && w >= 520)) mid.x -= Math.min(w * 0.22, 180);
    else mid.y += Math.min(h * 0.13, 95);
  }
  const left = mid.x - w / 2,
    top = mid.y - h / 2;
  const coords = (p: Point) => {
    const { x, y } = project(p, z);
    return [x - left, y - top];
  };
  const line = (path: Point[]) =>
    path.map((p) => coords(p).join(",")).join(" ");
  const tiles = [];
  for (let i = Math.floor(left / 256); i * 256 < left + w; i++)
    for (let j = Math.floor(top / 256); j * 256 < top + h; j++) {
      if (j < 0 || j >= 2 ** z) continue;
      const url =
        "https://tile.openstreetmap.org/" +
        z +
        "/" +
        ((i + 2 ** z) % 2 ** z) +
        "/" +
        j +
        ".png";
      tiles.push(
        <img
          key={i + ":" + j + ":" + z}
          src={url}
          draggable={false}
          alt=""
          referrerPolicy="strict-origin-when-cross-origin"
          onError={() => fail(true)}
          style={{
            position: "absolute",
            left: i * 256 - left,
            top: j * 256 - top,
            width: 256,
            height: 256,
            pointerEvents: "none",
          }}
        />,
      );
    }
  const button: React.CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: 22,
    boxShadow: "0 2px 9px #102b3a24",
    border: "1px solid #dedede",
    background: "white",
    color: "#00685b",
    fontSize: 23,
  };
  return (
    <div
      ref={wrap}
      style={{
        flex: 1,
        position: "relative",
        overflow: "hidden",
        background: "#e7edea",
        userSelect: "none",
      }}
    >
      <div
        aria-label="OpenStreetMap"
        style={{
          position: "absolute",
          inset: 0,
          touchAction: onPin ? "none" : "pan-y",
          cursor: onPin ? "crosshair" : "default",
        }}
        onPointerDown={(e) => {
          if (!onPin) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size >= 2) {
            const [a, b] = [...pointers.current.values()];
            const box = e.currentTarget.getBoundingClientRect();
            pinch.current = {
              distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
              z,
              cx: left + (a.x + b.x) / 2 - box.left,
              cy: top + (a.y + b.y) / 2 - box.top,
            };
            drag.current = null;
            return;
          }
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            cx: mid.x,
            cy: mid.y,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const start = pinch.current;
          if (start && pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            const box = e.currentTarget.getBoundingClientRect();
            const zoom = Math.max(
              2,
              Math.min(
                18,
                start.z +
                  Math.round(
                    Math.log2(
                      Math.hypot(a.x - b.x, a.y - b.y) / start.distance,
                    ),
                  ),
              ),
            );
            const scale = 2 ** (zoom - start.z);
            setView({
              z: zoom,
              center: unproject(
                start.cx * scale - (a.x + b.x) / 2 + box.left + w / 2,
                start.cy * scale - (a.y + b.y) / 2 + box.top + h / 2,
                zoom,
              ),
            });
            return;
          }
          const d = drag.current;
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
            d.moved = true;
            setView({
              z,
              center: unproject(
                d.cx + d.x - e.clientX,
                d.cy + d.y - e.clientY,
                z,
              ),
            });
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
          pointers.current.clear();
          pinch.current = undefined;
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = undefined;
          const d = drag.current;
          drag.current = null;
          if (!d || !onPin) return;
          if (d.moved) {
            setView({
              center: unproject(
                d.cx + d.x - e.clientX,
                d.cy + d.y - e.clientY,
                z,
              ),
              z,
            });
            return;
          }
          const box = e.currentTarget.getBoundingClientRect();
          if (!view && !origin) setView({ center, z });
          onPin(
            unproject(
              left + e.clientX - box.left,
              top + e.clientY - box.top,
              z,
            ),
          );
        }}
      >
        {tiles}
        <svg
          width="100%"
          height="100%"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {plan && (
            <polyline points={line(plan)} stroke="#39435a" strokeWidth={10} />
          )}
          {pieces.map((p, i) => (
            <polyline
              key={i}
              points={line(p.points)}
              stroke={tint(p.song)}
              strokeWidth={6}
            />
          ))}
          {parts.map((p, i) => (
            <polyline
              key={"part" + i}
              points={line(p.points)}
              stroke={tint(p.song)}
              opacity={selected == null || selected === i ? 1 : 0.3}
              strokeWidth={selected === i ? 10 : 6}
            />
          ))}
          {fix && (
            <circle
              cx={coords(fix)[0]}
              cy={coords(fix)[1]}
              r={8}
              fill="#146ce3"
              stroke="white"
              strokeWidth={3}
            />
          )}
          {dest && (
            <circle
              cx={coords(dest)[0]}
              cy={coords(dest)[1]}
              r={10}
              fill="#ed4038"
              stroke="white"
              strokeWidth={3}
            />
          )}
        </svg>
      </div>
      {onPin&&onPlace&&<Landmarks {...{z,left,top,w,h,pin,origin}} select={onPlace}/>}
      {onPin && (
        <div
          className="map-tools"
          style={{
            position: "absolute",
            display: "grid",
            gap: 4,
          }}
        >
          <button
            style={button}
            aria-label="Zoom in"
            onClick={() => setView({ center, z: Math.min(18, z + 1) })}
          >
            +
          </button>
          <button
            style={button}
            aria-label="Zoom out"
            onClick={() => setView({ center, z: Math.max(2, z - 1) })}
          >
            −
          </button>
          <button
            style={button}
            aria-label="Center on start"
            onClick={() => {
              setShowStart(true);
              if (origin) setView(undefined);
              else locate?.();
            }}
          >
            ◎
          </button>
        </div>
      )}
      {failed && (
        <div
          className="map-error"
          style={{
            position: "absolute",
            ...(onPin ? {} : { bottom: 24, left: 0 }),
            font: "13px sans-serif",
            background: "white",
          }}
        >
          Map tiles unavailable. Check connection.
        </div>
      )}
      <div
        className="credit"
        style={{
          position: "absolute",
          ...(onPin ? {} : { bottom: 0, right: 0 }),
          font: "12px/21px sans-serif",
          background: "white",
          padding: "0 5px",
        }}
      >
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>{" "}
        ·{" "}
        <a
          href="https://routing.openstreetmap.de/about.html"
          target="_blank"
          rel="noreferrer"
        >
          OSRM
        </a>{" "}
        ·{" "}
        <a
          href="https://www.openstreetmap.org/fixthemap"
          target="_blank"
          rel="noreferrer"
        >
          Fix map
        </a>
      </div>
    </div>
  );
}
