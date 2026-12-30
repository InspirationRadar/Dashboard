#!/usr/bin/env bash
set -euo pipefail
: "${AI_DIR:?Set AI_DIR}"
mkdir -p "$AI_DIR"
MODEL="$AI_DIR/Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
HASH="3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597"
if ! printf '%s  %s\n' "$HASH" "$MODEL" | sha256sum --check --status; then
  rm -f "$MODEL.part"
  curl --fail --location --retry 3 --connect-timeout 20 --max-time 900 \
    'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf' \
    --output "$MODEL.part"
  printf '%s  %s\n' "$HASH" "$MODEL.part" | sha256sum --check
  mv "$MODEL.part" "$MODEL"
fi
CLI="$AI_DIR/llama-completion"
GRAMMAR="$AI_DIR/json.gbnf"
if [[ ! -x "$CLI" || ! -s "$GRAMMAR" ]]; then
  BUILD_DIR="$(mktemp -d)"
  trap 'rm -rf "$BUILD_DIR"' EXIT
  git clone --quiet --depth 1 --branch b8480 https://github.com/ggml-org/llama.cpp.git "$BUILD_DIR/llama"
  test "$(git -C "$BUILD_DIR/llama" rev-parse HEAD)" = "07ff000551fffd99a4d481c1dc5b05abdbce7fb4"
  cmake -S "$BUILD_DIR/llama" -B "$BUILD_DIR/build" -DCMAKE_BUILD_TYPE=Release \
    -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_SERVER=OFF
    cmake --build "$BUILD_DIR/build" --config Release --target llama-completion -j 2
  install -m 755 "$BUILD_DIR/build/bin/llama-completion" "$CLI"
  cp "$BUILD_DIR/llama/grammars/json.gbnf" "$GRAMMAR"
fi
"$CLI" --version
if [[ -n "${GITHUB_ENV:-}" ]]; then
  {
    echo "LLAMA_CLI=$CLI"
    echo "LLAMA_MODEL_PATH=$MODEL"
    echo "LLAMA_JSON_GRAMMAR=$GRAMMAR"
  } >> "$GITHUB_ENV"
fi
