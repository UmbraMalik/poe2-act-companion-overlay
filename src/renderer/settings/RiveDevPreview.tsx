import { useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../../shared/types';

// License: docs/RIVE_DEV_SAMPLE_LICENSE.md.
// Rive's official MIT-licensed runtime example, message_icon.riv (SHA 2d9abb63b0b2fabea7299feb62033f845107357d).
// https://github.com/rive-app/rive-wasm/blob/master/wasm/examples/parcel_example/message_icon.riv
const DEMO = 'UklWRQcAi7MKABcAAQcAAPpDCAAA+kMEDE5ldyBBcnRib2FyZAACBQANAAB6Qw7uGJJDAAIEDE1lc3NhZ2VfaWNvbgUBAAMEB01lc3NhZ2UFAhBfhJY/DRBnbMEOEGNxwgAQBQMP2g9JwBAx0y4/EXOqYz8NLytHQQ7ISUxCIAEABQUEGRDyhMEaIAE9QQAFBQQYEPKEQRkQ8oRBAAUFBBgQ8oTBGRDyhEEAEAUDEOzfij8gAQAjBQgZToAtwlOyaQRCACMFCBhMgC1CUtsPyT9TsmkEQgAjBQgZToAtQlLbD0lAU7JpBEIAIwUIGEyALcJS2w/Jv1OyaQRCABIFGyX/////ABYFHCrYPTxCIRBjcUIi2D08QiNQgC3CABMFDiZpGv9jABMFDiZpGv8AJwAAgD8AAwQGU2hhZG93BQERIHw/Pg4A0Mg+AAQFERRm3cZCFWjdxkIAEQUdImbdRkIAEwUTJjgNiv8AEwUTJmka/wAnAACAPwATBRMmSxK3nCfNDGc+ABMFEyZWFNFiJ3D0GD8AFgUeIQAA+kMAEwUYJreV9/8AEwUYJmka//8nAACAPwAUBQMAFAUDABQFEQAU BQAAHAAcP7MGkz5AD1cFPwAcQdpPQz9CsO4YPwAcP7MGkz5AD1cFPwAcP5pZFD5A/LVCPwAcQTM7Zj9CE6HePgAcQR5F7zxCAACAPwAcQfNoMT9CR2UEPwAfNwtBbmltYXRpb24gMTl4OwE8FD1fPgEAGTMOABo1LgAeQxREAUYAAIA/AB5DKEQCRR9GAACAPwAeQzxEAkUfRpqZGT8AHkNQRAFGAACAPwAZMwIAGjUQAB5DBUQCRSBGyQhdPwAeQwpEAkUfRr8Rmz8AHkMURAJFH0YK14M/AB5DI0QCRSFGvxGbPwAeQyhEAUb/ZGY/AB5DPEQCRR9GCteDPwAeQ1BEAkUiRskIXT8AHkNVRAJFH0a/EZs/AB5DX0QCRR9GCteDPwAaNREAHkMFRAJFIEa0Pow/AB5DCkQCRR9GJG9fPwAeQxREAkUfRuxReD8AHkMjRAJFIUYkb18/AB5DKEQCRR9GtD6MPwAeQzxEAkUfRuxReD8AHkNQRAJFIka0Pow/AB5DVUQCRR9GJG9fPwAeQ19EAkUfRuxReD8AGjUOAB5DBUQBAB5DKEQCRSMAHkM8RAJFJEagEHHCAB5DUEQBABkzEQAaNRAAHkMURAJFH0YAAIA/AB5DI0QCRSVGnaybPwAeQzxEAkUmRl/JTT8AHkNQRAJFH0YAAIA/AB5DVUQCRR9GcaybPwAeQ19EAkUfRgAAgD8AGjURAB5DFEQCRR9GIHw/PgAeQzxEAkUmRuwf/T0AHkNQRAJFH0YgfD8+AB5DX0QCRR9GIHw/PgAaNRIAHkMURAFGAACAPwAeQyNEAUYAAIA/AB5DPEQBRgAAAD8AHkNQRAFGAACAPwAeQ19EAUYAAIA/AA=='.replace(/\s/g, '');

export function RiveDevPreview({ language }: { language: AppLanguage }) {
  const ru = language === 'ru';
  const canvas = useRef<HTMLCanvasElement>(null);
  const instance = useRef<import('@rive-app/canvas').Rive | null>(null);
  const [asset, setAsset] = useState<{ bytes: ArrayBuffer; name: string; demo: boolean } | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [fileError, setFileError] = useState(false);
  useEffect(() => {
    if (!asset || !canvas.current) return;
    let disposed = false;
    setStatus('loading');
    const target = canvas.current;
    void Promise.all([import('@rive-app/canvas'), import('@rive-app/canvas/rive.wasm?url')]).then(([runtime, wasm]) => {
      if (disposed) return;
      runtime.RuntimeLoader.setWasmUrl(wasm.default);
      instance.current = new runtime.Rive({ canvas: target, buffer: asset.bytes.slice(0),
        ...(asset.demo ? { animations: 'Animation 1' } : {}), autoplay: true, enableRiveAssetCDN: false,
        onLoad: () => { if (!disposed) setStatus('ready'); },
        onLoadError: () => { if (!disposed) setStatus('error'); }
      });
    }).catch(() => { if (!disposed) setStatus('error'); });
    return () => { disposed = true; instance.current?.cleanup(); instance.current = null; };
  }, [asset]);
  return <div className="run-share-lab">
    <h4>Rive Runtime · Canvas / WASM</h4>
    <p className="helper-text">{ru ? 'Реальный пример Rive и загрузка собственных .riv. Только локально, без CDN.' : 'Actual Rive example and local .riv loading. No CDN.'}</p>
    <div className="button-row">
      <button type="button" className="button-secondary" onClick={() => { setFileError(false); setAsset({ bytes: Uint8Array.from(atob(DEMO), char => char.charCodeAt(0)).buffer, name: 'message_icon.riv', demo: true }); }}>{ru ? 'Запустить Rive demo' : 'Run Rive demo'}</button>
      <label className="button-secondary rive-file-label">{ru ? 'Открыть .riv' : 'Open .riv'}<input type="file" accept=".riv" onChange={async event => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
        if (!file) return;
        if (!file.name.toLowerCase().endsWith('.riv') || file.size > 10 * 1024 * 1024) { setFileError(true); return; }
        try { const bytes = await file.arrayBuffer(); if (new TextDecoder().decode(bytes.slice(0, 4)) !== 'RIVE') throw new Error('Invalid Rive file'); setFileError(false); setAsset({ bytes, name: file.name, demo: false }); } catch { setFileError(true); }
      }} /></label>
      {asset && <button type="button" className="button-secondary" onClick={() => { setAsset(null); setStatus('idle'); }}>{ru ? 'Закрыть' : 'Close'}</button>}
    </div>
    {asset && <><canvas className="rive-lab-canvas" ref={canvas} width={400} height={250} aria-label="Rive preview" /><div className="button-row"><button type="button" className="button-secondary" disabled={status !== 'ready'} onClick={() => instance.current?.play()}>{ru ? 'Играть' : 'Play'}</button><button type="button" className="button-secondary" disabled={status !== 'ready'} onClick={() => instance.current?.pause()}>{ru ? 'Пауза' : 'Pause'}</button><button type="button" className="button-secondary" disabled={status !== 'ready'} onClick={() => { instance.current?.stop(); instance.current?.play(); }}>{ru ? 'Повтор' : 'Replay'}</button></div></>}
    <p className="helper-text" role="status">{fileError ? (ru ? 'Некорректный .riv или размер больше 10 МБ' : 'Invalid .riv or over 10 MB') : asset ? `${asset.name} · ${status}` : ''}</p>
  </div>;
}
