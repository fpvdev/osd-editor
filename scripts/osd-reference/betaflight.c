// Reads scenarios from stdin and prints what the real OSD code of Betaflight draws.
#include "osd/osd_elements.c"

#include "pg/osd_nav_map.h"
#include "pg/gps.h"
#include "pg/gps_lap_timer.h"
#include "pg/vtx_table.h"
#include "flight/mixer_init.h"
#include "flight/nav_trail.h"
#include "sensors/acceleration.h"
#include "sensors/esc_sensor.h"

#include "values.h"

int16_t debug[DEBUG16_VALUE_COUNT];
attitudeEulerAngles_t attitude;
matrix33_t rMat;
acc_t acc;
gpsSolutionData_t gpsSol;
uint16_t GPS_distanceToHome;
int16_t GPS_directionToHome;
uint32_t GPS_distanceFlownInCm;
gpsLapTimerData_t gpsLapTimerData;
float motor[MAX_SUPPORTED_MOTORS];
float rcData[MAX_SUPPORTED_RC_CHANNEL_COUNT];
pidProfile_t *currentPidProfile;
controlRateConfig_t *currentControlRateProfile;
const batteryProfile_t *currentBatteryProfile;
linkQualitySource_e linkQualitySource = LQ_SOURCE_RX_PROTOCOL_CRSF;
mixerRuntime_t mixerRuntime;
dshotTelemetryState_t dshotTelemetryState;
bool useDshotTelemetry = true;
pitot_t pitot;

static pidProfile_t pidProfile;
static controlRateConfig_t rateProfile;
static batteryProfile_t batteryProfile;
static escSensorData_t esc;

PG_REGISTER(batteryConfig_t, batteryConfig, PG_BATTERY_CONFIG, 0);
PG_REGISTER(blackboxConfig_t, blackboxConfig, PG_BLACKBOX_CONFIG, 0);
PG_REGISTER(flightPlanConfig_t, flightPlanConfig, PG_FLIGHT_PLAN_CONFIG, 0);
PG_REGISTER(gpsConfig_t, gpsConfig, PG_GPS_CONFIG, 0);
PG_REGISTER(gpsLapTimerConfig_t, gpsLapTimerConfig, PG_GPS_LAP_TIMER, 0);
PG_REGISTER(imuConfig_t, imuConfig, PG_IMU_CONFIG, 0);
PG_REGISTER(motorConfig_t, motorConfig, PG_MOTOR_CONFIG, 0);
PG_REGISTER(pilotConfig_t, pilotConfig, PG_PILOT_CONFIG, 0);
PG_REGISTER(statsConfig_t, statsConfig, PG_STATS_CONFIG, 0);
PG_REGISTER(vtxSettingsConfig_t, vtxSettingsConfig, PG_VTX_SETTINGS_CONFIG, 0);

uint32_t micros(void) { return value("onTime") * 1e6; }
uint32_t millis(void) { return micros() / 1000; }
bool featureIsEnabled(uint32_t feature) { return feature & (FEATURE_GPS | FEATURE_ESC_SENSOR); }
bool IS_RC_MODE_ACTIVE(boxId_e box) {
    return (box == BOXBLACKBOX && has("logNumber")) || (box == BOXREADY && value("isReady"));
}
bool isAirmodeEnabled(void) { return !strcmp(text("mode"), "AIR "); }
bool isCrashFlipModeActive(void) { return value("isUpsideDownOnGround"); }
bool isUpright(void) { return !value("isUpsideDownOnGround"); }
bool isTryingToArm(void) { return false; }
bool failsafeIsActive(void) { return false; }
void beeperConfirmationBeeps(uint8_t count) {}
uint8_t getCurrentPidProfileIndex(void) { return 0; }
uint8_t getCurrentControlRateProfileIndex(void) { return 0; }
uint8_t getCurrentBatteryProfileIndex(void) { return 0; }

batteryState_e getBatteryState(void) {
    const char *state = text("battery");
    return !strcmp(state, "ok") ? BATTERY_OK : !strcmp(state, "warning") ? BATTERY_WARNING : BATTERY_CRITICAL;
}
uint16_t getBatteryVoltage(void) { return value("voltage"); }
uint16_t getBatteryAverageCellVoltage(void) { return value("cellVoltage"); }
uint8_t getBatteryCellCount(void) { return 4; }
int32_t getAmperage(void) { return value("current"); }
int32_t getMAhDrawn(void) { return value("consumed"); }
float getWhDrawn(void) { return value("wattHours"); }

