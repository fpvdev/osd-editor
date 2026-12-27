// The settings and readings of a scenario, given as "path value" lines.
#pragma once

#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static struct { char name[64], text[96]; } values[384];
static int valueCount;

static void readValue(const char *line) {
    values[valueCount].text[0] = 0;
    sscanf(line, "%63s %95[^\n]", values[valueCount].name, values[valueCount].text);
    valueCount++;
}

static const char *find(const char *name) {
    for (int i = 0; i < valueCount; i++) {
        if (!strcmp(values[i].name, name)) return values[i].text;
    }
    return NULL;
}

static const char *text(const char *name) {
    const char *found = find(name);
    if (!found) {
        fprintf(stderr, "%s is not set\n", name);
        exit(1);
    }
    return found;
}

static bool has(const char *name) { return find(name) != NULL; }
static double value(const char *name) { return atof(text(name)); }
static double valueOrZero(const char *name) { return has(name) ? value(name) : 0; }
static bool is(const char *name, const char *expected) { return !strcmp(text(name), expected); }
