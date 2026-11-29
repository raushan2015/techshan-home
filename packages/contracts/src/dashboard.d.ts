import type { z } from 'zod';

export type IntegrationState = 'connected' | 'not-configured' | 'unavailable';
export type DashboardStatus = {
  weather: IntegrationState;
  calendar: IntegrationState;
  photos: IntegrationState;
  ups: IntegrationState;
};
export type WeatherLocation = {
  label: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};
export type WeatherSettings = {
  location: WeatherLocation;
  temperatureUnit: 'celsius' | 'fahrenheit';
};
export type WeatherSnapshot = {
  state: 'not-configured' | 'loading' | 'ready' | 'stale' | 'unavailable';
  location: WeatherLocation | null;
  temperatureUnit: 'celsius' | 'fahrenheit';
  timezone: string | null;
  current: {
    temperature: number | null;
    feelsLike: number | null;
    humidity: number | null;
    weatherCode: number | null;
    isDay: boolean | null;
    observedAt: string | null;
    observationStation: string | null;
    precipitationLastHour: number | null;
  } | null;
  hourly: Array<{
    time: string;
    temperature: number | null;
    precipitationProbability: number | null;
    weatherCode: number | null;
  }>;
  updatedAt: string | null;
};

export type GoogleCalendarItem = {
  id: string;
  summary: string;
  primary: boolean;
  selected: boolean;
};
export type GoogleCalendarStatus = {
  configured: boolean;
  connected: boolean;
  clientIdHint: string | null;
  redirectUri: string;
  returnUrl: string;
  calendars: GoogleCalendarItem[];
  selectedCalendarIds: string[];
  lastSyncedAt: string | null;
  lastError: string | null;
};
export type CalendarEvent = {
  id: string;
  calendarId: string;
  calendarName: string;
  summary: string;
  start: string;
  end: string | null;
  allDay: boolean;
};
export type CalendarEventsSnapshot = {
  state: 'not-configured' | 'disconnected' | 'connected' | 'stale' | 'unavailable';
  events: CalendarEvent[];
  lastSyncedAt: string | null;
};

export declare const integrationStateSchema: z.ZodType<IntegrationState>;
export declare const dashboardStatusSchema: z.ZodType<DashboardStatus>;
export declare const weatherLocationSchema: z.ZodType<WeatherLocation>;
export declare const weatherSettingsSchema: z.ZodType<WeatherSettings>;
export declare const weatherSnapshotSchema: z.ZodType<WeatherSnapshot>;
export declare const googleCalendarItemSchema: z.ZodType<GoogleCalendarItem>;
export declare const googleCalendarStatusSchema: z.ZodType<GoogleCalendarStatus>;
export declare const calendarEventSchema: z.ZodType<CalendarEvent>;
export declare const calendarEventsSnapshotSchema: z.ZodType<CalendarEventsSnapshot>;

export type BrandingConfig = {
  name: string | null;
  customLogo: boolean;
  logoUpdatedAt: string | null;
};
export declare const brandingConfigSchema: z.ZodType<BrandingConfig>;

export type UpsStatusFlags = {
  bypassActive: boolean;
  avrMode: 'trim' | 'boost' | null;
  testInProgress: boolean;
  shutdownPending: boolean;
  replaceBattery: boolean;
};
export declare const upsStatusFlagsSchema: z.ZodType<UpsStatusFlags>;

export type UpsStatus = {
  state: 'online' | 'on-battery' | 'low-battery' | 'unavailable';
  statusFlags: string[];
  statusText: string;
  flags: UpsStatusFlags;
  alarm: string | null;
  inputVoltage: number | null;
  inputFaultVoltage: number | null;
  outputVoltage: number | null;
  outputFrequency: number | null;
  loadPercent: number | null;
  loadWatts: number | null;
  vaRating: number | null;
  batteryVoltage: number | null;
  batteryChargePercent: number | null;
  batteryVoltageNominal: number | null;
  beeperStatus: string | null;
  estimatedRuntimeMinutes: number | null;
  autoShutdownArmed: boolean;
  updatedAt: string | null;
};
export declare const upsStatusSchema: z.ZodType<UpsStatus>;

export type UpsHistoryRange = '24h' | '7d' | '30d';
export declare const upsHistoryRangeSchema: z.ZodType<UpsHistoryRange>;

export type UpsHistoryPoint = {
  time: string;
  inputVoltage: number | null;
  outputVoltage: number | null;
  loadPercent: number | null;
  batteryVoltage: number | null;
  batteryChargePercent: number | null;
};
export declare const upsHistoryPointSchema: z.ZodType<UpsHistoryPoint>;