// The calculation of sensors/battery.c.
uint8_t calculateBatteryPercentageRemaining(void) {
    const uint16_t capacity = batteryProfile.batteryCapacity;
    if (capacity > 0) {
        const int32_t used = getMAhDrawn();
        return used >= capacity ? 0 : constrain((int)((capacity - used) * 100.0f / capacity), 0, 100);
    }
    return constrain(((uint32_t)MAX(0, getBatteryAverageCellVoltage() - batteryProfile.vbatmincellvoltage) * 100) /
        (batteryProfile.vbatmaxcellvoltage - batteryProfile.vbatmincellvoltage), 0, 100);
}

int32_t getEstimatedAltitudeCm(void) { return value("altitude"); }
float getAltitudeAsl(void) { return value("altitudeAboveSea"); }
int16_t getEstimatedVario(void) { return value("verticalSpeed"); }
int32_t rangefinderGetLatestAltitude(void) { return value("lidarDistance"); }

uint8_t getRssiPercent(void) { return value("rssi"); }
uint16_t getRssi(void) { return value("rssi") * RSSI_MAX_VALUE / 100; }
int16_t getRssiDbm(void) { return value("rssiDbm"); }
int16_t getRsnr(void) { return value("signalToNoise"); }
int8_t getActiveAntenna(void) { return valueOrZero("antenna"); }
uint16_t rxGetLinkQuality(void) { return value("linkQuality"); }
uint16_t rxGetLinkQualityPercent(void) { return value("linkQuality"); }
uint8_t rxGetRfMode(void) { return value("radioMode"); }
uint16_t rxGetUplinkTxPwrMw(void) { return value("radioPower"); }

int8_t calculateThrottlePercent(void) { return value("throttle"); }
uint8_t getMotorCount(void) { return 4; }
bool areMotorsRunning(void) { return true; }
float getMotorOutputLow(void) { return 0; }
float getMotorOutputHigh(void) { return 1000; }
float getDshotRpm(uint8_t index) {
    char name[] = "motorSpeeds.0";
    name[12] += index;
    return value(name);
}
float getDshotRpmAverage(void) { return getDshotRpm(0); }
float erpmToRpm(uint32_t erpm) { return erpm; }
bool getDshotSensorData(escSensorData_t *data, int index) { return false; }
escSensorData_t *getEscSensorData(uint8_t index) { return &esc; }
timeUs_t getLastDshotBeaconCommandTimeUs(void) { return 0; }
int16_t getCoreTemperatureCelsius(void) { return value("coreTemperature"); }

int32_t blackboxGetLogNumber(void) { return value("logNumber"); }
bool isBlackboxDeviceWorking(void) { return true; }
bool isBlackboxDeviceFull(void) { return false; }

bool pidOsdAntiGravityActive(void) { return value("isAntiGravityActive"); }
bool posHoldFailure(void) { return false; }
bool posHoldReady(void) { return value("isPositionHoldReady"); }
bool gpsIsHealthy(void) { return true; }
void GPS_distance_cm_bearing(const gpsLocation_t *from, const gpsLocation_t *to, bool dist3d, uint32_t *distance, int32_t *bearing) {}

const char *flightPlanCaptureOsdMessage(void) { return NULL; }
flightPlanNavState_e flightPlanNavGetState(void) { return 0; }
flightPlanAbortReason_e flightPlanNavGetAbortReason(void) { return 0; }
uint8_t flightPlanNavGetCurrentIndex(void) { return has("waypoint.number") ? value("waypoint.number") - 1 : 0; }
float flightPlanNavGetDistanceToWaypointM(void) { return flightPlanConfig()->waypointCount ? value("waypoint.distance") : -1; }
int32_t flightPlanNavGetBearingToWaypointDeciDeg(void) { return flightPlanConfig()->waypointCount ? value("waypoint.direction") : -1; }
uint16_t flightPlanNavGetEtaSeconds(void) { return flightPlanConfig()->waypointCount ? value("waypoint.seconds") : 0; }

