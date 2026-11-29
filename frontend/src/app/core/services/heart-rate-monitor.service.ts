import { computed, Injectable, signal } from '@angular/core';
import { ChartPoint } from '../helpers/chart-scale.helper';
import { parseHeartRateMeasurement } from '../helpers/heart-rate-measurement.parser';
import { cleanRrIntervals, rmssd } from '../helpers/rr-analysis.helper';
import { HeartRateSample, PolarSessionInput, RawStrapPacket, SessionType } from '../models/api.models';

export type MonitorConnectionState = 'unsupported' | 'disconnected' | 'connecting' | 'connected';
/** Why there is no live value while connected: lost skin contact, or nothing arrived for a while. */
export type SignalProblem = 'noContact' | 'stale' | null;

const HEART_RATE_SERVICE = 'heart_rate';
const HEART_RATE_MEASUREMENT = 'heart_rate_measurement';
/** Only straps that announce the standard heart rate service show up in the picker. */
const DEVICE_FILTERS: BluetoothLEScanFilter[] = [{ services: [HEART_RATE_SERVICE] }];
/** How much history the live charts keep. */
export const LIVE_WINDOW_MS = 3 * 60 * 1000;
/** The live HRV value is the RMSSD of the last minute of beats. */
const LIVE_HRV_WINDOW_MS = 60 * 1000;
/** The strap reports 0 bpm without skin contact; such values stay out of the live view. */
const MIN_LIVE_BPM = 25;
/** Keep trying for about a minute: a set or a pocket can block the radio for a while. */
const RECONNECT_ATTEMPTS = 30;
const RECONNECT_DELAY_MS = 2000;
/** The strap sends once a second; after this long the last value is no longer "now". */
const STALE_AFTER_MS = 5000;
const WATCHDOG_INTERVAL_MS = 1000;

interface LiveBeat {
  timeMs: number;
  rrMs: number;
}

interface RecordingBuffer {
  type: SessionType;
  startedAt: Date;
  rrIntervalsMs: number[];
  heartRateSamples: HeartRateSample[];
  exertionEndOffsetMs?: number;
  rawPackets: RawStrapPacket[];
}

/**
 * Polar H10 (or any standard heart rate strap) via Web Bluetooth, which Chrome
 * on Android supports inside a PWA. Reads heart rate and RR intervals from the
 * standard Heart Rate Service; ECG (Polar PMD service) is a later step.
 */
@Injectable({ providedIn: 'root' })
export class HeartRateMonitorService {
  private device: BluetoothDevice | null = null;
  private recording: RecordingBuffer | null = null;
  private wakeLock: WakeLockSentinel | null = null;

  private readonly connectionStateSignal = signal<MonitorConnectionState>(
    typeof navigator !== 'undefined' && 'bluetooth' in navigator ? 'disconnected' : 'unsupported',
  );
  private readonly deviceNameSignal = signal<string | null>(null);
  private readonly heartRateSignal = signal<number | null>(null);
  private readonly beatCountSignal = signal(0);
  private readonly recordingTypeSignal = signal<SessionType | null>(null);
  private readonly recordingStartedAtSignal = signal<Date | null>(null);
  private readonly exertionEndedAtSignal = signal<Date | null>(null);
  private readonly liveHeartRatesSignal = signal<ChartPoint[]>([]);
  private readonly liveBeatsSignal = signal<LiveBeat[]>([]);
  private readonly signalProblemSignal = signal<SignalProblem>(null);
  private lastMeasurementMs = 0;
  private isReconnecting = false;

  readonly connectionState = this.connectionStateSignal.asReadonly();
  /** Set while connected but without a trustworthy live value. */
  readonly signalProblem = this.signalProblemSignal.asReadonly();
  readonly deviceName = this.deviceNameSignal.asReadonly();
  readonly heartRate = this.heartRateSignal.asReadonly();
  /** RR intervals captured in the running recording. */
  readonly beatCount = this.beatCountSignal.asReadonly();
  readonly recordingType = this.recordingTypeSignal.asReadonly();
  readonly recordingStartedAt = this.recordingStartedAtSignal.asReadonly();
  readonly exertionEndedAt = this.exertionEndedAtSignal.asReadonly();
  readonly isRecording = computed(() => this.recordingTypeSignal() !== null);
  /** Heart rate of the last three minutes, x = epoch ms. */
  readonly liveHeartRates = this.liveHeartRatesSignal.asReadonly();
  /** Beat-to-beat intervals of the last three minutes (tachogram), x = epoch ms of the beat. */
  readonly liveRrIntervals = computed<ChartPoint[]>(() =>
    this.liveBeatsSignal().map((beat) => ({ x: beat.timeMs, y: beat.rrMs })),
  );
  /** RMSSD of the last minute, artefacts removed; null until enough beats arrived. */
  readonly liveRmssd = computed(() => {
    const beats = this.liveBeatsSignal();
    const latest = beats.at(-1)?.timeMs ?? 0;
    return rmssd(cleanRrIntervals(beats.filter((beat) => beat.timeMs > latest - LIVE_HRV_WINDOW_MS).map((beat) => beat.rrMs)));
  });

