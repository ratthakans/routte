import 'package:audioplayers/audioplayers.dart';

import 'prefs.dart';

/// The chime for a new redemption. Staff look away from the phone, so it should
/// be heard even with the ringer switch off.
abstract class ArrivalSound {
  Future<void> play();
}

class NoSound implements ArrivalSound {
  const NoSound();
  @override
  Future<void> play() async {}
}

class AssetArrivalSound implements ArrivalSound {
  AudioPlayer? _player;

  @override
  Future<void> play() async {
    if (!await DevicePrefs.getBool(DevicePrefs.soundKey, true)) return;
    try {
      final p = _player ??= AudioPlayer()..setReleaseMode(ReleaseMode.stop);
      await p.stop();
      await p.play(AssetSource('sounds/arrival.wav'));
    } catch (_) {/* a missing chime must never break the counter */}
  }
}
