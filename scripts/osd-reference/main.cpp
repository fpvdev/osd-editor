// Reads scenarios from stdin and prints every string the real OSD code sends to the goggles.
#include "fake.h"
#define private public
#define protected public
#include <AP_OSD/AP_OSD_MAX7456.h>
#include <AP_OSD/AP_OSD_MSP.h>
#include <AP_OSD/AP_OSD_MSP_DisplayPort.h>
#undef private
#undef protected
#include <AP_HAL/utility/print_vprintf.h>
#include <iostream>
#include <sstream>

Sensors sensors;
AP_Notify::Flags AP_Notify::flags;
static AP_HAL::Util util;
static AP_HAL::Scheduler scheduler;
static const AP_HAL::HAL fake_hal{&util, &scheduler};
const AP_HAL::HAL &hal = fake_hal;

int AP_HAL::Util::vsnprintf(char *str, size_t size, const char *format, va_list ap) {
    struct Printer : BetterStream {
        std::string text;
        size_t write(uint8_t c) override { text += char(c); return 1; }
    } printer;
    print_vprintf(&printer, format, ap);
    const size_t length = std::min(printer.text.size(), size - 1);
    memcpy(str, printer.text.data(), length);
    str[length] = 0;
    return int(printer.text.size());
}

void AP_Param::set_value(uint8_t type, void *ptr, float value) {
    switch (type) {
    case AP_PARAM_INT8: ((AP_Int8 *)ptr)->set(value); break;
    case AP_PARAM_INT16: ((AP_Int16 *)ptr)->set(value); break;
    case AP_PARAM_INT32: ((AP_Int32 *)ptr)->set(value); break;
    case AP_PARAM_FLOAT: ((AP_Float *)ptr)->set(value); break;
    }
}

void AP_Param::setup_object_defaults(const void *object, const GroupInfo *info) {
    for (; info->type != AP_PARAM_NONE; info++) {
        if (info->type == AP_PARAM_GROUP) continue;
        char *ptr = (char *)object + info->offset;
        const float value = info->flags & AP_PARAM_FLAG_DEFAULT_POINTER ? *(float *)(ptr - info->def_value_offset) : info->def_value;
        set_value(info->type, ptr, value);
    }
}

static void print_text(uint8_t col, uint8_t row, uint8_t page, const char *text, size_t length) {
    printf("%u %u %u ", col, row, page);
    for (size_t i = 0; i < length; i++) printf("%02x", (uint8_t)text[i]);
    printf("\n");
}

void AP_MSP_Telem_Backend::msp_displayport_write_string(uint8_t col, uint8_t row, bool, const char *string, uint8_t font_table) {
    print_text(col, row, font_table, string, strnlen(string, OSD_MSP_DISPLAYPORT_MAX_STRING_LENGTH));
}

struct AnalogOSD : AP_OSD_MAX7456 {
    AnalogOSD(AP_OSD &osd, vid_format format) : AP_OSD_MAX7456(osd, nullptr) { _format = format; }
    void write(uint8_t x, uint8_t y, const char *text) override { print_text(x, y, 0, text, strlen(text)); }
};

AP_OSD_Backend *AP_OSD_MSP::probe(AP_OSD &) { return nullptr; }

struct Param { void *ptr; uint8_t type; };

template <typename F> static void walk(const AP_Param::GroupInfo *info, char *base, const std::string &prefix, F visit) {
    for (; info->type != AP_PARAM_NONE; info++) {
        const std::string name = prefix + info->name;
        if (info->type == AP_PARAM_GROUP) walk(info->group_info, base + info->offset, name, visit);
        else if (!(info->flags & AP_PARAM_FLAG_HIDDEN)) visit(name, Param{base + info->offset, info->type});
    }
}

static float read_param(const Param &p) {
    switch (p.type) {
    case AP_PARAM_INT8: return *(int8_t *)p.ptr;
    case AP_PARAM_INT16: return *(int16_t *)p.ptr;
    case AP_PARAM_INT32: return *(int32_t *)p.ptr;
    default: return *(float *)p.ptr;
    }
}