  constructor() {
    setInterval(() => this.checkForStaleSignal(), WATCHDOG_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  async connect(): Promise<void> {
    this.connectionStateSignal.set('connecting');
    try {
      this.device = await navigator.bluetooth.requestDevice({ filters: DEVICE_FILTERS });
      this.device.addEventListener('gattserverdisconnected', this.handleDisconnect);
      await this.subscribeToMeasurements(this.device);
      this.deviceNameSignal.set(this.device.name ?? null);
      this.lastMeasurementMs = Date.now();
      this.connectionStateSignal.set('connected');
    } catch (error) {
      this.connectionStateSignal.set('disconnected');
      throw error;
    }
  }

  disconnect(): void {
    this.device?.removeEventListener('gattserverdisconnected', this.handleDisconnect);
    this.device?.gatt?.disconnect();
    this.device = null;
    this.deviceNameSignal.set(null);
    this.heartRateSignal.set(null);
    this.liveHeartRatesSignal.set([]);
    this.liveBeatsSignal.set([]);
    this.connectionStateSignal.set('disconnected');
  }

  startRecording(type: SessionType): void {
    this.recording = { type, startedAt: new Date(), rrIntervalsMs: [], heartRateSamples: [], rawPackets: [] };
    this.beatCountSignal.set(0);
    this.recordingTypeSignal.set(type);
    this.recordingStartedAtSignal.set(this.recording.startedAt);
    this.exertionEndedAtSignal.set(null);
    void this.keepScreenAwake();
  }

  /** Marks the end of the hard part; the 60 s heart rate recovery is measured from here. */
  markExertionEnd(): void {
    if (!this.recording) {
      return;
    }
    const now = new Date();
    this.recording.exertionEndOffsetMs = now.getTime() - this.recording.startedAt.getTime();
    this.exertionEndedAtSignal.set(now);
  }

  /** Ends the recording and hands back everything needed to store the session. */
  stopRecording(): PolarSessionInput | null {
    const recording = this.recording;
    this.recording = null;
    this.recordingTypeSignal.set(null);
    this.recordingStartedAtSignal.set(null);
    this.exertionEndedAtSignal.set(null);
    void this.releaseScreen();
    if (!recording) {
      return null;
    }
    return {
      type: recording.type,
      startedAt: recording.startedAt.toISOString(),
      endedAt: new Date().toISOString(),
      deviceName: this.deviceNameSignal() ?? undefined,
      rrIntervalsMs: recording.rrIntervalsMs,
      heartRateSamples: recording.heartRateSamples,
      exertionEndOffsetMs: recording.exertionEndOffsetMs,
      rawPackets: recording.rawPackets,
    };
  }

  private async subscribeToMeasurements(device: BluetoothDevice): Promise<void> {
    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService(HEART_RATE_SERVICE);
    const characteristic = await service.getCharacteristic(HEART_RATE_MEASUREMENT);
    // Chrome may hand back the same characteristic after a reconnect; never listen twice.
    characteristic.removeEventListener('characteristicvaluechanged', this.handleMeasurement);
    characteristic.addEventListener('characteristicvaluechanged', this.handleMeasurement);
    await characteristic.startNotifications();
  }

  private readonly handleMeasurement = (event: Event): void => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) {
      return;
    }
    const measurement = parseHeartRateMeasurement(value);
    this.lastMeasurementMs = Date.now();
    this.recording?.rawPackets.push({
      offsetMs: this.lastMeasurementMs - this.recording.startedAt.getTime(),
      flags: measurement.flags,
      bpm: measurement.bpm,
      rrIntervalsMs: measurement.rrIntervalsMs,
    });
    if (measurement.sensorContact === 'lost') {
      // Without contact the strap repeats its last value and sends no real beats.
      this.heartRateSignal.set(null);
      this.signalProblemSignal.set('noContact');
      return;
    }
    if (measurement.bpm < MIN_LIVE_BPM) {
      // The strap sends 0 while it has no skin contact.
      this.heartRateSignal.set(null);
      this.signalProblemSignal.set('noContact');
    } else {
      this.signalProblemSignal.set(null);
      this.heartRateSignal.set(measurement.bpm);
    }
    this.appendLiveData(measurement.bpm, measurement.rrIntervalsMs);
    if (!this.recording) {
      return;
    }
    this.recording.heartRateSamples.push({
      offsetMs: Date.now() - this.recording.startedAt.getTime(),
      bpm: measurement.bpm,
    });
    this.recording.rrIntervalsMs.push(...measurement.rrIntervalsMs);
    this.beatCountSignal.set(this.recording.rrIntervalsMs.length);
  };