export type UpsHistory = {
  range: UpsHistoryRange;
  points: UpsHistoryPoint[];
};
export declare const upsHistorySchema: z.ZodType<UpsHistory>;

export type UpsEvent = {
  id: string;
  time: string;
  type:
    | 'mains-lost'
    | 'mains-restored'
    | 'low-battery'
    | 'battery-ok'
    | 'self-test'
    | 'control'
    | 'info'
    | 'voltage-sag'
    | 'bypass'
    | 'shutdown-pending'
    | 'alarm';
  message: string;
};
export declare const upsEventSchema: z.ZodType<UpsEvent>;

export type UpsOutage = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  minBatteryVoltage: number | null;
};
export declare const upsOutageSchema: z.ZodType<UpsOutage>;

export type UpsEventsResponse = {
  events: UpsEvent[];
  outages: UpsOutage[];
  stats: {
    totalOutages: number;
    outagesThisMonth: number;
    lastOutageAt: string | null;
    totalBackupSeconds: number;
  };
};
export declare const upsEventsResponseSchema: z.ZodType<UpsEventsResponse>;

export type UpsSettings = {
  lowBatteryThresholdPct: number;
  autoShutdown: boolean;
  batteryVoltageLow: number;
  batteryVoltageHigh: number;
};
export declare const upsSettingsSchema: z.ZodType<UpsSettings>;

export type UpsSelfTest = {
  enabled: boolean;
  weekday: number;
  time: string;
};
export declare const upsSelfTestSchema: z.ZodType<UpsSelfTest>;

export type UpsAutomation = {
  selfTest: UpsSelfTest;
};
export declare const upsAutomationSchema: z.ZodType<UpsAutomation>;

export type UpsTimerKind = 'shutdown' | 'restart';
export declare const upsTimerKindSchema: z.ZodType<UpsTimerKind>;

export type UpsDeviceSetting = {
  name: string;
  label: string;
  description: string;
  unit: string | null;
  min: number;
  max: number;
  value: number | null;
};
export declare const upsDeviceSettingSchema: z.ZodType<UpsDeviceSetting>;

export type UpsDeviceSettingsResponse = {
  settings: UpsDeviceSetting[];
};
export declare const upsDeviceSettingsResponseSchema: z.ZodType<UpsDeviceSettingsResponse>;

export type UpsDeviceSettingUpdate = {
  name: string;
  requestedValue: number;
  value: number | null;
  verified: boolean;
};
export declare const upsDeviceSettingUpdateSchema: z.ZodType<UpsDeviceSettingUpdate>;

export type UpsConnectionMode = 'local' | 'network';
export declare const upsConnectionModeSchema: z.ZodType<UpsConnectionMode>;

export type UpsConnectionState = 'connected' | 'connecting' | 'disconnected';
export declare const upsConnectionStateSchema: z.ZodType<UpsConnectionState>;

export type UpsConnection = {
  mode: UpsConnectionMode;
  host: string;
  port: number;
  upsName: string;
  username: string | null;
  passwordSet: boolean;
  state: UpsConnectionState;
  activeEndpoint: string;
  lastError: string | null;
};
export declare const upsConnectionSchema: z.ZodType<UpsConnection>;

export type UpsConnectionUpdate = {
  mode: UpsConnectionMode;
  host: string;
  port: number;
  upsName: string;
  username: string;
  password?: string;
};
export declare const upsConnectionUpdateSchema: z.ZodType<UpsConnectionUpdate>;

export type UpsConnectionTestRequest = {
  host: string;
  port: number;
  upsName: string;
  username?: string | null;
  password?: string;
};
export declare const upsConnectionTestRequestSchema: z.ZodType<UpsConnectionTestRequest>;

export type UpsConnectionTestResult = {
  ok: boolean;
  upsName: string | null;
  state: UpsStatus['state'] | null;
  statusText: string | null;
  batteryChargePercent: number | null;
  error: string | null;
};
export declare const upsConnectionTestResultSchema: z.ZodType<UpsConnectionTestResult>;

export type UpsDetectRequest = {
  host: string;
  port: number;
};
export declare const upsDetectRequestSchema: z.ZodType<UpsDetectRequest>;

export type UpsDetectedUps = {
  name: string;
  description: string;
};
export declare const upsDetectedUpsSchema: z.ZodType<UpsDetectedUps>;