static void print_table(const char *name, const uint8_t *table, size_t size) {
    printf("%s", name);
    for (size_t i = 0; i < size; i++) printf(" %u", table[i]);
    printf("\n");
}

static void print_firmware() {
    AP_OSD osd;
    walk(AP_OSD::var_info, (char *)&osd, "OSD", [](const std::string &name, const Param &p) {
        printf("param %s %u %g\n", name.c_str(), p.type, read_param(p));
    });
    print_table("ardupilot", AP_OSD_Backend::symbols, AP_OSD_NUM_SYMBOLS);
    print_table("betaflight", AP_OSD_MSP_DisplayPort::symbols, AP_OSD_NUM_SYMBOLS);
    print_table("inav", &AP_OSD_MSP_DisplayPort::ap_to_inav_symbols_map[0][0], 512);
}

static bool set_sensor(const std::string &name, const std::string &value) {
#define X(field) if (name == #field) { sensors.field = strtof(value.c_str(), nullptr); return true; }
    SENSORS_FLOAT(X)
#undef X
#define X(field) if (name == #field) { sensors.field = strtol(value.c_str(), nullptr, 10); return true; }
    SENSORS_INT(X)
#undef X
#define X(field) if (name == #field) { strncpy(sensors.field, value.c_str(), sizeof(sensors.field) - 1); return true; }
    X(mode) X(message) X(callsign)
#undef X
    return false;
}

int main(int argc, char **) {
    if (argc > 1) {
        print_firmware();
        return 0;
    }
    AP_OSD *osd = nullptr;
    std::string line;
    while (std::getline(std::cin, line)) {
        std::istringstream in(line);
        std::string kind, name, value;
        in >> kind >> name;
        std::getline(in >> std::ws, value);
        if (kind == "begin") {
            AP_OSD::_singleton = nullptr;
            osd = new AP_OSD();
            memset(&sensors, 0, sizeof(sensors));
        } else if (kind == "param") {
            bool found = false;
            walk(AP_OSD::var_info, (char *)osd, "OSD", [&](const std::string &n, const Param &p) {
                if (n != name) return;
                AP_Param::set_value(p.type, p.ptr, strtof(value.c_str(), nullptr));
                found = true;
            });
            if (!found) { fprintf(stderr, "no parameter %s\n", name.c_str()); return 1; }
        } else if (kind == "sensor") {
            if (!set_sensor(name, value)) { fprintf(stderr, "no sensor %s\n", name.c_str()); return 1; }
        } else if (kind == "draw") {
            AP_Notify::flags.armed = sensors.isArmed;
            osd->nav_info = {sensors.waypointDistance, sensors.waypointBearing, sensors.crosstrack, uint16_t(sensors.waypointNumber)};
            osd->_stats.max_speed_mps = sensors.maxSpeed;
            osd->_stats.max_current_a = sensors.maxCurrent;
            osd->_stats.max_alt_m = sensors.maxAltitude;
            osd->_stats.max_dist_m = sensors.maxDistance;
            osd->_stats.last_distance_m = sensors.distance;
            osd->_stats.avg_current_a = sensors.averageCurrent;
            osd->max_battery_voltage.set(sensors.maxBatteryVoltage);
            if (value.empty()) {
                osd->init_backend(AP_OSD::OSD_MSP_DISPLAYPORT, 0);
            } else {
                osd->_backends[0] = new AnalogOSD(*osd, value == "pal" ? AP_OSD_Backend::FORMAT_PAL : AP_OSD_Backend::FORMAT_NTSC);
                osd->_backends[0]->init_symbol_set(AP_OSD_AbstractScreen::symbols_lookup_table, AP_OSD_NUM_SYMBOLS);
            }
            osd->_backends[0]->blink_phase = name == "hidden" ? 0 : 2;
            osd->screen[0].set_backend(osd->_backends[0]);
            osd->screen[0].draw();
            printf("end\n");
        }
    }
}
