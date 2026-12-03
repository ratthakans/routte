import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../route/route_api.dart';
import '../route/route_models.dart';

/// A stop's photo (through the place-photo proxy), with a bundled image by
/// category when there is none or it fails — never an empty box.
class StopPhoto extends StatelessWidget {
  const StopPhoto(this.stop, {super.key, this.fit = BoxFit.cover});
  final RStop stop;
  final BoxFit fit;

  static const _imgs = [
    'stop-market',
    'stop-coffee',
    'stop-food',
    'act-trekking',
    'pick-night',
    'stop-art',
  ];

  static String fallbackAsset(RStop s) {
    final c = s.category.toLowerCase();
    if (c.contains('coffee') || c.contains('cafe')) return 'stop-coffee';
    if (c.contains('food') || c.contains('restaurant')) return 'stop-food';
    if (c.contains('market')) return 'stop-market';
    if (c.contains('nature') || c.contains('trek') || c.contains('view')) {
      return 'act-trekking';
    }
    if (c.contains('night') || c.contains('bar')) return 'pick-night';
    if (c.contains('art') || c.contains('museum')) return 'stop-art';
    return _imgs[s.name.hashCode.abs() % _imgs.length];
  }

  @override
  Widget build(BuildContext context) {
    final asset = Image.asset(
      'assets/images/${fallbackAsset(stop)}.webp',
      fit: fit,
    );
    final url = resolvePhotoUrl(stop.photoUrl);
    if (url == null) return asset;
    return Image.network(
      url,
      fit: fit,
      gaplessPlayback: true,
      errorBuilder: (_, _, _) => asset,
      loadingBuilder: (_, child, p) => p == null
          ? child
          : Stack(
              fit: StackFit.expand,
              children: [
                ColoredBox(color: RT.surface2),
                Opacity(opacity: 0.5, child: asset),
              ],
            ),
    );
  }
}
