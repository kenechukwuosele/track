import { useEffect, useState, useRef } from "react";
import { AppState, Platform } from "react-native";
import * as Location from "expo-location";
import { useKeepAwake } from "expo-keep-awake";
import type { Trip, Route, Playback, Song, Point } from "./types";
import { record, meters, countSongs, playbackAt } from "./journey.mjs";
import { route, save } from "./trips";
import { progress } from "./geometry.mjs";
import * as spotify from "./spotify";
import { communityMap } from "./mapProvider";

// The short browser simulation should work without wake lock support or permission.
const useJourneyWakeLock = Platform.OS === "web" ? () => {} : useKeepAwake;

export type Session = { trip: Trip; plan: Route; songs: Song[] };
export function useJourney({ trip, plan, songs }: Session, finish: () => void) {
  useJourneyWakeLock();
  const [remaining, setRemaining] = useState(plan);
  const [eta, setEta] = useState(plan.ms);
  const [player, setPlayer] = useState<Playback | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [warning, setWarning] = useState("");
  const [routingError, setRoutingError] = useState(false);
  const [gps, setGps] = useState(false);
  const demoPlayer = useRef({ paused: false, skip: false });
  function sampleAction(action: "play" | "pause" | "next") {
    if (action === "next") demoPlayer.current.skip = true;
    else demoPlayer.current.paused = action === "pause";
  }
  useEffect(() => {
    let stopped = false;
    const end = plan.points[plan.points.length - 1];
    if (trip.demo) {
      let elapsed = 0,
        musicTime = 0;
      function simulate() {
        const fraction = elapsed / plan.ms;
        const controls = demoPlayer.current;
        if (controls.skip) {
          const current = playbackAt(songs, musicTime).state;
          musicTime = current
            ? musicTime + current.song.ms - current.progress
            : 0;
          controls.skip = false;
        }
        const { state, queue } = playbackAt(songs, musicTime);
        if (state) state.playing = !controls.paused;
        const point =
          plan.points[Math.floor(fraction * (plan.points.length - 1))];
        record(trip.parts, point, state, Date.now());
        save(trip);
        setPlayer(state);
        setQueue(queue);
        setEta(plan.ms - elapsed);
        setRemaining({
          ...progress(plan, point, true).remaining,
          ms: plan.ms - elapsed,
        });
        if (fraction >= 1) {
          clearInterval(timer);
          finish();
        }
        elapsed = Math.min(plan.ms, elapsed + 15000);
        if (!controls.paused) musicTime += 15000;
      }
      const timer = setInterval(simulate, 450);
      simulate();
      return () => clearInterval(timer);
    }

    let fix: Point = plan.origin,
      at = 0,
      lastRoute = 0,
      active = plan;
    let leftFinishArea = meters(plan.origin, end) > 60;
    let updating = false,
      reading = false,
      previous = "",
      lastQueue = 0;
    let subscription: Location.LocationSubscription | undefined;
    let musicTime = 0,
      lastSample = Date.now();
    async function reroute(point: Point) {
      updating = true;
      lastRoute = Date.now();
      try {
        const [next] = await route(point, end, trip.mode);
        if (stopped) return;
        setRemaining(next);
        active = next;
        setEta(next.ms);
        lastRoute = Date.now();
        setRoutingError(false);
      } catch {
        if (!stopped) setRoutingError(true);
      } finally {
        updating = false;
      }
    }
    async function samplePlayer() {
      if (stopped || reading || AppState.currentState !== "active") return;
      reading = true;
      try {
        let state: Playback | null = null;
        try {
          if (trip.simulated) {
            const now = Date.now();
            const controls = demoPlayer.current;
            if (!controls.paused) musicTime += now - lastSample;
            lastSample = now;
            if (controls.skip) {
              const current = playbackAt(songs, musicTime).state;
              musicTime += current ? current.song.ms - current.progress : 0;
              controls.skip = false;
            }
            const sample = playbackAt(songs, musicTime);
            state = sample.state;
            if (state) state.playing = !controls.paused;
            setQueue(sample.queue);
          } else state = await spotify.playback();
          if (stopped) return;
          setWarning(
            state
              ? ""
              : trip.simulated
                ? "Sample playlist finished"
                : "Waiting for a Spotify track",
          );
        } catch (e) {
          if (stopped) return;
          setWarning("Playback unavailable. Recording GPS only.");
        }
        setPlayer(state);
        const now = Date.now();
        const valid = now - at < 15000;
        setGps(valid);
        if (valid) {
          record(trip.parts, fix, state, now);
          save(trip);
          const distanceToFinish = meters(fix, end);
          if (distanceToFinish > 60) leftFinishArea = true;
          if (
            leftFinishArea &&
            distanceToFinish < (trip.mode === "WALK" ? 20 : 35)
          ) {
            stopped = true;
            finish();
            return;
          }
          const projected = progress(active, fix);
          if (projected.offset > 65) {
            if (Platform.OS === "web" || communityMap) setRoutingError(true);
            else if (!updating && now - lastRoute >= 20000) void reroute(fix);
          } else {
            setRemaining(projected.remaining);
            setEta(Math.max(1000, projected.remaining.ms));
            setRoutingError(false);
          }
        }
        const id = state?.song.id ?? "";
        if (!trip.simulated && (id !== previous || now - lastQueue > 20000)) {
          previous = id;
          lastQueue = now;
          setQueue([]);
          if (id) {
            try {
              const next = await spotify.queue();
              if (!stopped) setQueue(next);
            } catch {
              if (!stopped)
                setWarning(
                  "Queue unavailable. Only the current track is known.",
                );
            }
          }
        }
      } catch {
        if (!stopped)
          setWarning(
            "Could not save the latest location. Check device storage.",
          );
      } finally {
        reading = false;
      }
    }
    if (Platform.OS === "web") {
      const id = navigator.geolocation.watchPosition(
        ({ coords, timestamp }) => {
          if (stopped || coords.accuracy > 50) return;
          fix = { latitude: coords.latitude, longitude: coords.longitude };
          at = timestamp;
          if (!trip.parts.length) void samplePlayer();
        },
        () => {
          at = 0;
          setGps(false);
        },
        { maximumAge: 0, enableHighAccuracy: true, timeout: 15000 },
      );
      subscription = { remove: () => navigator.geolocation.clearWatch(id) };
    } else
      Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 2500,
          distanceInterval: 1,
        },
        (location) => {
          if (stopped || (location.coords.accuracy ?? 100) > 50) return;
          const { latitude, longitude } = location.coords;
          fix = { latitude, longitude };
          at = location.timestamp;
          if (!subscription || !trip.parts.length) void samplePlayer();
        },
        () => {
          if (stopped) return;
          at = 0;
          setGps(false);
        },
      )
        .then((sub) => {
          if (stopped) sub.remove();
          else subscription = sub;
        })
        .catch(() => setGps(false));
    const timer = setInterval(samplePlayer, trip.simulated ? 1000 : 5000);
    return () => {
      stopped = true;
      subscription?.remove();
      clearInterval(timer);
    };
  }, [trip, plan, songs, finish]);
  return {
    remaining,
    eta,
    player,
    queue,
    sampleAction,
    count: countSongs(eta, player, queue),
    warning:
      !trip.demo && !gps
        ? "Waiting for an accurate GPS fix"
        : routingError
          ? Platform.OS === "web" || communityMap
            ? "Off route. Return to the path for an updated estimate."
            : "Route refresh failed. ETA may be stale."
          : warning,
  };
}
