CC = emcc
AR = emar
CFLAGS = -Wall -fwrapv
OPTFLAGS = -O3

CUBIOMES_DIR = ../cubiomes
CUBIOMES_SRCS = $(CUBIOMES_DIR)/noise.c $(CUBIOMES_DIR)/biomes.c \
                $(CUBIOMES_DIR)/layers.c $(CUBIOMES_DIR)/biomenoise.c \
                $(CUBIOMES_DIR)/generator.c $(CUBIOMES_DIR)/finders.c \
                $(CUBIOMES_DIR)/util.c $(CUBIOMES_DIR)/quadbase.c

CUBIOMES_OBJS = $(CUBIOMES_SRCS:.c=.o)

OUTPUT_DIR = ../public/workers
OUTPUT = $(OUTPUT_DIR)/api.js

EXPORTED_FUNCS = -s EXPORTED_FUNCTIONS='[ \
	"_generate_biomes", \
	"_generate_biome_image", \
	"_find_structures", \
	"_find_structures_fast", \
	"_get_structure_x", \
	"_get_structure_z", \
	"_get_spawn_x", \
	"_get_spawn_z", \
	"_find_strongholds", \
	"_get_stronghold_x", \
	"_get_stronghold_z", \
	"_check_slime_chunk", \
	"_check_slime_batch", \
	"_get_biome_colors", \
	"_get_biome_name", \
	"_get_version_name", \
	"_string_to_seed", \
	"_free_memory", \
	"_init_colors", \
	"_malloc", \
	"_free" \
]'

EMCC_FLAGS = $(OPTFLAGS) \
	-s WASM=1 \
	-s ALLOW_MEMORY_GROWTH=1 \
	-s EXPORTED_RUNTIME_METHODS='["cwrap","ccall","getValue","UTF8ToString","HEAPU8","HEAP32"]' \
	-s MODULARIZE=1 \
	-s EXPORT_NAME='createModule' \
	-s ENVIRONMENT='web,worker' \
	-s INITIAL_MEMORY=33554432 \
	-s STACK_SIZE=1048576 \
	$(EXPORTED_FUNCS)

%.o: %.c
	$(CC) $(CFLAGS) $(OPTFLAGS) -c $< -o $@

libcubiomes.a: $(CUBIOMES_OBJS)
	$(AR) rcs $@ $^

$(OUTPUT): api.c libcubiomes.a
	mkdir -p $(OUTPUT_DIR)
	$(CC) $(CFLAGS) api.c libcubiomes.a $(EMCC_FLAGS) -lm -o $@

.PHONY: build clean

build: $(OUTPUT)
	@echo "Build complete: $(OUTPUT)"

clean:
	rm -f $(CUBIOMES_OBJS) libcubiomes.a
	rm -f $(OUTPUT_DIR)/api.js $(OUTPUT_DIR)/api.wasm
