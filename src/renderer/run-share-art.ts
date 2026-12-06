import { SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT, type RunShareData } from '../shared/run-share';
import { formatDuration } from '../shared/timers';
import type { AppLanguage } from '../shared/types';

export type ShareCardTheme = 'gold' | 'violet';

export function drawRunShareCard(canvas: HTMLCanvasElement, data: RunShareData, language: AppLanguage, theme: ShareCardTheme): void {
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const ru = language === 'ru';
  const accent = theme === 'gold' ? '#d6b477' : '#bfa0ec';
  const faint = theme === 'gold' ? '#695334' : '#55426e';
  const bg = ctx.createRadialGradient(600, 230, 40, 600, 340, 760);
  bg.addColorStop(0, theme === 'gold' ? '#33251b' : '#2c2041');
  bg.addColorStop(1, '#0d0c12');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1200, 800);
  ctx.strokeStyle = faint; ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 1152, 752); ctx.strokeRect(36, 36, 1128, 728);
  for (const x of [68, 1132]) for (const y of [68, 732]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = accent; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
  }
  const text = (value: string, x: number, y: number, size: number, color: string, weight = 500) => {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = color; ctx.fillText(value, x, y, 1070);
  };
  const line = (y: number) => { ctx.strokeStyle = faint; ctx.beginPath(); ctx.moveTo(105, y); ctx.lineTo(1095, y); ctx.stroke(); };
  text('POE2 ACT COMPANION OVERLAY', 600, 83, 25, accent, 700);
  ctx.save(); ctx.translate(600, 169); ctx.rotate(Math.PI / 4); ctx.strokeStyle = accent; ctx.lineWidth = 3;
  ctx.strokeRect(-37, -37, 74, 74); ctx.strokeRect(-28, -28, 56, 56); ctx.restore();
  text(data.outcome === 't15' ? (ru ? 'ЗАБЕГ ДО T15 ЗАВЕРШЁН' : 'T15 RUN COMPLETED') : data.outcome === 'campaign' ? (ru ? 'КАМПАНИЯ ПРОЙДЕНА' : 'CAMPAIGN COMPLETED') : (ru ? 'СОХРАНЁННЫЙ ЗАБЕГ' : 'SAVED RUN'), 600, 260, 36, accent, 700);
  const time = formatDuration(data.elapsedMs);
  text(time.includes(':') && time.split(':').length === 2 ? `00:${time}` : time.padStart(8, '0'), 600, 352, 105, '#f5e9d4', 700);
  const delta = data.previousBestDeltaMs;
  const comparison = delta !== null && delta < 0 ? ` · −${formatDuration(-delta)} ${ru ? 'к сохранённому' : 'vs saved'}` : '';
  text(data.personalBest ? `${ru ? 'НОВЫЙ ЛИЧНЫЙ РЕКОРД' : 'NEW PERSONAL BEST'}${comparison}` : (ru ? 'ПРОФИЛЬ КАМПАНИИ' : 'CAMPAIGN PROFILE') + ` ${data.profile === 'release-1.0' ? '1.0' : '0.5'}`, 600, 432, 25, data.personalBest ? '#8ed7aa' : '#a9a0b0', 600);
  line(484);
  const metrics = [
    [ru ? 'Акты' : 'Acts', data.completedActs === null ? '—' : `${data.completedActs}/${data.totalActs}`],
    [ru ? 'Бонусы' : 'Bonuses', data.bonuses ? `${data.bonuses.done}/${data.bonuses.total}` : '—'],
    [ru ? 'Уровень' : 'Level', data.level === null ? '—' : String(data.level)],
    [ru ? 'Паузы' : 'Pauses', String(data.pauses)]
  ];
  metrics.forEach(([label, value], index) => {
    const x = 225 + index * 250;
    text(label, x, 535, 24, '#bdb2bc'); text(value, x, 590, 48, '#f2e4cb', 700);
  });
  line(654);
  text('PATH OF EXILE 2 · CAMPAIGN RUN', 600, 700, 23, accent, 600);
  text(data.demo ? (ru ? 'ДЕМО · ТЕСТОВЫЕ ДАННЫЕ' : 'DEMO · TEST DATA') : 'github.com/UmbraMalik/poe2-act-companion-overlay', 600, 738, 19, '#aaa1b0');
}
