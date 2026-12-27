// Reads scenarios from stdin and prints the screens that the real OSD code of INAV draws.
#include <math.h>
#include <time.h>

#include "platform.h"
#include "common/filter.h"

// Every value is shown as if it has not changed for a while.
#define pt1FilterApply4(filter, input, frequency, time) (input)

#include "io/osd.c"

#undef pt1FilterApply4
#include "sensors/sensors.h"

#include "values.h"

static const char *pathOf(const char *list, int index, const char *field) {
    static char path[64];
    snprintf(path, sizeof(path), "%s.%d%s", list, index, field);
    return path;
}

static double item(const char *list, int index, const char *field) { return value(pathOf(list, index, field)); }

attitudeEulerAngles_t attitude;
gpsSolutionData_t gpsSol;
gpsLocation_t GPS_home;
uint32_t GPS_distanceToHome;
int16_t GPS_directionToHome;
navSystemStatus_t NAV_Status;
navigationPosControl_t posControl;
radar_pois_t radar_pois[RADAR_MAX_POIS];
rxLinkStatistics_t rxLinkStatistics;
fpVector3_t imuMeasuredAccelBF;
int16_t servo[MAX_SUPPORTED_SERVOS];
uint8_t detectedSensors[SENSOR_INDEX_COUNT];
uint8_t requestedSensors[SENSOR_INDEX_COUNT];
int32_t debug[DEBUG32_VALUE_COUNT];
uint8_t debugMode;
uint16_t cycleTime;
uint16_t averageSystemLoadPercent;
geozone_t geozone;
bool cliMode;
bool cmsInMenu;
const uint32_t baudRates[16];

static batteryProfile_t batteryProfile;
const batteryProfile_t *currentBatteryProfile = &batteryProfile;
static controlConfig_t controlProfile;
const controlConfig_t *currentControlProfile = &controlProfile;

#define CONFIG(type, name, id) PG_REGISTER(type, name, id, 0)
CONFIG(batteryMetersConfig_t, batteryMetersConfig, PG_BATTERY_METERS_CONFIG);
CONFIG(boardAlignment_t, boardAlignment, PG_BOARD_ALIGNMENT);
CONFIG(gimbalConfig_t, gimbalConfig, PG_GIMBAL_CONFIG);
CONFIG(navConfig_t, navConfig, PG_NAV_CONFIG);
CONFIG(rxConfig_t, rxConfig, PG_RX_CONFIG);
CONFIG(statsConfig_t, statsConfig, PG_STATS_CONFIG);
CONFIG(systemConfig_t, systemConfig, PG_SYSTEM_CONFIG);
PG_REGISTER_ARRAY(servoParam_t, MAX_SUPPORTED_SERVOS, servoParams, PG_SERVO_PARAMS, 0);
PG_REGISTER_ARRAY(tempSensorConfig_t, MAX_TEMP_SENSORS, tempSensorConfig, PG_TEMP_SENSOR_CONFIG, 0);
pidProfile_t pidProfile_Storage[MAX_PROFILE_COUNT], *pidProfile_ProfileCurrent = pidProfile_Storage;

static pidBank_t multirotorBank, airplaneBank;
const pidBank_t *pidBank(void) { return value("isAirplane") ? &airplaneBank : &multirotorBank; }
pidType_e pidIndexGetType(pidIndex_e index) {
    return value("isAirplane") && (index == PID_VEL_XY || index == PID_VEL_Z) ? PID_TYPE_NONE : PID_TYPE_PID;
}

timeMs_t millis(void) { return value("time"); }
timeUs_t micros(void) { return value("time") * 1000; }
time_t time(time_t *result) { return value("date") / 1000; }

bool feature(uint32_t mask) { return false; }
bool IS_RC_MODE_ACTIVE(boxId_e box) { return box == BOXBLACKBOX; }
bool isBlackboxDeviceWorking(void) { return true; }
int32_t blackboxGetLogNumber(void) { return value("logNumber"); }
uint8_t getConfigProfile(void) { return value("profile") - 1; }
int16_t rxGetChannelValue(unsigned channel) { return channel < 4 ? item("switches", channel, "") : 0; }
bool failsafeIsReceivingRxData(void) { return true; }

