/// Debug builds only (`--dart-define=DEV_SAMPLE_ROUTE=true`): a made-up day so
/// the route screens can be looked at without a signed-in account. Never in a
/// release build — Generating only reads it under kDebugMode.
const devSampleRoute = bool.fromEnvironment('DEV_SAMPLE_ROUTE');
const devGenHoldMs = int.fromEnvironment('DEV_GEN_HOLD_MS', defaultValue: 2500);

Map<String, dynamic> debugRoute() => {
  'id': 'debug-route',
  'name': 'Sample Day Old Town',
  'concept': 'A made-up day for testing the screens. Not a real Routte.',
  'city': 'Phuket Old Town, Thailand',
  'date': 'December 3, 2026',
  'totalDistance': '2.4 km',
  'transport': 'walk',
  'daypart': 'morning',
  'center': {'lat': 7.8847, 'lng': 98.3883},
  'stops': [
    {
      'id': 's1',
      'placeId': 'dbg1',
      'name': 'Sample Café One',
      'time': '08:30',
      'category': 'Coffee',
      'type': 'commercial',
      'lat': 7.8852,
      'lng': 98.3862,
      'distance': 'Start',
      'dwellMinutes': 40,
      'live': [
        {'kind': 'quiet'},
      ],
    },
    {
      'id': 's2',
      'placeId': 'dbg2',
      'name': 'Sample Shrine Two',
      'time': '09:45',
      'category': 'Shrine',
      'type': 'public',
      'lat': 7.8838,
      'lng': 98.3887,
      'distance': '0.8 km',
      'dwellMinutes': 45,
      'routeCategory': 'hero',
      'closesInMin': 35,
    },
    {
      'id': 's3',
      'placeId': 'dbg3',
      'name': 'Sample Noodles Three',
      'time': '11:30',
      'category': 'Food',
      'type': 'commercial',
      'lat': 7.8861,
      'lng': 98.3903,
      'distance': '0.9 km',
      'dwellMinutes': 50,
    },
    {
      'id': 's4',
      'placeId': 'dbg4',
      'name': 'Sample Market Four',
      'time': '13:00',
      'category': 'Market',
      'type': 'public',
      'lat': 7.8841,
      'lng': 98.3926,
      'distance': '0.7 km',
      'dwellMinutes': 35,
    },
  ],
};

Map<String, dynamic> debugProse() => {
  'type': 'prose',
  'name': 'A Slow Morning in the Old Town',
  'concept': 'Coffee, a quiet shrine and a long lunch.',
  'openingLine':
      'Start slow — the city is not in a hurry, and neither are you.',
  'closingLine': 'The market is where the day answers back.',
  'stops': [
    {
      'placeId': 'dbg1',
      'chapterTitle': 'The opening',
      'why': 'Quiet before nine, and the owner roasts on site.',
      'narrativeBridge': 'Ten minutes on foot past shuttered shophouses.',
      'story': 'We opened in my grandmother’s front room. The beans are from two valleys over.',
      'storySource': 'merchant',
      'hostName': 'Khun Mai',
      'hostRole': 'owner',
      'bestMoment': 'The first pour, before the street wakes.',
    },
    {
      'placeId': 'dbg2',
      'chapterTitle': 'A still moment',
      'why': 'The morning light reaches the shrine hall at this hour.',
      'narrativeBridge': 'Follow the wall east.',
    },
    {
      'placeId': 'dbg3',
      'chapterTitle': 'Midday wander',
      'why': 'A bowl people queue for, and it is worth it.',
      'narrativeBridge': 'Turn down the next soi.',
    },
    {
      'placeId': 'dbg4',
      'chapterTitle': 'The quiet close',
      'why': 'End where the locals do their shopping.',
    },
  ],
};
