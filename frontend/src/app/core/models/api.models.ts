export type UserRole = 'admin' | 'member';
export type RegistrationMode = 'owner' | 'invite' | 'open';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  /** Until the health data consent is accepted, the app shows nothing but the consent page. */
  needsConsent: boolean;
  /** Only the operator may send display photos to the recognition. */
  canRecognizePhotos: boolean;
}

export interface InstanceInfo {
  registrationMode: RegistrationMode;
  consentVersion: string;
  acceptsAccessRequests: boolean;
  repositoryUrl: string;
  imprintUrl: string | null;
  privacyUrl: string | null;
}

export interface AccountProfile {
  email: string;
  role: UserRole;
  birthYear: number | null;
  consentVersion: string | null;
  consentAcceptedAt: string | null;
}

export interface AccessRequest {
  id: string;
  email: string;
  message: string | null;
  createdAt: string;
}

export interface Invitation {
  id: string;
  email: string;
  createdAt: string;
  acceptedAt: string | null;
}

export interface AuthResponse {
  token: string;
  user: AuthenticatedUser;
}

export type MeasurementSlot = 'morning' | 'evening' | 'other';
export type Arm = 'left' | 'right';

export interface RecognizedValues {
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
}

export interface BloodPressureReading {
  _id: string;
  measuredAt: string;
  measuredOn: string;
  slot: MeasurementSlot;
  systolic: number;
  diastolic: number;
  pulse?: number;
  arm?: Arm;
  source: 'manual' | 'photo';
  photoFile?: string;
  note?: string;
  /** False when taken against the ESH rules (e.g. after coffee); left out of the average. */
  followsProtocol: boolean;
}

export interface BloodPressureReadingInput {
  slot: MeasurementSlot;
  systolic: number;
  diastolic: number;
  pulse?: number;
  arm?: Arm;
  photoFile?: string;
  recognizedValues?: RecognizedValues;
  followsProtocol?: boolean;
}

export interface BloodPressureAverage {
  systolic: number;
  diastolic: number;
  pulse: number | null;
  readingCount: number;
  dayCount: number;
  excludedDay: string | null;
  skippedCount: number;
  isElevated: boolean;
}

export interface BloodPressureSummary {
  today: string;
  todaySlots: Record<MeasurementSlot, number>;
  lastSevenDays: BloodPressureAverage | null;
  measuringDays: number;
  latestReading: BloodPressureReading | null;
}

export interface PhotoRecognitionResult {
  photoFile: string;
  recognizedValues: RecognizedValues;
}

export type SessionType = 'training' | 'resting' | 'morning' | 'cycle-test';

export interface HeartRateSample {
  offsetMs: number;
  bpm: number;
}

export interface HeartRateRecovery {
  heartRateAtEnd: number;
  heartRateAfter60s: number;
  drop: number;
}

export interface SessionSummary {
  durationSeconds: number;
  meanHeartRate: number | null;
  minHeartRate: number | null;
  maxHeartRate: number | null;
  beatCount: number;
  artefactShare: number;
  rmssdMs: number | null;
  lnRmssd: number | null;
  rrCoefficientOfVariation: number | null;
  heartRateRecovery: HeartRateRecovery | null;
  cycleTest?: CycleTestResult | null;
}

export type CycleTestProblem = 'tooShort' | 'notSteady' | 'heartRateTooLow' | 'heartRateTooHigh';

/** Åstrand cycle test: steady heart rate of minutes 5 and 6 and the VO2max derived from it. */
export interface CycleTestResult {
  watts: number;
  bodyWeightKg: number;
  minuteFiveHeartRate: number | null;
  minuteSixHeartRate: number | null;
  steadyHeartRate: number | null;
  problem: CycleTestProblem | null;
  vo2maxMlPerKgMin: number | null;
}

export interface PolarSessionListItem {
  _id: string;
  type: SessionType;
  startedAt: string;
  endedAt: string;
  deviceName?: string;
  summary: SessionSummary;
}

/** One session with its raw recording, for the detail view. */
export interface PolarSessionDetail extends PolarSessionListItem {
  rrIntervalsMs: number[];
  heartRateSamples: HeartRateSample[];
  exertionEndOffsetMs?: number;
}

export interface PolarSessionInput {
  type: SessionType;
  startedAt: string;
  endedAt: string;
  deviceName?: string;
  rrIntervalsMs: number[];
  heartRateSamples: HeartRateSample[];
  exertionEndOffsetMs?: number;
  cycleTest?: { watts: number; bodyWeightKg: number };
  rawPackets?: RawStrapPacket[];
}

/** One notification from the strap exactly as it arrived (diagnostics). */
export interface RawStrapPacket {
  offsetMs: number;
  flags: number;
  bpm: number;
  rrIntervalsMs: number[];
}

export interface SourceSyncResult {
  source: string;
  storedDays: number;
  pointCount: number;
  errorMessage?: string;
}

export interface ArchiveSourceSummary {
  source: string;
  days: number;
  points: number;
  firstDay: string;
  lastDay: string;
}

