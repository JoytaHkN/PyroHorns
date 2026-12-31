import type { NativeSensorReading } from './sensors.android';

/** En web no se activa un sonómetro ni un sensor de luz del sistema. */
export const addNativeSensorListener = (_listener: (reading: NativeSensorReading) => void): (() => void) => () => {};
export const startNativeSensor = async (_type: 'lux' | 'sound'): Promise<boolean> => false;
export const stopNativeSensor = async (_type: 'lux' | 'sound'): Promise<void> => {};