const char *getAdjustmentsRangeName(void) { return has("adjustment.name") ? text("adjustment.name") : NULL; }
int getAdjustmentsRangeValue(void) { return value("adjustment.value"); }

vtxDevice_t *vtxCommonDevice(void) { return NULL; }
bool vtxCommonGetPowerIndex(const vtxDevice_t *device, uint8_t *index) { return false; }
bool vtxCommonGetStatus(const vtxDevice_t *device, unsigned *status) { return false; }
void vtxCommonLookupBandChan(const vtxDevice_t *device, uint16_t frequency, uint8_t *band, uint8_t *channel) {}
char vtxCommonLookupBandLetter(const vtxDevice_t *device, int band) { return *text("vtx.band"); }
const char *vtxCommonLookupChannelName(const vtxDevice_t *device, int channel) { return text("vtx.channel"); }
const char *vtxCommonLookupPowerName(const vtxDevice_t *device, int index) { return text("vtx.power"); }

// The points of the map are given, so they do not have to be calculated from coordinates.
static double item(const char *format, int index) {
    char name[64];
    snprintf(name, sizeof(name), format, index);
    return value(name);
}
static int countItems(const char *format) {
    char name[64];
    int count = 0;
    while (snprintf(name, sizeof(name), format, count), has(name)) count++;
    return count;
}
void GPS_distance2d(const gpsLocation_t *from, const gpsLocation_t *to, vector2_t *distance) {
    if (to == &gpsSol.llh) {
        distance->x = value("map.aircraft.0");
        distance->y = value("map.aircraft.1");
    } else {
        distance->x = item("map.waypoints.%d.0", to->lat);
        distance->y = item("map.waypoints.%d.1", to->lat);
    }
}
unsigned navTrailCount(void) { return countItems("map.trail.%d.0"); }
const navTrailPoint_t *navTrailPointAt(unsigned index) {
    static navTrailPoint_t point;
    point.eastM = item("map.trail.%d.0", index);
    point.northM = item("map.trail.%d.1", index);
    return &point;
}
bool flightPlanNavIsActive(void) { return false; }
gpsLocation_t GPS_home_llh;

const char *osdCustomTextGet(void) { return NULL; }

bool cmsDisplayPortRegister(displayPort_t *port) { return false; }
void schedulerIgnoreTaskExecRate(void) {}
void schedulerIgnoreTaskExecTime(void) {}
bool schedulerGetIgnoreTaskExecTime(void) { return false; }
void schedulerSetNextStateTime(timeDelta_t time) {}

static int writeString(displayPort_t *port, uint8_t x, uint8_t y, uint8_t attr, const char *string) {
    const int page = attr & ~DISPLAYPORT_BLINK;
    for (; *string; string++, x++) {
        printf("%d %d %d %d\n", (int8_t)x, (int8_t)y, page * 256 + (uint8_t)*string, attr & DISPLAYPORT_BLINK ? 1 : 0);
    }
    return 0;
}

static int writeChar(displayPort_t *port, uint8_t x, uint8_t y, uint8_t attr, uint8_t character) {
    const char string[] = { character, 0 };
    return writeString(port, x, y, attr, string);
}

static const displayPortVTable_t vTable = { .writeString = writeString, .writeChar = writeChar };
extern const pgRegistry_t osdElementConfig_Registry;
static displayPort_t display = { .vTable = &vTable, .useDeviceBlink = true, .cols = 53, .rows = 20 };

void osdNavMapResetRenderStateForTest(void);

static void drawActiveElement(void) {
    bool isUnfinished;
    do {
        isUnfinished = osdDrawNextActiveElement(&display);
        while (osdDisplayActiveElement());
    } while (isUnfinished);
}

// Draws the map with its own waypoints.
static void drawMap(void) {
    const flightPlanConfig_t plan = *flightPlanConfig();
    flightPlanConfigMutable()->waypointCount = countItems("map.waypoints.%d.0");
    for (int i = 0; i < flightPlanConfig()->waypointCount; i++) {
        flightPlanConfigMutable()->waypoints[i] = (waypoint_t){ .latitude = i, .type = WAYPOINT_TYPE_FLYOVER };
    }
    osdNavMapConfigMutable()->minScaleM = 150;
    osdNavMapResetRenderStateForTest();
    drawActiveElement();
    *flightPlanConfigMutable() = plan;
}

