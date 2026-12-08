import { memo, useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../../shared/types';
import type { PerformanceReport } from '../../shared/performance-monitor';

const labels = {
  ru: {
    title: 'Монитор производительности', description: 'Разовый замер на 5 секунд. Вне замера сбор статистики отключён. Для сравнения сохраняй одинаковое состояние окон и FX.',
    measure: 'Начать замер', measuring: 'Замеряем…', again: 'Повторить замер', error: 'Не удалось выполнить замер.',
    cpu: 'CPU процессов', ram: 'Рабочая память', private: 'Private RAM', duration: 'Длительность', windows: 'Видимые / открытые окна',
    invokes: 'IPC запросы/с', sends: 'IPC отправки/с', lines: 'Обработано строк', avg: 'Обработка строки: среднее', max: 'Обработка строки: максимум',
    overlay: 'Snapshot оверлея', full: 'Полный snapshot', preferences: 'Snapshot настроек UI', uptime: 'Время работы',
    process: 'Процессы', note: 'CPU — среднее по API Electron; память — сумма рабочих наборов (общие страницы могут учитываться несколько раз). Размер snapshot — первый отправленный JSON каждого вида за замер, не объём IPC. Время строки — только обработчик Main Process.',
    changed: 'Состав процессов изменился; суммарный CPU за интервал недоступен. Повтори замер.',
    export: 'Экспорт отчёта', copy: 'Копировать JSON', copied: 'Скопировано', exported: 'Экспортировано', canceled: 'Экспорт отменён', failed: 'Не удалось сохранить отчёт.',
    preview: 'Отчёт содержит только технические метрики, без путей, логов и игровых данных. Проверь содержимое перед отправкой.', unavailable: 'Нужна запущенная Electron-сборка.'
  },
  en: {
    title: 'Performance monitor', description: 'One 5-second sample. Statistics collection is disabled outside the sample. Keep window and FX state identical when comparing.',
    measure: 'Start measurement', measuring: 'Measuring…', again: 'Measure again', error: 'Measurement failed.',
    cpu: 'Process CPU', ram: 'Working set', private: 'Private RAM', duration: 'Duration', windows: 'Visible / open windows',
    invokes: 'IPC invokes/s', sends: 'IPC sends/s', lines: 'Log lines handled', avg: 'Line handler: average', max: 'Line handler: maximum',
    overlay: 'Overlay snapshot', full: 'Full snapshot', preferences: 'UI preferences snapshot', uptime: 'Uptime',
    process: 'Processes', note: 'CPU is the Electron interval average; memory sums working sets (shared pages may be counted more than once). Snapshot size is the first sent JSON per kind, not IPC wire size. Line time measures only the main-process handler.',
    changed: 'Process membership changed; total interval CPU is unavailable. Measure again.',
    export: 'Export report', copy: 'Copy JSON', copied: 'Copied', exported: 'Exported', canceled: 'Export canceled', failed: 'Could not save report.',
    preview: 'The report contains technical metrics only, without paths, log text or game data. Review it before sharing.', unavailable: 'Requires a running Electron build.'
  }
};

function format(value: number | null, unit: string, language: AppLanguage, digits = 1) {
  return value === null ? '—' : `${value.toLocaleString(language, { maximumFractionDigits: digits })} ${unit}`;
}

export const PerformanceMonitorPanel = memo(function PerformanceMonitorPanel({ language }: { language: AppLanguage }) {
  const l = labels[language];
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const mounted = useRef(false);
  const pending = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const available = typeof window.poe2Overlay?.measurePerformance === 'function';
  const measure = async () => {
    if (pending.current || !available) return;
    pending.current = true; setBusy(true); setStatus(''); setReport(null);
    try {
      const result = await window.poe2Overlay.measurePerformance();
      if (mounted.current) setReport(result);
    } catch { if (mounted.current) setStatus(l.error); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  };
  const text = report ? JSON.stringify(report, null, 2) : '';
  const share = async (exportFile: boolean) => {
    if (!text || pending.current) return;
    pending.current = true; setBusy(true); setStatus('');
    try {
      if (exportFile) {
        const saved = await window.poe2Overlay.exportDebugBundle(text);
        if (mounted.current) setStatus(saved ? l.exported : l.canceled);
      } else {
        await navigator.clipboard.writeText(text);
        if (mounted.current) setStatus(l.copied);
      }
    } catch { if (mounted.current) setStatus(l.failed); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  };
  const mib = (value: number | null) => format(value === null ? null : value / 1024, 'MiB', language);
  const bytes = (value: number | null) => format(value === null ? null : value / 1024, 'KiB', language, 2);
  const cpu = (value: number | null) => format(value, '%', language, 2);
  const cells = report ? [
    [l.cpu, cpu(report.totalCpuPercent)], [l.ram, mib(report.totalWorkingSetKiB)],
    [l.duration, format(report.durationMs / 1000, 's', language, 2)], [l.windows, `${report.visibleWindows} / ${report.openWindows}`],
    [l.invokes, format(report.ipcInvokes * 1000 / report.durationMs, '/s', language)], [l.sends, format(report.ipcSends * 1000 / report.durationMs, '/s', language)],
    [l.lines, String(report.logLines)], [l.avg, format(report.logLines ? report.logHandlerTotalMs / report.logLines : null, 'ms', language, 3)],
    [l.max, format(report.logLines ? report.logHandlerMaxMs : null, 'ms', language, 3)],
    [l.overlay, bytes(report.snapshotJsonBytes.overlay)], [l.full, bytes(report.snapshotJsonBytes.full)], [l.preferences, bytes(report.snapshotJsonBytes.preferences)],
    [l.uptime, format(report.uptimeSeconds / 60, 'min', language)]
  ] : [];
  return <div className="settings-subsection">
    <h3 className="settings-subtitle">{l.title}</h3>
    <p className="helper-text">{l.description}</p>
    <div className="button-row"><button className="button-secondary" type="button" disabled={busy || !available} onClick={() => void measure()}>{busy && !report ? l.measuring : report ? l.again : l.measure}</button></div>
    {!available && <p className="helper-text">{l.unavailable}</p>}
    {report && <>
      <dl className="info-grid">{cells.map(([label, value]) => <div className="info-cell" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p className="helper-text">{l.note}</p>
      {report.processSetChanged && <p className="helper-text">{l.changed}</p>}
      <h4 className="settings-subtitle">{l.process}</h4>
      <dl className="info-grid">{report.processes.map(p => <div className="info-cell" key={p.pid}>
        <dt>{p.type === 'Browser' ? 'Main' : p.type === 'Tab' ? 'Renderer' : p.type} · PID {p.pid}{p.roles.length ? ` · ${p.roles.join(', ')}` : ''}</dt>
        <dd>{cpu(p.cpuPercent)} · {mib(p.workingSetKiB)}{p.privateKiB !== null ? ` · ${l.private}: ${mib(p.privateKiB)}` : ''}</dd>
      </div>)}</dl>
      <details className="no-drag"><summary>{l.preview}</summary><textarea className="debug-bundle-preview no-drag" readOnly value={text} spellCheck={false} aria-label={l.preview} /></details>
      <div className="button-row no-drag"><button type="button" className="button-secondary" disabled={busy} onClick={() => void share(false)}>{l.copy}</button><button type="button" className="button-secondary" disabled={busy} onClick={() => void share(true)}>{l.export}</button></div>
    </>}
    <p className="helper-text" role="status">{status}</p>
  </div>;
});
