import 'package:supabase_flutter/supabase_flutter.dart';

class Venue {
  const Venue({required this.id, required this.name, this.city});
  final String id;
  final String name;
  final String? city;
}

/// Venues are assigned by Routte admin: the venue whose `claimed_by` is this account.
abstract class VenueRepository {
  /// Throws on failure — "no venues" and "couldn't ask" must stay different
  /// answers, or a flaky network bounces a real merchant to "not linked".
  Future<List<Venue>> myVenues();
}

class SupabaseVenueRepository implements VenueRepository {
  SupabaseVenueRepository(this._client);
  final SupabaseClient _client;

  @override
  Future<List<Venue>> myVenues() async {
    final uid = _client.auth.currentUser?.id;
    if (uid == null) throw StateError('not signed in');
    final rows = await _client
        .from('pois')
        .select('id,name,city')
        .eq('claimed_by', uid)
        .eq('is_active', true)
        .order('name');
    return rows
        .map((r) => Venue(id: '${r['id']}', name: '${r['name']}', city: r['city'] as String?))
        .toList();
  }
}