batteryState_e getBatteryState(void) {
    return is("battery", "ok") ? BATTERY_OK : is("battery", "warning") ? BATTERY_WARNING : BATTERY_CRITICAL;
}
batteryState_e checkBatteryVoltageState(void) { return getBatteryState(); }
bool batteryUsesCapacityThresholds(void) { return value("settings.batteryCapacity") && value("isBatteryFullAtStart"); }
bool batteryWasFullWhenPluggedIn(void) { return value("isBatteryFullAtStart"); }
uint8_t getBatteryCellCount(void) { return 4; }
uint16_t getBatteryVoltage(void) { return value("voltage"); }
uint16_t getBatteryRawVoltage(void) { return value("voltage"); }
uint16_t getBatteryRawAverageCellVoltage(void) { return value("cellVoltage"); }
uint16_t getBatterySagCompensatedVoltage(void) { return value("restingVoltage"); }
uint16_t getBatterySagCompensatedAverageCellVoltage(void) { return value("restingCellVoltage"); }
uint8_t calculateBatteryPercentage(void) { return value("percent"); }
uint32_t getBatteryRemainingCapacity(void) { return value("remaining"); }
int16_t getAmperage(void) { return value("current"); }
int32_t getPower(void) { return value("current") * value("voltage") / 100; }
int32_t getMAhDrawn(void) { return value("consumed"); }
int32_t getMWhDrawn(void) { return value("consumedEnergy"); }
bool isPowerSupplyImpedanceValid(void) { return true; }
uint16_t getPowerSupplyImpedance(void) { return value("milliohms"); }

uint16_t getRSSI(void) { return ceil(value("rssi") * RSSI_MAX_VALUE / 100); }
bool navigationPositionEstimateIsHealthy(void) { return value("hasFix"); }
bool isImuHeadingValid(void) { return value("hasHeading"); }
bool pitotIsHealthy(void) { return value("hasAirspeed"); }
bool pitotHasFailed(void) { return false; }
float getAirspeedEstimate(void) { return value("airspeed"); }
float getEstimatedActualPosition(int axis) { return axis == Z ? value("altitude") : 0; }
float getEstimatedActualVelocity(int axis) { return axis == Z ? value("verticalSpeed") : 0; }
uint32_t getTotalTravelDistance(void) { return value("travelled"); }
uint32_t getMinGroundSpeed(uint32_t minimum) { return value("minGroundSpeed") / 100; }
int32_t rangefinderGetLatestRawAltitude(void) { return value("rangefinder"); }
bool getIMUTemperature(int16_t *temperature) { return *temperature = value("imuTemperature"), true; }
bool getBaroTemperature(int16_t *temperature) { return *temperature = value("barometerTemperature"), true; }
float getFlightTime(void) { return value("flightTime"); }
bool isEstimatedWindSpeedValid(void) { return value("hasWind"); }
float getEstimatedWindSpeed(int axis) { return axis == Z ? -value("wind.vertical") : 0; }
float getEstimatedHorizontalWindSpeed(uint16_t *angle) {
    *angle = value("wind.direction") * 100;
    return value("wind.speed");
}
float calculateRemainingFlightTimeBeforeRTH(bool isWindUsed) { return value("remainingFlightTime"); }
float calculateRemainingDistanceBeforeRTH(bool isWindUsed) { return value("remainingDistance"); }

bool navigationIsControllingThrottle(void) { return value("isThrottleAutomatic"); }
int16_t getThrottlePercent(bool isScaled) { return value("throttle"); }
bool isWaypointNavTrackingActive(void) { return has("crossTrack"); }
float navigationGetCrossTrackError(void) { return value("crossTrack"); }
int32_t navigationGetHeadingError(void) { return valueOrZero("courseHold.error") * 100; }
int32_t getCruiseHeadingAdjustment(void) { return valueOrZero("courseHold.adjustment") * 100; }
int32_t navigationGetHomeHeading(void) { return value("takeoffHeading") * 100; }
float getFixedWingLevelTrim(void) { return 0; }
static navigationPIDControllers_t controllers;
const navigationPIDControllers_t *getNavigationPIDControllers(void) { return &controllers; }

