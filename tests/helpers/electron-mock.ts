import Module from 'node:module';
import { EventEmitter } from 'node:events';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

let installed = false;
const moduleWithLoad = Module as unknown as {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};
const originalLoad = moduleWithLoad._load;

export let mockUserDataPath = join(process.cwd(), '.tmp-tests', 'mock-user-data');
mkdirSync(mockUserDataPath, { recursive: true });

const noop = () => {};
let ipcTestApp: Record<string, any> | null = null;
export function setIpcTestApp(app: Record<string, any>): void { ipcTestApp = app; }
const ipcHandlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();

class MockBrowserWindow {
  static getFocusedWindow(): MockBrowserWindow | null {
    return null;
  }

  webContents = {
    send: noop,
    isDestroyed: () => false,
    isLoading: () => false,
    mainFrame: { url: 'http://localhost:5173/overlay.html' },
    on: noop,
    once: noop,
    setWindowOpenHandler: noop
  };

  private destroyed = false;
  private visible = false;
  private bounds = { x: 0, y: 0, width: 500, height: 500 };
  private minimumSize: [number, number] = [0, 0];
  skipTaskbar = false;

  private readyToShowHandler: (() => void) | undefined;

  constructor(readonly constructorOptions?: { width?: number; height?: number; minWidth?: number; minHeight?: number; focusable?: boolean; skipTaskbar?: boolean; modal?: boolean; parent?: unknown }) {
    const options = constructorOptions;
    this.bounds.width = options?.width ?? this.bounds.width;
    this.bounds.height = options?.height ?? this.bounds.height;
    this.minimumSize = [options?.minWidth ?? 0, options?.minHeight ?? 0];
    this.skipTaskbar = options?.skipTaskbar ?? false;
  }

  on(): void {}
  once(event?: string, handler?: () => void): void {
    if (event === 'ready-to-show') this.readyToShowHandler = handler;
  }
  emitMockReadyToShow(): void {
    const handler = this.readyToShowHandler;
    this.readyToShowHandler = undefined;
    handler?.();
  }
  show(): void {
    this.visible = true;
  }
  hide(): void {
    this.visible = false;
  }
  focus(): void {}
  destroy(): void {
    this.destroyed = true;
  }
  isDestroyed(): boolean {
    return this.destroyed;
  }
  isVisible(): boolean {
    return this.visible;
  }
  setAlwaysOnTop(): void {}
  moveTop(): void {}
  setMenuBarVisibility(): void {}
  removeMenu(): void {}
  setOpacity(): void {}
  setMinimumSize(width: number, height: number): void {
    this.minimumSize = [width, height];
  }
  setResizable(): void {}
  getMinimumSize(): [number, number] {
    return [this.minimumSize[0], this.minimumSize[1]];
  }
  setFocusable(focusable: boolean): void {
    // Windows Electron may also update taskbar visibility when focusability changes.
    this.skipTaskbar = !focusable;
  }
  setSkipTaskbar(skip: boolean): void { this.skipTaskbar = skip; }
  setVisibleOnAllWorkspaces(): void {}
  showInactive(): void {
    this.visible = true;
  }
  setPosition(x: number, y: number): void {
    this.bounds = {
      ...this.bounds,
      x,
      y
    };
  }
  setSize(width: number, height: number): void {
    this.bounds = {
      ...this.bounds,
      width: Math.max(this.minimumSize[0], width),
      height: Math.max(this.minimumSize[1], height)
    };
  }
  setBounds(bounds: typeof this.bounds): void {
    this.bounds = {
      ...bounds,
      width: Math.max(this.minimumSize[0], bounds.width),
      height: Math.max(this.minimumSize[1], bounds.height)
    };
  }
  isMinimized(): boolean { return false; }
  isMaximized(): boolean { return false; }
  isFullScreen(): boolean { return false; }
  getNormalBounds(): typeof this.bounds { return this.getBounds(); }
  getBounds(): typeof this.bounds {
    return { ...this.bounds };
  }
  loadURL(): Promise<void> {
    return Promise.resolve();
  }
  loadFile(): Promise<void> {
    return Promise.resolve();
  }
}

