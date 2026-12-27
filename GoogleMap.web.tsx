import React, { useEffect, useRef, useState } from "react";
import type { Props } from "./OpenMap";
import type { Point } from "./types";
import { tint } from "./Art";
const ll = (p: Point) => ({ lat: p.latitude, lng: p.longitude });
let loading: Promise<any> | undefined;
function maps() {
  return (loading ??= new Promise((resolve, reject) => {
    const w = window as any;
    const script = (src: string) => {
      const s = document.createElement("script");
      s.src = src;
      s.onerror = () => reject();
      document.head.appendChild(s);
    };
    w.loadGoogleMaps = script;
    w.initMap = () => resolve(w.google.maps);
    w.gm_authFailure = () => reject();
    if (w.trackTestMap) w.trackTestMap(script, reject);
    else script("/api/maps");
    setTimeout(reject, 16000);
  }));
}
export default function GoogleMap(props: Props) {
  const ref = useRef<HTMLDivElement>(null),
    latest = useRef(props);
  latest.current = props;
  const [view, ready] = useState<any>(),
    [failed, fail] = useState(false),
    [satellite, toggle] = useState(false);
  const { origin, pin, focus, parts, plan, pieces, selected } = props;
  const home = !!props.onPin;
  useEffect(() => {
    let disposed = false,
      listener: any;
    maps()
      .then((g) => {
        if (disposed) return;
        const map = new g.Map(ref.current, {
          center: { lat: 51.505, lng: -0.116 },
          zoom: 15,
          disableDefaultUI: true,
          gestureHandling: home ? "greedy" : "cooperative",
          clickableIcons: home,
        });
        if (home)
          listener = map.addListener("click", (e: any) => {
            if (!e.latLng) return;
            e.stop?.();
            if (e.placeId && latest.current.onPlace) {
              const place = new g.places.Place({ id: e.placeId });
              place
                .fetchFields({ fields: ["displayName"] })
                .then(() =>
                  latest.current.onPlace?.(
                    { latitude: e.latLng.lat(), longitude: e.latLng.lng() },
                    place.displayName || "Pinned destination",
                  ),
                )
                .catch(() =>
                  latest.current.onPin?.({
                    latitude: e.latLng.lat(),
                    longitude: e.latLng.lng(),
                  }),
                );
              return;
            }
            latest.current.onPin?.({
              latitude: e.latLng.lat(),
              longitude: e.latLng.lng(),
            });
          });
        ready({ g, map });
      })
      .catch(() => {
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      listener?.remove();
    };
  }, [home]);
  useEffect(() => {
    if (!view) return;
    const { map, g } = view,
      overlays: any[] = [];
    const draw = (
      points: Point[],
      strokeColor: string,
      strokeWeight: number,
      strokeOpacity = 1,
    ) => {
      if (points.length > 1)
        overlays.push(
          new g.Polyline({
            map,
            path: points.map(ll),
            strokeColor,
            strokeWeight,
            strokeOpacity,
          }),
        );
    };
    if (plan) draw(plan, "#35405b", 10);
    pieces?.forEach((p) => draw(p.points, tint(p.song), 7));
    parts.forEach((p, i) =>
      draw(
        p.points,
        tint(p.song),
        8,
        selected == null || i === selected ? 1 : 0.3,
      ),
    );
    const fix =
      origin ??
      parts[selected ?? -1]?.points[0] ??
      parts.at(-1)?.points.at(-1) ??
      plan?.[0];
    const dest = pin ?? plan?.at(-1);
    if (dest)
      overlays.push(
        new g.Marker({ map, position: ll(dest), title: "Destination" }),
      );
    if (fix)
      overlays.push(
        new g.Marker({
          map,
          position: ll(fix),
          title: "Position",
          icon: {
            path: g.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: "#2175ed",
            fillOpacity: 1,
            strokeWeight: 3,
            strokeColor: "white",
          },
        }),
      );
    return () => overlays.forEach((o) => o.setMap(null));
  }, [view, origin, pin, plan, parts, selected, pieces]);
  const path = selected == null ? plan : parts[selected]?.points;
  const start = parts[0]?.points[0];
  useEffect(() => {
    if (!view) return;
    const { map, g } = view;
    if (home) {
      const point = focus ?? pin ?? origin;
      if (point) {
        map.setCenter(ll(point));
        map.setZoom(17);
      }
      return;
    }
    const points = path ?? latest.current.parts.flatMap((p) => p.points);
    if (!points.length) return;
    const bounds = new g.LatLngBounds();
    for (const p of points) bounds.extend(ll(p));
    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
      map.setCenter(bounds.getCenter());
      map.setZoom(16);
    } else map.fitBounds(bounds, { top: 64, left: 36, right: 36, bottom: 38 });
  }, [home, view, focus, pin, origin, path, selected, path ? null : start]);
  return (
    <div
      style={{
        position: "relative",
        flex: 1,
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <div
        ref={ref}
        aria-label="Google Maps"
        style={{
          position: "absolute",
          inset: 0,
          bottom: home ? "calc(var(--sheet) + env(safe-area-inset-bottom))" : 0,
        }}
      />
      {home && view && (
        <button
          style={{
            position: "absolute",
            right: 12,
            bottom: "calc(var(--sheet) + env(safe-area-inset-bottom) + 30px)",
            padding: "0 14px",
            background: "white",
            borderRadius: 24,
            boxShadow: "0 2px 10px #0002",
          }}
          onClick={() => {
            view.map.setMapTypeId(satellite ? "roadmap" : "hybrid");
            toggle(!satellite);
          }}
        >
          {satellite ? "Map" : "Satellite"}
        </button>
      )}
      {failed && (
        <div
          role="alert"
          style={{
            position: "absolute",
            top: "38%",
            background: "white",
            padding: 12,
          }}
        >
          Google Maps unavailable. Reload the private preview or check the demo
          quota.
        </div>
      )}
    </div>
  );
}