export type UpsDetectResponse = {
  ups: UpsDetectedUps[];
};
export declare const upsDetectResponseSchema: z.ZodType<UpsDetectResponse>;

export type SystemDisk = {
  mount: string;
  label: string;
  totalBytes: number;
  usedBytes: number;
  percent: number;
};
export declare const systemDiskSchema: z.ZodType<SystemDisk>;

export type SystemMemory = {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  percent: number;
};
export declare const systemMemorySchema: z.ZodType<SystemMemory>;

export type SystemNetwork = {
  interface: string;
  rxBytesPerSec: number | null;
  txBytesPerSec: number | null;
};
export declare const systemNetworkSchema: z.ZodType<SystemNetwork>;

export type SystemProcess = {
  pid: number;
  name: string;
  cpuPercent: number | null;
  memoryBytes: number;
};
export declare const systemProcessSchema: z.ZodType<SystemProcess>;

export type SystemStats = {
  sampledAt: string;
  cpuPercent: number | null;
  /** Number of logical cores (the cpuN lines in /proc/stat). */
  coreCount: number;
  /** Busy % per core, same order as /proc/stat; null until two samples exist. */
  perCoreCpuPercent: Array<number | null>;
  loadAverage: number[];
  memory: SystemMemory;
  uptimeSeconds: number;
  disks: SystemDisk[];
  network: SystemNetwork;
  processScope: 'host' | 'container';
  processes: SystemProcess[];
};
export declare const systemStatsSchema: z.ZodType<SystemStats>;

export type SystemHistoryPoint = {
  time: string;
  cpuPercent: number | null;
  memoryPercent: number;
  rxBytesPerSec: number | null;
  txBytesPerSec: number | null;
};
export declare const systemHistoryPointSchema: z.ZodType<SystemHistoryPoint>;

export type SystemStatsResponse = {
  current: SystemStats | null;
  history: SystemHistoryPoint[];
};
export declare const systemStatsResponseSchema: z.ZodType<SystemStatsResponse>;

export type SystemDockerContainer = {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  isSelf: boolean;
};
export declare const systemDockerContainerSchema: z.ZodType<SystemDockerContainer>;

export type SystemDockerResponse = {
  available: boolean;
  error: string | null;
  containers: SystemDockerContainer[];
};
export declare const systemDockerResponseSchema: z.ZodType<SystemDockerResponse>;

export type SystemDockerAction = {
  action: 'start' | 'stop' | 'restart';
};
export declare const systemDockerActionSchema: z.ZodType<SystemDockerAction>;

export type NotificationLevel = 'info' | 'alert';
export declare const notificationLevelSchema: z.ZodType<NotificationLevel>;

export type DashboardNotification = {
  id: string;
  time: string;
  source: string;
  level: NotificationLevel;
  title: string;
  body: string | null;
  read: boolean;
};
export declare const dashboardNotificationSchema: z.ZodType<DashboardNotification>;

export type NotificationsResponse = {
  notifications: DashboardNotification[];
  unreadCount: number;
};
export declare const notificationsResponseSchema: z.ZodType<NotificationsResponse>;

export type WebhookNotifyRequest = {
  title: string;
  body?: string;
  level?: NotificationLevel;
};
export declare const webhookNotifyRequestSchema: z.ZodType<WebhookNotifyRequest>;

export type WebhookValueRequest = {
  key: string;
  value: string | number;
  label?: string;
  unit?: string;
};
export declare const webhookValueRequestSchema: z.ZodType<WebhookValueRequest>;

export type PushedValue = {
  key: string;
  label: string | null;
  value: string | number;
  unit: string | null;
  updatedAt: string;
};
export declare const pushedValueSchema: z.ZodType<PushedValue>;

export type PushedValuesResponse = {
  values: PushedValue[];
};
export declare const pushedValuesResponseSchema: z.ZodType<PushedValuesResponse>;

export type WebhookSettings = {
  tokenSet: boolean;
};
export declare const webhookSettingsSchema: z.ZodType<WebhookSettings>;

export type WebhookTokenUpdate = {
  token: string | null;
};
export declare const webhookTokenUpdateSchema: z.ZodType<WebhookTokenUpdate>;

export type ChecklistItem = {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
};
export declare const checklistItemSchema: z.ZodType<ChecklistItem>;

export type PlannerChecklist = {
  date: string;
  items: ChecklistItem[];
};
export declare const plannerChecklistSchema: z.ZodType<PlannerChecklist>;

export type PlannerNote = {
  text: string;
  updatedAt: string | null;
};
export declare const plannerNoteSchema: z.ZodType<PlannerNote>;

