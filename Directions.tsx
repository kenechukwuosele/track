import React from "react";
import {
  Alert,
  Text,
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  useWindowDimensions,
  ActivityIndicator,
  Platform,
} from "react-native";
import Icon from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plan, useTrack } from "./useTrack";
import { Session, useJourney } from "./useJourney";
import { control } from "./spotify";
import { countSongs, playbackAt } from "./journey.mjs";
import { segments } from "./geometry.mjs";
import Art from "./Art";
import JourneyMap from "./JourneyMap";
import type { Route, Song } from "./types";
const web = Platform.OS === "web";
function usePanel() {
  const { width, height } = useWindowDimensions();
  const side = web && width > height && width >= 520;
  const panelWidth = side
    ? Math.max(284, Math.min(400, Math.round(width * 0.46)))
    : width;
  return {
    width: panelWidth,
    height,
    side,
    compact: web && (panelWidth < 365 || (side ? height < 360 : height < 690)),
  };
}
const green = "#009e4c",
  ink = "#171a1e",
  grey = "#596068";
const minutes = (ms: number) => Math.ceil(ms / 60000) + " min";
const miles = (m: number) =>
  m < 160 ? Math.round(m) + " m" : (m / 1609.344).toFixed(1) + " mi";
const eta = (ms: number) =>
  new Date(Date.now() + ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
function Summary({ count, route }: { count: string | null; route: Route }) {
  const { compact } = usePanel();
  return (
    <View style={s.line}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[s.big, compact && { fontSize: 24, lineHeight: 33 }]}
      >
        {count ? count + (count === "1" ? " song" : " songs") : "— songs"}
      </Text>
      <Text
        style={[
          s.meta,
          { marginLeft: 9, flexShrink: 1 },
          compact && { fontSize: 13 },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {minutes(route.ms)}, {miles(route.meters)}
      </Text>
      <Text
        style={[
          s.bold,
          { marginLeft: "auto", paddingLeft: 6 },
          compact && { fontSize: 14 },
        ]}
      >
        {eta(route.ms)}
      </Text>
    </View>
  );
}
function Covers({ songs }: { songs: Song[] }) {
  return (
    <View style={[s.line, { marginRight: 7, marginLeft: 8 }]}>
      {songs.slice(0, 5).map((song, i) => (
        <View
          key={i}
          style={{
            marginLeft: -7,
            borderWidth: 1,
            borderRadius: 8,
            borderColor: "white",
          }}
        >
          <Art song={song} size={27} />
        </View>
      ))}
    </View>
  );
}
function Options({
  children,
  start,
}: {
  children: React.ReactNode;
  start: React.ReactNode;
}) {
  const { height, width, side, compact } = usePanel();
  const inset = useSafeAreaInsets();
  if (!web)
    return (
      <ScrollView
        style={[s.sheet, { maxHeight: height * 0.51, flexGrow: 0 }]}
        contentContainerStyle={{
          paddingBottom: Math.max(inset.bottom, 31),
          gap: 9,
        }}
      >
        {children}
        {start}
      </ScrollView>
    );
  return (
    <View
      style={[
        s.sheet,
        s.webSheet,
        side
          ? {
              width,
              height: "100%",
              borderTopRightRadius: 0,
              borderBottomLeftRadius: 24,
            }
          : { maxHeight: "58%" },
        compact && s.compact,
      ]}
    >
      <ScrollView
        nativeID="route-options"
        style={{ flexGrow: side ? 1 : 0, flexShrink: 1 }}
        contentContainerStyle={{ gap: compact ? 6 : 9, paddingBottom: 8 }}
      >
        {children}
      </ScrollView>
      {start}
    </View>
  );
}
export function Preview({
  t,
  plan,
}: {
  t: ReturnType<typeof useTrack>;
  plan: Plan;
}) {
  const inset = useSafeAreaInsets();
  const { height, width, side, compact } = usePanel();
  const r = plan.routes[t.choice];
  const { state, queue } = playbackAt(plan.songs, 0);
  const pieces = segments(r, state, queue, plan.demo);
  const count = countSongs(r.ms, state, queue);
  return (
    <View style={[s.screen, side && s.side]}>
      <View style={{ flex: 1 }}>
        <JourneyMap
          demo={plan.demo}
          drive={t.mode === "DRIVE"}
          plan={r.points}
          parts={[]}
          pieces={pieces}
        />
        <View
          style={[
            s.address,
            web
              ? {
                  top: compact ? 7 : 14,
                  left: 10,
                  right: 10,
                  paddingHorizontal: 4,
                  paddingVertical: compact ? 3 : 8,
                }
              : { top: Math.max(inset.top + 10, Math.min(height * 0.069, 58)) },
          ]}
        >
          <Pressable
            accessibilityLabel="Back"
            style={web && s.touch}
            hitSlop={12}
            onPress={() =>
              t.go(
                plan.savedId ? "route" : web && !plan.demo ? "pilot" : "home",
              )
            }
          >
            <Icon name="chevron-back" size={24} color={ink} />
          </Pressable>
          <View style={{ marginHorizontal: web ? 6 : 10, gap: 14 }}>
            <View style={[s.dot, { backgroundColor: "#1c73dd" }]} />
            <View style={[s.dot, { backgroundColor: "#ef4135" }]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.sub}>
              {plan.savedId
                ? "Saved start"
                : web && plan.demo
                  ? "Sample start"
                  : "My location"}
            </Text>
            <Text numberOfLines={1} style={s.bold}>
              {plan.name}
            </Text>
          </View>
          {!(side && compact) && (
            <Icon
              name={t.mode === "WALK" ? "walk" : "car-outline"}
              size={21}
              color={grey}
            />
          )}
          <Pressable
            accessibilityLabel={
              plan.savedId ? "Manage saved route" : "Save route"
            }
            onPress={t.bookmark}
            hitSlop={10}
            style={web ? s.touch : { marginLeft: 12 }}
          >
            <Icon
              name={plan.savedId ? "bookmark" : "bookmark-outline"}
              color={green}
              size={23}
            />
          </Pressable>
        </View>
      </View>
      <Options
        start={
          <Pressable style={s.start} disabled={!!t.busy} onPress={t.begin}>
            {t.busy ? (
              <ActivityIndicator color="white" />
            ) : (
              <>
                <Icon name="navigate" size={21} color="white" />
                <Text style={s.white}>
                  {plan.demo || plan.simulated ? "Start" : "Play"}
                </Text>
              </>
            )}
          </Pressable>
        }
      >
        <Summary count={count} route={r} />
        {plan.routes.map((option, i) => {
          const n = parseInt(countSongs(option.ms, state, queue) ?? "0");
          const via = option.steps[1]?.instruction
            ?.split(/onto |toward /i)
            .at(-1);
          return (
            <Pressable
              key={i}
              accessibilityRole="radio"
              aria-checked={web ? t.choice === i : undefined}
              accessibilityState={
                web ? undefined : { selected: t.choice === i }
              }
              onPress={() => t.chooseRoute(i)}
              style={[
                s.route,
                i === t.choice && s.active,
                compact && { paddingHorizontal: 8, minHeight: 56 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={s.bold}>
                  {plan.savedId
                    ? "Saved route"
                    : i === 0
                      ? "Fastest"
                      : i === 1
                        ? "The long way"
                        : "Alternative " + i}
                </Text>
                <Text numberOfLines={1} style={s.sub}>
                  {plan.demo && i
                    ? "along the river"
                    : via
                      ? "via " + via
                      : miles(option.meters)}
                </Text>
              </View>
              <Covers
                songs={plan.songs.slice(
                  0,
                  Math.min(n, compact ? 2 : width < 380 ? 3 : 5),
                )}
              />
              <Text style={s.bold}>{minutes(option.ms)}</Text>
            </Pressable>
          );
        })}
        <Pressable
          style={[s.line, { gap: 12, minHeight: 55 }]}
          disabled={
            ((plan.demo || plan.simulated) && !plan.savedId) || !!t.busy
          }
          onPress={t.library}
        >
          <Art song={plan.songs[0]} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={s.sub}>
              Music for the {t.mode === "WALK" ? "walk" : "drive"}
            </Text>
            <Text style={s.bold} numberOfLines={1}>
              {plan.savedId
                ? (t.editing?.playlist?.name ??
                    (plan.demo || plan.simulated
                      ? "Riverside"
                      : "Liked Songs")) +
                  (plan.demo || plan.simulated ? " · Silent sample" : "")
                : plan.demo || plan.simulated
                  ? "Riverside · Silent sample"
                  : t.source.name}
            </Text>
          </View>
          {((!plan.demo && !plan.simulated) || plan.savedId) && (
            <Icon name="chevron-down" size={22} />
          )}
        </Pressable>
        {t.mode === "WALK" && !plan.demo && (
          <Text style={s.small}>
            Walking routes are in beta and may lack sidewalks or pedestrian
            paths.
          </Text>
        )}
      </Options>
    </View>
  );
}
export function Live({
  session,
  finish,
}: {
  session: Session;
  finish: () => void;
}) {
  const { trip } = session;
  const { width, side, compact } = usePanel();
  const { remaining, player, queue, count, warning, sampleAction } = useJourney(
    session,
    finish,
  );
  const inset = useSafeAreaInsets();
  const [here, next] = remaining.steps;
  const turn = next?.maneuver ?? "";
  const time = here
    ? (here.ms * remaining.ms) /
      (remaining.steps.reduce((a, b) => a + b.ms, 0) || 1)
    : remaining.ms;
  const n = countSongs(time, player, queue);
  const action = (cmd: "play" | "pause" | "next") =>
    trip.demo || trip.simulated
      ? sampleAction(cmd)
      : control(cmd).catch((e) =>
          web ? window.alert(e.message) : Alert.alert("Spotify", e.message),
        );
  return (
    <View style={[s.screen, side && s.side]}>
      <View style={{ flex: 1 }}>
        <JourneyMap
          parts={trip.parts}
          demo={trip.demo}
          drive={trip.mode === "DRIVE"}
          plan={remaining.points}
          pieces={segments(remaining, player, queue, trip.demo)}
        />
        <View
          style={[
            s.banner,
            { top: web ? 10 : inset.top + 12 },
            compact && { padding: 9, gap: 6, left: 7, right: 7 },
          ]}
        >
          <Icon
            name={
              turn.includes("LEFT")
                ? "return-up-back"
                : turn.includes("RIGHT")
                  ? "return-up-forward"
                  : next
                    ? "arrow-up"
                    : "flag"
            }
            size={compact ? 30 : 42}
            color="white"
          />
          <View style={{ flex: 1 }}>
            <Text style={[s.white, compact && { fontSize: 15 }]}>
              {miles(here?.meters ?? remaining.meters)}
              {n ? "  ·  " + (n === "1" ? "this song" : n + " songs") : ""}
            </Text>
            <Text numberOfLines={2} style={[s.meta, { color: "white" }]}>
              {next?.instruction || trip.name}
            </Text>
          </View>
        </View>
      </View>
      <View
        style={[
          s.sheet,
          {
            paddingBottom: web ? 12 : Math.max(inset.bottom, 16),
            gap: compact ? 8 : 12,
          },
          web && s.webSheet,
          compact && s.compact,
          side && {
            width,
            justifyContent: "center",
            borderTopRightRadius: 0,
            borderBottomLeftRadius: 24,
          },
        ]}
      >
        <Summary count={count} route={remaining} />
        {!!warning && <Text style={s.small}>{warning}</Text>}
        <View style={[s.line, { gap: compact ? 5 : 11 }]}>
          {player && <Art song={player.song} size={50} />}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={s.bold}>
              {player?.song.title ?? "Waiting for music"}
            </Text>
            <Text numberOfLines={1} style={s.sub}>
              {player?.song.artist} ·{" "}
              {trip.demo || trip.simulated ? "Sample" : "Spotify"}
            </Text>
          </View>
          <>
            <Pressable
              hitSlop={8}
              style={web && s.touch}
              accessibilityLabel={player?.playing ? "Pause" : "Play"}
              onPress={() => action(player?.playing ? "pause" : "play")}
            >
              <Icon name={player?.playing ? "pause" : "play"} size={30} />
            </Pressable>
            <Pressable
              hitSlop={8}
              style={web && s.touch}
              accessibilityLabel="Next track"
              onPress={() => action("next")}
            >
              <Icon name="play-skip-forward" size={26} />
            </Pressable>
          </>
        </View>
        {player && (
          <View style={{ height: 4, backgroundColor: "#eee" }}>
            <View
              style={{
                backgroundColor: green,
                height: 4,
                width: (Math.min(1, player.progress / player.song.ms) * 100 +
                  "%") as `${number}%`,
              }}
            />
          </View>
        )}
        <Pressable
          style={[s.start, { backgroundColor: "#fcece9" }]}
          onPress={finish}
        >
          <Text style={[s.white, { color: "#ce3930" }]}>Exit</Text>
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  side: { flexDirection: "row" },
  webSheet: { paddingBottom: 12, minHeight: 0 },
  compact: { paddingHorizontal: 12, paddingTop: 9, paddingBottom: 8 },
  touch: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  screen: { flex: 1, backgroundColor: "#eaf0ed" },
  line: { flexDirection: "row", alignItems: "center" },
  address: {
    position: "absolute",
    left: 14,
    right: 14,
    backgroundColor: "white",
    borderRadius: 24,
    paddingHorizontal: 17,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  sheet: {
    backgroundColor: "white",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 19,
    paddingTop: 14,
  },
  big: {
    fontSize: 33,
    letterSpacing: -1.5,
    fontFamily: "Bold",
    lineHeight: 43,
    color: ink,
    flexShrink: 1,
  },
  bold: { fontSize: 16, fontFamily: "Semi", color: ink, letterSpacing: -0.5 },
  meta: { fontSize: 16, fontFamily: "Medium", color: ink, letterSpacing: -0.6 },
  sub: {
    fontSize: 14.5,
    fontFamily: "Medium",
    letterSpacing: -0.35,
    color: grey,
  },
  small: { fontSize: 12, fontFamily: "Medium", color: grey },
  route: {
    borderWidth: 2,
    borderColor: "#e8ebe9",
    borderRadius: 18,
    minHeight: 69,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
  },
  active: { backgroundColor: "#edf9f2", borderColor: green },
  start: {
    backgroundColor: green,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    flexDirection: "row",
    minHeight: 51,
  },
  white: { fontSize: 18, color: "white", fontFamily: "Semi" },
  banner: {
    position: "absolute",
    left: 14,
    right: 14,
    borderRadius: 23,
    backgroundColor: "#00685b",
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 18,
  },
});