export interface GoogleHealthStatus {
  isConfigured: boolean;
  isConnected: boolean;
  requiresReconnect: boolean;
  connectedAt: string | null;
  isSyncing: boolean;
  isBackfilled: boolean;
  lastSyncAt: string | null;
  lastSyncResults: SourceSyncResult[];
  archive: ArchiveSourceSummary[];
}

export type MetricType =
  | 'resting-heart-rate'
  | 'heart-rate-variability'
  | 'sleep-duration'
  | 'skin-temperature-deviation'
  | 'oxygen-saturation'
  | 'respiratory-rate'
  | 'steps'
  | 'training-load'
  | 'body-weight';

export interface DailyValue {
  day: string;
  value: number;
}

export interface MetricOverview {
  type: MetricType;
  unit: string | null;
  latest: DailyValue | null;
  recentMean: number | null;
  normalRange: { low: number; center: number; high: number } | null;
  values: DailyValue[];
}

export interface MetricFlag {
  type: MetricType;
  messageKey: string;
  params: Record<string, number>;
}

export type WarningLevel = 'normal' | 'attention' | 'warning';

export interface SignalDeviation {
  type: MetricType;
  value: number;
  usual: number;
  unfavourableZ: number;
}

export interface EarlyWarning {
  latest: { day: string; level: WarningLevel; signals: SignalDeviation[] } | null;
  recentNights: { day: string; level: WarningLevel }[];
  nightsWithoutData: number | null;
  isDataGap: boolean;
}

export interface MetricsOverview {
  metrics: MetricOverview[];
  flags: MetricFlag[];
  earlyWarning: EarlyWarning;
}

export interface TrendPoint {
  day: string;
  value: number;
}

export interface TrendBandPoint {
  day: string;
  low: number;
  high: number;
}

export interface MetricTrend {
  type: MetricType;
  unit: string | null;
  points: TrendPoint[];
  band: TrendBandPoint[];
}

export interface WorkoutSummary {
  id: string;
  day: string;
  exerciseType: string;
  displayName: string | null;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  averageHeartRate: number | null;
  calories: number | null;
  distanceMeters: number | null;
  sourceName: string | null;
}

export interface WorkoutDetail extends WorkoutSummary {
  heartRate: { t: number; bpm: number }[];
  maxHeartRate: number | null;
  heartRateRecovery: HeartRateRecovery | null;
}

export interface SleepStage {
  type: string;
  start: number;
  end: number;
}

export interface DayView {
  day: string;
  heartRate: { t: number; avg: number; min: number; max: number }[];
  stepsPerHour: { t: number; steps: number }[];
  sleep: {
    start: number;
    end: number;
    minutesAsleep: number | null;
    stages: SleepStage[];
    stageMinutes: { type: string; minutes: number }[];
  } | null;
  oxygenSaturation: { t: number; value: number }[];
  heartRateVariability: { t: number; value: number }[];
  metrics: { type: MetricType; value: number; unit: string }[];
  workouts: WorkoutSummary[];
}

export type LoadTrend = 'rising' | 'steady' | 'falling';

export interface LoadDay {
  day: string;
  trimp: number;
  zoneMinutes: number[];
}

export interface RecoveryNight {
  day: string;
  meanUnfavourableZ: number;
  level: WarningLevel;
}

export interface LoadOverview {
  maxHeartRate: number | null;
  days: LoadDay[];
  nights: RecoveryNight[];
  acute: number | null;
  chronic: number | null;
  trend: LoadTrend | null;
}

export const DAY_TAGS = [
  'alcohol',
  'late-meal',
  'late-training',
  'stress',
  'illness',
  'sauna',
  'late-caffeine',
  'travel',
] as const;
export type DayTag = (typeof DAY_TAGS)[number];

export interface DayNote {
  day: string;
  tags: DayTag[];
}

export interface MetricEffect {
  type: MetricType;
  taggedMean: number;
  otherMean: number;
  difference: number;
  relativePercent: number;
  taggedNights: number;
  otherNights: number;
}

export interface TagEffect {
  tag: DayTag;
  taggedDays: number;
  hasEnoughData: boolean;
  effects: MetricEffect[];
}

// ---------- health status (the three questions on Heute) ----------

export type StatusLevel = 'good' | 'watch' | 'attention' | 'unknown';
export type StatusParams = Record<string, string | number>;

export interface StatusFact {
  key: string;
  params: StatusParams;
  /** null: shown for context only. */
  level: StatusLevel | null;
}

export interface StatusAnswer {
  level: StatusLevel;
  summaryKey: string;
  params: StatusParams;
  facts: StatusFact[];
}

export interface HealthStatus {
  cardiovascular: StatusAnswer;
  fitness: StatusAnswer;
  earlyDetection: StatusAnswer;
  longTerm: StatusAnswer;
}

// ---------- lab results ----------

export interface LabValue {
  code: string;
  name: string;
  value: number;
  unit: string;
  reference?: string;
}

export interface LabResult {
  takenOn: string;
  values: LabValue[];
}
