#!/bin/zsh
# Runs scripts/team-colors.py with the keys from .env.local. From the repo root:
#   scripts/team-colors.sh <folder for the logos>
set -a
source .env.local
set +a
python3 scripts/team-colors.py "$VITE_SUPABASE_URL" "$VITE_SUPABASE_ANON_KEY" "$1"
