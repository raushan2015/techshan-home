import { z } from 'zod';

export const integrationStateSchema = z.enum(['connected', 'not-configured', 'unavailable']);

export const dashboardStatusSchema = z.object({
  weather: integrationStateSchema,
  calendar: integrationStateSchema,
  photos: integrationStateSchema,
  ups: integrationStateSchema,
});

export const weatherLocationSchema = z.object({
  label: z.string().min(2).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().max(80).optional(),
});

export const weatherSettingsSchema = z.object({
  location: weatherLocationSchema,
  temperatureUnit: z.enum(['celsius', 'fahrenheit']),
});

export const weatherSnapshotSchema = z.object({
  state: z.enum(['not-configured', 'loading', 'ready', 'stale', 'unavailable']),
  location: weatherLocationSchema.nullable(),
  temperatureUnit: z.enum(['celsius', 'fahrenheit']),
  timezone: z.string().nullable(),
  current: z.object({
    temperature: z.number().nullable(),
    feelsLike: z.number().nullable(),
    humidity: z.number().nullable(),
    weatherCode: z.number().nullable(),
    isDay: z.boolean().nullable(),
    observedAt: z.string().nullable(),
    observationStation: z.string().nullable(),
    precipitationLastHour: z.number().nullable(),
  }).nullable(),
  hourly: z.array(z.object({
    time: z.string(),
    temperature: z.number().nullable(),
    precipitationProbability: z.number().nullable(),
    weatherCode: z.number().nullable(),
  })),
  updatedAt: z.string().nullable(),
});

export const googleCalendarItemSchema = z.object({
  id: z.string(),
  summary: z.string(),
  primary: z.boolean(),
  selected: z.boolean(),
});

export const googleCalendarStatusSchema = z.object({
  configured: z.boolean(),
  connected: z.boolean(),
  clientIdHint: z.string().nullable(),
  redirectUri: z.string(),
  returnUrl: z.string(),
  calendars: z.array(googleCalendarItemSchema),
  selectedCalendarIds: z.array(z.string()),
  lastSyncedAt: z.string().nullable(),
  lastError: z.string().nullable(),
});

export const calendarEventSchema = z.object({
  id: z.string(),
  calendarId: z.string(),
  calendarName: z.string(),
  summary: z.string(),
  start: z.string(),
  end: z.string().nullable(),
  allDay: z.boolean(),
});

export const calendarEventsSnapshotSchema = z.object({
  state: z.enum(['not-configured', 'disconnected', 'connected', 'stale', 'unavailable']),
  events: z.array(calendarEventSchema),
  lastSyncedAt: z.string().nullable(),
});

export const brandingConfigSchema = z.object({
  name: z.string().min(1).max(40).nullable(),
  customLogo: z.boolean(),
  logoUpdatedAt: z.string().nullable(),
});

export const upsStatusFlagsSchema = z.object({
  bypassActive: z.boolean(),
  avrMode: z.enum(['trim', 'boost']).nullable(),
  testInProgress: z.boolean(),
  shutdownPending: z.boolean(),
  replaceBattery: z.boolean(),
});

export const upsStatusSchema = z.object({
  state: z.enum(['online', 'on-battery', 'low-battery', 'unavailable']),
  statusFlags: z.array(z.string()),
  statusText: z.string(),
  flags: upsStatusFlagsSchema,
  alarm: z.string().nullable(),
  inputVoltage: z.number().nullable(),
  inputFaultVoltage: z.number().nullable(),
  outputVoltage: z.number().nullable(),
  outputFrequency: z.number().nullable(),
  loadPercent: z.number().nullable(),
  loadWatts: z.number().nullable(),
  vaRating: z.number().nullable(),
  batteryVoltage: z.number().nullable(),
  batteryChargePercent: z.number().nullable(),
  batteryVoltageNominal: z.number().nullable(),
  beeperStatus: z.string().nullable(),
  estimatedRuntimeMinutes: z.number().nullable(),
  autoShutdownArmed: z.boolean(),
  updatedAt: z.string().nullable(),
});

