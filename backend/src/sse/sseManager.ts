import { Response } from "express";
import { getChildLogger } from "../utils/logger";

const logger = getChildLogger("SSE");

export type SSEEventName = "queued" | "chunk" | "result" | "error";

interface SSEClient {
    res: Response;
    userId: string;
    heartbeat: NodeJS.Timeout;
    inactivityTimer: NodeJS.Timeout;
}

interface PendingJob {
    userId: string;
    expiryTimer: NodeJS.Timeout;
}

interface BufferedEvent {
    event: SSEEventName;
    data: unknown;
    terminal: boolean;
}

const HEARTBEAT_INTERVAL_MS = 15_000;
export const INACTIVITY_TIMEOUT_MS = 60_000;

class SSEManager {
    private clients = new Map<string, SSEClient>();
    private jobs = new Map<string, PendingJob>();
    private pendingEvents = new Map<string, BufferedEvent[]>();

    /** Registers a job before publishing to RabbitMQ so /stream/:id can auth it and early replies are buffered. */
    registerJob(jobId: string, userId: string, ttlMs = INACTIVITY_TIMEOUT_MS): void {
        this.clearJobExpiry(jobId);

        const expiryTimer = setTimeout(() => {
            if (!this.clients.has(jobId)) {
                logger.warn(`Job ${jobId} expired before SSE client connected`);
                this.jobs.delete(jobId);
                this.pendingEvents.delete(jobId);
            }
        }, ttlMs);

        this.jobs.set(jobId, { userId, expiryTimer });
    }

    /** Removes a registered job (e.g., if RabbitMQ publish fails). */
    unregisterJob(jobId: string): void {
        this.clearJobExpiry(jobId);
        this.jobs.delete(jobId);
        this.pendingEvents.delete(jobId);
    }

    getJobOwner(jobId: string): string | undefined {
        return this.clients.get(jobId)?.userId ?? this.jobs.get(jobId)?.userId;
    }

    /** Opens an SSE stream for a registered job, starts a 60s resetting timer, and flushes any early buffered events. */
    open(jobId: string, res: Response, userId: string, timeoutMs = INACTIVITY_TIMEOUT_MS): void {
        this.clearJobExpiry(jobId);
        this.jobs.delete(jobId);

        res.status(200);
        res.set({
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
        });
        res.flushHeaders();

        const heartbeat = setInterval(() => {
            if (!res.writableEnded) res.write(": ping\n\n");
        }, HEARTBEAT_INTERVAL_MS);

        const inactivityTimer = this.createInactivityTimer(jobId, timeoutMs);

        this.clients.set(jobId, { res, userId, heartbeat, inactivityTimer });
        res.on("close", () => this.removeClient(jobId));

        logger.info(`SSE stream opened for job ${jobId} (user ${userId})`);

        const buffered = this.pendingEvents.get(jobId);
        this.pendingEvents.delete(jobId);

        if (buffered && buffered.length > 0) {
            for (const item of buffered) {
                this.writeEvent(jobId, item.event, item.data, !item.terminal, timeoutMs);
                if (item.terminal) {
                    this.close(jobId);
                    return;
                }
            }
        } else {
            this.writeEvent(jobId, "queued", { jobId, status: "QUEUED" }, true, timeoutMs);
        }
    }

    /** Delivers an event to an open SSE stream (resetting the 60s timer) or buffers it if the client hasn't connected yet. */
    deliver(
        jobId: string,
        event: SSEEventName,
        data: unknown,
        terminal = false,
        timeoutMs = INACTIVITY_TIMEOUT_MS
    ): boolean {
        if (this.clients.has(jobId)) {
            const sent = this.writeEvent(jobId, event, data, !terminal, timeoutMs);
            if (terminal) {
                this.close(jobId);
            }
            return sent;
        }

        const pendingJob = this.jobs.get(jobId);
        if (!pendingJob) {
            return false;
        }

        const queue = this.pendingEvents.get(jobId) ?? [];
        queue.push({ event, data, terminal });
        this.pendingEvents.set(jobId, queue);
        this.registerJob(jobId, pendingJob.userId, timeoutMs);
        logger.info(`Buffered early '${event}' event for job ${jobId}`);
        return true;
    }

    close(jobId: string): void {
        const client = this.clients.get(jobId);
        this.unregisterJob(jobId);
        if (!client) return;

        this.removeClient(jobId);
        if (!client.res.writableEnded) client.res.end();
        logger.info(`SSE stream closed for job ${jobId}`);
    }

    private writeEvent(
        jobId: string,
        event: SSEEventName,
        data: unknown,
        resetTimer: boolean,
        timeoutMs = INACTIVITY_TIMEOUT_MS
    ): boolean {
        const client = this.clients.get(jobId);
        if (!client || client.res.writableEnded) return false;

        client.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

        if (resetTimer) {
            clearTimeout(client.inactivityTimer);
            client.inactivityTimer = this.createInactivityTimer(jobId, timeoutMs);
        }

        return true;
    }

    private createInactivityTimer(jobId: string, timeoutMs: number): NodeJS.Timeout {
        return setTimeout(() => {
            logger.warn(`Job ${jobId} timed out after ${timeoutMs}ms of inactivity`);
            this.writeEvent(
                jobId,
                "error",
                {
                    jobId,
                    status: "FAILED",
                    error: "AI response timed out after 60 seconds. Please try again.",
                },
                false
            );
            this.close(jobId);
        }, timeoutMs);
    }

    private clearJobExpiry(jobId: string): void {
        const existing = this.jobs.get(jobId);
        if (existing) clearTimeout(existing.expiryTimer);
    }

    private removeClient(jobId: string): void {
        const client = this.clients.get(jobId);
        if (!client) return;

        clearInterval(client.heartbeat);
        clearTimeout(client.inactivityTimer);
        this.clients.delete(jobId);
    }
}

export const sseManager = new SSEManager();
