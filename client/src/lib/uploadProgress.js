/******************************************************************************/


/* Compute the progress state from a progress event. total is null when the
 * browser cannot measure the request length; elapsedMs is the time since the
 * upload started. Returns loaded, total, percent, speed (bytes per second),
 * remaining bytes and eta (seconds, or null when it cannot be estimated). */
export function uploadProgress({ loaded, total, elapsedMs }) {
  const sent = Number.isFinite(loaded) && loaded > 0 ? loaded : 0;
  const known = Number.isFinite(total) && total > 0 ? total : null;
  const percent = known === null
    ? 0
    : Math.min(100, Math.round((sent / known) * 100));
  const seconds = Math.max((Number.isFinite(elapsedMs) ? elapsedMs : 0) / 1000, 0.001);
  const speed = sent / seconds;
  const remaining = known === null ? null : Math.max(known - sent, 0);
  const eta = (remaining !== null && speed > 0) ? remaining / speed : null;

  return { loaded: sent, total: known, percent, speed, remaining, eta };
}


/******************************************************************************/


/* Format a byte count with binary units; 0 is "0 B" and larger values keep at
 * most one decimal place below 10 of the unit. */
export function formatBytes(bytes) {
  if (Number.isFinite(bytes) === false || bytes < 0) {
    return '';
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  if (unit === 0) {
    return `${Math.round(value)} B`;
  }

  let rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;

  // Rounding near a unit boundary can reach 1024 (for example 1048575 bytes
  // rounds to 1024 KB); promote it so the result reads "1 MB".
  if (rounded >= 1024 && unit < units.length - 1) {
    rounded = Math.round((rounded / 1024) * 10) / 10;
    unit += 1;
  }

  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${text} ${units[unit]}`;
}


/******************************************************************************/


/* Format a transfer speed as bytes per second. */
export function formatRate(bytesPerSecond) {
  if (Number.isFinite(bytesPerSecond) === false || bytesPerSecond <= 0) {
    return '';
  }

  return `${formatBytes(bytesPerSecond)}/s`;
}


/******************************************************************************/


/* Format the estimated seconds left for the send. Zero (or less) means the
 * browser has sent the whole body and is waiting for the server's reply. */
export function formatEta(seconds) {
  if (seconds === null || seconds === undefined || Number.isFinite(seconds) === false) {
    return '';
  }

  if (seconds <= 0) {
    return 'Finishing upload…';
  }

  if (seconds < 1) {
    return 'Less than 1 second left';
  }

  const total = Math.ceil(seconds);
  if (total < 60) {
    return `About ${total} second${total === 1 ? '' : 's'} left`;
  }

  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  if (minutes < 60) {
    return remainder === 0
      ? `About ${minutes} minute${minutes === 1 ? '' : 's'} left`
      : `About ${minutes} min ${remainder} sec left`;
  }

  const hours = Math.floor(minutes / 60);
  const leftover = minutes % 60;
  return leftover === 0
    ? `About ${hours} hour${hours === 1 ? '' : 's'} left`
    : `About ${hours} hr ${leftover} min left`;
}


/******************************************************************************/