export const upsHistoryRangeSchema = z.enum(['24h', '7d', '30d']);

export const upsHistoryPointSchema = z.object({
  time: z.string(),
  inputVoltage: z.number().nullable(),
  outputVoltage: z.number().nullable(),
  loadPercent: z.number().nullable(),
  batteryVoltage: z.number().nullable(),
  batteryChargePercent: z.number().nullable(),
});

export const upsHistorySchema = z.object({
  range: upsHistoryRangeSchema,
  points: z.array(upsHistoryPointSchema),
});

export const upsEventSchema = z.object({
  id: z.string(),
  time: z.string(),
  type: z.enum([
    'mains-lost', 'mains-restored', 'low-battery', 'battery-ok', 'self-test', 'control', 'info',
    'voltage-sag', 'bypass', 'shutdown-pending', 'alarm',
  ]),
  message: z.string(),
});

export const upsOutageSchema = z.object({
  id: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  durationSeconds: z.number().nullable(),
  minBatteryVoltage: z.number().nullable(),
});

export const upsEventsResponseSchema = z.object({
  events: z.array(upsEventSchema),
  outages: z.array(upsOutageSchema),
  stats: z.object({
    totalOutages: z.number(),
    outagesThisMonth: z.number(),
    lastOutageAt: z.string().nullable(),
    totalBackupSeconds: z.number(),
  }),
});

export const upsSettingsSchema = z.object({
  lowBatteryThresholdPct: z.number().min(5).max(50),
  autoShutdown: z.boolean(),
  batteryVoltageLow: z.number().min(30).max(60),
  batteryVoltageHigh: z.number().min(40).max(70),
});

export const upsSelfTestSchema = z.object({
  enabled: z.boolean(),
  weekday: z.number().int().min(0).max(6),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});

export const upsAutomationSchema = z.object({
  selfTest: upsSelfTestSchema,
});

export const upsTimerKindSchema = z.enum(['shutdown', 'restart']);

export const upsDeviceSettingSchema = z.object({
  name: z.string(),
  label: z.string(),
  description: z.string(),
  unit: z.string().nullable(),
  min: z.number(),
  max: z.number(),
  value: z.number().nullable(),
});

export const upsDeviceSettingsResponseSchema = z.object({
  settings: z.array(upsDeviceSettingSchema),
});

export const upsDeviceSettingUpdateSchema = z.object({
  name: z.string(),
  requestedValue: z.number(),
  value: z.number().nullable(),
  verified: z.boolean(),
});

export const upsConnectionModeSchema = z.enum(['local', 'network']);

export const upsConnectionStateSchema = z.enum(['connected', 'connecting', 'disconnected']);

export const upsConnectionSchema = z.object({
  mode: upsConnectionModeSchema,
  host: z.string(),
  port: z.number().int().min(1).max(65535),
  upsName: z.string(),
  username: z.string().nullable(),
  passwordSet: z.boolean(),
  state: upsConnectionStateSchema,
  activeEndpoint: z.string(),
  lastError: z.string().nullable(),
});

export const upsConnectionUpdateSchema = z.object({
  mode: upsConnectionModeSchema,
  host: z.string().trim().max(255),
  port: z.number().int().min(1).max(65535),
  upsName: z.string().trim().min(1).max(64),
  username: z.string().trim().max(64),
  password: z.string().max(300).optional(),
});

export const upsConnectionTestRequestSchema = z.object({
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65535),
  upsName: z.string().trim().min(1).max(64),
  username: z.string().trim().max(64).nullable().optional(),
  password: z.string().max(300).optional(),
});

export const upsConnectionTestResultSchema = z.object({
  ok: z.boolean(),
  upsName: z.string().nullable(),
  state: z.enum(['online', 'on-battery', 'low-battery', 'unavailable']).nullable(),
  statusText: z.string().nullable(),
  batteryChargePercent: z.number().nullable(),
  error: z.string().nullable(),
});

export const upsDetectRequestSchema = z.object({
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65535),
});

export const upsDetectedUpsSchema = z.object({
  name: z.string(),
  description: z.string(),
});