export type WidgetPrefs = {
  newsFeedUrl: string;
  worldClockZones: string[];
};
export declare const widgetPrefsSchema: z.ZodType<WidgetPrefs>;

export type PlannerState = {
  checklist: PlannerChecklist;
  note: PlannerNote;
  prefs: WidgetPrefs;
};
export declare const plannerStateSchema: z.ZodType<PlannerState>;

export type PlannerChecklistUpdate = {
  today: string;
  items: ChecklistItem[];
};
export declare const plannerChecklistUpdateSchema: z.ZodType<PlannerChecklistUpdate>;

export type PlannerNoteUpdate = {
  text: string;
};
export declare const plannerNoteUpdateSchema: z.ZodType<PlannerNoteUpdate>;

export type AirQuality = {
  state: 'ready' | 'not-configured' | 'unavailable';
  location: WeatherLocation | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
  updatedAt: string | null;
};
export declare const airQualitySchema: z.ZodType<AirQuality>;

export type ExchangeRates = {
  state: 'ready' | 'unavailable';
  base: 'JPY';
  date: string | null;
  rates: {
    NPR: number | null;
    USD: number | null;
    EUR: number | null;
  };
  updatedAt: string | null;
};
export declare const exchangeRatesSchema: z.ZodType<ExchangeRates>;

export type NewsItem = {
  title: string;
  link: string;
  publishedAt: string | null;
  source: string | null;
};
export declare const newsItemSchema: z.ZodType<NewsItem>;

export type WidgetNews = {
  state: 'ready' | 'unavailable';
  feedUrl: string;
  items: NewsItem[];
  hackerNews: NewsItem[];
  updatedAt: string | null;
};
export declare const widgetNewsSchema: z.ZodType<WidgetNews>;

export type LayoutSpan = 3 | 4 | 6 | 8 | 12;
export declare const layoutSpanSchema: z.ZodType<LayoutSpan>;

export type LayoutItem = {
  instanceId: string;
  widgetId: string;
  span: LayoutSpan;
};
export declare const layoutItemSchema: z.ZodType<LayoutItem>;

export type LayoutPage = {
  id: string;
  name: string;
  items: LayoutItem[];
};
export declare const layoutPageSchema: z.ZodType<LayoutPage>;

export type LayoutDocument = {
  pages: LayoutPage[];
};
export declare const layoutDocumentSchema: z.ZodType<LayoutDocument>;

/* Phase 5: Wake-on-LAN, AI sessions (tmux) and the camera widget. */

export type WolDevice = {
  id: string;
  name: string;
  mac: string;
  broadcast: string | null;
};
export declare const wolDeviceSchema: z.ZodType<WolDevice>;

export type WolDeviceInput = {
  name: string;
  mac: string;
  broadcast?: string;
};
export declare const wolDeviceInputSchema: z.ZodType<WolDeviceInput>;

export type WolDevices = {
  devices: WolDevice[];
};
export declare const wolDevicesSchema: z.ZodType<WolDevices>;

export type WolWakeResult = {
  sent: true;
  deviceId: string;
  targets: string[];
  sentAt: string;
};
export declare const wolWakeResultSchema: z.ZodType<WolWakeResult>;

export type AiPane = {
  windowIndex: number;
  paneIndex: number;
  windowName: string;
  command: string;
  active: boolean;
};
export declare const aiPaneSchema: z.ZodType<AiPane>;

export type AiSession = {
  name: string;
  attached: boolean;
  windowCount: number;
  lastActivityAt: string | null;
  panes: AiPane[];
};
export declare const aiSessionSchema: z.ZodType<AiSession>;

export type AiSessions = {
  state: 'ready' | 'unavailable';
  sessions: AiSession[];
  updatedAt: string | null;
};
export declare const aiSessionsSchema: z.ZodType<AiSessions>;

export type AiPaneTail = {
  state: 'ready' | 'unavailable';
  session: string;
  lines: string[];
  updatedAt: string | null;
};
export declare const aiPaneTailSchema: z.ZodType<AiPaneTail>;

export type CameraSettingsView = {
  configured: boolean;
  name: string;
  sourceKind: 'rtsp' | 'snapshot' | null;
  sourceSummary: string | null;
  updatedAt: string | null;
};
export declare const cameraSettingsViewSchema: z.ZodType<CameraSettingsView>;

export type CameraSettingsUpdate = {
  name: string;
  sourceUrl: string;
};
export declare const cameraSettingsUpdateSchema: z.ZodType<CameraSettingsUpdate>;