int32_t gvGet(uint8_t index) { return item("variables", index, ""); }
int32_t logicConditionGetValue(int8_t index) { return item("conditions", index, ""); }
bool getSensorTemperature(uint8_t index, int16_t *temperature) { return *temperature = item("temperatures", index, ""), true; }
bool isGeozoneActive(void) { return has("fence.distance"); }
float powerLimiterGetRemainingBurstTime(void) { return value("burstTime"); }
uint16_t powerLimiterGetActiveCurrentLimit(void) { return value("settings.currentLimit") * 10; }
uint16_t powerLimiterGetActivePowerLimit(void) { return value("settings.powerLimit") * 10; }
bool powerLimiterIsLimitingCurrent(void) { return getAmperage() > powerLimiterGetActiveCurrentLimit(); }
bool powerLimiterIsLimitingPower(void) { return getPower() > powerLimiterGetActivePowerLimit(); }

static escSensorData_t esc;
escSensorData_t *escSensorGetData(void) { return &esc; }

static char vtxText[3][8];
bool vtxCommonGetOsdInfo(vtxDevice_t *device, vtxDeviceOsdInfo_t *info) {
    info->bandLetter = *text("vtx.band");
    info->channelName = text("vtx.channel");
    info->powerIndexLetter = *text("vtx.power");
    return true;
}

static adsbVehicle_t vehicle;
static adsbVehicleStatus_t adsbStatus = { .vehiclesMessagesTotal = 1 };
adsbVehicleStatus_t *getAdsbStatus(void) { return &adsbStatus; }
uint8_t getActiveVehiclesCount(void) { return value("planes"); }
adsbVehicle_t *findVehicleClosestLimit(int32_t limit) { return has("plane.distance") ? &vehicle : NULL; }
void recalculateVehicle(adsbVehicle_t *plane) {}
bool isEnvironmentOkForCalculatingADSBDistanceBearing(void) { return true; }

// The distance and the direction travel through the coordinates.
bool geoConvertGeodeticToLocal(fpVector3_t *position, const gpsOrigin_t *origin, const gpsLocation_t *place, geoAltitudeConversionMode_e mode) {
    position->x = place->lat - 1;
    position->y = place->lon - 1;
    return true;
}
uint32_t calculateDistanceToDestination(const fpVector3_t *position) { return position->x; }
int32_t calculateBearingToDestination(const fpVector3_t *position) { return position->y; }

// The screen.
static struct { uint16_t character; bool isBlinking; } screen[20][53];

static int writeChar(displayPort_t *port, uint8_t x, uint8_t y, uint16_t character, textAttributes_t attributes) {
    if (x < 53 && y < 20) {
        screen[y][x].character = character;
        screen[y][x].isBlinking = TEXT_ATTRIBUTES_HAVE_BLINK(attributes);
    }
    return 0;
}

static int writeString(displayPort_t *port, uint8_t x, uint8_t y, const char *string, textAttributes_t attributes) {
    while (*string) writeChar(port, x++, y, (uint8_t)*string++, attributes);
    return 0;
}

static bool readChar(displayPort_t *port, uint8_t x, uint8_t y, uint16_t *character, textAttributes_t *attributes) {
    if (x >= 53 || y >= 20) return false;
    *character = screen[y][x].character;
    if (attributes) *attributes = TEXT_ATTRIBUTES_NONE;
    return true;
}

static int clearScreen(displayPort_t *port) {
    for (int i = 0; i < 53 * 20; i++) writeChar(port, i % 53, i / 53, SYM_BLANK, TEXT_ATTRIBUTES_NONE);
    return 0;
}

static int screenSize(const displayPort_t *port) { return port->rows * port->cols; }

static textAttributes_t supportedAttributes(const displayPort_t *port) {
    textAttributes_t attributes = TEXT_ATTRIBUTES_NONE;
    TEXT_ATTRIBUTES_ADD_BLINK(attributes);
    return attributes;
}

