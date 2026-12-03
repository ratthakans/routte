import 'package:material_ui/material_ui.dart';

import 'alerts/push.dart';
import 'alerts/sound.dart';
import 'lock/authenticator.dart';
import 'owner/owner_backend.dart';

/// Device services (chime, push, biometrics), provided once at the root.
/// Absent (tests, previews) they do nothing.
class Services {
  const Services({this.sound = const NoSound(), this.push = const NoPush(), this.auth = const NoAuthenticator(), this.registrar, this.owner = const UnsupportedOwnerBackend()});
  final ArrivalSound sound;
  final PushChannel push;
  final Authenticator auth;

  /// Null when there's no backend to register with (demo, tests).
  final PushRegistrar? registrar;

  /// Owner PIN / staff access.
  final OwnerBackend owner;
}

class ServicesScope extends InheritedWidget {
  const ServicesScope({super.key, required this.services, required super.child});
  final Services services;

  static const _none = Services();
  static Services of(BuildContext context) =>
      context.getInheritedWidgetOfExactType<ServicesScope>()?.services ?? _none;

  @override
  bool updateShouldNotify(ServicesScope old) => old.services != services;
}
