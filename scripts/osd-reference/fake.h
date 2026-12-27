// Stands in for the parts of ArduPilot that feed the OSD, so that its drawing code runs unchanged.
#pragma once

#include <algorithm>
#include <cfloat>
#include <cmath>
#include <cstdarg>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctype.h>
#include <memory>
#include <string>

#define OSD_ENABLED 1
#define OSD_PARAM_ENABLED 0
#define HAL_WITH_MSP_DISPLAYPORT 1
#define HAL_WITH_OSD_BITMAP 1
#define HAL_WITH_ESC_TELEM 1
#define HAL_MSP_ENABLED 1
#define HAL_GCS_ENABLED 0
#define HAL_PLUSCODE_ENABLE 1
#define HAL_BOARD_CHIBIOS 10
#define HAL_BOARD_SITL 3
#define CONFIG_HAL_BOARD HAL_BOARD_SITL
#define AP_OSD_LINK_STATS_EXTENSIONS_ENABLED 1
#define AP_OSD_CALLSIGN_FROM_SD_ENABLED 1
#define AP_BATTERY_ENABLED 1
#define AP_RSSI_ENABLED 1
#define AP_RPM_ENABLED 1
#define AP_FENCE_ENABLED 1
#define AP_TERRAIN_AVAILABLE 1
#define AP_RANGEFINDER_ENABLED 1
#define AP_AIRSPEED_ENABLED 1
#define AP_RTC_ENABLED 1
#define AP_VIDEOTX_ENABLED 1
#define AP_RC_CHANNEL_ENABLED 0
#define AP_MSP_INAV_FONTS_ENABLED 1
#define BARO_MAX_INSTANCES 3
#define NOTIFY_TEXT_BUFFER_SIZE 51
#define OSD_MSP_DISPLAYPORT_MAX_STRING_LENGTH 30
#define APM_BUILD_TYPE(type) 0

#define FALLTHROUGH [[fallthrough]]
#define FMT_PRINTF(a, b)
#define IGNORE_RETURN(x) do { if (x) {} } while (0)
#define CLASS_NO_COPY(c) c(const c &other) = delete; c &operator=(const c &) = delete
#define ARRAY_SIZE(a) (sizeof(a) / sizeof(a[0]))
#define NEW_NOTHROW new
#define DEV_PRINTF(...)
#define GCS_SEND_TEXT(...)
#define WITH_SEMAPHORE(s)
#define FUNCTOR_BIND_MEMBER(...) 0

#undef M_PI
#define M_PI (3.141592653589793238462643383279502884)
#define M_2PI (M_PI * 2)
#define DEG_TO_RAD (M_PI / 180.0f)
#define RAD_TO_DEG (180.0f / M_PI)
#define RAD_TO_CDEG (18000.0f / M_PI)

template <typename A, typename B> auto MIN(const A &a, const B &b) -> decltype(a < b ? a : b) { return a < b ? a : b; }
template <typename A, typename B> auto MAX(const A &a, const B &b) -> decltype(a > b ? a : b) { return a > b ? a : b; }
inline float radians(float deg) { return deg * DEG_TO_RAD; }
inline float degrees(float rad) { return rad * RAD_TO_DEG; }
inline float rad_to_cd(float rad) { return rad * RAD_TO_CDEG; }
inline bool is_positive(float v) { return v >= FLT_EPSILON; }
inline float constrain_float(float v, float low, float high) { return v < low ? low : v > high ? high : v; }
inline int16_t constrain_int16(int16_t v, int16_t low, int16_t high) { return v < low ? low : v > high ? high : v; }
inline int32_t constrain_int32(int32_t v, int32_t low, int32_t high) { return v < low ? low : v > high ? high : v; }
inline float wrap_2PI(float rad) {
    float res = fmodf(rad, float(M_2PI));
    return res < 0 ? res + float(M_2PI) : res;
}
inline int wrap_360_cd(int angle) {
    int res = angle % 36000;
    return res < 0 ? res + 36000 : res;
}
struct Vector2f {
    float x, y;
    float length() const { return sqrtf(x * x + y * y); }
};
struct Vector3f {
    float x, y, z;
    float length() const { return sqrtf(x * x + y * y + z * z); }
};