static const displayPortVTable_t vTable = {
    .writeChar = writeChar,
    .writeString = writeString,
    .readChar = readChar,
    .clearScreen = clearScreen,
    .screenSize = screenSize,
    .supportedTextAttributes = supportedAttributes,
};
static displayPort_t port = { .vTable = &vTable, .cols = 53, .rows = 20, .maxChar = 511 };

static int choice(const char *name, const char *const *choices) {
    int index = 0;
    while (choices[index] && !is(name, choices[index])) index++;
    return index;
}

static void readSettings(void) {
    static const char *const UNITS[] = { "imperial", "metric", "metric-mph", "uk", "aviation", NULL };
    static const char *const SYMBOLS[] = { "inav", "dji", "betaflight", NULL };
    static const videoSystem_e VIDEO_SYSTEMS[] = { VIDEO_SYSTEM_AVATAR, VIDEO_SYSTEM_DJI_NATIVE, VIDEO_SYSTEM_DJICOMPAT_HD };
    static const char *const SCROLLS[] = { "none", "altitude", "speed", "home-distance", NULL };
    osdConfig_t *config = osdConfigMutable();
    *config = pgResetTemplate_osdConfig;
    config->units = choice("settings.units", UNITS);
    config->video_system = VIDEO_SYSTEMS[choice("settings.symbols", SYMBOLS)];
    config->rssi_alarm = value("settings.rssiAlarm");
    config->time_alarm = value("settings.timeAlarm");
    config->alt_alarm = value("settings.altitudeAlarm");
    config->neg_alt_alarm = value("settings.negativeAltitudeAlarm");
    config->dist_alarm = value("settings.distanceAlarm");
    config->current_alarm = value("settings.currentAlarm");
    config->gforce_alarm = value("settings.gForceAlarm");
    config->link_quality_alarm = value("settings.linkQualityAlarm");
    config->snr_alarm = value("settings.signalToNoiseAlarm");
    config->rssi_dbm_alarm = value("settings.rssiDbmAlarm");
    config->crosshairs_style = value("settings.crosshair") - 1;
    config->crsf_lq_format = value("settings.linkQualityFormat") - 1;
    config->main_voltage_decimals = value("settings.voltageDecimals");
    config->decimals_altitude = value("settings.altitudeDigits");
    config->decimals_distance = value("settings.distanceDigits");
    config->coordinate_digits = value("settings.coordinateDigits");
    config->mAh_precision = value("settings.consumptionDigits");
    config->esc_rpm_precision = value("settings.rpmDigits");
    config->estimations_wind_mps = value("settings.isWindInMetersPerSecond");
    config->hud_homing = value("settings.hasHomingArrows");
    config->hud_homepoint = value("settings.hasHomePoint");
    config->hud_radar_disp = value("settings.hudPeers");
    config->hud_wp_disp = value("settings.hudWaypoints");
    config->camera_fov_h = value("settings.cameraWidth");
    config->camera_fov_v = value("settings.cameraHeight");
    config->camera_uptilt = value("settings.cameraTilt");
    config->ahi_max_pitch = value("settings.maxHorizonPitch");
    config->horizon_offset = value("settings.horizonOffset");
    config->left_sidebar_scroll = choice("settings.leftSidebar", SCROLLS);
    config->right_sidebar_scroll = choice("settings.rightSidebar", SCROLLS);
    config->sidebar_scroll_arrows = value("settings.hasSidebarArrows");
    config->sidebar_height = value("settings.sidebarHeight");
    config->gforce_axis_alarm_min = value("settings.minAxisGForce");
    config->gforce_axis_alarm_max = value("settings.maxAxisGForce");
    config->airspeed_alarm_min = value("settings.minAirspeed");
    config->airspeed_alarm_max = value("settings.maxAirspeed");
    config->imu_temp_alarm_min = value("settings.temperature.min");
    config->imu_temp_alarm_max = value("settings.temperature.max");
    config->baro_temp_alarm_min = value("settings.barometerTemperature.min");
    config->baro_temp_alarm_max = value("settings.barometerTemperature.max");
    config->esc_temp_alarm_min = value("settings.escTemperature.min");
    config->esc_temp_alarm_max = value("settings.escTemperature.max");
    config->plus_code_digits = value("settings.plusCodeDigits");
    config->plus_code_short = value("settings.plusCodeStart") / 2;
    config->hud_radar_range_min = value("settings.hudPeerMin");
    config->hud_radar_range_max = value("settings.hudPeerMax");
    config->hud_margin_h = value("settings.hudMarginX");
    config->hud_margin_v = value("settings.hudMarginY");
    config->adsb_distance_warning = value("settings.planeWarning");
    config->adsb_distance_alert = value("settings.planeAlert");
    config->adsb_warning_style = value("settings.hasPlaneDetails");
    config->ahi_reverse_roll = value("settings.isRollReversed");
    config->ahi_camera_uptilt_comp = value("settings.isTiltCompensated");
    config->sidebar_horizontal_offset = value("settings.sidebarOffset");
    config->osd_switch_indicators_align_left = !value("settings.hasSwitchesFirst");
    config->pan_servo_indicator_show_degrees = value("settings.hasPanDegrees");
    config->temp_label_align = value("settings.isTemperatureAlignedRight") ? OSD_ALIGN_RIGHT : OSD_ALIGN_LEFT;
    batteryProfile.powerLimits.continuousCurrent = value("settings.currentLimit");
    batteryProfile.powerLimits.continuousPower = value("settings.powerLimit");
    for (int i = 0; i < MAX_TEMP_SENSORS; i++) {
        tempSensorConfig_t *sensor = tempSensorConfigMutable(i);
        sensor->osdSymbol = item("settings.temperatureSensors", i, ".symbol");
        sensor->alarm_min = item("settings.temperatureSensors", i, ".min");
        sensor->alarm_max = item("settings.temperatureSensors", i, ".max");
        strncpy(sensor->label, text(pathOf("settings.temperatureSensors", i, ".label")), TEMPERATURE_LABEL_LEN);
    }
    for (int i = 0; i < MAX_CUSTOM_ELEMENTS; i++) {
        static char list[64];
        osdCustomElement_t *element = osdCustomElementsMutable(i);
        element->visibility.type = item("settings.customElements", i, ".visibility.type");
        element->visibility.value = item("settings.customElements", i, ".visibility.value");
        strcpy(element->osdCustomElementText, text(pathOf("settings.customElements", i, ".text")));
        snprintf(list, sizeof(list), "settings.customElements.%d.parts", i);
        for (int part = 0; part < CUSTOM_ELEMENTS_PARTS; part++) {
            element->part[part].type = item(list, part, ".type");
            element->part[part].value = item(list, part, ".value");
        }
    }
    config->osd_pan_servo_range_decadegrees = 36;
    config->osd_switch_indicator0_channel = 1;
    config->osd_switch_indicator1_channel = 2;
    config->osd_switch_indicator2_channel = 3;
    config->osd_switch_indicator3_channel = 4;
    strcpy(config->osd_switch_indicator0_name, text("settings.switchNames.0"));
    strcpy(config->osd_switch_indicator1_name, text("settings.switchNames.1"));
    strcpy(config->osd_switch_indicator2_name, text("settings.switchNames.2"));
    strcpy(config->osd_switch_indicator3_name, text("settings.switchNames.3"));
    batteryProfile.capacity.value = value("settings.batteryCapacity");
    navConfigMutable()->general.min_rth_distance = value("settings.minReturnDistance") * 100;
    navConfigMutable()->general.waypoint_multi_mission_index = SETTING_NAV_WP_MULTI_MISSION_INDEX_DEFAULT;
}

