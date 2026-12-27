import { googlePreview } from "./mapProvider";
import { googleRoute } from "./trips";
import type { DeviceChoice } from "./DevicePicker";
import { useCallback, useEffect, useState } from "react";
import { Alert, Platform } from "react-native";
import Constants from "expo-constants";
import { communityMap } from "./mapProvider";
import type { Mode, Route, Song, Source, Trip, Point } from "./types";
import { openRoute } from "./openRoute.mjs";
import type { Session } from "./useJourney";
import * as music from "./spotify";
import { randomUUID } from "expo-crypto";
import type { SavedRoute } from "./types";
import {
  clearRecords,
  storeCredential,
  bookmarks,
  temporaryBookmarks,
  welcomeSeen,
} from "./storage";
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
  | "welcome"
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
  simulated?: boolean;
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
  const [page, go] = useState<Page>(() => (googlePreview || welcomeSeen() ? "home" : "welcome"));
  const [mode, setMode] = useState<Mode>("WALK");
  const [destination, setDestination] = useState("");
  const [loginError,setLoginError]=useState("");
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
  const [deviceChoice, setDeviceChoice] = useState<DeviceChoice>();
  const [playingOn, setPlayingOn] = useState("");
  function chooseDevice(devices: music.Device[]) {
    return new Promise<music.Device | "retry" | null>((resolve) =>
      setDeviceChoice({
        devices,
        resolve: (value) => {
          setDeviceChoice(undefined);
          resolve(value);
        },
      }),
    );
  }
  const [busy, setBusy] = useState("");

  useEffect(() => {
    music
      .connected()
      .then((ok) => {
        setLinked(ok);
        if (web && ok) {
          go((current) => (current === "pilot" ? "home" : current));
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
          if(googlePreview)setLoginError(err.message);else window.alert(err.message);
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
      if (web) throw Error("Tap Play on the map and connect Spotify first.");
      await music.login(client);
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
          simulated: detail.simulated,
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
          simulated: plan.simulated,
          playlist: plan.demo || plan.simulated ? sampleSources[0] : source,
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
      const simulated = editing.simulated;
      if (!demo && !simulated) await connect();
      const songs =
        demo || simulated
          ? sampleSelection(playlist, sample)
          : await music.selection(playlist ?? music.liked, path.ms);
      setMode(travel);
      chooseRoute(0);
      setPlan({ savedId: id, routes: [path], name, demo, simulated, songs });
      go("preview");
    });
  const library = () =>
    run("Opening Spotify", async () => {
      if (
        (page === "route" && (editing?.demo || editing?.simulated)) ||
        (page === "preview" && (plan?.demo || plan?.simulated))
      ) {
        setSources(sampleSources);
      } else {
        await connect();
        setSources(await music.library());
      }
      setReturn(page === "settings" ? "home" : page);
      go("library");
    });
  const [code, setCode] = useState("");
  function confirmClear(disconnect = false) {
    const message =
      (disconnect ? "Disconnect Spotify and delete" : "Delete") +
      " all Track trips, listening history and saved routes on this device?";
    const action = () =>
      run("Clearing private data", async () => {
        if (disconnect) {
          await music.disconnect();
          setLinked(false);
        }
        setPlayingOn("");
        setSource(music.liked);
        setSources([]);
        setOrigin(undefined);
        setPin(undefined);
        setPlan(undefined);
        setEditing(undefined);
        setDetail(undefined);
        setDestination("");
        setPlace("");
        setCode("");
        setRoutes([]);
        setSaved([]);
        clearRecords();
        if(web&&disconnect&&googlePreview&&(window as any).trackTestCall)location.replace(location.pathname);
      });
    if (web) {
      if (window.confirm(message)) void action();
    } else
      Alert.alert("Clear Track data", message, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: action },
      ]);
  }
  const preview = (demo = false, playNow = false) =>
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
        if (
          !window.confirm(
            googlePreview ? "Send your start and destination to Google through this private preview? Check the suggested route before leaving. Walking routes may lack sidewalks or paths." : "Share approximate start and destination with routing.openstreetmap.de? It logs both points, rounded to about 100 metres. Routes may start or end on a nearby street. Cancel to keep them private.",
          )
        )
          return;
        const directions = googlePreview ? await googleRoute(origin,pin,mode) : await openRoute(origin, pin, mode);
        const songs = await music.selection(
          source,
          Math.max(...directions.map((r: Route) => r.ms)),
        );
        const planned: Plan = {
          routes: directions,
          name: place.trim() || "Pinned destination",
          songs,
          demo: false,
        };
        setPlan(planned);
        if (playNow) {
          await startTrip(planned, 0);
          return;
        }
      } else if (communityMap) {
        if (!origin || !pin)
          throw Error("Use my location and tap a destination on the map.");
        const approved = await new Promise<boolean>((resolve) =>
          Alert.alert(
            "Preview this route?",
            "The community router at routing.openstreetmap.de logs both points, rounded to about 100 metres. Only use public test locations.",
            [
              {
                text: "Cancel",
                style: "cancel",
                onPress: () => resolve(false),
              },
              { text: "Preview", onPress: () => resolve(true) },
            ],
            { cancelable: false },
          ),
        );
        if (!approved) return;
        const routes = await openRoute(origin, pin, mode);
        const songs = linked
          ? await music.selection(
              source,
              Math.max(...routes.map((r: Route) => r.ms)),
            )
          : sample;
        setPlan({
          routes,
          name: "Pinned destination",
          songs,
          demo: false,
          simulated: !linked,
        });
      } else {
        const name = pin ? "Pinned destination" : destination.trim();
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
        const start = await locate();
        setOrigin(start);
        const directions = await route(start, pin ?? name, mode);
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
      if (plan) await startTrip(plan, choice);
    });
  const play = () => {
    if (!linked) {
      go("pilot");
      return;
    }
    if (origin && pin) return preview(false, true);
    return run("Opening Spotify", async () => {
      const songs = await music.selection(source, 0);
      const device = await music.start(songs, chooseDevice);
      if (device) setPlayingOn(device.name);
    });
  };
  async function startTrip(plan: Plan, choice: number) {
    if (plan.savedId && !plan.demo) await locate();
    if (!plan.demo && !plan.simulated) {
      const device = await music.start(plan.songs, chooseDevice);
      if (!device) return;
      setPlayingOn("");
    }
    const trip: Trip = {
      id: Date.now(),
      mode,
      name: plan.name,
      demo: plan.demo,
      simulated: plan.simulated,
      parts: [],
    };
    setSession({ trip, plan: plan.routes[choice], songs: plan.songs });
    go("live");
  }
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
    loginError,
    authorize: () =>
      run("Connecting to Spotify", async () => {
        setLoginError("");
        try{await music.login(client)}catch(e){if(!googlePreview)throw e;setLoginError(e instanceof Error?e.message:"Please sign in again.");go("pilot")}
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
    unlink: () => confirmClear(true),
    clearData: () => confirmClear(),
    code,
    setCode,
    saveCode: () =>
      run("Saving code", async () => {
        storeCredential(code.trim());
        setCode("");
        Alert.alert("Route access code saved");
      }),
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
        ? editing?.demo || editing?.simulated
        : returnPage === "preview" && (plan?.demo || plan?.simulated),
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
          const songs =
            plan.demo || plan.simulated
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
    play,
    deviceChoice,
    playingOn,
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
