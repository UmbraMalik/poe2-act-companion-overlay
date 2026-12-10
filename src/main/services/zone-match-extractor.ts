import { isLoginLikeScene, shouldKeepPendingZoneAreaId } from '../scene-classifier';
import { GuideService, type ExtractedZoneMatch } from './guide-service';
import { extractGeneratedAreaId, extractGeneratedAreaLevel, extractNamedZoneFromLine, isLoginHandshake, parseClientRestart } from './log-parser';

function normalizeLogLine(line: unknown): string {
  return String(line ?? '').replace(/\u0000/g, '').trim();
}

export class ZoneMatchExtractor {
  private pendingAreaId: string | null = null;
  private pendingAreaLevel: number | null = null;

  constructor(private readonly guideService: GuideService) {}

  reset(): void {
    this.pendingAreaId = null;
    this.pendingAreaLevel = null;
  }

  extractFromLogLine(line: unknown): ExtractedZoneMatch | null {
    const trimmedLine = normalizeLogLine(line);
    if (!trimmedLine) {
      return null;
    }

    if (parseClientRestart(trimmedLine) || isLoginHandshake(trimmedLine)) {
      this.reset();
      return null;
    }

    const extractedInternalAreaId = extractGeneratedAreaId(trimmedLine)?.trim() ?? null;
    if (extractedInternalAreaId) {
      this.pendingAreaId = extractedInternalAreaId;
      this.pendingAreaLevel = extractGeneratedAreaLevel(trimmedLine);
    }

    const extractedZoneName = extractNamedZoneFromLine(trimmedLine)?.trim() ?? null;
    if (extractedZoneName) {
      if (isLoginLikeScene(extractedZoneName)) this.reset();
      const zoneMatch = this.guideService.resolveZoneMatch({
        rawLine: trimmedLine,
        extractedInternalAreaId: this.pendingAreaId,
        extractedZoneName
      });

      // Unmapped IDs recovered by exact scene name do not establish area level.
      const areaLevel = zoneMatch?.guide && zoneMatch.matcherReason === 'internal_area' && zoneMatch.extractedInternalAreaId
        ? this.pendingAreaLevel
        : null;
      const confirmedGeneratedLevel = !shouldKeepPendingZoneAreaId(extractedZoneName) &&
        zoneMatch?.extractedInternalAreaId && this.pendingAreaLevel !== null
        ? this.pendingAreaLevel : undefined;
      if (!shouldKeepPendingZoneAreaId(extractedZoneName)) {
        this.reset();
      }

      return zoneMatch ? { ...zoneMatch, areaLevel, confirmedGeneratedLevel } : null;
    }

    return this.guideService.extractZoneMatchFromLine(trimmedLine);
  }
}