static void readDefaults(void) {
#define PID(bank, name, p, i, d, ff) bank.pid[name] = (pid8_t){ .P = p, .I = i, .D = d, .FF = ff }
    PID(multirotorBank, PID_ROLL, SETTING_MC_P_ROLL_DEFAULT, SETTING_MC_I_ROLL_DEFAULT, SETTING_MC_D_ROLL_DEFAULT, SETTING_MC_CD_ROLL_DEFAULT);
    PID(multirotorBank, PID_PITCH, SETTING_MC_P_PITCH_DEFAULT, SETTING_MC_I_PITCH_DEFAULT, SETTING_MC_D_PITCH_DEFAULT, SETTING_MC_CD_PITCH_DEFAULT);
    PID(multirotorBank, PID_YAW, SETTING_MC_P_YAW_DEFAULT, SETTING_MC_I_YAW_DEFAULT, SETTING_MC_D_YAW_DEFAULT, SETTING_MC_CD_YAW_DEFAULT);
    PID(multirotorBank, PID_LEVEL, SETTING_MC_P_LEVEL_DEFAULT, SETTING_MC_I_LEVEL_DEFAULT, SETTING_MC_D_LEVEL_DEFAULT, 0);
    PID(multirotorBank, PID_HEADING, SETTING_NAV_MC_HEADING_P_DEFAULT, 0, 0, 0);
    PID(multirotorBank, PID_POS_XY, SETTING_NAV_MC_POS_XY_P_DEFAULT, 0, 0, 0);
    PID(multirotorBank, PID_POS_Z, SETTING_NAV_MC_POS_Z_P_DEFAULT, 0, 0, 0);
    PID(multirotorBank, PID_VEL_XY, SETTING_NAV_MC_VEL_XY_P_DEFAULT, SETTING_NAV_MC_VEL_XY_I_DEFAULT, SETTING_NAV_MC_VEL_XY_D_DEFAULT, 0);
    PID(multirotorBank, PID_VEL_Z, SETTING_NAV_MC_VEL_Z_P_DEFAULT, SETTING_NAV_MC_VEL_Z_I_DEFAULT, SETTING_NAV_MC_VEL_Z_D_DEFAULT, 0);
    PID(airplaneBank, PID_ROLL, SETTING_FW_P_ROLL_DEFAULT, SETTING_FW_I_ROLL_DEFAULT, 0, SETTING_FW_FF_ROLL_DEFAULT);
    PID(airplaneBank, PID_PITCH, SETTING_FW_P_PITCH_DEFAULT, SETTING_FW_I_PITCH_DEFAULT, 0, SETTING_FW_FF_PITCH_DEFAULT);
    PID(airplaneBank, PID_YAW, SETTING_FW_P_YAW_DEFAULT, SETTING_FW_I_YAW_DEFAULT, 0, SETTING_FW_FF_YAW_DEFAULT);
    PID(airplaneBank, PID_LEVEL, SETTING_FW_P_LEVEL_DEFAULT, SETTING_FW_I_LEVEL_DEFAULT, SETTING_FW_D_LEVEL_DEFAULT, 0);
    PID(airplaneBank, PID_HEADING, SETTING_NAV_FW_HEADING_P_DEFAULT, 0, 0, 0);
    PID(airplaneBank, PID_POS_XY, SETTING_NAV_FW_POS_XY_P_DEFAULT, SETTING_NAV_FW_POS_XY_I_DEFAULT, SETTING_NAV_FW_POS_XY_D_DEFAULT, 0);
    PID(airplaneBank, PID_POS_Z, SETTING_NAV_FW_POS_Z_P_DEFAULT, SETTING_NAV_FW_POS_Z_I_DEFAULT, SETTING_NAV_FW_POS_Z_D_DEFAULT, 0);
    controlProfile.stabilized.rcExpo8 = SETTING_RC_EXPO_DEFAULT;
    controlProfile.stabilized.rcYawExpo8 = SETTING_RC_YAW_EXPO_DEFAULT;
    controlProfile.stabilized.rates[FD_ROLL] = SETTING_ROLL_RATE_DEFAULT;
    controlProfile.stabilized.rates[FD_PITCH] = SETTING_PITCH_RATE_DEFAULT;
    controlProfile.stabilized.rates[FD_YAW] = SETTING_YAW_RATE_DEFAULT;
    controlProfile.manual.rcExpo8 = SETTING_MANUAL_RC_EXPO_DEFAULT;
    controlProfile.manual.rcYawExpo8 = SETTING_MANUAL_RC_YAW_EXPO_DEFAULT;
    controlProfile.manual.rates[FD_ROLL] = SETTING_MANUAL_ROLL_RATE_DEFAULT;
    controlProfile.manual.rates[FD_PITCH] = SETTING_MANUAL_PITCH_RATE_DEFAULT;
    controlProfile.manual.rates[FD_YAW] = SETTING_MANUAL_YAW_RATE_DEFAULT;
    controlProfile.throttle.rcExpo8 = SETTING_THR_EXPO_DEFAULT;
    controlProfile.throttle.dynPID = SETTING_TPA_RATE_DEFAULT;
    controlProfile.throttle.pa_breakpoint = SETTING_TPA_BREAKPOINT_DEFAULT;
    controlProfile.throttle.fixedWingTauMs = SETTING_FW_TPA_TIME_CONSTANT_DEFAULT;
    batteryProfile.nav.fw.cruise_throttle = SETTING_NAV_FW_CRUISE_THR_DEFAULT;
    batteryProfile.nav.fw.pitch_to_throttle = SETTING_NAV_FW_PITCH2THR_DEFAULT;
    navConfigMutable()->fw.control_smoothness = SETTING_NAV_FW_CONTROL_SMOOTHNESS_DEFAULT;
    navConfigMutable()->fw.minThrottleDownPitchAngle = SETTING_FW_MIN_THROTTLE_DOWN_PITCH_DEFAULT;
    pidProfileMutable()->fwAltControlResponseFactor = SETTING_NAV_FW_ALT_CONTROL_RESPONSE_DEFAULT;
}

