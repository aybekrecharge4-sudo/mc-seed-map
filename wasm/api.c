#include <emscripten.h>
#include <stdlib.h>
#include <string.h>
#include "../cubiomes/generator.h"
#include "../cubiomes/finders.h"
#include "../cubiomes/util.h"

static Generator g;
static unsigned char biomeColors[256][3];
static int colorsInitialized = 0;

EMSCRIPTEN_KEEPALIVE
void init_colors() {
    if (!colorsInitialized) {
        initBiomeColors(biomeColors);
        colorsInitialized = 1;
    }
}

// Returns pointer to biome color array [256][3] = 768 bytes
EMSCRIPTEN_KEEPALIVE
unsigned char* get_biome_colors() {
    init_colors();
    return (unsigned char*)biomeColors;
}

// Generate biome IDs for a 2D area
// Returns pointer to int array of size width*height
// Caller must free with free_memory()
EMSCRIPTEN_KEEPALIVE
int* generate_biomes(int64_t seed, int mc_version, int dim,
                     int x, int z, int width, int height, int scale) {
    setupGenerator(&g, mc_version, 0);
    applySeed(&g, dim, (uint64_t)seed);

    Range r;
    r.scale = scale;
    r.x = x;
    r.z = z;
    r.sx = width;
    r.sz = height;
    r.y = 319;  // surface level for 1.18+
    r.sy = 0;   // 2D

    int *cache = allocCache(&g, r);
    if (!cache) return NULL;

    if (genBiomes(&g, cache, r) != 0) {
        free(cache);
        return NULL;
    }
    return cache;
}

// Generate RGBA pixel data for biomes (4 bytes per pixel)
// Returns pointer to uint8 array of size width*height*4
EMSCRIPTEN_KEEPALIVE
unsigned char* generate_biome_image(int64_t seed, int mc_version, int dim,
                                    int x, int z, int width, int height, int scale) {
    init_colors();

    int *biomes = generate_biomes(seed, mc_version, dim, x, z, width, height, scale);
    if (!biomes) return NULL;

    unsigned char *pixels = (unsigned char*)malloc(width * height * 4);
    if (!pixels) {
        free(biomes);
        return NULL;
    }

    for (int i = 0; i < width * height; i++) {
        int biome = biomes[i];
        if (biome < 0 || biome > 255) biome = 0;
        pixels[i * 4 + 0] = biomeColors[biome][0]; // R
        pixels[i * 4 + 1] = biomeColors[biome][1]; // G
        pixels[i * 4 + 2] = biomeColors[biome][2]; // B
        pixels[i * 4 + 3] = 255;                    // A
    }

    free(biomes);
    return pixels;
}

// Structure position result buffer
#define MAX_STRUCTURES 256
static Pos structPositions[MAX_STRUCTURES];

// Find structures of a given type in a region range
// Returns number of structures found
// Positions accessible via get_structure_x/z
EMSCRIPTEN_KEEPALIVE
int find_structures(int64_t seed, int mc_version, int struct_type,
                    int reg_x_min, int reg_z_min, int reg_x_max, int reg_z_max) {
    setupGenerator(&g, mc_version, 0);

    int dim = 0;
    if (struct_type == Fortress || struct_type == Bastion ||
        struct_type == Ruined_Portal_N) {
        dim = -1;
    } else if (struct_type == End_City || struct_type == End_Gateway) {
        dim = 1;
    }

    applySeed(&g, dim, (uint64_t)seed);

    StructureConfig sconf;
    if (!getStructureConfig(struct_type, mc_version, &sconf))
        return 0;

    int count = 0;
    for (int rx = reg_x_min; rx <= reg_x_max && count < MAX_STRUCTURES; rx++) {
        for (int rz = reg_z_min; rz <= reg_z_max && count < MAX_STRUCTURES; rz++) {
            Pos pos;
            if (!getStructurePos(struct_type, mc_version, (uint64_t)seed, rx, rz, &pos))
                continue;

            if (isViableStructurePos(struct_type, &g, pos.x, pos.z, 0)) {
                structPositions[count] = pos;
                count++;
            }
        }
    }
    return count;
}

// Find structures without biome viability check (faster)
EMSCRIPTEN_KEEPALIVE
int find_structures_fast(int64_t seed, int mc_version, int struct_type,
                         int reg_x_min, int reg_z_min, int reg_x_max, int reg_z_max) {
    StructureConfig sconf;
    if (!getStructureConfig(struct_type, mc_version, &sconf))
        return 0;

    int count = 0;
    for (int rx = reg_x_min; rx <= reg_x_max && count < MAX_STRUCTURES; rx++) {
        for (int rz = reg_z_min; rz <= reg_z_max && count < MAX_STRUCTURES; rz++) {
            Pos pos;
            if (getStructurePos(struct_type, mc_version, (uint64_t)seed, rx, rz, &pos)) {
                structPositions[count] = pos;
                count++;
            }
        }
    }
    return count;
}

