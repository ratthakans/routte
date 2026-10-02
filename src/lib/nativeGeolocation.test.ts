// useGps gives up only on PERMISSION_DENIED (code 1); anything else is retried
// with back-off. Classifying by the plugin's English message sent "Location
// services are not enabled" and "restricted" the wrong way on some wordings —
// an endless "Reconnecting…" for a phone that will never answer.
import { describe, it, expect } from 'vitest';
import { toError } from './nativeGeolocation';

const pluginError = (code: string, message = 'whatever the plugin says this release') =>
  Object.assign(new Error(message), { code });

describe('toError', () => {
  it.each([
    ['OS-PLUG-GLOC-0003', 1], // permission denied
    ['OS-PLUG-GLOC-0007', 1], // location services off
    ['OS-PLUG-GLOC-0008', 1], // restricted (Screen Time / MDM)
    ['OS-PLUG-GLOC-0010', 3], // timed out
    ['OS-PLUG-GLOC-0002', 2], // position unavailable — worth a retry
    ['OS-PLUG-GLOC-0005', 2],
  ])('maps %s to %i by code, not by message', (code, expected) => {
    expect(toError(pluginError(code)).code).toBe(expected);
  });

  it('reads the plain { message, code } a watch callback hands back', () => {
    expect(toError({ message: 'x', code: 'OS-PLUG-GLOC-0003' }).code).toBe(1);
    expect(toError({ message: 'Location permission request was denied.', code: 'OS-PLUG-GLOC-0003' }).message)
      .toBe('Location permission request was denied.');
  });

  it('falls back to the message when there is no code', () => {
    expect(toError(new Error('User denied Geolocation')).code).toBe(1);
    expect(toError(new Error('Timeout expired')).code).toBe(3);
    expect(toError(new Error('kCLErrorLocationUnknown')).code).toBe(2);
    expect(toError(undefined).code).toBe(2);
  });
});
