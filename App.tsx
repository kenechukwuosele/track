import DevicePicker from "./DevicePicker";
import { Preview, Live } from "./Directions";
import { useFonts } from "expo-font";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useTrack } from "./useTrack";
import { Session, useJourney } from "./useJourney";
import JourneyMap, { color } from "./JourneyMap";
import MapHome from "./MapHome";
import AndroidPlanner from "./AndroidPlanner";
import { communityMap } from "./mapProvider";
import { control } from "./spotify";
import { countSongs, playbackAt } from "./journey.mjs";
import type { Trip, Song } from "./types";

import SampleMap from "./SampleMap";
import { demoRoute, sample } from "./trips";
import { segments } from "./geometry.mjs";
import { markWelcomeSeen } from "./storage";

type Glyph = React.ComponentProps<typeof Icon>["name"];
const web = Platform.OS === "web";
const offlineDemo = web && process.env.EXPO_PUBLIC_TRACK_OFFLINE === "1";
const ink = "#191922",
  accent = "#008d46",
  paper = "#F7F7F4";
const duration = (ms: number) => Math.ceil(ms / 60000) + " min";
const distance = (m: number) =>
  m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(1) + " km";
const clock = (t: number) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const date = (t: number) =>
  new Date(t).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const label = (n: string | null) =>
  n === null
    ? "Waiting for music"
    : n === "0"
      ? "You’ve arrived"
      : n + " song" + (n === "1" ? "" : "s") + " away";
const tripInfo = (t: Trip) =>
  [
    t.simulated ? "GPS · Simulated music" : t.demo ? "Sample" : null,
    t.mode === "WALK" ? "Walk" : "Drive",
    clock(t.id),
    t.finished ? clock(t.finished) : "Interrupted",
  ]
    .filter(Boolean)
    .join("  ·  ");
function Button({
  title,
  onPress,
  icon,
  quiet = false,
}: {
  title: string;
  onPress: () => void;
  icon?: Glyph;
  quiet?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        quiet && s.light,
        pressed && { opacity: 0.65 },
      ]}
    >
      {icon && <Icon name={icon} size={20} color={quiet ? ink : "white"} />}
      <Text
        style={[
          s.bold,
          web && { flexShrink: 1, textAlign: "center" },
          { color: quiet ? ink : "white" },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
function Row({
  title,
  subtitle,
  icon,
  onPress,
  tint = accent,
  active = false,
}: {
  title: string;
  subtitle?: string;
  icon: Glyph;
  onPress?: () => void;
  tint?: string;
  active?: boolean;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[s.row, active && s.chosen]}
    >
      <View style={[s.tile, { backgroundColor: tint + "18" }]}>
        <Icon name={icon} color={tint} size={22} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.bold} numberOfLines={2}>
          {title}
        </Text>
        {subtitle && <Text style={s.sub}>{subtitle}</Text>}
      </View>
      {onPress && (
        <Icon
          name={active ? "checkmark" : "chevron-forward"}
          size={18}
          color={active ? accent : "#81818A"}
        />
      )}
    </Pressable>
  );
}
function SongRow({ song, demo }: { song: Song; demo: boolean }) {
  return (
    <Row
      title={song.title}
      subtitle={
        song.artist +
        "  ·  " +
        Math.floor(song.ms / 60000) +
        ":" +
        String(Math.floor(song.ms / 1000) % 60).padStart(2, "0")
      }
      icon="musical-notes"
      onPress={demo ? undefined : () => openSong(song)}
    />
  );
}
function openSong(song: Song) {
  Linking.openURL(
    "https://open.spotify.com/track/" + encodeURIComponent(song.id),
  ).catch(() => Alert.alert("Could not open Spotify"));
}
function Review({
  trip,
  erase,
  bookmark,
}: {
  trip: Trip;
  erase: () => void;
  bookmark: () => void;
}) {
  const [selected, select] = useState<number>();
  const song = selected == null ? null : trip.parts[selected].song;
  return (
    <>
      <Text style={s.title}>{trip.name}</Text>
      <Text style={s.sub}>
        {date(trip.id)}
        {"\n"}
        {tripInfo(trip)}
      </Text>
      <View style={s.map}>
        <JourneyMap demo={trip.demo} parts={trip.parts} selected={selected} />
      </View>
      <Button
        title="Save as route"
        quiet
        icon="bookmark-outline"
        onPress={bookmark}
      />
      <Text style={s.bold}>Along the way</Text>
      <Text style={s.sub}>Select a section to see where you heard it.</Text>
      {song && !trip.demo && !trip.simulated && (
        <Button title="Open in Spotify" quiet onPress={() => openSong(song)} />
      )}
      {trip.parts.map((p, i) => (
        <Row
          key={i}
          active={selected === i}
          tint={color(p, i)}
          title={p.song?.title ?? "No confirmed playback"}
          icon={p.song ? "musical-note" : "volume-mute"}
          subtitle={clock(p.start) + (p.song ? "  ·  " + p.song.artist : "")}
          onPress={() => select(selected === i ? undefined : i)}
        />
      ))}
      <Button title="Delete trip" quiet onPress={erase} />
    </>
  );
}