static void readSensors(void) {
    attitude.values.roll = value("roll");
    attitude.values.pitch = value("pitch");
    attitude.values.yaw = value("yaw");
    GForce = value("gForce");
    for (int i = 0; i < 3; i++) GForceAxis[i] = item("gForceAxes", i, "");

    stateFlags = (value("hasFix") ? GPS_FIX : 0) | (value("hasHome") ? GPS_FIX_HOME : 0) |
        (value("isAirplane") ? AIRPLANE | FIXED_WING_LEGACY : MULTIROTOR);
    armingFlags = value("isArmed") ? ARMED : 0;
    flightModeFlags = has("courseHold.error") ? NAV_COURSE_HOLD_MODE : 0;
    posControl.flags.isAdjustingAltitude = value("isAltitudeAdjusted");
    posControl.gpsOrigin.alt = value("altitudeAboveSea") - value("altitude");

    gpsSol.numSat = value("satellites");
    gpsSol.hdop = value("hdop");
    gpsSol.groundSpeed = value("groundSpeed");
    posControl.actualState.cog = value("course");
    gpsSol.llh.lat = value("latitude");
    gpsSol.llh.lon = value("longitude");
    gpsSol.llh.alt = value("altitudeAboveSea");
    GPS_distanceToHome = value("homeDistance");
    GPS_directionToHome = value("homeDirection");
    stats.max_speed = value("maxGroundSpeed");
    stats.max_3D_speed = value("max3dSpeed");
    stats.max_air_speed = value("maxAirspeed");
    statsConfigMutable()->stats_total_dist = value("totalDistance");

    rxLinkStatistics.uplinkRSSI = value("rssiDbm");
    rxLinkStatistics.uplinkLQ = value("linkQuality");
    rxLinkStatistics.downlinkLQ = value("downlinkQuality");
    rxLinkStatistics.uplinkSNR = value("signalToNoise");
    rxLinkStatistics.rfMode = value("radioRate");
    rxLinkStatistics.uplinkTXPower = value("radioPower");
    rxLinkStatistics.downlinkTXPower = value("downlinkPower");
    rxLinkStatistics.activeAntenna = value("antenna");
    strcpy(rxLinkStatistics.band, text("radioBand"));
    strcpy(rxLinkStatistics.mode, text("radioMode"));

    esc.rpm = value("escRpm");
    esc.temperature = value("escTemperature") / 10;
    servoParamsMutable(0)->min = 1000;
    servoParamsMutable(0)->max = 2000;
    servoParamsMutable(0)->middle = 1500;
    servo[0] = 1500 + value("panOffset") * 1000 / 360;
    strcpy(systemConfigMutable()->craftName, text("craftName"));
    strcpy(systemConfigMutable()->pilotName, text("pilotName"));

    if (has("plane.distance")) {
        vehicle.calculatedVehicleValues.dist = value("plane.distance");
        vehicle.calculatedVehicleValues.dir = value("plane.direction") * 100;
        vehicle.calculatedVehicleValues.verticalDistance = value("plane.verticalDistance");
        vehicle.calculatedVehicleValues.valid = true;
        vehicle.vehicleValues.heading = value("plane.heading") * 100;
        vehicle.vehicleValues.horVelocity = value("plane.speed");
        vehicle.vehicleValues.emitterType = 1;
    }

    if (has("fence.distance")) {
        geozone.distanceHorToNearestZone = value("fence.distance");
        geozone.distanceVertToNearestZone = value("fence.verticalDistance");
        geozone.directionToNearestZone = value("fence.direction") * 100;
    }

    memset(radar_pois, 0, sizeof(radar_pois));
    for (int i = 0; has(pathOf("peers", i, ".distance")); i++) {
        radar_pois[i] = (radar_pois_t){
            .gps = {
                .lat = item("peers", i, ".distance") * 100 + 1,
                .lon = item("peers", i, ".direction") * 100 + 1,
                .alt = item("peers", i, ".altitude") * 100 + value("altitudeAboveSea"),
            },
            .heading = item("peers", i, ".heading"),
            .lq = item("peers", i, ".signal"),
        };
    }

    int waypoints = 0;
    if (has("waypoints.0.number")) posControl.activeWaypointIndex = value("waypoints.0.number") - 1;
    for (; has(pathOf("waypoints", waypoints, ".distance")); waypoints++) {
        const int index = posControl.activeWaypointIndex + waypoints;
        posControl.waypointList[index].lat = item("waypoints", waypoints, ".distance") * 100 + 1;
        posControl.waypointList[index].lon = item("waypoints", waypoints, ".direction") * 100 + 1;
        // INAV takes the altitude by the last digit of the shown number.
        posControl.waypointList[(index + 1) % 10].alt =
            item("waypoints", waypoints, ".altitude") * 100 + value("altitudeAboveSea");
    }
    posControl.waypointListValid = waypoints > 0;
    posControl.waypointCount = posControl.activeWaypointIndex + waypoints;

}