EMSCRIPTEN_KEEPALIVE
int get_structure_x(int index) {
    if (index < 0 || index >= MAX_STRUCTURES) return 0;
    return structPositions[index].x;
}

EMSCRIPTEN_KEEPALIVE
int get_structure_z(int index) {
    if (index < 0 || index >= MAX_STRUCTURES) return 0;
    return structPositions[index].z;
}

// Find spawn point
EMSCRIPTEN_KEEPALIVE
int get_spawn_x(int64_t seed, int mc_version) {
    setupGenerator(&g, mc_version, 0);
    applySeed(&g, 0, (uint64_t)seed);
    Pos spawn = estimateSpawn(&g, NULL);
    return spawn.x;
}

EMSCRIPTEN_KEEPALIVE
int get_spawn_z(int64_t seed, int mc_version) {
    setupGenerator(&g, mc_version, 0);
    applySeed(&g, 0, (uint64_t)seed);
    Pos spawn = estimateSpawn(&g, NULL);
    return spawn.z;
}

// Find strongholds (up to 3 initial ones)
#define MAX_STRONGHOLDS 128
static Pos strongholdPositions[MAX_STRONGHOLDS];

EMSCRIPTEN_KEEPALIVE
int find_strongholds(int64_t seed, int mc_version, int count) {
    if (count > MAX_STRONGHOLDS) count = MAX_STRONGHOLDS;

    setupGenerator(&g, mc_version, 0);
    applySeed(&g, 0, (uint64_t)seed);

    StrongholdIter sh;
    initFirstStronghold(&sh, mc_version, (uint64_t)seed);

    int found = 0;
    while (found < count) {
        if (nextStronghold(&sh, &g) <= 0 && found > 0)
            break;
        strongholdPositions[found] = sh.pos;
        found++;
    }
    return found;
}

EMSCRIPTEN_KEEPALIVE
int get_stronghold_x(int index) {
    if (index < 0 || index >= MAX_STRONGHOLDS) return 0;
    return strongholdPositions[index].x;
}

EMSCRIPTEN_KEEPALIVE
int get_stronghold_z(int index) {
    if (index < 0 || index >= MAX_STRONGHOLDS) return 0;
    return strongholdPositions[index].z;
}

// Check if a chunk is a slime chunk
EMSCRIPTEN_KEEPALIVE
int check_slime_chunk(int64_t seed, int chunk_x, int chunk_z) {
    return isSlimeChunk((uint64_t)seed, chunk_x, chunk_z);
}

// Batch check slime chunks in a rectangular region
// Returns pointer to static uint8 array (1=slime, 0=not)
// Layout: row-major [width * height], index = (cz - chunk_z_min) * width + (cx - chunk_x_min)
#define MAX_SLIME_BUFFER 65536
static uint8_t slimeBuffer[MAX_SLIME_BUFFER];

EMSCRIPTEN_KEEPALIVE
uint8_t* check_slime_batch(int64_t seed, int chunk_x_min, int chunk_z_min, int width, int height) {
    int total = width * height;
    if (total > MAX_SLIME_BUFFER || total <= 0) return NULL;

    for (int i = 0; i < total; i++) {
        int cx = chunk_x_min + (i % width);
        int cz = chunk_z_min + (i / width);
        slimeBuffer[i] = isSlimeChunk((uint64_t)seed, cx, cz) ? 1 : 0;
    }
    return slimeBuffer;
}

// Free allocated memory
EMSCRIPTEN_KEEPALIVE
void free_memory(void *ptr) {
    free(ptr);
}

// String conversion helpers
EMSCRIPTEN_KEEPALIVE
const char* get_biome_name(int mc_version, int biome_id) {
    return biome2str(mc_version, biome_id);
}

EMSCRIPTEN_KEEPALIVE
const char* get_version_name(int mc_version) {
    return mc2str(mc_version);
}

// Java string-to-seed conversion
EMSCRIPTEN_KEEPALIVE
int64_t string_to_seed(const char *str) {
    // Try parsing as number first
    char *end;
    int64_t val = strtoll(str, &end, 10);
    if (*end == '\0' && end != str) {
        return val;
    }
    // Java's String.hashCode()
    int32_t hash = 0;
    for (int i = 0; str[i]; i++) {
        hash = hash * 31 + (unsigned char)str[i];
    }
    return (int64_t)hash;
}
