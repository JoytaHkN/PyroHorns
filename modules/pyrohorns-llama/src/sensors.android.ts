import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export interface NativeSensorReading {
  type: 'lux' | 'sound';
  value: number;
  at: number;
}

interface SensorsModule {
  startLux(): Promise<boolean>;
  stopLux(): Promise<void>;
  startSound(): Promise<boolean>;
  stopSound(): Promise<void>;
  addListener(event: 'onSensorReading', listener: (reading: NativeSensorReading) => void): EventSubscription;
}

const native = requireOptionalNativeModule<SensorsModule>('PyroHornsSensors');

export const addNativeSensorListener = (listener: (reading: NativeSensorReading) => void): (() => void) => {
  if (!native) return () => {};
  const sub = native.addListener('onSensorReading', listener);
  return () => sub.remove();
};

export const startNativeSensor = async (type: 'lux' | 'sound'): Promise<boolean> => {
  if (!native) return false;
  return type === 'lux' ? native.startLux() : native.startSound();
};

export const stopNativeSensor = async (type: 'lux' | 'sound'): Promise<void> => {
  if (!native) return;
  if (type === 'lux') await native.stopLux();
  else await native.stopSound();
};