int main(int argc, char **argv) {
    char line[256];
    int element, x, y;
    osdDisplayPort = &port;
    port.cachedSupportedTextAttributes = supportedAttributes(&port);
    osdDisplayIsReady = true;
    hasExtendedFont = true;
    readDefaults();

    if (argc > 1 && !strcmp(argv[1], "symbols")) {
        osdConfigMutable()->highlight_djis_missing_characters = true;
        for (int i = 0; i < 512; i++) printf("%d\n", getDJICharacter(i & 0xff, i >> 8));
        return 0;
    }
    if (argc > 1 && !strcmp(argv[1], "layout")) {
        pgResetFn_osdLayoutsConfig(osdLayoutsConfigMutable());
        for (int i = 0; i < OSD_ITEM_COUNT; i++) printf("%d\n", osdLayoutsConfig()->item_pos[0][i]);
        return 0;
    }

    while (fgets(line, sizeof(line), stdin)) {
        if (!strcmp(line, "begin\n")) {
            valueCount = 0;
        } else if (!strcmp(line, "ready\n")) {
            port.cols = value("grid.columns");
            port.rows = value("grid.rows");
            readSettings();
            readSensors();
            clearScreen(&port);
        } else if (!strcmp(line, "print\n")) {
            for (int i = 0; i < 53 * 20; i++) {
                const int cx = i % 53, cy = i / 53;
                printf("%d %d %d %d\n", cx, cy, screen[cy][cx].character, screen[cy][cx].isBlinking);
            }
            printf("end\n");
            clearScreen(&port);
        } else if (sscanf(line, "draw %d %d %d", &element, &x, &y) == 3) {
            osdLayoutsConfigMutable()->item_pos[0][element] = OSD_POS(x, y) | OSD_VISIBLE_FLAG;
            osdDrawSingleElement(element);
        } else {
            readValue(line);
        }
    }
}
