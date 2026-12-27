import type { ElementId } from './elements'

interface Group {
  label: string
  elements: Partial<Record<ElementId, string>>
}

const GROUPS: Group[] = [
  {
    label: 'Attitude',
    elements: {
      CROSSHAIRS: 'Crosshair',
      ARTIFICIAL_HORIZON: 'Horizon',
      HORIZON_SIDEBARS: 'Horizon sides',
      COMPASS_BAR: 'Compass',
      NUMERICAL_HEADING: 'Heading',
      ROLL_ANGLE: 'Roll angle',
      PITCH_ANGLE: 'Pitch angle',
      UP_DOWN_REFERENCE: 'Arrow at steep angles',
      G_FORCE: 'G-force',
      CAMERA_FRAME: 'Camera frame',
    },
  },
  {
    label: 'Flight',
    elements: {
      WARNINGS: 'Warnings',
      FLYMODE: 'Flight mode',
      ITEM_TIMER_1: 'Timer 1',
      ITEM_TIMER_2: 'Timer 2',
      REMAINING_TIME_ESTIMATE: 'Remaining time',
      ALTITUDE: 'Altitude',
      NUMERICAL_VARIO: 'Vertical speed',
      AIRSPEED: 'Airspeed',
      THROTTLE_POS: 'Throttle',
      LIDAR_DIST: 'Rangefinder',
      DISARMED: 'Disarmed',
      READY_MODE: 'Ready to fly',
      POS_HOLD_READY: 'Position hold is ready',
      FLIP_ARROW: 'Arrow after a crash',
      ANTI_GRAVITY: 'Anti gravity',
      STICK_OVERLAY_LEFT: 'Left stick',
      STICK_OVERLAY_RIGHT: 'Right stick',
      GPS_LAP_TIME_CURRENT: 'Current lap',
      GPS_LAP_TIME_PREVIOUS: 'Previous lap',
      GPS_LAP_TIME_BEST3: 'Best three laps',
    },
  },
  {
    label: 'Battery and motors',
    elements: {
      MAIN_BATT_VOLTAGE: 'Battery voltage',
      AVG_CELL_VOLTAGE: 'Cell voltage',
      CURRENT_DRAW: 'Current',
      POWER: 'Power',
      MAH_DRAWN: 'Used capacity',
      WATT_HOURS_DRAWN: 'Used energy',
      MAIN_BATT_USAGE: 'Battery bar',
      EFFICIENCY: 'Efficiency',
      ESC_TMP: 'ESC temperature',
      ESC_RPM: 'Motor speed',
      ESC_RPM_FREQ: 'Motor frequency',
      MOTOR_DIAG: 'Motor bars',
      CORE_TEMPERATURE: 'Processor temperature',
    },
  },
  {
    label: 'Radio and video',
    elements: {
      LINK_QUALITY: 'Link quality',
      RSSI_VALUE: 'RSSI',
      RSSI_DBM_VALUE: 'RSSI in dBm',
      RSNR_VALUE: 'Signal to noise',
      TX_UPLINK_POWER: 'Transmitter power',
      RC_CHANNELS: 'Channels',
      AUX_VALUE: 'Auxiliary channel',
      VTX_CHANNEL: 'Video channel',
    },
  },
  {
    label: 'Navigation',
    elements: {
      GPS_SATS: 'Satellites',
      GPS_SPEED: 'Ground speed',
      GPS_LAT: 'Latitude',
      GPS_LON: 'Longitude',
      HOME_DIR: 'Direction to home',
      HOME_DIST: 'Distance to home',
      FLIGHT_DIST: 'Flown distance',
      NAV_MAP: 'Map of the flight plan',
      WP_NUMBER: 'Current waypoint of all',
      WP_NEXT_NUMBER: 'Next waypoint',
      WP_DISTANCE: 'Distance to the waypoint',
      WP_DIRECTION: 'Direction to the waypoint',
      WP_ETA: 'Time to the waypoint',
      WP_CURRENT_ALT: 'Altitude of the waypoint',
      WP_CURRENT_LAT: 'Latitude of the waypoint',
      WP_CURRENT_LON: 'Longitude of the waypoint',
    },
  },
  {
    label: 'Names and tuning',
    elements: {
      CRAFT_NAME: 'Craft name',
      PILOT_NAME: 'Pilot name',
      PROFILE_NAME: 'OSD profile',
      PID_PROFILE_NAME: 'PID profile',
      RATE_PROFILE_NAME: 'Rate profile',
      BATTERY_PROFILE_NAME: 'Battery profile',
      PIDRATE_PROFILE: 'Numbers of PID and rate profiles',
      ROLL_PIDS: 'Roll PID',
      PITCH_PIDS: 'Pitch PID',
      YAW_PIDS: 'Yaw PID',
      ADJUSTMENT_RANGE: 'Adjusted value',
    },
  },
  {
    label: 'Other',
    elements: {
      RTC_DATETIME: 'Date and time',
      LOG_STATUS: 'Blackbox log',
      TOTAL_FLIGHTS: 'Number of flights',
      CUSTOM_SERIAL_TEXT: 'Text from a serial port',
      DEBUG: 'Debug values 1 – 4',
      DEBUG2: 'Debug values 5 – 8',
    },
  },
  {
    label: 'Drawn by the goggles',
    elements: {
      SYS_GOGGLE_VOLTAGE: 'Goggles voltage',
      SYS_VTX_VOLTAGE: 'Video transmitter voltage',
      SYS_VTX_TEMP: 'Video transmitter temperature',
      SYS_BITRATE: 'Video bitrate',
      SYS_DELAY: 'Video delay',
      SYS_DISTANCE: 'Distance by the video link',
      SYS_LQ: 'Video link quality',
      SYS_GOGGLE_DVR: 'Recording in the goggles',
      SYS_VTX_DVR: 'Recording in the video transmitter',
      SYS_WARNINGS: 'Goggles warnings',
      SYS_FAN_SPEED: 'Fan speed',
    },
  },
]

export const ELEMENT_LABELS: Record<string, string> = Object.assign(
  {},
  ...GROUPS.map(({ elements }) => elements),
)

export const ELEMENT_GROUPS = GROUPS.map(({ label, elements }) => ({
  label,
  ids: Object.keys(elements),
}))

const ALTITUDE_LOOKS = [
  'With decimals',
  'Without decimals',
  'Above sea level, with decimals',
  'Above sea level',
]
const COORDINATE_LOOKS = ['7 decimals', '4 decimals', 'Degrees, minutes, seconds', 'Plus code']

/** In the order of the types that Betaflight numbers them with. */
export const ELEMENT_LOOKS: Partial<Record<ElementId, string[]>> = {
  ALTITUDE: ALTITUDE_LOOKS,
  WP_CURRENT_ALT: ALTITUDE_LOOKS,
  GPS_LAT: COORDINATE_LOOKS,
  GPS_LON: COORDINATE_LOOKS,
  WP_CURRENT_LAT: COORDINATE_LOOKS,
  WP_CURRENT_LON: COORDINATE_LOOKS,
  LINK_QUALITY: ['Mode and quality', 'Quality'],
  MAIN_BATT_USAGE: ['Bar of what is left', 'Bar of what is used', 'Percent left', 'Percent used'],
  RTC_DATETIME: ['Date and time', 'Short date and time', 'Time'],
  VTX_CHANNEL: ['Band, channel and power', 'Power'],
}