enum ap_var_type { AP_PARAM_NONE, AP_PARAM_INT8, AP_PARAM_INT16, AP_PARAM_INT32, AP_PARAM_FLOAT, AP_PARAM_VECTOR3F, AP_PARAM_GROUP };

struct AP_Param {
    struct GroupInfo {
        const char *name;
        ptrdiff_t offset;
        union {
            const struct GroupInfo *group_info;
            const float def_value;
            ptrdiff_t def_value_offset;
        };
        uint16_t flags;
        uint8_t idx;
        uint8_t type;
    };
    struct defaults_table_struct { const char *name; float value; };
    static void setup_object_defaults(const void *object, const GroupInfo *info);
    static void set_defaults_from_table(const defaults_table_struct *, uint8_t) {}
    static void set_value(uint8_t type, void *ptr, float value);
};
template <typename T, ap_var_type PT> struct AP_ParamT {
    static const ap_var_type vtype = PT;
    T value;
    operator const T &() const { return value; }
    const T &get() const { return value; }
    void set(const T &v) { value = v; }
    void set_default(const T &v) { value = v; }
    void set_and_default(const T &v) { value = v; }
};
typedef AP_ParamT<int8_t, AP_PARAM_INT8> AP_Int8;
typedef AP_ParamT<int16_t, AP_PARAM_INT16> AP_Int16;
typedef AP_ParamT<int32_t, AP_PARAM_INT32> AP_Int32;
typedef AP_ParamT<float, AP_PARAM_FLOAT> AP_Float;

#define AP_PARAM_FLAG_NESTED_OFFSET 1
#define AP_PARAM_FLAG_ENABLE 4
#define AP_PARAM_FLAG_DEFAULT_POINTER 32
#define AP_PARAM_FLAG_HIDDEN 128
#define AP_VAROFFSET(type, element) (((ptrdiff_t)(&((const type *)1)->element)) - 1)
#define AP_CLASSTYPE(clazz, element) ((uint8_t)(((const clazz *)1)->element.vtype))
#define AP_GROUPINFO_FLAGS(name, idx, clazz, element, def, flags) { name, AP_VAROFFSET(clazz, element), {def_value : def}, flags, idx, AP_CLASSTYPE(clazz, element) }
#define AP_GROUPINFO_FLAGS_DEFAULT_POINTER(name, idx, clazz, element, def) { name, AP_VAROFFSET(clazz, element), {def_value_offset : AP_VAROFFSET(clazz, element) - AP_VAROFFSET(clazz, def)}, AP_PARAM_FLAG_DEFAULT_POINTER, idx, AP_CLASSTYPE(clazz, element) }
#define AP_GROUPINFO(name, idx, clazz, element, def) AP_GROUPINFO_FLAGS(name, idx, clazz, element, def, 0)
#define AP_SUBGROUPINFO(element, name, idx, thisclazz, elclazz) { name, AP_VAROFFSET(thisclazz, element), { group_info : elclazz::var_info }, AP_PARAM_FLAG_NESTED_OFFSET, idx, AP_PARAM_GROUP }
#define AP_GROUPEND { "", 0, { group_info : nullptr }, 0, 0xff, AP_PARAM_NONE }

#define SENSORS_FLOAT(X) \
    X(roll) X(pitch) X(yaw) X(altitude) X(velocityNorth) X(velocityEast) X(velocityDown) X(climbRate) \
    X(homeDistance) X(airspeed) X(airspeed1) X(airspeed2) X(windNorth) X(windEast) X(windDown) \
    X(voltage) X(voltage2) X(restingVoltage) X(current) X(current2) X(consumed) X(consumed2) \
    X(averageCurrent) X(maxBatteryVoltage) X(rssi) X(waypointDistance) X(crosstrack) X(rpm) X(escRpm) X(escCurrent) \
    X(maxSpeed) X(maxCurrent) X(maxAltitude) X(maxDistance) X(distance) \
    X(temperature) X(temperature2) X(airspeedTemperature) X(terrainAltitude) X(rangefinder) \
    X(flap) X(stallAirspeed)