const mockElectron = {
  app: {
    isPackaged: false,
    commandLine: {
      appendSwitch: noop
    },
    getAppPath: () => process.cwd(),
    getPath: (_name: string) => mockUserDataPath,
    getVersion: () => '0.2.3-test',
    setAppUserModelId: noop,
    requestSingleInstanceLock: () => true,
    quit: noop,
    whenReady: () => ({
      then: () => undefined
    }),
    on: noop
  },
  BrowserWindow: MockBrowserWindow,
  Menu: {
    buildFromTemplate: () => ({})
  },
  Tray: class {
    setToolTip(): void {}
    setContextMenu(): void {}
    on(): void {}
    destroy(): void {}
  },
  dialog: {
    showOpenDialog: async () => ({ canceled: true, filePaths: [] as string[] }),
    showSaveDialog: async () => ({ canceled: true, filePath: undefined as string | undefined }),
    showMessageBox: async () => ({ response: 0 })
  },
  shell: {
    openExternal: async () => undefined
  },
  nativeImage: {
    createFromDataURL: () => ({
      isEmpty: () => false
    }),
    createFromPath: () => ({
      isEmpty: () => false
    })
  },
  globalShortcut: {
    register: () => true,
    unregister: noop,
    unregisterAll: noop,
    isRegistered: () => false
  },
  powerMonitor: new EventEmitter(),
  screen: Object.assign(new EventEmitter(), {
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 0, width: 2560, height: 1440 }
    }),
    getAllDisplays: () => [{
      workArea: { x: 0, y: 0, width: 2560, height: 1440 }
    }],
    getDisplayMatching: () => ({
      workArea: { x: 0, y: 0, width: 2560, height: 1440 }
    })
  }),
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      ipcHandlers.set(channel, handler);
    }
  }
};

const mockAutoUpdater = {
  autoDownload: false,
  autoInstallOnAppQuit: false,
  allowPrerelease: false,
  allowDowngrade: false,
  setFeedURL: noop,
  on: noop,
  checkForUpdates: async () => undefined,
  downloadUpdate: async () => undefined,
  quitAndInstall: noop
};

export function installElectronMock(): void {
  if (installed) {
    return;
  }

  installed = true;
  moduleWithLoad._load = function patchedLoad(
    request: string,
    parent: NodeModule | null,
    isMain: boolean
  ): unknown {
    if (request === 'electron') {
      return mockElectron;
    }

    if (request === 'electron-updater') {
      return {
        autoUpdater: mockAutoUpdater
      };
    }

    return originalLoad.apply(this, [request, parent, isMain]);
  };
}

export function createMockUserDataPath(prefix = 'mock-user-data'): string {
  mockUserDataPath = join(
    process.cwd(),
    '.tmp-tests',
    `${prefix}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  mkdirSync(mockUserDataPath, { recursive: true });
  return mockUserDataPath;
}

export function resetElectronMockState(): void {
  ipcHandlers.clear();
}

export async function invokeIpcHandler<T = unknown>(
  channel: string,
  ...args: unknown[]
): Promise<T> {
  const handler = ipcHandlers.get(channel);
  if (!handler) {
    throw new Error(`Missing IPC handler for ${channel}`);
  }
  const role = channel === 'app:resize-settings-window' || channel === 'app:simulate-zone' ? 'settings' : 'overlay';
  if (!ipcTestApp) throw new Error('Missing test app');
  const key = `${role}Window`;
  const window = ipcTestApp[key] ?? (ipcTestApp[key] = new MockBrowserWindow());
  return await handler(mockIpcEvent(window, role), ...args) as T;
}

export async function invokeIpcHandlerWithEvent<T = unknown>(
  channel: string,
  event: unknown,
  ...args: unknown[]
): Promise<T> {
  const handler = ipcHandlers.get(channel);
  if (!handler) {
    throw new Error(`Missing IPC handler for ${channel}`);
  }
  return await handler(event, ...args) as T;
}

export function mockIpcEvent(window: { webContents: any }, role: string) {
  const sender = window.webContents;
  sender.mainFrame.url = `${process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173'}/${role}.html`;
  return { sender, senderFrame: sender.mainFrame };
}
