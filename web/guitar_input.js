// Which audio input is the guitar. On a computer the GP-5 is listed by its name. Chrome on Android lists one input of each
// kind with a general name in the device's language ("USB audio"), so there the USB one is taken; its only output is the
// device's current one, which is the GP-5 while it is plugged in.
export const GP5 = /GP-5|Open FW|OpenGP5/i;
export const onAndroid = (nav = globalThis.navigator) => /Android/i.test(nav?.userAgent || '');

/** The GP-5 among the devices of enumerateDevices, or null. */
export function guitarInput(devices, android = onAndroid()) {
  const list = devices.filter(d => d.kind === 'audioinput' && d.deviceId);
  return list.find(d => GP5.test(d.label)) || (android && list.find(d => /usb/i.test(d.label))) || null;
}

/**
 * Opens the guitar: the input chosen on the Looper page (`id`) while it is plugged in, else the GP-5, else the browser's
 * default. Names can only be read once the microphone is allowed, so the default may be opened first and then changed.
 */
export async function openGuitar(id, raw, media = navigator.mediaDevices, android = onAndroid()) {
  if (id) try { return await media.getUserMedia({ audio: { ...raw, deviceId: { exact: id } } }); } catch (e) { if (e?.name === 'NotAllowedError') throw e; }
  const stream = await media.getUserMedia({ audio: raw }), gp5 = guitarInput(await media.enumerateDevices(), android);
  if (!gp5 || stream.getAudioTracks()[0]?.getSettings?.().deviceId === gp5.deviceId) return stream;
  stream.getTracks().forEach(t => t.stop());
  return media.getUserMedia({ audio: { ...raw, deviceId: { exact: gp5.deviceId } } }).catch(() => media.getUserMedia({ audio: raw }));
}