static unsigned units(void) {
    const char *name = text("settings.units");
    return !strcmp(name, "imperial") ? UNIT_IMPERIAL : !strcmp(name, "metric") ? UNIT_METRIC : UNIT_BRITISH;
}

static int choice(const char *path, const char *name, const char *const *names) {
    char full[64];
    snprintf(full, sizeof(full), "%s.%s", path, name);
    int index = 0;
    while (strcmp(text(full), names[index])) index++;
    return index;
}

static uint16_t timer(const char *path) {
    static const char *const sources[] = { "on", "armed-total", "armed-last", "on-or-armed", "launch" };
    static const char *const precisions[] = { "seconds", "hundredths", "tenths" };
    char alarm[64];
    snprintf(alarm, sizeof(alarm), "%s.alarm", path);
    return OSD_TIMER(choice(path, "source", sources), choice(path, "precision", precisions), (int)value(alarm));
}

static void readSettings(void) {
    osdConfig_t *config = osdConfigMutable();
    config->units = units();
    config->alt_alarm = value("settings.altitudeAlarm");
    config->cap_alarm = value("settings.capacityAlarm");
    config->distance_alarm = value("settings.distanceAlarm");
    config->link_quality_alarm = value("settings.linkQualityAlarm");
    config->rssi_alarm = value("settings.rssiAlarm");
    config->rssi_dbm_alarm = value("settings.rssiDbmAlarm");
    config->timers[0] = timer("settings.timers.0");
    config->timers[1] = timer("settings.timers.1");
    config->esc_temp_alarm = value("settings.escTemperatureAlarm");
    config->ahMaxPitch = value("settings.maxHorizonPitch");
    config->ahMaxRoll = value("settings.maxHorizonRoll");
    config->ahInvert = value("settings.isHorizonInverted");
    config->overlay_radio_mode = value("settings.radioMode");
    config->camera_frame_width = value("settings.cameraFrame.width");
    config->camera_frame_height = value("settings.cameraFrame.height");
    config->gps_sats_show_pdop = value("settings.hasPdop");
    config->osdProfileIndex = value("settings.profile");
    changeOsdProfileIndex(config->osdProfileIndex);
    strcpy(config->profile[config->osdProfileIndex - 1], text("settings.profileNames.osd"));
    strcpy(pidProfile.profileName, text("settings.profileNames.pid"));
    strcpy(rateProfile.profileName, text("settings.profileNames.rate"));
    strcpy(batteryProfile.profileName, text("settings.profileNames.battery"));
    config->framerate_hz = 12;
    config->aux_symbol = value("settings.auxiliarySymbol");
    for (int i = 0; i < OSD_RCCHANNELS_COUNT; i++) config->rcChannels[i] = item("settings.shownChannels.%d", i);
    osdWarnSetState(OSD_WARNING_BATTERY_WARNING, true);
    osdWarnSetState(OSD_WARNING_BATTERY_CRITICAL, true);
    batteryProfile.batteryCapacity = value("settings.batteryCapacity");
    batteryProfile.vbatmincellvoltage = value("settings.minCellVoltage");
    batteryProfile.vbatmaxcellvoltage = value("settings.maxCellVoltage");
}

