import { useCallback, useEffect, useState } from "react";
import { Alert, Platform } from "react-native";
import Constants from "expo-constants";
import type { Mode, Route, Song, Source, Trip, Point } from "./types";
import { openRoute } from "./openRoute.mjs";
import type { Session } from "./useJourney";
import * as music from "./spotify";
import { randomUUID } from "expo-crypto";
import type { SavedRoute } from "./types";
import { bookmarks, temporaryBookmarks } from "./storage";
import { fromTrip, sampleSources, sampleSelection } from "./savedRoutes.mjs";
import {
  demoRoute,
  history,
  locate,
  remove,
  route,
  sample,
  save,
} from "./trips";

type Page =
  | "home"
  | "pilot"
  | "library"
  | "preview"
  | "live"
  | "history"
  | "detail"
  | "settings"
  | "routes"
  | "route";
export type Plan = {
  routes: Route[];
  songs: Song[];
  name: string;
  demo: boolean;
  savedId?: string;
};
const web = Platform.OS === "web";
function routeId() {
  // Sample identifiers are local labels, not authentication tokens.
  return web && !globalThis.crypto?.randomUUID
    ? "demo-" + Date.now() + "-" + Math.random().toString(36).slice(2)
    : randomUUID();
}
export function useTrack() {
  const [page, go] = useState<Page>("home");
  const [mode, setMode] = useState<Mode>("WALK");
  const [destination, setDestination] = useState("");
  const [linked, setLinked] = useState(false);
  const [client, setClient] = useState(
    process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID || "",
  );
  const [origin, setOrigin] = useState<Point>();
  const [pin, setPin] = useState<Point>();
  const [place, setPlace] = useState("");
  const [source, setSource] = useState<Source>(music.liked);
  const [sources, setSources] = useState<Source[]>([]);
  const [plan, setPlan] = useState<Plan>();
  const [choice, chooseRoute] = useState(0);
  const [returnPage, setReturn] = useState<Page>("home");
  const [routes, setRoutes] = useState<SavedRoute[]>(bookmarks.all);
  const [editing, setEditing] = useState<SavedRoute>();
  const [draftFrom, setDraftFrom] = useState<Page>("preview");
  const stored = routes.some((r) => r.id === editing?.id);
  const back =
    page === "library"
      ? returnPage
      : page === "detail"
        ? "history"
        : page === "route"
          ? stored
            ? "routes"
            : draftFrom
          : "home";
  const [session, setSession] = useState<Session>();
  const [saved, setSaved] = useState<Trip[]>(history);
  const [detail, setDetail] = useState<Trip>();
  const [busy, setBusy] = useState("");
  useEffect(() => {
    if (web && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((permission) => {
          if (permission.state === "granted")
            return locate().then((point) => setOrigin((old) => old ?? point));
        })
        .catch(() => {});
    }
    music
      .connected()
      .then((ok) => {
        setLinked(ok);
        if (web && ok) {
          try {
            const draft = JSON.parse(
              sessionStorage.getItem("track.plan") || "null",
            );
            if (draft && Date.now() - draft.time < 600000) {
              setMode(draft.mode);
              setPin(draft.pin);
              setPlace(draft.place);
            }
          } catch {}
          go("home");
        }
        if (web) {
          try {
            sessionStorage.removeItem("track.plan");
          } catch {}
        }
      })
      .catch((err) => {
        setLinked(false);
        if (web) {
          go("pilot");
          window.alert(err.message);
        }
      });
  }, []);
  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    try {
      await action();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Please try again.";
      if (web) window.alert(message);
      else Alert.alert("Track", message);
    } finally {
      setBusy("");
    }
  }
  async function connect() {
    if (!linked) {
      if (web)
        throw Error("Open Spotify + GPS on Plan and connect Spotify first.");
      await music.login();
      setLinked(true);
    }
  }
  function persist(entry: SavedRoute) {
    setRoutes(bookmarks.put(entry));
    setEditing(entry);
  }
  const edit = (entry: SavedRoute) => {
    setEditing(entry);
    go("route");
  };
  const bookmark = () =>
    run("Opening route", async () => {
      if (page === "detail" && detail) {
        setDraftFrom("detail");
        edit({
          id: routeId(),
          name: detail.name,
          route: fromTrip(detail),
          mode: detail.mode,
          demo: detail.demo,
          playlist: null,
        });
      } else if (plan) {
        if (plan.savedId && editing) return edit(editing);
        setDraftFrom("preview");
        edit({
          id: routeId(),
          name: plan.name,
          route: plan.routes[choice],
          mode,
          demo: plan.demo,
          playlist: plan.demo ? sampleSources[0] : source,
        });
      }
    });
  const saveRoute = () =>
    run("Saving route", async () => {
      if (!editing?.name.trim()) throw Error("Enter a route name.");
      persist({ ...editing, name: editing.name.trim() });
      go("routes");
    });
  const forget = () =>
    run("Removing route", async () => {
      if (!editing) return;
      setRoutes(bookmarks.remove(editing.id));
      setEditing(undefined);
      setPlan(undefined);
      go("routes");
    });
  const reuse = () =>
    run("Loading route", async () => {
      if (!editing) return;
      const { id, route: path, demo, playlist, name, mode: travel } = editing;
      if (!demo) await connect();
      const songs = demo
        ? sampleSelection(playlist, sample)
        : await music.selection(playlist ?? music.liked, path.ms);
      setMode(travel);
      chooseRoute(0);
      setPlan({ savedId: id, routes: [path], name, demo, songs });
      go("preview");
    });
  const library = () =>
    run("Opening Spotify", async () => {
      if (
        (page === "route" && editing?.demo) ||
        (page === "preview" && plan?.demo)
      ) {
        setSources(sampleSources);
      } else {
        await connect();
        setSources(await music.library());
      }
      setReturn(page === "settings" ? "home" : page);
      go("library");
    });
  const unlink = () =>
    run("Disconnecting", async () => {
      await music.disconnect();
      setLinked(false);
      setSource(music.liked);
      setSources([]);
      setOrigin(undefined);
      setPin(undefined);
      setPlan(undefined);
    });
  const preview = (demo = false) =>
    run("Planning your trip", async () => {
      chooseRoute(0);
      if (demo)
        setPlan({
          routes: demoRoute(mode),
          name: web && destination.trim() ? destination.trim() : "Hill Gardens",
          songs: sample,
          demo,
        });
      else if (web) {
        if (!origin || !pin) throw Error("Choose a destination on the map.");
        await connect();
        const directions = await openRoute(origin, pin, mode);
        const songs = await music.selection(
          source,
          Math.max(...directions.map((r: Route) => r.ms)),
        );
        setPlan({
          routes: directions,
          name: place.trim() || "Pinned destination",
          songs,
          demo: false,
        });
      } else {
        const name = destination.trim();
        if (!name)
          throw Error("Enter a destination with a city or street address.");
        const extra = Constants.expoConfig?.extra;
        if (
          !extra?.[Platform.OS === "ios" ? "iosMaps" : "androidMaps"] ||
          !process.env.EXPO_PUBLIC_ROUTE_URL
        )
          throw Error(
            "Configure Google Maps and the route server in .env and rebuild. You can try a sample trip now.",
          );
        await connect();
        const directions = await route(await locate(), name, mode);
        const songs = await music.selection(
          source,
          Math.max(...directions.map((d) => d.ms)),
        );
        setPlan({ routes: directions, name, songs, demo });
      }
      go("preview");
    });
  const begin = () =>
    run("Starting your trip", async () => {
      if (!plan) return;
      if (plan.savedId && !plan.demo) await locate();
      if (!plan.demo) await music.start(plan.songs);
      const trip: Trip = {
        id: Date.now(),
        mode,
        name: plan.name,
        demo: plan.demo,
        parts: [],
      };
      setSession({ trip, plan: plan.routes[choice], songs: plan.songs });
      go("live");
    });
  const finish = useCallback(() => {
    if (!session) return;
    const { trip } = session;
    trip.finished = Date.now();
    if (trip.parts.length) {
      try {
        save(trip);
        setSaved(history());
      } catch {
        Alert.alert(
          "Storage unavailable",
          "The last part of your trip may not have been saved.",
        );
      }
      setDetail(trip);
      go("detail");
    } else {
      Alert.alert(
        "No positions recorded",
        "Track needs an accurate GPS fix to save a trip.",
      );
      go("home");
    }
    setSession(undefined);
  }, [session]);
  function erase(trip: Trip) {
    const eraseConfirmed = () => {
      remove(trip.id);
      setSaved(history());
      setDetail(undefined);
      go("history");
    };
    if (web) {
      if (window.confirm("Delete this trip and its listening history?"))
        eraseConfirmed();
      return;
    }
    Alert.alert(
      "Delete this trip?",
      "This removes its route and listening history from Track.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: eraseConfirmed,
        },
      ],
    );
  }
  return {
    client,
    setClient,
    origin,
    pin,
    setPin,
    place,
    setPlace,
    authorize: () =>
      run("Connecting to Spotify", async () => {
        await music.login(client);
        if (web)
          sessionStorage.setItem(
            "track.plan",
            JSON.stringify({ mode, pin, place, time: Date.now() }),
          );
      }),
    findStart: () =>
      run("Locating start", async () => {
        const point = await locate();
        setOrigin(point);
      }),
    temporary: temporaryBookmarks(),
    page,
    go,
    busy,
    linked,
    library,
    unlink,
    source,
    sources,
    choice,
    chooseRoute,
    routes,
    editing,
    stored,
    back,
    edit,
    bookmark,
    saveRoute,
    reuse,
    forget,
    rename: (name: string) => editing && setEditing({ ...editing, name }),
    clear: () =>
      run("Clearing playlist", async () => {
        if (!editing) return;
        const next = { ...editing, playlist: null };
        if (stored) persist(next);
        else setEditing(next);
      }),
    isSampleLibrary:
      returnPage === "route"
        ? editing?.demo
        : returnPage === "preview" && plan?.demo,
    selectedId:
      returnPage === "route"
        ? editing?.playlist?.id
        : returnPage === "preview" && plan?.savedId
          ? editing?.playlist?.id
          : source.id,
    choose: (item: Source) =>
      run("Loading songs", async () => {
        if (returnPage === "route" && editing) {
          const updated = { ...editing, playlist: item };
          if (stored) persist(updated);
          else setEditing(updated);
        } else if (returnPage === "preview" && plan) {
          const songs = plan.demo
            ? sampleSelection(item, sample)
            : await music.selection(
                item,
                Math.max(...plan.routes.map((r) => r.ms)),
              );
          if (plan.savedId && editing) persist({ ...editing, playlist: item });
          else setSource(item);
          setPlan({ ...plan, songs });
        } else setSource(item);
        go(returnPage);
      }),
    mode,
    setMode,
    destination,
    setDestination,
    preview,
    plan,
    begin,
    session,
    finish,
    saved,
    detail,
    erase,
    open: (trip: Trip) => {
      setDetail(trip);
      go("detail");
    },
  };
}