export const upsDetectResponseSchema = z.object({
  ups: z.array(upsDetectedUpsSchema),
});

/* --------------------------- Server monitoring --------------------------- */

export const systemDiskSchema = z.object({
  mount: z.string(),
  label: z.string(),
  totalBytes: z.number(),
  usedBytes: z.number(),
  percent: z.number(),
});

export const systemMemorySchema = z.object({
  totalBytes: z.number(),
  usedBytes: z.number(),
  availableBytes: z.number(),
  percent: z.number(),
});

export const systemNetworkSchema = z.object({
  interface: z.string(),
  rxBytesPerSec: z.number().nullable(),
  txBytesPerSec: z.number().nullable(),
});

export const systemProcessSchema = z.object({
  pid: z.number(),
  name: z.string(),
  cpuPercent: z.number().nullable(),
  memoryBytes: z.number(),
});

export const systemStatsSchema = z.object({
  sampledAt: z.string(),
  cpuPercent: z.number().nullable(),
  coreCount: z.number(),
  perCoreCpuPercent: z.array(z.number().nullable()),
  loadAverage: z.array(z.number()),
  memory: systemMemorySchema,
  uptimeSeconds: z.number(),
  disks: z.array(systemDiskSchema),
  network: systemNetworkSchema,
  processScope: z.enum(['host', 'container']),
  processes: z.array(systemProcessSchema),
});

export const systemHistoryPointSchema = z.object({
  time: z.string(),
  cpuPercent: z.number().nullable(),
  memoryPercent: z.number(),
  rxBytesPerSec: z.number().nullable(),
  txBytesPerSec: z.number().nullable(),
});

export const systemStatsResponseSchema = z.object({
  current: systemStatsSchema.nullable(),
  history: z.array(systemHistoryPointSchema),
});

export const systemDockerContainerSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string(),
  state: z.string(),
  status: z.string(),
  isSelf: z.boolean(),
});

export const systemDockerResponseSchema = z.object({
  available: z.boolean(),
  error: z.string().nullable(),
  containers: z.array(systemDockerContainerSchema),
});

export const systemDockerActionSchema = z.object({
  action: z.enum(['start', 'stop', 'restart']),
});

/* ------------------------ Notifications & webhooks ----------------------- */

export const notificationLevelSchema = z.enum(['info', 'alert']);

export const dashboardNotificationSchema = z.object({
  id: z.string(),
  time: z.string(),
  source: z.string(),
  level: notificationLevelSchema,
  title: z.string(),
  body: z.string().nullable(),
  read: z.boolean(),
});

export const notificationsResponseSchema = z.object({
  notifications: z.array(dashboardNotificationSchema),
  unreadCount: z.number(),
});

export const webhookNotifyRequestSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(2000).optional(),
  level: notificationLevelSchema.optional(),
});

export const webhookValueRequestSchema = z.object({
  key: z.string().min(1).max(64),
  value: z.union([z.string().max(500), z.number()]),
  label: z.string().max(80).optional(),
  unit: z.string().max(16).optional(),
});

export const pushedValueSchema = z.object({
  key: z.string(),
  label: z.string().nullable(),
  value: z.union([z.string(), z.number()]),
  unit: z.string().nullable(),
  updatedAt: z.string(),
});

export const pushedValuesResponseSchema = z.object({
  values: z.array(pushedValueSchema),
});

export const webhookSettingsSchema = z.object({
  tokenSet: z.boolean(),
});

export const webhookTokenUpdateSchema = z.object({
  token: z.string().min(8).max(128).nullable(),
});

export const checklistItemSchema = z.object({
  id: z.string().min(1).max(80),
  text: z.string().min(1).max(200),
  done: z.boolean(),
  createdAt: z.string(),
});

export const plannerChecklistSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(checklistItemSchema).max(100),
});

export const plannerNoteSchema = z.object({
  text: z.string().max(4000),
  updatedAt: z.string().nullable(),
});

export const widgetPrefsSchema = z.object({
  newsFeedUrl: z.string().url().max(500),
  worldClockZones: z.array(z.string().min(1).max(60)).max(8),
});

