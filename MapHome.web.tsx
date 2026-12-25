import React, { useState } from "react";
import Icon from "@expo/vector-icons/Ionicons";
import type { HomeProps } from "./MapHome";
import type { Point } from "./types";
import PlaceSearch from "./PlaceSearch.web";
import OpenMap from "./OpenMap";
const green = "#008d46",
  ink = "#191922";
export default function MapHome({ t }: HomeProps) {
  const [focus, setFocus] = useState<Point | undefined>(
    t.place ? t.pin : undefined,
  );
  const [demo, setDemo] = useState(false);
  React.useLayoutEffect(() => {
    const dock = document.querySelector<HTMLElement>("#explore .dock")!;
    const measure = () =>
      dock.parentElement?.style.setProperty(
        "--sheet",
        dock.offsetHeight + "px",
      );
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(dock);
    return () => observer.disconnect();
  }, []);
  const login = t.page === "pilot" && !t.linked;
  const close = () => {
    setDemo(false);
    t.go("home");
  };
  const icon = (
    name: React.ComponentProps<typeof Icon>["name"],
    color = ink,
    size = 21,
  ) => <Icon name={name} color={color} size={size} />;
  return (
    <div id="explore">
      <div className="canvas">
        <OpenMap
          parts={[]}
          focus={focus}
          origin={t.origin}
          locate={t.findStart}
          pin={t.pin}
          onPin={(point) => {
            setFocus(undefined);
            t.setPin(point);
            t.setPlace("");
          }}
        />
      </div>
      <PlaceSearch t={t} focusMap={setFocus} />
      <div className="floating dock">
        <div className="modes">
          {(["WALK", "DRIVE"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={t.mode === m}
              onClick={() => t.setMode(m)}
            >
              {icon(m === "WALK" ? "walk" : "car", t.mode === m ? green : ink)}
              <span>{m === "WALK" ? "Walk" : "Drive"}</span>
            </button>
          ))}
        </div>
        {t.linked && (
          <button className="music" onClick={t.library}>
            {icon("musical-notes", green)}
            <span>
              {t.source.name}
              <small>Choose from Spotify</small>
            </span>
            {icon("chevron-forward")}
          </button>
        )}
        {t.linked && t.pin && t.origin && (
          <small>
            Preview sends both points to OSRM, which logs them. Start replaces
            active Spotify playback.
          </small>
        )}
        <button
          className="primary"
          onClick={() =>
            !t.linked
              ? t.go("pilot")
              : !t.origin
                ? t.findStart()
                : t.pin
                  ? t.preview()
                  : window.alert("Tap a destination on the map first.")
          }
        >
          {icon(t.linked ? "navigate" : "musical-notes", "#fff")}
          <span>
            {!t.linked
              ? "Spotify + GPS"
              : !t.origin
                ? "Locate start"
                : t.pin
                  ? "Preview route"
                  : "Choose destination"}
          </span>
        </button>
        <div className="links">
          <button onClick={() => t.go("routes")}>
            {icon("bookmark-outline", ink, 18)}
            <span>Saved routes</span>
          </button>
          <button onClick={() => t.go("history")}>
            {icon("time-outline", ink, 18)}
            <span>History</span>
          </button>
          <button onClick={() => setDemo(true)}>
            {icon("play-circle-outline", ink, 18)}
            <span>Demo</span>
          </button>
        </div>
      </div>
      {(login || demo) && (
        <div
          className="shade"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <form
            id="track-scroll"
            className="floating popup"
            onSubmit={(e) => {
              e.preventDefault();
              if (demo) t.preview(true);
              else t.authorize();
            }}
          >
            <header>
              {icon("pulse", green, 28)}Track
              <button type="button" aria-label="Close" onClick={close}>
                {icon("close")}
              </button>
            </header>
            {demo ? (
              <>
                <h2>How many songs away?</h2>
                <p>
                  Try a fictional trip from Riverside. No login or location
                  needed.
                </p>
                <input
                  aria-label="Sample destination name"
                  placeholder="Hill Gardens"
                  value={t.destination}
                  maxLength={100}
                  onChange={(e) => t.setDestination(e.target.value)}
                />
                <button className="primary">Try a silent sample trip</button>
              </>
            ) : (
              <>
                <h2>Spotify + GPS</h2>
                <p>
                  Use Spotify Premium. Register this exact redirect in your
                  Spotify dashboard.
                </p>
                <strong>{location.origin + location.pathname}</strong>
                <input
                  aria-label="Spotify client ID"
                  placeholder="Public client ID"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={t.client}
                  onChange={(e) => t.setClient(e.target.value)}
                />
                <p>
                  Never enter a secret or password here. Play a song on your
                  phone first. Keep Safari visible. Reloading clears sign-in and
                  trip history.
                </p>
                <button className="primary">Connect Spotify</button>
              </>
            )}
          </form>
        </div>
      )}
      {t.busy && (
        <div className="shade" role="status">
          <strong className="floating">{t.busy}…</strong>
        </div>
      )}
    </div>
  );
}
