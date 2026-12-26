/**
 * Database worker transport. Owns the Web Worker lifecycle, request ids,
 * and pending promise resolution. No domain-specific query methods live here.
 * Startup resolves `ready` with either a ready or a recovery response; only
 * a fatal startup failure rejects it.
 */

import type {
  DatabaseCommand,
  DatabaseRequest,
  DatabaseResponse,
} from './protocol';

type Result = Extract<DatabaseResponse, { id: number }>;

/** Startup outcome: usable database, or quarantined database needing recovery. */
export type StartupResponse = Extract<
  DatabaseResponse,
  { type: 'ready' } | { type: 'recovery' }
>;

export class DatabaseClientBase {
  private readonly worker: Worker;
  private readonly pending = new Map<
    number,
    { resolve: (response: Result) => void; reject: (error: Error) => void }
  >();
  private nextId: number = 0;
  public readonly ready: Promise<StartupResponse>;

  public constructor() {
    this.worker = new Worker(new URL('./sqlite.worker.ts', import.meta.url), {
      type: 'module',
    });

    this.ready = new Promise<StartupResponse>((resolve, reject) => {
      this.worker.onmessage = (event: MessageEvent<DatabaseResponse>): void => {
        const response = event.data;
        if (response.type === 'ready' || response.type === 'recovery') {
          resolve(response);
          return;
        }
        if (response.type === 'fatal') {
          const error = new Error(response.message);
          reject(error);
          this.rejectPending(error);
          return;
        }
        const task = this.pending.get(response.id);
        if (task === undefined) return;
        this.pending.delete(response.id);
        if (response.type === 'error') task.reject(new Error(response.message));
        else task.resolve(response);
      };

      this.worker.onerror = (event: ErrorEvent): void => {
        const error = new Error(event.message || 'Database worker failed.');
        reject(error);
        this.rejectPending(error);
      };
    });
  }

  private rejectPending(error: Error): void {
    for (const task of this.pending.values()) task.reject(error);
    this.pending.clear();
  }

  /**
   * Send one command and await its response.
   * Inputs: the command and any ArrayBuffers to transfer (snapshot bytes)
   * instead of copy. Output: the matching response. In recovery state the
   * worker itself refuses normal commands with a plain-language error.
   */
  protected async send(
    request: DatabaseCommand,
    transfer: Transferable[] = [],
  ): Promise<Result> {
    await this.ready;
    const id = ++this.nextId;
    return new Promise<Result>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const message: DatabaseRequest = { ...request, id };
      this.worker.postMessage(message, transfer);
    });
  }

  /** Terminates the worker and rejects any in-flight requests. */
  public close(): void {
    this.worker.terminate();
    this.rejectPending(new Error('Database client was closed.'));
  }
}
