#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/didi4007/cutaway-3d-explainer-skills.git"
INSTALL_ROOT="${HOME}/.local/share/cutaway-3d-explainer-skills"
SKILLS=(
  "cutaway-3d-pipeline"
  "cutaway-topic-scout"
  "cutaway-voiceover-script"
  "cutaway-visual-anchors"
  "cutaway-threejs-studio"
  "nano-code2video"
)

echo "==> Installing cutaway-3d-explainer-skills suite into ${INSTALL_ROOT} ..."
mkdir -p "$(dirname "${INSTALL_ROOT}")"

if [ -d "${INSTALL_ROOT}/.git" ]; then
  echo "==> Existing git repository detected, pulling latest changes..."
  git -C "${INSTALL_ROOT}" pull --ff-only
else
  if [ -d "${INSTALL_ROOT}" ]; then
    BACKUP_DIR="${INSTALL_ROOT}.bak.$(date +%Y%m%d%H%M%S)"
    echo "==> Backing up existing directory to ${BACKUP_DIR}"
    mv "${INSTALL_ROOT}" "${BACKUP_DIR}"
  fi
  git clone --depth 1 "${REPO_URL}" "${INSTALL_ROOT}"
fi

chmod +x "${INSTALL_ROOT}/install.sh" \
         "${INSTALL_ROOT}/skills/cutaway-threejs-studio/scripts/extract_timestamps.py" \
         "${INSTALL_ROOT}/skills/cutaway-threejs-studio/scripts/render.js" \
         "${INSTALL_ROOT}/skills/cutaway-threejs-studio/scripts/qa_verify.mjs"

link_into_dir() {
  local base_dir="$1"
  local label="$2"
  mkdir -p "${base_dir}"
  for skill in "${SKILLS[@]}"; do
    local src="${INSTALL_ROOT}/skills/${skill}"
    local dst="${base_dir}/${skill}"
    if [ -d "${dst}" ] && [ ! -L "${dst}" ]; then
      local bak="${dst}.bak.$(date +%Y%m%d%H%M%S)"
      mv "${dst}" "${bak}"
      echo "  [BACKUP] ${dst} -> ${bak}"
    fi
    ln -sfn "${src}" "${dst}"
    echo "  [${label}] ${dst}"
  done
}

echo ""
echo "==> Linking all 6 skills into agent skill directories..."
link_into_dir "${HOME}/.agents/skills" "AGENTS"
if [ -d "${HOME}/.gemini/config" ]; then
  link_into_dir "${HOME}/.gemini/config/skills" "GEMINI"
fi
if [ -d "${HOME}/.claude" ]; then
  link_into_dir "${HOME}/.claude/skills" "CLAUDE"
fi
if [ -d "${HOME}/.codex" ]; then
  link_into_dir "${HOME}/.codex/skills" "CODEX"
fi

echo ""
echo "==> Checking optional runtime dependencies for Stage 4 (Three.js + FFmpeg)..."
for tool in python3 uv node npm ffmpeg ffprobe; do
  if command -v "${tool}" >/dev/null 2>&1; then
    echo "  [OK] ${tool}: $(command -v "${tool}")"
  else
    echo "  [MISSING] ${tool} (needed only for Stage 4 audio alignment / 3D rendering)"
  fi
done

echo ""
echo "✅ cutaway-3d-explainer-skills (6 skills) installed successfully!"
echo "   Repo: ${INSTALL_ROOT}"
echo "   Skills: ${SKILLS[*]}"
