import React from "react";
import { Pressable, Text, View } from "react-native";
import { communityMap } from "./mapProvider";
import OpenMap from "./OpenMap";
import MapView, { Marker, PROVIDER_GOOGLE } from "./NativeMap";
import type { HomeProps } from "./MapHome";

export default function AndroidPlanner({ t }: HomeProps) {
  const start = t.origin;
  return (
    <View style={{ gap: 8 }}>
      {start && (
        <View style={{ height: 240, borderRadius: 20, overflow: "hidden" }}>
          {communityMap ? (
            <OpenMap parts={[]} origin={start} pin={t.pin} onPin={t.setPin} />
          ) : (
            <MapView
              key={start.latitude + "," + start.longitude}
              style={{ flex: 1 }}
              provider={PROVIDER_GOOGLE}
              initialRegion={{
                ...start,
                latitudeDelta: 0.025,
                longitudeDelta: 0.025,
              }}
              toolbarEnabled={false}
              zoomControlEnabled
              onPress={({ nativeEvent }) => {
                t.setDestination("");
                t.setPin(nativeEvent.coordinate);
              }}
            >
              <Marker coordinate={start} title="Start" pinColor="#008d46" />
              {t.pin && <Marker coordinate={t.pin} title="Destination" />}
            </MapView>
          )}
        </View>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Pressable
          accessibilityRole="button"
          onPress={t.findStart}
          style={{ paddingVertical: 12 }}
        >
          <Text style={{ color: "#00753b", fontWeight: "700" }}>
            {start ? "Refresh GPS start" : "Use my location"}
          </Text>
        </Pressable>
        {t.pin && (
          <Pressable
            accessibilityRole="button"
            onPress={() => t.setPin(undefined)}
            style={{ paddingVertical: 12 }}
          >
            <Text>Clear pin</Text>
          </Pressable>
        )}
      </View>
      <Text style={{ color: "#52525c" }}>
        {start
          ? communityMap
            ? "Tap the map to pin a destination. Use + or − to zoom."
            : "Tap the map to pin a destination or enter an address below."
          : communityMap
            ? "Use GPS to load the area around you from OpenStreetMap."
            : "Allow precise location to see your start on Google Maps."}
      </Text>
    </View>
  );
}