export const plannerStateSchema = z.object({
  checklist: plannerChecklistSchema,
  note: plannerNoteSchema,
  prefs: widgetPrefsSchema,
});

export const plannerChecklistUpdateSchema = z.object({
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(checklistItemSchema).max(100),
});

export const plannerNoteUpdateSchema = z.object({
  text: z.string().max(4000),
});

export const airQualitySchema = z.object({
  state: z.enum(['ready', 'not-configured', 'unavailable']),
  location: weatherLocationSchema.nullable(),
  europeanAqi: z.number().nullable(),
  pm25: z.number().nullable(),
  pm10: z.number().nullable(),
  ozone: z.number().nullable(),
  nitrogenDioxide: z.number().nullable(),
  updatedAt: z.string().nullable(),
});

export const exchangeRatesSchema = z.object({
  state: z.enum(['ready', 'unavailable']),
  base: z.literal('JPY'),
  date: z.string().nullable(),
  rates: z.object({
    NPR: z.number().nullable(),
    USD: z.number().nullable(),
    EUR: z.number().nullable(),
  }),
  updatedAt: z.string().nullable(),
});

export const newsItemSchema = z.object({
  title: z.string(),
  link: z.string(),
  publishedAt: z.string().nullable(),
  source: z.string().nullable(),
});

export const widgetNewsSchema = z.object({
  state: z.enum(['ready', 'unavailable']),
  feedUrl: z.string(),
  items: z.array(newsItemSchema),
  hackerNews: z.array(newsItemSchema),
  updatedAt: z.string().nullable(),
});

export const layoutSpanSchema = z.union([z.literal(3), z.literal(4), z.literal(6), z.literal(8), z.literal(12)]);

export const layoutItemSchema = z.object({
  instanceId: z.string().min(1).max(80),
  widgetId: z.string().min(1).max(80),
  span: layoutSpanSchema,
});

export const layoutPageSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(40),
  items: z.array(layoutItemSchema).max(40),
});

export const layoutDocumentSchema = z.object({
  pages: z.array(layoutPageSchema).min(1).max(10),
});
/* ------------------------------------------------------------------ */
/* Phase 5: Wake-on-LAN, AI sessions (tmux) and the camera widget.     */
/* ------------------------------------------------------------------ */

export const wolDeviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  mac: z.string(),
  broadcast: z.string().nullable(),
});

export const wolDeviceInputSchema = z.object({
  name: z.string().min(1).max(60),
  mac: z.string().min(11).max(23),
  broadcast: z.string().max(45).optional(),
});

export const wolDevicesSchema = z.object({
  devices: z.array(wolDeviceSchema),
});

export const wolWakeResultSchema = z.object({
  sent: z.literal(true),
  deviceId: z.string(),
  targets: z.array(z.string()),
  sentAt: z.string(),
});

export const aiPaneSchema = z.object({
  windowIndex: z.number(),
  paneIndex: z.number(),
  windowName: z.string(),
  command: z.string(),
  active: z.boolean(),
});

export const aiSessionSchema = z.object({
  name: z.string(),
  attached: z.boolean(),
  windowCount: z.number(),
  lastActivityAt: z.string().nullable(),
  panes: z.array(aiPaneSchema),
});

export const aiSessionsSchema = z.object({
  state: z.enum(['ready', 'unavailable']),
  sessions: z.array(aiSessionSchema),
  updatedAt: z.string().nullable(),
});

export const aiPaneTailSchema = z.object({
  state: z.enum(['ready', 'unavailable']),
  session: z.string(),
  lines: z.array(z.string()),
  updatedAt: z.string().nullable(),
});

export const cameraSettingsViewSchema = z.object({
  configured: z.boolean(),
  name: z.string(),
  sourceKind: z.enum(['rtsp', 'snapshot']).nullable(),
  sourceSummary: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

export const cameraSettingsUpdateSchema = z.object({
  name: z.string().min(1).max(60),
  sourceUrl: z.string().min(1).max(500),
});
