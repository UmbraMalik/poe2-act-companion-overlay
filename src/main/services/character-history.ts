import { open } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

export function characterEvent(line: string) {
  // Match only game system messages, never chat or area generation levels.
  const match = line.trimEnd().match(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d [^\r\n]*?\[INFO Client(?: \d+)?\]\s*:\s+([^\s:()]{1,64}) \(([^()\r\n]{1,64})\) (?:достигает (\d{1,3}) уровня|is now level (\d{1,3}))[.!]?$/i);
  if (!match) return null;
  const level = Number(match[3] ?? match[4]);
  if (level < 1 || level > 100) return null;
  return { name: match[1], profession: match[2], level, time: line.slice(0,19) };
}

async function lastEvent(path: string) {
  const handle = await open(path, 'r');
  try {
    const { size } = await handle.stat();
    const buffer = Buffer.alloc(Math.min(size, 4 * 1024 * 1024));
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
    const lines = buffer.subarray(0, bytesRead).toString('utf8').split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!/достигает|is now level/i.test(lines[i])) continue;
      const entry = characterEvent(lines[i]);
      if (entry) return entry;
    }
    return null;
  } finally { await handle.close(); }
}

export async function characterHistory(path: string) {
  const paths = [path];
  if (basename(path) === 'LatestClient.txt') paths.push(join(dirname(path), 'Client.txt'));
  const entries = await Promise.all(paths.map(file => lastEvent(file).catch(() => null)));
  return entries.filter(entry => entry !== null).sort((a,b) => b.time.localeCompare(a.time))[0] ?? null;
}
