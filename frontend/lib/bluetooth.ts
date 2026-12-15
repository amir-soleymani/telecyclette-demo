// Connects to Bluetooth sensors (cadence, heart rate) with "Web Bluetooth", the browser's
// way of talking to Bluetooth Low Energy devices. It works in Chrome and Edge
// on computers and Android, but not in Safari or Firefox, and only on secure
// pages (https:// or localhost).
//
// TypeScript doesn't know Web Bluetooth yet, so we describe the few parts we
// use ourselves (a "type" only tells TypeScript the shape of an object).

import { CSC_MEASUREMENT, CSC_SERVICE } from "@/lib/cadence";
import { HEART_RATE_MEASUREMENT, HEART_RATE_SERVICE } from "@/lib/heartRate";

// One value of the device. "characteristicvaluechanged" fires on each new value.
type BluetoothCharacteristic = EventTarget & {
  value: DataView | null;
  startNotifications(): Promise<BluetoothCharacteristic>;
};

type BluetoothService = {
  getCharacteristic(uuid: number): Promise<BluetoothCharacteristic>;
};

// The device's GATT server: what we connect to, to read its services.
type BluetoothGattServer = {
  connected: boolean;
  connect(): Promise<BluetoothGattServer>;
  disconnect(): void;
  getPrimaryService(uuid: number): Promise<BluetoothService>;
};

// "gattserverdisconnected" fires when the device goes away (out of range,
// battery empty, switched off).
type BluetoothDevice = EventTarget & {
  name?: string;
  gatt?: BluetoothGattServer;
};

type Bluetooth = {
  requestDevice(options: { filters: { services: number[] }[] }): Promise<BluetoothDevice>;
};

function getBluetooth(): Bluetooth | undefined {
  return (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth;
}

export function bluetoothIsAvailable(): boolean {
  return getBluetooth() !== undefined;
}

export type SensorConnection = {
  name: string; // the sensor's name, to show to staff
  disconnect: () => void;
};

// Asks the person to pick a cadence sensor, connects to it, and calls
// `onMeasurement` with each CSC Measurement it sends. `onLost` is called if the
// sensor disconnects by itself. Throws if the person cancels or it fails.
export function connectCadenceSensor(
  onMeasurement: (data: DataView) => void,
  onLost: () => void,
): Promise<SensorConnection> {
  return connectSensor(CSC_SERVICE, CSC_MEASUREMENT, "Cadence sensor", onMeasurement, onLost);
}

// The same for a heart-rate sensor (Heart Rate Measurements).
export function connectHeartRateSensor(
  onMeasurement: (data: DataView) => void,
  onLost: () => void,
): Promise<SensorConnection> {
  return connectSensor(
    HEART_RATE_SERVICE,
    HEART_RATE_MEASUREMENT,
    "Heart-rate sensor",
    onMeasurement,
    onLost,
  );
}

// Both sensors work the same way; only the service and characteristic numbers differ.
async function connectSensor(
  serviceId: number,
  characteristicId: number,
  defaultName: string,
  onMeasurement: (data: DataView) => void,
  onLost: () => void,
): Promise<SensorConnection> {
  const bluetooth = getBluetooth();
  if (!bluetooth) throw new Error("Web Bluetooth is not available");

  // The browser shows its own list of nearby devices. The filter shows only
  // devices that offer the service we need.
  const device = await bluetooth.requestDevice({ filters: [{ services: [serviceId] }] });
  const server = await device.gatt!.connect();
  const service = await server.getPrimaryService(serviceId);
  const characteristic = await service.getCharacteristic(characteristicId);

  characteristic.addEventListener("characteristicvaluechanged", () => {
    if (characteristic.value) onMeasurement(characteristic.value);
  });
  device.addEventListener("gattserverdisconnected", onLost);
  // Ask the sensor to start sending us its measurements.
  await characteristic.startNotifications();

  return {
    name: device.name || defaultName,
    disconnect: () => {
      // We are hanging up on purpose, so this is not a "lost" sensor.
      device.removeEventListener("gattserverdisconnected", onLost);
      if (server.connected) server.disconnect();
    },
  };
}