#define SENSORS_INT(X) \
    X(hasVelocity) X(hasHome) X(homeBearing) X(hasAirspeed) X(hasAirspeed1) X(hasAirspeed2) \
    X(hasPercent) X(percent) X(hasCurrent) X(hasConsumed) X(linkQuality) X(satellites) X(gpsStatus) X(hdop) \
    X(latitude) X(longitude) X(waypointBearing) X(waypointNumber) X(flightTime) X(throttle) X(hasRpm) X(hasEsc) \
    X(escTemperature) X(hasClock) X(hour) X(minute) X(vtxPower) X(isVtxInPit) X(isVtxReady) X(hasTerrain) \
    X(isFenceEnabled) X(isFenceBreached) X(hasRangefinder) X(hasFlap) X(canStall) X(isArmed) X(messageAge) \
    X(radioPower) X(radioRssi) X(radioSnr) X(radioAntenna) X(radioQuality) X(radioMode) X(mspOptions)
struct Sensors {
#define X(name) float name;
    SENSORS_FLOAT(X)
#undef X
#define X(name) int32_t name;
    SENSORS_INT(X)
#undef X
    char mode[32], message[64], callsign[64];
};
extern Sensors sensors;

namespace AP_HAL {
struct BetterStream { virtual size_t write(uint8_t c) = 0; };
struct Util {
    int vsnprintf(char *str, size_t size, const char *format, va_list ap);
    int snprintf(char *, size_t, const char *, ...) { return 0; }
};
struct Scheduler {
    enum { PRIORITY_IO };
    void thread_create(...) {}
    void delay(int) {}
};
struct HAL { Util *util; Scheduler *scheduler; };
struct Semaphore { void take_blocking() {} void give() {} };
struct Device {
    Semaphore *get_semaphore() { static Semaphore s; return &s; }
    bool write_register(uint8_t, uint8_t) { return true; }
    bool read_registers(uint8_t, uint8_t *, uint32_t) { return true; }
    bool transfer(const uint8_t *, uint32_t, uint8_t *, uint32_t) { return true; }
    bool transfer_fullduplex(uint8_t *, uint32_t) { return true; }
};
template <typename T> using OwnPtr = std::unique_ptr<T>;
inline uint32_t millis() { return 1000000; }
[[noreturn]] inline void panic(const char *) { abort(); }
}
struct HAL_Semaphore {};

