export class RollingWindow {
  constructor(windowMs, threshold, cooldownMs) {
    this.windowMs   = windowMs;
    this.threshold  = threshold;
    this.cooldownMs = cooldownMs ?? windowMs;
    this.timestamps = [];
    this.samples    = [];
    this.lastAlertAt = 0;
  }

  record(line, now = Date.now()) {
    this.timestamps = this.timestamps.filter(t => now - t < this.windowMs);
    this.timestamps.push(now);

    this.samples.push({ ts: now, line });
    if (this.samples.length > 50) this.samples.shift();

    const count      = this.timestamps.length;
    const cooldownOk = (now - this.lastAlertAt) > this.cooldownMs;

    if (count >= this.threshold && cooldownOk) {
      this.lastAlertAt = now;
      return count;
    }
    return null;
  }

  getSamples(n = 5) {
    const recent = this.samples.filter(s => Date.now() - s.ts < this.windowMs);
    return recent.slice(-n).map(s => s.line);
  }

  currentCount(now = Date.now()) {
    return this.timestamps.filter(t => now - t < this.windowMs).length;
  }
}