  /**
   * Keeps the last three minutes for the live charts. A notification carries the
   * intervals that ended since the previous one; the last ends now, the earlier
   * ones are placed backwards from it.
   */
  private appendLiveData(bpm: number, rrIntervalsMs: number[]): void {
    const now = Date.now();
    const cutoff = now - LIVE_WINDOW_MS;
    if (bpm >= MIN_LIVE_BPM) {
      this.liveHeartRatesSignal.update((points) => [...points.filter((point) => point.x > cutoff), { x: now, y: bpm }]);
    }
    if (rrIntervalsMs.length === 0) {
      return;
    }
    let beatTime = now;
    const newBeats: LiveBeat[] = [];
    for (let index = rrIntervalsMs.length - 1; index >= 0; index -= 1) {
      newBeats.unshift({ timeMs: beatTime, rrMs: rrIntervalsMs[index] });
      beatTime -= rrIntervalsMs[index];
    }
    this.liveBeatsSignal.update((beats) => [...beats.filter((beat) => beat.timeMs > cutoff), ...newBeats]);
  }

  /** Without new values the last one is not live any more: say so instead of showing it. */
  private checkForStaleSignal(): void {
    if (this.connectionStateSignal() !== 'connected' || Date.now() - this.lastMeasurementMs < STALE_AFTER_MS) {
      return;
    }
    this.heartRateSignal.set(null);
    this.signalProblemSignal.set('stale');
    const device = this.device;
    if (device && !device.gatt?.connected) {
      void this.reconnect(device);
    }
  }

  /**
   * The H10 holds at most two connections, and the Polar watch may take one.
   * Only the app in the foreground keeps the strap: it lets go when hidden and
   * reconnects when it comes back, so two apps never push each other out.
   */
  private readonly handleVisibilityChange = (): void => {
    const device = this.device;
    if (!device) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      device.gatt?.disconnect();
      return;
    }
    if (!device.gatt?.connected) {
      void this.reconnect(device);
    }
  };

  /** The strap drops out when it loses skin contact or the radio is blocked; the recording keeps going. */
  private readonly handleDisconnect = (): void => {
    this.heartRateSignal.set(null);
    const device = this.device;
    if (!device) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      // Released on purpose for the app in the foreground; reconnect on return.
      this.connectionStateSignal.set('connecting');
      return;
    }
    void this.reconnect(device);
  };

  private async reconnect(device: BluetoothDevice): Promise<void> {
    if (this.isReconnecting) {
      return;
    }
    this.isReconnecting = true;
    this.connectionStateSignal.set('connecting');
    try {
      for (
        let attempt = 1;
        attempt <= RECONNECT_ATTEMPTS && this.device === device && document.visibilityState === 'visible';
        attempt += 1
      ) {
        try {
          await this.subscribeToMeasurements(device);
          this.lastMeasurementMs = Date.now();
          this.signalProblemSignal.set(null);
          this.connectionStateSignal.set('connected');
          return;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, RECONNECT_DELAY_MS));
        }
      }
      this.connectionStateSignal.set('disconnected');
    } finally {
      this.isReconnecting = false;
    }
  }

  /** Chrome pauses a hidden page; a lit screen keeps the BLE notifications flowing. */
  private async keepScreenAwake(): Promise<void> {
    try {
      this.wakeLock = await navigator.wakeLock?.request('screen');
    } catch {
      this.wakeLock = null;
    }
  }

  private async releaseScreen(): Promise<void> {
    await this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
  }
}
