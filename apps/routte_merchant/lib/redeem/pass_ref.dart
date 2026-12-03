/// The pass ref is the 8 characters the guest's wallet shows as `order.ref`
/// (the first 8 hex of the order id, upper case); a full id works too. Spaces
/// and dashes are ignored, as on the server.
final _short = RegExp(r'^[0-9A-F]{8}$');
final _full = RegExp(r'^[0-9A-F]{32}$');

/// What staff typed → the ref to send, or null if it can't be one.
String? normalizeRef(String raw) {
  final s = raw.replaceAll(RegExp(r'[\s\-]'), '').toUpperCase();
  return _short.hasMatch(s) || _full.hasMatch(s) ? s : null;
}

/// What the camera read → a ref, or null. Deliberately strict: a wallet link or
/// any other QR must not be treated as a pass ref. Accepts the bare ref, or
/// `routte:pass:<ref>`.
String? refFromScan(String raw) {
  var s = raw.trim();
  const prefix = 'routte:pass:';
  if (s.toLowerCase().startsWith(prefix)) s = s.substring(prefix.length);
  return normalizeRef(s);
}