struct Location {
    int32_t lat, lng;
    float get_distance(const Location &) const { return sensors.homeDistance; }
    int32_t get_bearing_to(const Location &) const { return sensors.homeBearing; }
};
struct AP_AHRS {
    HAL_Semaphore &get_semaphore() { static HAL_Semaphore s; return s; }
    void get_relative_position_D_home(float &d) { d = -sensors.altitude; }
    Vector2f groundspeed_vector() { return {sensors.velocityNorth, sensors.velocityEast}; }
    bool get_location(Location &) { return sensors.hasHome; }
    bool home_is_set() { return sensors.hasHome; }
    const Location &get_home() { static Location l; return l; }
    bool airspeed_EAS(float &v) { v = sensors.airspeed; return sensors.hasAirspeed; }
    Vector3f wind_estimate() { return {sensors.windNorth, sensors.windEast, sensors.windDown}; }
    bool get_velocity_NED(Vector3f &v) { v = {sensors.velocityNorth, sensors.velocityEast, sensors.velocityDown}; return sensors.hasVelocity; }
};
struct AP_Vehicle {
    void get_osd_attitude_rad(float &r, float &p, float &y) { r = sensors.roll; p = sensors.pitch; y = sensors.yaw; }
    bool get_stall_warning_airspeed(float, float &v) { v = sensors.stallAirspeed; return sensors.canStall; }
};
struct AP_BattMonitor {
    float voltage(uint8_t i = 0) { return i ? sensors.voltage2 : sensors.voltage; }
    float voltage_resting_estimate(uint8_t) { return sensors.restingVoltage; }
    bool capacity_remaining_pct(uint8_t &p) { p = sensors.hasPercent ? sensors.percent : 0; return sensors.hasPercent; }
    bool current_amps(float &a, uint8_t i = 0) { a = i ? sensors.current2 : sensors.current; return sensors.hasCurrent; }
    bool consumed_mah(float &m, uint8_t i = 0) { m = i ? sensors.consumed2 : sensors.consumed; return sensors.hasConsumed; }
};
struct AP_RSSI {
    static AP_RSSI *get_singleton() { static AP_RSSI s; return &s; }
    float read_receiver_rssi() { return sensors.rssi; }
    float read_receiver_link_quality() { return sensors.linkQuality; }
};
struct AP_Notify {
    static AP_Notify *get_singleton() { static AP_Notify s; return &s; }
    struct Flags { bool armed, failsafe_radio, failsafe_battery; };
    static Flags flags;
    const char *get_flight_mode_str() { return sensors.mode; }
    const char *get_text() { return sensors.message; }
    uint32_t get_text_updated_millis() { return AP_HAL::millis() - sensors.messageAge; }
};
struct AP_GPS {
    enum GPS_Status { NO_GPS, NO_FIX, GPS_OK_FIX_2D, GPS_OK_FIX_3D };
    uint8_t num_sats() { return sensors.satellites; }
    int status() { return sensors.gpsStatus; }
    uint16_t get_hdop() { return sensors.hdop; }
    const Location &location() { static Location l; l = {sensors.latitude, sensors.longitude}; return l; }
};
struct AP_RPM {
    static const AP_RPM *get_singleton() { static AP_RPM s; return &s; }
    bool get_rpm(uint8_t, float &v) const { v = sensors.rpm; return sensors.hasRpm; }
};
struct AP_ESC_Telem {
    bool get_temperature(uint8_t, int16_t &t) const { t = sensors.escTemperature; return sensors.hasEsc; }
    bool get_highest_temperature(int16_t &t) const { t = sensors.escTemperature; return sensors.hasEsc; }
    uint8_t get_max_rpm_esc() const { return 0; }
    bool get_rpm(uint8_t, float &v) const { v = sensors.escRpm; return sensors.hasEsc; }
    bool get_current(uint8_t, float &v) const { v = sensors.escCurrent; return sensors.hasEsc; }
};
struct AP_Baro {
    HAL_Semaphore &get_semaphore() { static HAL_Semaphore s; return s; }
    float get_climb_rate() { return sensors.climbRate; }
    float get_temperature(uint8_t i = 0) { return i ? sensors.temperature2 : sensors.temperature; }
};
struct AP_Airspeed {
    static AP_Airspeed *get_singleton() { static AP_Airspeed s; return &s; }
    float get_airspeed(uint8_t i = 0) { return i ? sensors.airspeed2 : sensors.airspeed1; }
    bool healthy(uint8_t i = 0) { return i ? sensors.hasAirspeed2 : sensors.hasAirspeed1; }
    bool get_temperature(float &t) { t = sensors.airspeedTemperature; return true; }
};
struct AP_Stats { uint32_t get_flight_time_s() { return sensors.flightTime; } };
struct AP_RTC {
    bool get_local_time(uint8_t &h, uint8_t &m, uint8_t &s, uint16_t &ms) {
        h = sensors.hour; m = sensors.minute; s = 0; ms = 0;
        return sensors.hasClock;
    }
};
struct AP_VideoTX {
    enum class VideoOptions { VTX_PITMODE };
    static AP_VideoTX *get_singleton() { static AP_VideoTX s; return &s; }
    bool has_option(VideoOptions) { return sensors.isVtxInPit; }
    uint16_t get_power_mw() { return sensors.vtxPower; }
    bool is_configuration_finished() { return sensors.isVtxReady; }
};
struct AP_Terrain { bool height_above_terrain(float &h, bool) { h = sensors.terrainAltitude; return sensors.hasTerrain; } };
struct AC_Fence {
    bool enabled() { return sensors.isFenceEnabled; }
    bool present() { return sensors.isFenceEnabled; }
    bool get_breaches() { return sensors.isFenceBreached; }
};
enum Rotation { ROTATION_PITCH_270 };
struct RangeFinder {
    enum class Status { NotConnected, Good = 4 };
    static RangeFinder *get_singleton() { static RangeFinder s; return &s; }
    Status status_orient(Rotation) { return sensors.hasRangefinder ? Status::Good : Status::NotConnected; }
    float distance_orient(Rotation) { return sensors.rangefinder; }
};
struct SRV_Channel { enum Function { k_flap, k_flap_auto }; };
struct SRV_Channels {
    static bool function_assigned(SRV_Channel::Function) { return sensors.hasFlap; }
    static float get_slew_limited_output_scaled(SRV_Channel::Function) { return sensors.flap; }
};
struct GCS { int16_t get_hud_throttle() { return sensors.throttle; } };
inline GCS &gcs() { static GCS g; return g; }
struct LinkStatus { int16_t link_quality; uint8_t rf_mode; int16_t tx_power; int8_t rssi_dbm, snr, active_antenna; };
struct AP_RCProtocol {
    LinkStatus get_link_status() {
        return {int16_t(sensors.radioQuality), uint8_t(sensors.radioMode), int16_t(sensors.radioPower),
                int8_t(sensors.radioRssi), int8_t(sensors.radioSnr), int8_t(sensors.radioAntenna)};
    }
};
struct FileData { const uint8_t *data; uint32_t length; };
struct AP_Filesystem {
    FileData *load_file(const char *) { return new FileData{(const uint8_t *)sensors.callsign, uint32_t(strlen(sensors.callsign))}; }
};
struct AP_SerialManager { enum { SerialProtocol_MSP_DisplayPort }; };
struct AP_MSP_Telem_Backend {
    void init_uart() {}
    void msp_displayport_set_options(uint8_t, uint8_t) {}
    void msp_displayport_clear_screen() {}
    void msp_displayport_grab() {}
    void msp_displayport_draw_screen() {}
    void process_incoming_data() {}
    void msp_displayport_write_string(uint8_t col, uint8_t row, bool blink, const char *string, uint8_t font_table);
};
struct AP_MSP {
    enum class Option : uint8_t { DISPLAYPORT_BTFL_SYMBOLS = 1U << 2, DISPLAYPORT_INAV_SYMBOLS = 1U << 3 };
    bool is_option_enabled(Option o) const { return sensors.mspOptions & uint8_t(o); }
    AP_MSP_Telem_Backend *find_protocol(int) const { static AP_MSP_Telem_Backend b; return &b; }
};

namespace AP {
#define SINGLETON(type, name) inline type &name() { static type s; return s; }
SINGLETON(AP_AHRS, ahrs)
SINGLETON(AP_BattMonitor, battery)
SINGLETON(AP_GPS, gps)
SINGLETON(AP_Baro, baro)
SINGLETON(AP_ESC_Telem, esc_telem)
SINGLETON(AP_RTC, rtc)
SINGLETON(AP_RCProtocol, RC)
SINGLETON(AP_Filesystem, FS)
inline AP_RCProtocol *crsf() { return &RC(); }
inline AP_Vehicle *vehicle() { static AP_Vehicle v; return &v; }
inline AP_Stats *stats() { static AP_Stats s; return &s; }
inline AP_Terrain *terrain() { static AP_Terrain t; return &t; }
inline AC_Fence *fence() { static AC_Fence f; return &f; }
inline const AP_MSP *msp() { static AP_MSP m; return &m; }
}
