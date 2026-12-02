import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Keep the canonical JSON available to Electron, dev mode and data checks.
// Only the production renderer gets smaller, independently emitted modules.
const moduleId = 'virtual:poe2-campaign-translations';
const resolvedId = `\0${moduleId}`;
const partPrefix = `${moduleId}/`;
const resolvedPartPrefix = `\0${partPrefix}`;
const partBudget = 200 * 1024;

function splitTranslations(file: string): string[] {
  const entries = Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>);
  const parts: string[] = [];
  let pending: [string, string][] = [];
  let bytes = 0;
  const flush = () => {
    if (pending.length === 0) return;
    const json = JSON.stringify(Object.fromEntries(pending));
    parts.push(`export default JSON.parse(${JSON.stringify(json)});`);
    pending = [];
    bytes = 0;
  };
  for (const entry of entries) {
    // Count the escaped JS representation, not just the raw JSON bytes.
    const size = Buffer.byteLength(JSON.stringify(JSON.stringify(entry))) + 2;
    if (pending.length && bytes + size > partBudget) flush();
    pending.push(entry);
    bytes += size;
  }
  flush();
  return parts;
}

export function createCampaignTranslationChunks(file: string) {
  const sourceFile = resolve(file);
  let parts: string[] | undefined;
  const getParts = () => parts ??= splitTranslations(sourceFile);

  return {
    plugin: {
      name: 'campaign-translation-chunks',
      apply: 'build' as const,
      enforce: 'pre' as const,
      buildStart(this: { addWatchFile(file: string): void }) {
        parts = undefined;
        this.addWatchFile(sourceFile);
      },
      resolveId(source: string, importer?: string) {
        if (source === './clean-data-translations.en.json' && importer &&
            resolve(dirname(importer), source) === sourceFile) return resolvedId;
        if (source.startsWith(partPrefix)) return `\0${source}`;
        return null;
      },
      load(id: string) {
        if (id === resolvedId) {
          const imports = getParts().map((_, index) => `import p${index} from '${partPrefix}${index}';`);
          const spreads = getParts().map((_, index) => `...p${index}`);
          return `${imports.join('\n')}\nexport default {${spreads.join(',')}};`;
        }
        if (id.startsWith(resolvedPartPrefix)) {
          return getParts()[Number(id.slice(resolvedPartPrefix.length))] ?? null;
        }
        return null;
      }
    },
    manualChunks(id: string): string | undefined {
      if (id.startsWith(resolvedPartPrefix)) {
        return `campaign-translations-${id.slice(resolvedPartPrefix.length)}`;
      }
      return undefined;
    }
  };
}
