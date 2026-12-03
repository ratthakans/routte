#!/bin/sh
# The Flutter app reads the same strings as the React app. Run after editing
# src/i18n/locales/*.json.
cd "$(dirname "$0")/.." && cp ../../src/i18n/locales/en.json assets/i18n/en.json && cp ../../src/i18n/locales/th.json assets/i18n/th.json && echo synced
