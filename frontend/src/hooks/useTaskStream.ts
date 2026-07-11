import { useEffect } from "react";
import { api } from "../utils/api";
import { useTaskStore } from "../store/useTaskStore";
import { ExecutionEvent } from "../types";

/** Opens (and cleans up) an SSE connection to the backend whenever the given taskId changes. */
export function useTaskStream(taskId: string | null) {
  const applyEvent = useTaskStore((s) => s.applyEvent);

  useEffect(() => {
    if (!taskId) return;

    const source = new EventSource(api.streamUrl(taskId));

    source.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data) as ExecutionEvent & { type: string };
        if (event.type === "connected") return;
        applyEvent(event as ExecutionEvent);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("Failed to parse SSE event", err);
      }
    };

    source.onerror = () => {
      // The backend closes the stream itself once the task finishes; on a
      // genuine connection error we simply stop listening rather than
      // spamming reconnect attempts against a task that may no longer exist.
      source.close();
    };

    return () => source.close();
  }, [taskId, applyEvent]);
}
