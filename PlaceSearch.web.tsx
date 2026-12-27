import { googlePreview } from "./mapProvider";
import React, { useEffect, useRef, useState } from "react";
import Icon from "@expo/vector-icons/Ionicons";
import type { HomeProps } from "./MapHome";
import type { Point } from "./types";

type Match = { title: string; detail: string; point: Point; credits?:{name:string;link?:string}[] };
function places(data: any): Match[] {
  const result: Match[] = [];
  for (const f of data.features ?? []) {
    const p = f?.properties;
    const [longitude, latitude] = f?.geometry?.coordinates ?? [];
    if (
      !p ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      continue;
    const street = [p.housenumber, p.street].filter(Boolean).join(" ");
    const title = p.name || street || p.city;
    if (!title) continue;
    const detail = [
      ...new Set(
        [street, p.district, p.city || p.county, p.state, p.country].filter(
          (x) => x && x !== title,
        ),
      ),
    ].join(", ");
    if (
      !result.some(
        (r) =>
          r.title === title &&
          r.detail === detail &&
          Math.abs(r.point.latitude - latitude) < 0.0002 &&
          Math.abs(r.point.longitude - longitude) < 0.0002,
      )
    )
      result.push({ title, detail, point: { latitude, longitude } });
  }
  return result;
}

export default function PlaceSearch({
  t,
  focusMap,
}: HomeProps & { focusMap: (p?: Point) => void }) {
  const gated=googlePreview&&!!(window as any).trackTestCall;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [results, setResults] = useState<Match[]>([]);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const query = text.trim();
  function close() {
    input.current?.blur();
    setOpen(false);
    setText("");
    setResults([]);
    setActive(-1);
    setMessage("");
  }
  function choose(place: Match) {
    close();
    t.setPlace(place.title);
    t.setPin(place.point);
    focusMap(place.point);
  }
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!card.current?.contains(e.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  useEffect(() => {
    setActive(-1);
    setResults([]);
    if (!open || query.length < 3) {
      setMessage("");
      return;
    }
    setMessage("Searching…");
    const controller = new AbortController();
    let disposed = false;
    let timeout: number | undefined;
    const delay = window.setTimeout(async () => {
      const params = new URLSearchParams({ q: query, limit: "12", lang: "en" });
      timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const res = googlePreview ? await ((globalThis as any).trackTestCall?.bind(null,"search") ?? fetch.bind(null,"/api/search"))({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query,...(t.origin?{lat:+t.origin.latitude.toFixed(2),lng:+t.origin.longitude.toFixed(2)}:{})}),signal:controller.signal,redirect:"error"}) : await fetch("https://photon.komoot.io/api/?" + params, {
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const data = await res.json();
        const matches = googlePreview ? data.places.filter((p:any)=>p.position).map((p:any)=>({title:p.name,detail:p.address,point:{latitude:p.position.lat,longitude:p.position.lng},credits:p.credits})) : places(data);
        if (disposed) return;
        setResults(matches);
        setMessage(
          matches.length
            ? ""
            : "No places found. Try adding a city or drop a pin.",
        );
      } catch {
        if (!disposed)
          setMessage(
            "Search unavailable. Try again or tap the map to drop a pin.",
          );
      } finally {
        clearTimeout(timeout);
      }
    }, googlePreview ? 850 : 550);
    return () => {
      disposed = true;
      clearTimeout(delay);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query,t.origin]);
  function move(index: number) {
    setActive(index);
    document
      .getElementById("place-" + index)
      ?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div
      ref={card}
      className={"floating endpoints" + (open ? " searching" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="stops">
        {!open && (!gated || t.linked) && (
          <button
            className="locate"
            onClick={gated&&!t.linked?()=>t.go("pilot"):t.findStart}
            title={googlePreview?"Show my location on Google Maps":"Map tiles for your area are requested from OpenStreetMap"}
          >
            <Icon name="locate" color="#2276de" size={19} />
            <span>{t.origin ? "My location" : "Use my location"}</span>
          </button>
        )}
        <div className="dest">
          {open || !t.pin ? (
            <Icon name={gated?(open?"location-outline":"search"):"search"} color={gated?"#36404b":"#008d46"} size={gated?23:19} />
          ) : (
            <i />
          )}
          <input
            ref={input}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Search destination"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? "places" : undefined}
            aria-activedescendant={active >= 0 ? "place-" + active : undefined}
            placeholder={
              open
                ? "Search places or addresses"
                : t.pin
                  ? "Pinned destination"
                  : gated?"Where to?":"Search here"
            }
            value={open ? text : t.place}
            maxLength={100}
            readOnly={gated&&!t.linked}
            onFocus={() => {if(gated&&!t.linked){input.current?.blur();t.go("pilot");return;}setOpen(true)}}
            onChange={(e) => {
              setOpen(true);
              setText(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                const match = results[Math.max(active, 0)];
                if (match) choose(match);
              }
              if (results.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
                e.preventDefault();
                move(
                  e.key === "ArrowDown"
                    ? (active + 1) % results.length
                    : active <= 0
                      ? results.length - 1
                      : active - 1,
                );
              }
            }}
          />
        </div>
      </div>
      {open ? (
        <button aria-label="Close search" onClick={close}>
          <Icon name="close" size={22} />
        </button>
      ) : t.pin ? (
        <button
          aria-label="Clear destination"
          onClick={() => {
            t.setPin(undefined);
            t.setPlace("");
            focusMap();
          }}
        >
          <Icon name="close" size={22} />
        </button>
      ) : (
        <button aria-label="Settings" onClick={() => t.go("settings")}>
          <Icon name={gated?"person":"settings-outline"} color={gated?"#ffffff":undefined} size={gated?19:22} />
        </button>
      )}
      {open && (
        <div className="matches">
          <div role="status">
            {query.length < 3
              ? "Search for a place, business or address."
              : message}
          </div>
          <div id="places" role="listbox" aria-label="Destinations">
            {results.map((item, i) => (
              <button
                type="button"
                id={"place-" + i}
                role="option"
                aria-selected={active === i}
                key={i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
              >
                <Icon name="location-outline" color="#52616b" size={21} />
                <span>
                  {item.title}
                  <small>{item.detail}</small>{item.credits?.map((c,i)=><small key={i}>{c.name}</small>)}
                </span>
              </button>
            ))}
          </div>
          {t.pin && query && (
            <button
              className="name-pin"
              onClick={() => {
                t.setPlace(query);
                close();
              }}
            >
              Use “{query}” as pin label
            </button>
          )}
          <small>
            {googlePreview ? "Google Maps · Google receives your query and approximate start if set." : "Photon receives your search. Map data © OpenStreetMap contributors."}
          </small>
        </div>
      )}
    </div>
  );
}