static void readSensors(void) {
    attitude.values.roll = value("roll");
    attitude.values.pitch = value("pitch");
    attitude.values.yaw = value("yaw");
    const double roll = value("roll") * M_PI / 1800, pitch = value("pitch") * M_PI / 1800;
    rMat.m[NWU_U][X] = -sin(pitch);
    rMat.m[NWU_U][Y] = sin(roll) * cos(pitch);
    rMat.m[NWU_U][Z] = cos(roll) * cos(pitch);
    osdGForce = value("gForce");
    osdFlyTime = value("flightTime") * 1e6;
    osdGetStats()->armed_time = value("armedTime") * 1e6;
    osdLaunchTime = value("launchTime") * 1e6;
    osdAuxValue = value("auxiliary");

    stateFlags = value("hasFix") ? GPS_FIX | GPS_FIX_EVER : value("hadFix") ? GPS_FIX_EVER : 0;
    if (value("hasHome")) stateFlags |= GPS_FIX_HOME;
    armingFlags = value("isArmed") ? ARMED : 0;
    flightModeFlags = !strcmp(text("mode"), "ANGL") ? ANGLE_MODE : 0;
    sensorsClear(~0u);
    sensorsSet(SENSOR_GPS | (value("hasAltitude") ? SENSOR_BARO : 0) | (value("hasAirspeed") ? SENSOR_PITOT : 0));
    pitot.airspeed = value("airspeed");

    gpsSol.numSat = value("satellites");
    gpsSol.dop.pdop = value("pdop");
    gpsSol.groundSpeed = value("groundSpeed");
    gpsSol.llh.lat = value("latitude");
    gpsSol.llh.lon = value("longitude");
    GPS_distanceToHome = value("homeDistance");
    GPS_directionToHome = value("homeDirection");
    GPS_distanceFlownInCm = value("flownDistance");
    gpsSol.time = value("lapTimes.current");
    gpsLapTimerData.previousLaps[0] = value("lapTimes.previous");
    gpsLapTimerData.best3Consec = value("lapTimes.bestThree");

    rcData[ROLL] = value("sticks.roll");
    rcData[PITCH] = value("sticks.pitch");
    rcData[YAW] = value("sticks.yaw");
    rcData[THROTTLE] = value("sticks.throttle");
    for (int i = 0; i < 4; i++) {
        char name[] = "motors.0";
        name[7] += i;
        motor[i] = value(name) * 1000;
    }
    esc.temperature = value("escTemperature");
    osdEscDataCombined = &esc;

    strcpy(pilotConfigMutable()->craftName, text("craftName"));
    strcpy(pilotConfigMutable()->pilotName, text("pilotName"));
    statsConfigMutable()->stats_total_flights = value("flightCount");
    vtxSettingsConfigMutable()->band = 1;

    flightPlanConfigMutable()->waypointCount = has("waypoint.count") ? value("waypoint.count") : 0;
    if (has("waypoint.count")) {
        waypoint_t *waypoint = &flightPlanConfigMutable()->waypoints[(int)value("waypoint.number") - 1];
        waypoint->latitude = value("waypoint.latitude");
        waypoint->longitude = value("waypoint.longitude");
        waypoint->altitude = value("waypoint.altitude");
    }
    rtcTime_t date = value("date");
    rtcSet(&date);
}

static void drawElement(int item, int x, int y, int type) {
    // A running timer replaces the home point with the finish line.
    gpsLapTimerData.timerRunning = item == OSD_GPS_LAP_TIME_CURRENT;
    osdElementConfigMutable()->item_pos[item] = OSD_POS(x, y) | (type - 1) << 14 | OSD_PROFILE_1_FLAG;
    activeOsdElementArray[0] = item;
    activeOsdElementCount = 1;
    if (item == OSD_NAV_MAP) {
        drawMap();
    } else {
        drawActiveElement();
    }
}

int main(int argc, char **argv) {
    char line[256];
    int item, x, y, type;
    if (argc > 1) {
        osdElementConfig_Registry.reset.fn(osdElementConfigMutable());
        for (int i = 0; i < OSD_ITEM_COUNT; i++) printf("%d\n", osdElementConfig()->item_pos[i]);
        return 0;
    }
    pidProfile.pid[PID_ROLL] = (pidf_t){ 45, 80, 30, 120, 0 };
    pidProfile.pid[PID_PITCH] = (pidf_t){ 47, 84, 34, 125, 0 };
    pidProfile.pid[PID_YAW] = (pidf_t){ 45, 80, 0, 120, 0 };
    pidProfile.d_max[PID_ROLL] = 40;
    pidProfile.d_max[PID_PITCH] = 46;
    currentPidProfile = &pidProfile;
    currentControlRateProfile = &rateProfile;
    currentBatteryProfile = &batteryProfile;

    while (fgets(line, sizeof(line), stdin)) {
        if (!strcmp(line, "begin\n")) {
            valueCount = 0;
        } else if (!strcmp(line, "ready\n")) {
            readSettings();
            readSensors();
            osdElementsInit(false);
            batteryEfficiencyFilt.k = 1;
            osdUpdateAlarms();
        } else if (sscanf(line, "draw %d %d %d %d", &item, &x, &y, &type) == 4) {
            drawElement(item, x, y, type);
            printf("end\n");
        } else {
            readValue(line);
        }
    }
}
