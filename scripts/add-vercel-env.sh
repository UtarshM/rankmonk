#!/bin/bash
# Adds every filled-in line of .env.rankmonk.local to the rankmonk project on Vercel.
# Values are sent through stdin, so they are never printed or kept in shell history.
FILE="${1:-$(dirname "$0")/../.env.rankmonk.local}"
PATH="$HOME/.local/bin:$PATH"
failed=0

while IFS= read -r line <&3 || [ -n "$line" ]; do
  line="${line%$'\r'}"
  [[ "$line" =~ ^[[:space:]]*([A-Z][A-Z0-9_]*)[[:space:]]*=[[:space:]]*(.*)$ ]] || continue
  name="${BASH_REMATCH[1]}"
  value="${BASH_REMATCH[2]}"
  value="${value%"${value##*[![:space:]]}"}"
  if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then value="${BASH_REMATCH[1]}"; fi
  if [ -z "$value" ]; then echo "- $name: empty, skipped"; continue; fi

  if printf '%s' "$value" | vercel env add "$name" -e production,preview --force --yes --sensitive \
      --project rankmonk --scope scalezixs-projects >/dev/null 2>&1; then
    echo "✓ $name added"
  else
    echo "✗ $name FAILED"
    failed=1
  fi
done 3< "$FILE"

[ "$failed" = 0 ] && echo "Done." || echo "Some settings failed. Check 'vercel whoami' says utarshm, then run this again."
exit "$failed"
