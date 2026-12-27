import React from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import type { Device } from "./spotify";
export type DeviceChoice = {
  devices: Device[];
  resolve: (device: Device | "retry" | null) => void;
};
export default function DevicePicker({ choice }: { choice?: DeviceChoice }) {
  if (!choice) return null;
  const cancel = () => choice.resolve(null);
  return (
    <Modal transparent visible onRequestClose={cancel}>
      <View
        style={{
          flex: 1,
          backgroundColor: "#081e2866",
          justifyContent: "center",
          alignItems: "center",
          padding: 20,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 420,
            maxHeight: "90%",
            backgroundColor: "white",
            borderRadius: 24,
            padding: 18,
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text
              style={{ fontSize: 22, fontFamily: "Bold", color: "#191922" }}
            >
              {choice.devices.length ? "Play on a device" : "Open Spotify"}
            </Text>
            <Text
              style={{
                fontFamily: "Medium",
                marginVertical: 10,
                color: "#52615e",
              }}
            >
              {choice.devices.length
                ? "Choose where your playlist should start."
                : "No available player found. Open Spotify on your phone or computer with the same Premium account, then return here and refresh."}
            </Text>
            {choice.devices.map((d) => (
              <Pressable
                key={d.id}
                accessibilityRole="button"
                onPress={() => choice.resolve(d)}
                style={{
                  padding: 14,
                  backgroundColor: "#eff8f4",
                  borderRadius: 16,
                  marginBottom: 8,
                }}
              >
                <Text
                  style={{ fontFamily: "Semi", color: "#124832", fontSize: 16 }}
                >
                  {d.name}
                </Text>
                <Text style={{ fontFamily: "Medium", color: "#52615e" }}>
                  {d.type}
                </Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => choice.resolve("retry")}
              style={{
                backgroundColor: "#008d46",
                padding: 14,
                borderRadius: 16,
              }}
            >
              <Text
                style={{
                  textAlign: "center",
                  color: "white",
                  fontFamily: "Semi",
                }}
              >
                Refresh devices
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={cancel}
              style={{ padding: 14 }}
            >
              <Text style={{ textAlign: "center", fontFamily: "Semi" }}>
                Cancel
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
