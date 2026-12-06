import { SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT, type RunShareData } from '../shared/run-share';
import { formatDuration } from '../shared/timers';
import type { AppLanguage } from '../shared/types';

export type ShareCardTheme = 'gold' | 'violet' | 'diamond';
export const SHARE_FIELDS = ['time', 'acts', 'bonuses', 'level', 'pauses', 'record', 'comparison', 'version', 'date', 'splits', 'league'] as const;
export type ShareField = typeof SHARE_FIELDS[number];
export type SharePreset = 'minimal' | 'detailed' | 'speedrunner' | 'diamond';
export type ShareFields = Record<ShareField, boolean>;
export const SHARE_PRESETS: Record<SharePreset, readonly ShareField[]> = {
  minimal: ['time', 'acts', 'bonuses', 'level', 'record'],
  detailed: SHARE_FIELDS,
  speedrunner: ['time', 'acts', 'record', 'comparison', 'splits', 'date'],
  diamond: ['time', 'acts', 'bonuses', 'level', 'record', 'splits', 'league']
};
export function sharePresetFields(preset: SharePreset): ShareFields {
  return Object.fromEntries(SHARE_FIELDS.map(field => [field, SHARE_PRESETS[preset].includes(field)])) as ShareFields;
}
export function normalizeShareLeague(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 60);
}
const fullTime = (ms: number) => {
  const value = formatDuration(ms);
  return value.split(':').length === 2 ? `00:${value}` : value.padStart(8, '0');
};
export function drawRunShareCard(canvas: HTMLCanvasElement, data: RunShareData, language: AppLanguage, theme: ShareCardTheme, fields = sharePresetFields('minimal'), league = ''): void {
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const ru = language === 'ru';
  const colors = {gold: ['#d6b477', '#695334', '#33251b'], violet: ['#bfa0ec', '#55426e', '#2c2041'], diamond: ['#b8e1ff', '#456b8c', '#263c56']}[theme];
  const [accent, faint, center] = colors;
  const bg = ctx.createRadialGradient(600, 230, 40, 600, 340, 760);
  bg.addColorStop(0, center); bg.addColorStop(1, '#0d0c12');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1200, 800);
  ctx.strokeStyle = faint; ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 1152, 752); ctx.strokeRect(36, 36, 1128, 728);
  for (const x of [68, 1132]) for (const y of [68, 732]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = accent; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
  }
  const text = (value: string, x: number, y: number, size: number, color: string, weight = 500, maxWidth = 1070) => {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = color; ctx.fillText(value, x, y, maxWidth);
  };
  const line = (y: number) => { ctx.strokeStyle = faint; ctx.beginPath(); ctx.moveTo(105, y); ctx.lineTo(1095, y); ctx.stroke(); };
  const metrics: [string, string][] = [];
  if (fields.acts && data.completedActs !== null) metrics.push([ru ? 'Акты' : 'Acts', `${data.completedActs}/${data.totalActs}`]);
  if (fields.bonuses && data.bonuses) metrics.push([ru ? 'Бонусы' : 'Bonuses', `${data.bonuses.done}/${data.bonuses.total}`]);
  if (fields.level && data.level !== null) metrics.push([ru ? 'Уровень' : 'Level', String(data.level)]);
  if (fields.pauses) metrics.push([ru ? 'Паузы' : 'Pauses', String(data.pauses)]);
  const splits = fields.splits ? (data.actTimes ?? []).slice(0, 6) : [];
  const metadata: string[] = [];
  if (fields.league && normalizeShareLeague(league)) metadata.push(`${ru ? 'Лига' : 'League'}: ${normalizeShareLeague(league)}`);
  if (fields.version) metadata.push(`${ru ? 'Версия кампании' : 'Campaign version'} ${data.profile === 'release-1.0' ? '1.0' : '0.5'}`);
  if (fields.date && data.recordedAt) metadata.push(new Date(data.recordedAt).toLocaleDateString(ru ? 'ru-RU' : 'en-GB'));
  const recordLines: { value: string; color: string }[] = [];
  if (fields.record && data.personalBest) recordLines.push({value: ru ? 'НОВЫЙ ЛИЧНЫЙ РЕКОРД' : 'NEW PERSONAL BEST', color: '#8ed7aa'});
  if (fields.comparison && data.previousBestDeltaMs !== null) {
    const delta = data.previousBestDeltaMs;
    recordLines.push({value: `${delta < 0 ? '−' : delta > 0 ? '+' : ''}${formatDuration(Math.abs(delta))} ${ru ? 'к предыдущему лучшему' : 'vs previous best'}`, color: delta < 0 ? '#8ed7aa' : delta > 0 ? '#e5a397' : '#bdb2bc'});
  }
  text('POE2 ACT COMPANION OVERLAY', 600, 80, 25, accent, 700);
  ctx.save(); ctx.translate(600, 150); ctx.rotate(Math.PI / 4); ctx.strokeStyle = accent; ctx.lineWidth = 3;
  ctx.strokeRect(-30, -30, 60, 60); ctx.strokeRect(-22, -22, 44, 44); ctx.restore();
  const outcome = data.outcome === 't15' ? (ru ? 'ЗАБЕГ ДО T15 ЗАВЕРШЁН' : 'T15 RUN COMPLETED') : data.outcome === 'campaign' ? (ru ? 'КАМПАНИЯ ПРОЙДЕНА' : 'CAMPAIGN COMPLETED') : (ru ? 'СОХРАНЁННЫЙ ЗАБЕГ' : 'SAVED RUN');
  // Allocate vertical space from the selected fields, including all-off and split-only cards.
  const blocks: { height: number; draw: (y: number) => void }[] = [];
  blocks.push({height: 42, draw: y => text(outcome, 600, y + 21, 36, accent, 700)});
  if (fields.time) blocks.push({height: 94, draw: y => text(fullTime(data.elapsedMs), 600, y + 47, 88, '#f5e9d4', 700)});
  for (const {value, color} of recordLines) blocks.push({height: 28, draw: y => text(value, 600, y + 14, 23, color, 600)});
  for (const value of metadata) blocks.push({height: 25, draw: y => text(value, 600, y + 12, 21, '#bdb2bc', 500)});
  if (metrics.length) blocks.push({height: 90, draw: y => {
    line(y + 4);
    const width = 990 / metrics.length;
    metrics.forEach(([label, value], index) => {
      const x = 105 + width * (index + .5);
      text(label, x, y + 30, 23, '#bdb2bc', 500, width - 14); text(value, x, y + 65, 40, '#f2e4cb', 700, width - 14);
    });
  }});
  if (splits.length) blocks.push({height: 90, draw: y => {
    line(y + 4); text(ru ? 'ВРЕМЯ АКТОВ' : 'ACT TIMES', 600, y + 22, 17, accent, 600);
    const width = 990 / splits.length;
    splits.forEach(({act, durationMs}, index) => {
      const x = 105 + width * (index + .5);
      const label = data.profile === 'legacy-0.5' && act === 5 ? (ru ? 'Интерлюдии' : 'Interludes') : `${ru ? 'Акт' : 'Act'} ${act}`;
      text(label, x, y + 47, 18, '#bdb2bc', 500, width - 12); text(formatDuration(durationMs), x, y + 70, 26, '#f2e4cb', 700, width - 12);
    });
  }});
  const height = blocks.reduce((sum, block) => sum + block.height, 0);
  let y = 200 + Math.max(0, (472 - height) / 2);
  for (const block of blocks) { block.draw(y); y += block.height; }
  line(680);
  text(ru ? 'PATH OF EXILE 2 · ЗАБЕГ' : 'PATH OF EXILE 2 · CAMPAIGN RUN', 600, 706, 21, accent, 600);
  text(data.demo ? (ru ? 'ДЕМО · ТЕСТОВЫЕ ДАННЫЕ' : 'DEMO · TEST DATA') : 'github.com/UmbraMalik/poe2-act-companion-overlay', 600, 738, 19, '#aaa1b0');
}
