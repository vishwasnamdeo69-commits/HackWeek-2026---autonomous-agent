import { EventEmitter } from "events";
import { ExecutionEvent } from "../types";

class TaskEventBus {
  private emitters = new Map<string, EventEmitter>();

  private getOrCreate(taskId: string): EventEmitter {
    let emitter = this.emitters.get(taskId);
    if (!emitter) {
      emitter = new EventEmitter();
      emitter.setMaxListeners(20);
      this.emitters.set(taskId, emitter);
    }
    return emitter;
  }

  publish(event: ExecutionEvent): void {
    this.getOrCreate(event.taskId).emit("event", event);
  }

  subscribe(taskId: string, listener: (event: ExecutionEvent) => void): () => void {
    const emitter = this.getOrCreate(taskId);
    emitter.on("event", listener);
    return () => emitter.off("event", listener);
  }

  /** Frees the emitter once a task is finished and no longer needs streaming. */
  dispose(taskId: string): void {
    const emitter = this.emitters.get(taskId);
    if (emitter) {
      emitter.removeAllListeners();
      this.emitters.delete(taskId);
    }
  }
}

export const taskEventBus = new TaskEventBus();
