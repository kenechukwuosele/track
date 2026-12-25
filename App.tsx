import { Preview, Live } from "./Directions";
import { useFonts } from "expo-font";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { control } from "./spotify";
import { countSongs, playbackAt } from "./journey.mjs";
import type { Trip, Song } from "./types";

type Glyph = React.ComponentProps<typeof Icon>["name"];
const web = Platform.OS === "web";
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
    t.demo ? "Sample" : null,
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
      {song && !trip.demo && (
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
function Track() {
  const t = useTrack();
  const { page, go, plan } = t;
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
          {root && (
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
              <View style={s.switch}>
                {(["WALK", "DRIVE"] as const).map((m) => (
                  <Pressable
                    key={m}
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
              <View style={s.card}>
                <View style={s.input}>
                  <Icon name="locate" color={accent} size={21} />
                  <Text style={s.sub}>{"Current location"}</Text>
                </View>
                <View style={s.divider} />
                <View style={s.input}>
                  <Icon name="location" color={ink} size={21} />
                  <TextInput
                    value={t.destination}
                    accessibilityLabel={"Destination"}
                    placeholder={"Where to?"}
                    placeholderTextColor="#777680"
                    style={[s.bold, { flex: 1, minHeight: 50 }]}
                    onChangeText={t.setDestination}
                    returnKeyType="go"
                    onSubmitEditing={() => t.preview()}
                    maxLength={300}
                  />
                </View>
              </View>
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
              {web ? (
                <>
                  <Text style={s.bold}>Browser preview</Text>
                  <Text style={s.sub}>
                    Silent samples use fictional routes and music. Spotify + GPS
                    uses your active Spotify device and foreground location.
                    History lasts until you reload.{" "}
                    {t.temporary
                      ? "Storage is unavailable, so bookmarks also last only until reload."
                      : "Saved routes stay in this browser until removed or site data is cleared."}
                  </Text>
                  <Button
                    title={t.linked ? "Disconnect Spotify" : "Spotify + GPS"}
                    onPress={t.linked ? t.unlink : () => go("pilot")}
                  />
                </>
              ) : (
                <>
                  <Row
                    title={t.linked ? "Disconnect Spotify" : "Connect Spotify"}
                    subtitle={
                      t.linked
                        ? "Saved trips stay on this device"
                        : "Requires Spotify Premium"
                    }
                    icon="musical-notes"
                    onPress={t.linked ? t.unlink : t.library}
                  />
                  <Text style={s.bold}>Location and listening history</Text>
                  <Text style={s.sub}>
                    During live trips, Track sends your position and destination
                    through the route server to Google. Spotify handles playback
                    on your active device. GPS samples and song details are
                    saved in this app on this device. You can delete trips in
                    History.
                  </Text>
                  <Text style={s.bold}>While travelling</Text>
                  <Text style={s.sub}>
                    Keep Track open for recording. Set up before you drive. Turn
                    estimates are approximate. Follow posted signs.
                  </Text>
                </>
              )}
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
                    r.demo ? "Sample" : null,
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
                {t.editing.demo ? "Silent sample  ·  " : ""}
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
                    : t.editing.demo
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
