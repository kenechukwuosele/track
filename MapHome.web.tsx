import { googlePreview } from "./mapProvider";
import React, { useState } from "react";
import Icon from "@expo/vector-icons/Ionicons";
import type { HomeProps } from "./MapHome";
import type { Point } from "./types";
import PlaceSearch from "./PlaceSearch.web";
import OpenMap from "./OpenMap";
import SampleMap from "./SampleMap";
import { demoRoute, sample } from "./trips";
import { playbackAt } from "./journey.mjs";
import { segments } from "./geometry.mjs";

function SignInPreview() {
  const [route] = demoRoute("DRIVE");
  const { state, queue } = playbackAt(sample, 0);
  const pieces = segments(route, state, queue, true);
  return (
    <div className="example-route" aria-label="Illustrated sample journey">
      <SampleMap drive parts={[]} plan={route.points} pieces={pieces} />
      <div className="example-caption">Sample drive · {pieces.length} songs · 13 min</div>
    </div>
  );
}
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
  const gated=googlePreview&&!!(window as any).trackTestCall;
  const locked = gated && !t.linked;
  const policy = <a href="/privacy/" target="_blank" rel="noopener noreferrer" style={{color:"#006836",fontWeight:600,textDecoration:"underline",paddingBlock:4}}>Privacy policy</a>;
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
    <div id="explore" className={gated?"spotify-map":undefined}>
      <div className="canvas">
        {locked ? <SignInPreview /> : <OpenMap
          parts={[]}
          focus={focus}
          origin={t.origin}
          locate={t.findStart}
          pin={t.pin}
          onPlace={(point, name) => {
            setFocus(point);
            t.setPin(point);
            t.setPlace(name);
          }}
          onPin={(point) => {
            setFocus(undefined);
            t.setPin(point);
            t.setPlace("");
          }}
        />}
      </div>
      <PlaceSearch t={t} focusMap={setFocus} />
      <div className="floating dock">
        {locked ? (
          <div className="signin-copy">
            <header>{icon("pulse", green, 26)}Track</header>
            <h2>How many songs away?</h2>
            <p>Sign in to open Google Maps and plan a walk or drive with your playlists.</p>
          </div>
        ) : <div className="modes">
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
        </div>}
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
        {t.linked && (
          <small role="status">
            {t.playingOn && "Playback requested on " + t.playingOn + ". "}
            {t.origin && t.pin
              ? googlePreview ? "Play starts the fastest Google route. Keep Track open. Walking routes may lack sidewalks or paths." : "Play starts the fastest route. Routing sends both points to OSRM, which logs them."
              : "Play starts music only. Set your start and destination for navigation."}{" "}
            Uses your active or only available Spotify device.
          </small>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          {t.linked && t.pin && t.origin && (
            <button
              style={{
                flex: 1,
                background: "#eff8f4",
                borderRadius: 16,
                color: green,
              }}
              onClick={() => t.preview()}
            >
              <span>Preview route</span>
            </button>
          )}
          <button
            className="primary"
            style={{ flex: 1 }}
            disabled={!!t.busy}
            onClick={gated&&!t.linked?t.authorize:t.play}
          >
            {icon(gated&&!t.linked?"musical-notes":"play", "#fff")}
            <span>{gated&&!t.linked?"Sign in with Spotify":"Play"}</span>
          </button>
        </div>
        <div className="links">
          {locked && policy}
          {!locked && <button onClick={() => t.go("routes")}>
            {icon("bookmark-outline", ink, 18)}
            <span>Saved routes</span>
          </button>}
          {!locked && <button onClick={() => t.go("history")}>
            {icon("time-outline", ink, 18)}
            <span>History</span>
          </button>}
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
                <h2>{t.loginError?"Sign-in interrupted":gated?"Search with Google Maps":"Set up your first trip"}</h2>
                {t.loginError?<p role="alert">{t.loginError}</p>:<>
                <p>
                  Use Spotify Premium and connect Track to choose a playlist and
                  control playback.
                </p>
                <p>
                  Next, tap Use my location and search for your destination.
                  Keep Track visible during the trip. Reloading clears sign-in
                  and clears live bookmarks and trip history.
                </p>
                </>}
                {!gated&&<details open={!process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID}>
                  <summary style={{ cursor: "pointer", paddingBlock: 12 }}>
                    Spotify app settings
                  </summary>
                  <p>
                    Register this redirect in your Spotify dashboard, then enter
                    the public client ID. Never enter a secret or password.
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
                </details>}
                {gated&&<p>{policy}</p>}
                <button className="primary">{t.loginError?"Try signing in again":"Connect Spotify"}</button>
                <button
                  type="button"
                  style={{ width: "100%", marginTop: 8 }}
                  onClick={() => setDemo(true)}
                >
                  Try a silent trip instead
                </button>
              </>
            )}
          </form>
        </div>
      )}
      {t.busy && !t.deviceChoice && (
        <div className="shade" role="status">
          <strong className="floating">{t.busy}…</strong>
        </div>
      )}
    </div>
  );
}
