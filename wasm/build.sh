#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Source emsdk if available
if [ -f "$HOME/emsdk/emsdk_env.sh" ]; then
    source "$HOME/emsdk/emsdk_env.sh"
fi

echo "Building cubiomes WASM..."
emmake make clean 2>/dev/null || true
emmake make build

echo ""
echo "Build complete!"
echo "Output files:"
ls -lh ../public/workers/api.js ../public/workers/api.wasm 2>/dev/null
