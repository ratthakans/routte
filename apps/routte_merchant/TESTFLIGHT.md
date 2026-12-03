# TestFlight — prepared, not uploaded

Nothing here uploads. Uploading waits for the user's go and their Apple signing.

## Decide first (user)
1. **Bundle id** — `to.routte.merchant` is a placeholder. The existing App Store record for "Routte Merchant"
   uses this id for the React/Capacitor app; reusing it makes this an update of that record (version must be
   higher than 1.0; build number higher than the last uploaded 17), a new id makes a new app.
2. **Apple team id** — put it in `ios/ExportOptions.plist` and set the team on the Runner target in Xcode.

## One-time setup (user, in Apple Developer / App Store Connect)
- App ID with the **Push Notifications** capability (the entitlement is `ios/Runner/Runner.entitlements`;
  distribution signing switches `aps-environment` to production).
- Backend (needs a separate go): deploy `send-push`, set `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`,
  `APNS_BUNDLE_ID_MERCHANT` = the bundle id above.

## Build (on a go)
```sh
# env.json (git-ignored): {"SUPABASE_PUBLISHABLE_KEY": "<publishable key>"}
flutter build ipa --release --dart-define-from-file=env.json --export-options-plist=ios/ExportOptions.plist \
  --build-name=<version> --build-number=<n>
```
The `.ipa` lands in `build/ios/ipa/`. Upload with Xcode Organizer or `xcrun altool` — only on the user's go.
Never pass `DEMO_MODE` to a release build (it is ignored there anyway).

## Already set
App icon (from `assets-merchant/icon.png`), TH/EN localisations, camera and Face ID usage strings,
push entitlement, `ITSAppUsesNonExemptEncryption = false`, iPhone deployment target 15.0.

## Before a store submission
App Review sign-in account linked to a demo venue, privacy labels (email, camera not stored, device token),
privacy/terms links, screenshots.
