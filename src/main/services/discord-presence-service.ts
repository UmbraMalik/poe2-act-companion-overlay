import { createConnection, type Socket } from 'node:net';
import { randomUUID } from 'node:crypto';
import { DISCORD_APPLICATION_ID, type DiscordActivity, type DiscordPresenceStatus } from '../../shared/discord-presence';

const UPDATE_INTERVAL = 5000;
const RETRY_INTERVAL = 15000;
const TIMEOUT = 5000;
const MAX_FRAME = 1024 * 1024;

export function encodeDiscordFrame(opcode: number, payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const header = Buffer.alloc(8);
  header.writeUInt32LE(opcode, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

export class DiscordFrameDecoder {
  private buffer = Buffer.alloc(0);
  push(chunk: Buffer): { opcode: number; payload: unknown; body: Buffer }[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const frames: { opcode: number; payload: unknown; body: Buffer }[] = [];
    while (this.buffer.length >= 8) {
      const opcode = this.buffer.readUInt32LE(0);
      const size = this.buffer.readUInt32LE(4);
      if (size > MAX_FRAME) throw new Error('Invalid Discord IPC frame');
      if (this.buffer.length < size + 8) break;
      const body = this.buffer.subarray(8, size + 8);
      this.buffer = this.buffer.subarray(size + 8);
      frames.push({ opcode, body, payload: opcode === 3 || opcode === 4 ? null : JSON.parse(body.toString('utf8')) });
    }
    return frames;
  }
}

/** Windows desktop Discord only. No network, OAuth, bot credentials or renderer access. */
export class DiscordPresenceService {
  private socket: Socket | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private deadline: ReturnType<typeof setTimeout> | null = null;
  private enabled = false;
  private ready = false;
  private status: DiscordPresenceStatus = 'disabled';
  private nextAttempt = 0;
  private index = 0;
  private sent: string | undefined;
  private pending: { nonce: string; key: string } | null = null;
  private lastWriteAt = 0;

  constructor(private readonly getActivity: () => DiscordActivity | null,
    private readonly onStatus: (status: DiscordPresenceStatus) => void,
    private readonly connect = (path: string) => createConnection(path),
    private readonly platform = process.platform) {}

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) { this.stop(); return; }
    if (this.platform !== 'win32') { this.setStatus('error'); return; }
    this.index = 0;
    this.nextAttempt = 0;
    this.lastWriteAt = 0;
    this.timer = setInterval(() => this.tick(), UPDATE_INTERVAL);
    this.timer.unref();
    this.tick();
  }

  stop(): void {
    this.enabled = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const socket = this.socket;
    const wasReady = this.ready;
    this.detach();
    if (socket && !socket.destroyed) {
      // Send a best-effort clear, then close; never delay Electron shutdown.
      if (wasReady && socket.writable) {
        const timeout = setTimeout(() => socket.destroy(), 1000);
        timeout.unref();
        socket.once('close', () => clearTimeout(timeout));
        socket.end(encodeDiscordFrame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: null }, nonce: randomUUID() }));
      } else socket.destroy();
    }
    this.setStatus('disabled');
  }

  private setStatus(status: DiscordPresenceStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatus(status);
  }

  private clearDeadline(): void {
    if (this.deadline) clearTimeout(this.deadline);
    this.deadline = null;
  }

  private detach(): void {
    this.clearDeadline();
    this.socket = null;
    this.ready = false;
    this.pending = null;
    this.sent = undefined;
  }

  private fail(socket: Socket, error = false): void {
    if (this.socket !== socket) return;
    const established = this.ready;
    this.detach();
    socket.destroy();
    if (!this.enabled) return;
    if (!established && !error && this.index < 9) {
      this.index++;
      this.open();
      return;
    }
    this.index = 0;
    this.nextAttempt = Date.now() + RETRY_INTERVAL;
    this.setStatus(error ? 'error' : 'waiting');
  }

  private armDeadline(socket: Socket): void {
    this.clearDeadline();
    this.deadline = setTimeout(() => this.fail(socket, this.ready), TIMEOUT);
    this.deadline.unref();
  }

  private open(): void {
    if (!this.enabled || this.socket) return;
    this.setStatus('connecting');
    let socket: Socket;
    try { socket = this.connect(`\\\\?\\pipe\\discord-ipc-${this.index}`); }
    catch { this.nextAttempt = Date.now() + RETRY_INTERVAL; this.setStatus('waiting'); return; }
    this.socket = socket;
    const decoder = new DiscordFrameDecoder();
    socket.on('error', () => this.fail(socket));
    socket.on('close', () => this.fail(socket));
    socket.on('connect', () => {
      if (this.socket === socket) socket.write(encodeDiscordFrame(0, { v: 1, client_id: DISCORD_APPLICATION_ID }));
    });
    socket.on('data', (chunk: Buffer) => {
      if (this.socket !== socket) return;
      try {
        for (const frame of decoder.push(chunk)) {
          if (this.socket !== socket) break;
          if (frame.opcode === 2) { this.fail(socket, true); break; }
          if (frame.opcode === 3) {
            const header = Buffer.alloc(8);
            header.writeUInt32LE(4, 0); header.writeUInt32LE(frame.body.length, 4);
            socket.write(Buffer.concat([header, frame.body]));
            continue;
          }
          if (frame.opcode !== 1 || !frame.payload || typeof frame.payload !== 'object') continue;
          const message = frame.payload as Record<string, unknown>;
          if (message.evt === 'READY' && message.cmd === 'DISPATCH' && !this.ready) {
            this.ready = true;
            this.clearDeadline();
            this.tick();
          } else if (message.evt === 'ERROR') {
            this.fail(socket, true);
          } else if (this.pending && message.nonce === this.pending.nonce && message.cmd === 'SET_ACTIVITY') {
            this.sent = this.pending.key;
            this.pending = null;
            this.clearDeadline();
            this.setStatus('connected');
          }
        }
      } catch { this.fail(socket, true); }
    });
    this.armDeadline(socket);
  }

  private tick(): void {
    if (!this.enabled) return;
    if (!this.socket) { if (Date.now() >= this.nextAttempt) this.open(); return; }
    if (!this.ready || this.pending || Date.now() - this.lastWriteAt < UPDATE_INTERVAL) return;
    const socket = this.socket;
    try {
      const activity = this.getActivity();
      const key = JSON.stringify(activity);
      if (this.sent === key) return;
      const nonce = randomUUID();
      this.pending = { nonce, key };
      this.lastWriteAt = Date.now();
      this.armDeadline(socket);
      socket.write(encodeDiscordFrame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce }));
    } catch { this.fail(socket, true); }
  }
}