type TrackProps = { t: ReturnType<typeof useTrack> };
function TravelMode({ t }: TrackProps) {
  return (
    <View style={s.switch}>
      {(["WALK", "DRIVE"] as const).map((m) => (
        <Pressable
          key={m}
          accessibilityRole="button"
          accessibilityState={{ selected: t.mode === m }}
          style={[s.option, t.mode === m && s.on]}
          onPress={() => t.setMode(m)}
        >
          <Icon
            name={m === "WALK" ? "walk" : "car"}
            size={21}
            color={t.mode === m ? accent : ink}
          />
          <Text style={[s.bold, t.mode === m && { color: accent }]}>
            {m === "WALK" ? "Walk" : "Drive"}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
function Welcome({ t }: TrackProps) {
  const route = demoRoute(t.mode)[0];
  const { state, queue } = playbackAt(sample, 0);
  const pieces = segments(route, state, queue, true);
  const finish = (action: "home" | "sample" | "live") => {
    markWelcomeSeen();
    if (action === "sample") return t.preview(true);
    t.go(action === "live" && web && !t.linked ? "pilot" : "home");
  };
  return (
    <SafeAreaView
      edges={web ? [] : undefined}
      style={{ flex: 1, backgroundColor: paper }}
    >
      <StatusBar barStyle="dark-content" />
      <ScrollView
        nativeID="track-scroll"
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
      >
        <View
          style={[
            s.body,
            { width: "100%", maxWidth: 460, alignSelf: "center", gap: 12 },
          ]}
        >
          <View style={[s.brand, { justifyContent: "space-between" }]}>
            <View style={s.brand}>
              <Icon name="pulse" color={accent} size={30} />
              <Text style={s.logo}>Track</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => (offlineDemo ? t.go("history") : finish("home"))}
              style={s.touch}
            >
              <Text style={s.sub}>{offlineDemo ? "History" : "Skip"}</Text>
            </Pressable>
          </View>
          <Text
            accessibilityRole="header"
            style={[
              s.hero,
              { fontSize: 35, lineHeight: 39, letterSpacing: -1.4 },
            ]}
          >
            How many songs{"\n"}away?
          </Text>
          <Text style={s.sub}>
            Track uses your trip time and playlist to estimate how many songs
            you’ll hear before you arrive.
          </Text>
          <View
            style={{ borderRadius: 22, overflow: "hidden", height: 220 }}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
          >
            <View
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 286,
              }}
            >
              <SampleMap
                plan={route.points}
                parts={[]}
                pieces={pieces}
                drive={t.mode === "DRIVE"}
              />
            </View>
          </View>
          <View
            style={[
              s.brand,
              { justifyContent: "space-between", flexWrap: "wrap" },
            ]}
          >
            <Text style={s.bold}>Hill Gardens</Text>
            <Text
              accessibilityLiveRegion="polite"
              style={[s.bold, { color: "#00753b" }]}
            >
              {duration(route.ms)} · {label(countSongs(route.ms, state, queue))}
            </Text>
          </View>
          <TravelMode t={t} />
          <Button
            title="Try a silent trip"
            icon="play-circle-outline"
            onPress={() => finish("sample")}
          />
          <Text style={[s.sub, { textAlign: "center", marginTop: -5 }]}>
            {offlineDemo
              ? "Offline demo · No GPS or Spotify"
              : "No sign-in or location needed."}
          </Text>
          {offlineDemo ? (
            <>
              <Button
                quiet
                title="Saved routes"
                icon="bookmark-outline"
                onPress={() => t.go("routes")}
              />
              <Text style={[s.sub, { textAlign: "center" }]}>
                {web
                  ? "Live bookmarks and history expire on reload. Sample bookmarks stay in this browser."
                  : t.temporary
                    ? "Trips and routes last for this session."
                    : "Trips and routes are encrypted on this device."}
              </Text>
            </>
          ) : (
            <>
              <Button
                quiet
                title="Plan my own trip"
                icon="navigate-outline"
                onPress={() => finish("live")}
              />
              <Text style={[s.sub, { textAlign: "center", marginTop: -5 }]}>
                {communityMap
                  ? "Try GPS with simulated music or connect Spotify Premium."
                  : "Uses Spotify Premium and GPS. Keep Track open during your trip."}
              </Text>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
function Track() {
  const t = useTrack();
  return <><TrackScreen t={t}/><DevicePicker choice={t.deviceChoice}/></>
}
function TrackScreen({t}:{t:ReturnType<typeof useTrack>}){
  const { page, go, plan } = t;
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page === "home" || page === "welcome") return false;
      if (page === "live") {
        Alert.alert(
          "Finish this trip?",
          "End recording and open trip history.",
          [
            { text: "Keep going", style: "cancel" },
            { text: "Finish", onPress: t.finish },
          ],
        );
      } else if (!t.busy) go(t.back);
      return true;
    });
    return () => handler.remove();
  }, [page, go, t.back, t.busy, t.finish]);
  React.useEffect(() => {
    if (!offlineDemo) return;
    const back = (event: Event) => {
      if (page === "home" || page === "welcome") return;
      event.preventDefault();
      if (!t.busy && page !== "live") go(t.back);
      if (page === "live")
        window.alert("Use Exit to finish and save your trip.");
    };
    window.addEventListener("track-back", back);
    return () => window.removeEventListener("track-back", back);
  }, [page, go, t.busy, t.back]);
  if (offlineDemo && page === "home") return <Welcome t={t} />;
  if (page === "welcome") return <Welcome t={t} />;
  if (web && (page === "home" || page === "pilot")) return <MapHome t={t} />;
  const root = ["home", "history", "settings"].includes(page);
  if (page === "preview" && plan) return <Preview t={t} plan={plan} />;
  if (page === "live" && t.session)
    return <Live session={t.session} finish={t.finish} />;
  return (
    <SafeAreaView
      edges={web ? [] : undefined}
      style={{ flex: 1, backgroundColor: paper }}
    >
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View nativeID="track-header" style={s.header}>
          {root ? (
            <View style={s.brand}>
              <Icon name="pulse" color={accent} size={30} />
              <Text style={s.logo}>Track</Text>
            </View>
          ) : (
            <Pressable
              hitSlop={12}
              onPress={() => go(t.back)}
              style={[s.brand, web && s.touch]}
            >
              <Icon name="arrow-back" size={22} />
              <Text style={s.bold}>
                {page === "detail" ? "History" : "Back"}
              </Text>
            </Pressable>
          )}
          {root && !offlineDemo && (
            <Pressable
              accessibilityLabel="Settings"
              style={web && s.touch}
              onPress={() => go("settings")}
              hitSlop={10}
            >
              <Icon name="settings-outline" size={24} color={ink} />
            </Pressable>
          )}
        </View>
        <ScrollView
          nativeID="track-scroll"
          key={page}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
        >
          {page === "home" && (
            <>
              <Text nativeID="track-hero" style={s.hero}>
                How many songs{"\n"}away?
              </Text>
              <TravelMode t={t} />
              {Platform.OS === "android" && <AndroidPlanner t={t} />}
              {!communityMap && (
                <View style={s.card}>
                  <View style={s.input}>
                    <Icon name="locate" color={accent} size={21} />
                    <Text style={s.sub}>
                      {t.origin ? "GPS start found" : "Current location"}
                    </Text>
                  </View>
                  <View style={s.divider} />
                  <View style={s.input}>
                    <Icon name="location" color={ink} size={21} />
                    <TextInput
                      value={t.destination}
                      accessibilityLabel={"Destination"}
                      placeholder={t.pin ? "Pinned destination" : "Where to?"}
                      placeholderTextColor="#777680"
                      style={[s.bold, { flex: 1, minHeight: 50 }]}
                      onChangeText={(value) => {
                        t.setPin(undefined);
                        t.setDestination(value);
                      }}
                      returnKeyType="go"
                      onSubmitEditing={() => t.preview()}
                      maxLength={300}
                    />
                  </View>
                </View>
              )}
              <Row
                title="Saved routes"
                subtitle={
                  t.routes.length
                    ? t.routes.length + " saved on this device"
                    : "Save a path and its playlist"
                }
                icon="bookmark"
                onPress={() => go("routes")}
              />
              {
                <>
                  <Text style={s.kicker}>MUSIC</Text>
                  {communityMap && !t.linked && (
                    <Text style={s.sub}>Simulated music · GPS stays live</Text>
                  )}
                  {!communityMap || t.client || t.linked ? (
                    <Row
                      title={t.linked ? t.source.name : "Connect Spotify"}
                      subtitle={
                        t.linked
                          ? "Change playlist"
                          : "Choose a playlist or Liked Songs"
                      }
                      icon="musical-notes"
                      onPress={t.library}
                    />
                  ) : null}
                  <Button
                    title="Preview trip"
                    onPress={() => t.preview()}
                    icon="arrow-forward"
                  />
                  <Button
                    title="Try a silent sample trip"
                    quiet
                    onPress={() => t.preview(true)}
                    icon="map-outline"
                  />
                </>
              }
            </>
          )}
          {page === "settings" && (
            <>
              <Text style={s.title}>Settings</Text>
              <Button
                quiet
                icon="help-circle-outline"
                title="How Track works"
                onPress={() => go("welcome")}
              />
              {web ? (
                <>
                  <Text style={s.bold}>Browser preview</Text>
                  {process.env.EXPO_PUBLIC_GOOGLE_PREVIEW==="1"&&<Button quiet title="Privacy policy" onPress={()=>window.open("/privacy/","_blank","noopener,noreferrer")}/> }
                  <Text style={s.sub}>
                    Silent samples use fictional routes and music. Spotify + GPS
                    uses an available Spotify player and foreground location.
                    History lasts until you reload.{" "}
                    {t.temporary
                      ? "Storage is unavailable, so bookmarks also last only until reload."
                      : "Live bookmarks expire on reload. Sample bookmarks stay in this browser."}
                  </Text>
                  <Button
                    title={t.linked ? "Disconnect Spotify" : "Spotify + GPS"}
                    onPress={t.linked ? t.unlink : () => go("pilot")}
                  />
                </>
              ) : (
                <>
                  {!t.linked && !process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID && (
                    <>
                      <Text style={s.bold}>Spotify Premium</Text>
                      <Text style={s.sub}>Enter the public Client ID only. Never enter a client secret.</Text>
                      <TextInput
                        accessibilityLabel="Spotify client ID"
                        autoCorrect={false}
                        autoCapitalize="none"
                        placeholder="Spotify client ID"
                        value={t.client}
                        onChangeText={t.setClient}
                        style={s.input}
                      />
                    </>
                  )}
                  {!communityMap || t.client || t.linked ? (
                    <Row
                      title={
                        t.linked ? "Disconnect Spotify" : "Connect Spotify"
                      }
                      subtitle={
                        t.linked
                          ? "Disconnect and delete local trips and routes"
                          : "Requires Spotify Premium"
                      }
                      icon="musical-notes"
                      onPress={t.linked ? t.unlink : t.library}
                    />
                  ) : (
                    <Text style={s.sub}>
                      Spotify is not configured. Trips use simulated music.
                    </Text>
                  )}
                  {!communityMap && (
                    <>
                      <Text style={s.bold}>Private route server</Text>
                      <TextInput
                        accessibilityLabel="Route access code"
                        secureTextEntry
                        autoCorrect={false}
                        autoCapitalize="none"
                        placeholder="Route access code"
                        value={t.code}
                        onChangeText={t.setCode}
                        style={s.input}
                      />
                      <Button
                        quiet
                        title="Save access code"
                        onPress={t.saveCode}
                      />
                    </>
                  )}
                  <Text style={s.bold}>Location and listening history</Text>
                  <Text style={s.sub}>
                    {communityMap
                      ? "OpenStreetMap receives the visible map area. The community router logs approximate endpoints when you confirm a preview."
                      : "During live trips, Track sends your position and destination through the route server to Google."}{" "}
                    GPS samples and song details are{" "}
                    {t.temporary
                      ? "kept in memory only. Encrypted storage is unavailable."
                      : "encrypted on this device."}{" "}
                    You can delete trips in History.
                  </Text>
                  <Text style={s.bold}>While travelling</Text>
                  <Text style={s.sub}>
                    Keep Track open for recording. Set up before you drive. Turn
                    estimates are approximate. Follow posted signs.
                  </Text>
                </>
              )}
              <Button
                quiet
                title="Delete all trips and routes"
                onPress={t.clearData}
              />
              <Button title="Plan a trip" onPress={() => go("home")} />
            </>
          )}
          {page === "routes" && (
            <>
              <Text style={s.title}>Saved routes</Text>
              {t.temporary && (
                <Text accessibilityRole="alert" style={s.sub}>
                  Storage unavailable. Saved routes will be lost on reload.
                </Text>
              )}
              {!t.routes.length && (
                <>
                  <Text style={s.sub}>
                    Tap the bookmark on a route preview or save a trip from
                    History. Give each route its own playlist.
                  </Text>
                  <Button
                    title="Plan a trip"
                    icon="navigate"
                    onPress={() => go("home")}
                  />
                </>
              )}
              {t.routes.map((r) => (
                <Row
                  key={r.id}
                  title={r.name}
                  subtitle={[
                    r.simulated ? "Simulated music" : r.demo ? "Sample" : null,
                    distance(r.route.meters),
                    r.playlist?.name ?? "No playlist",
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                  icon={r.mode === "WALK" ? "walk" : "car"}
                  onPress={() => t.edit(r)}
                />
              ))}
            </>
          )}
          {page === "route" && t.editing && (
            <>
              <Text style={s.title}>
                {t.stored ? t.editing.name : "Save route"}
              </Text>
              {!t.stored && (
                <View style={s.card}>
                  <TextInput
                    accessibilityLabel="Route name"
                    placeholder="Name this route"
                    maxLength={100}
                    style={[s.bold, { minHeight: 55 }]}
                    value={t.editing.name}
                    onChangeText={t.rename}
                    returnKeyType={web ? "done" : undefined}
                    blurOnSubmit={web ? true : undefined}
                  />
                </View>
              )}
              <Text style={s.sub}>
                {t.editing.demo || t.editing.simulated
                  ? "Silent sample  ·  "
                  : ""}
                {t.editing.mode === "WALK" ? "Walk" : "Drive"} ·{" "}
                {distance(t.editing.route.meters)} ·{" "}
                {duration(t.editing.route.ms)}
              </Text>
              <View style={s.map}>
                <JourneyMap
                  demo={t.editing.demo}
                  drive={t.editing.mode === "DRIVE"}
                  plan={t.editing.route.points}
                  parts={[]}
                />
              </View>
              <Text style={s.kicker}>ROUTE PLAYLIST</Text>
              <Row
                title={t.editing.playlist?.name ?? "Choose playlist"}
                subtitle={
                  t.editing.playlist
                    ? "Change playlist"
                    : t.editing.demo || t.editing.simulated
                      ? "Defaults to Riverside"
                      : "Defaults to Liked Songs"
                }
                icon="musical-notes"
                onPress={t.library}
              />
              {t.editing.playlist && (
                <Pressable
                  onPress={t.clear}
                  hitSlop={6}
                  style={[{ alignSelf: "flex-end" }, web && s.touch]}
                >
                  <Text style={[s.bold, { color: accent }]}>
                    Clear playlist
                  </Text>
                </Pressable>
              )}
              {t.stored ? (
                <>
                  <Button title="Use route" icon="navigate" onPress={t.reuse} />
                  <Button
                    title="Remove saved route"
                    quiet
                    onPress={() => {
                      if (Platform.OS === "web") {
                        if (window.confirm("Remove this saved route?"))
                          void t.forget();
                        return;
                      }
                      Alert.alert(
                        "Remove saved route?",
                        "Your trip history and Spotify playlist will stay intact.",
                        [
                          { text: "Cancel" },
                          {
                            text: "Remove",
                            style: "destructive",
                            onPress: t.forget,
                          },
                        ],
                      );
                    }}
                  />
                </>
              ) : (
                <Button
                  title="Save route"
                  icon="bookmark"
                  onPress={t.saveRoute}
                />
              )}
            </>
          )}
          {page === "library" && (
            <>
              <Text style={s.title}>
                {t.isSampleLibrary
                  ? "Sample playlists"
                  : "Your Spotify library"}
              </Text>
              {t.sources.map((item) => (
                <Row
                  key={item.id}
                  icon={item.id === "liked" ? "heart" : "albums"}
                  title={item.name}
                  active={t.selectedId === item.id}
                  onPress={() => t.choose(item)}
                />
              ))}
            </>
          )}
          {page === "history" && (
            <>
              <Text style={s.title}>Trip history</Text>
              {!t.saved.length && (
                <>
                  <Text style={s.sub}>
                    Your routes and songs will appear here after your first
                    trip.
                  </Text>
                  <Button title="Plan a trip" onPress={() => go("home")} />
                </>
              )}
              {t.saved.map((trip, i) => (
                <React.Fragment key={trip.id}>
                  {(!i || date(t.saved[i - 1].id) !== date(trip.id)) && (
                    <Text style={s.kicker}>{date(trip.id)}</Text>
                  )}
                  <Row
                    title={trip.name}
                    subtitle={tripInfo(trip)}
                    icon={trip.mode === "WALK" ? "walk" : "car"}
                    onPress={() => t.open(trip)}
                  />
                </React.Fragment>
              ))}
            </>
          )}
          {page === "detail" && t.detail && (
            <Review
              trip={t.detail}
              erase={() => t.erase(t.detail!)}
              bookmark={t.bookmark}
            />
          )}
        </ScrollView>
        {root && (
          <View nativeID="track-nav" style={s.nav}>
            {(["home", "history"] as const).map((p) => (
              <Pressable key={p} style={s.option} onPress={() => go(p)}>
                <Icon
                  name={p === "home" ? "navigate" : "time"}
                  color={page === p ? accent : ink}
                  size={22}
                />
                <Text style={[s.bold, page === p && { color: accent }]}>
                  {p === "home" ? "Plan" : "History"}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
      <Modal transparent visible={!!t.busy}>
        <View style={s.loading}>
          <ActivityIndicator color={accent} size="large" />
          <Text style={s.bold}>{t.busy}</Text>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
export default function App() {
  const [ready, error] = useFonts({
    Medium: require("@expo-google-fonts/poppins/500Medium/Poppins_500Medium.ttf"),
    Semi: require("@expo-google-fonts/poppins/600SemiBold/Poppins_600SemiBold.ttf"),
    Bold: require("@expo-google-fonts/poppins/700Bold/Poppins_700Bold.ttf"),
  });
  if (!ready && !error) return null;
  return (
    <SafeAreaProvider>
      <Track />
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  touch: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    paddingHorizontal: 22,
    paddingVertical: web ? 7 : 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brand: { flexDirection: "row", gap: 7, alignItems: "center" },
  logo: { fontWeight: "900", letterSpacing: -1, fontSize: 26, color: ink },
  body: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 14,
    ...(web
      ? { maxWidth: 620, width: "100%" as const, alignSelf: "center" as const }
      : {}),
  },
  hero: {
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: -1.9,
    color: ink,
    fontFamily: "Bold",
    marginBottom: 4,
  },
  title: { fontSize: 32, letterSpacing: -1, color: ink, fontFamily: "Bold" },
  bold: { fontSize: 16, fontFamily: "Semi", color: ink },
  sub: { fontFamily: "Medium", fontSize: 14, color: "#64646F", lineHeight: 21 },
  kicker: {
    fontSize: 12,
    letterSpacing: 1.4,
    fontWeight: "700",
    color: accent,
    marginTop: 6,
  },
  switch: {
    padding: 4,
    borderRadius: 18,
    backgroundColor: "#E9E9E6",
    flexDirection: "row",
  },
  option: {
    flex: 1,
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    minHeight: 46,
    borderRadius: 15,
  },
  on: { backgroundColor: "white" },
  card: { backgroundColor: "white", borderRadius: 20, paddingHorizontal: 17 },
  input: { minHeight: 54, flexDirection: "row", gap: 14, alignItems: "center" },
  divider: { backgroundColor: "#EAEAF0", height: 1, marginLeft: 35 },
  row: {
    flexDirection: "row",
    backgroundColor: "white",
    padding: 13,
    borderRadius: 18,
    alignItems: "center",
    gap: 12,
  },
  chosen: { backgroundColor: "#e7f8ef" },
  tile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  button: {
    flexDirection: "row",
    gap: 9,
    backgroundColor: accent,
    paddingHorizontal: 18,
    minHeight: 55,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  light: { backgroundColor: "#EDECF2" },
  map: {
    width: "100%",
    ...(web ? { maxWidth: 390, alignSelf: "center" as const } : {}),
    aspectRatio: 1.37,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#EBEAE4",
  },
  line: { flexDirection: "row", gap: 10, justifyContent: "center" },
  nav: { flexDirection: "row", backgroundColor: "white", paddingVertical: 9 },
  loading: {
    flex: 1,
    backgroundColor: "#F7F7F4EF",
    gap: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
