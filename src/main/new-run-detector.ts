import type { ExtractedZoneMatch } from './services/guide-service';
import { extractGeneratedAreaId, extractGeneratedAreaLevel } from './services/log-parser';

// The client does not expose a reliable character-created event in the observed
// log. Only suggest a new run after a live login handshake + level-1 Riverbank.
const LOGIN_HANDSHAKE = /\[DEBUG Client \d+\]\s+Got Instance Details from login server\s*$/i;
const LOGIN_WINDOW_MS = 90_000;

export class NewRunDetector {
  private loginAt: number | null = null;
  private riverbankPending = false;

  reset(): void {
    this.loginAt = null;
    this.riverbankPending = false;
  }

  observe(line: string, source: 'append' | 'bootstrap', match: ExtractedZoneMatch | null, now: number): boolean {
    if (source !== 'append') {
      this.reset();
      return false;
    }
    if (this.loginAt !== null && now - this.loginAt > LOGIN_WINDOW_MS) this.reset();
    if (LOGIN_HANDSHAKE.test(line)) {
      this.loginAt = now;
      this.riverbankPending = false;
      return false;
    }
    if (this.loginAt === null) return false;
    const areaId = extractGeneratedAreaId(line);
    if (areaId) {
      this.riverbankPending = !this.riverbankPending &&
        /^g1_1$/i.test(areaId) && extractGeneratedAreaLevel(line) === 1;
      if (!this.riverbankPending) this.reset();
      return false;
    }
    if (!match) return false;
    const candidate = this.riverbankPending && match.guide?.id === 'a0_riverbank_miller' &&
      /^g1_1$/i.test(match.extractedInternalAreaId ?? '') && match.areaLevel === 1;
    this.reset();
    return candidate;
  }
}
