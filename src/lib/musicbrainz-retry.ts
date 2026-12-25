import { getGmApi } from './userscript-api';

interface JsonHttpResponse {
    ok: boolean;
    status: number;
    getHeader: (name: string) => string | null;
    json: () => Promise<unknown>;
}

type ScheduledRequest = () => Promise<void>;

function getRawHeader(rawHeaders: string, name: string): string | null {
    const expectedName = name.toLowerCase();
    for (const line of rawHeaders.split(/\r?\n/)) {
        const separator = line.indexOf(':');
        if (separator >= 0 && line.slice(0, separator).trim().toLowerCase() === expectedName) {
            return line.slice(separator + 1).trim();
        }
    }
    return null;
}

function requestJSON(url: string): Promise<JsonHttpResponse> {
    const gmRequest = getGmApi('xmlHttpRequest');
    if (!gmRequest) {
        return fetch(url, { headers: { Accept: 'application/json' } }).then(response => ({
            ok: response.ok,
            status: response.status,
            getHeader: name => response.headers?.get(name) ?? null,
            json: () => response.json(),
        }));
    }

    return new Promise((resolve, reject) => {
        gmRequest({
            method: 'GET',
            url,
            headers: { Accept: 'application/json' },
            responseType: 'json',
            onload: response => {
                resolve({
                    ok: response.status >= 200 && response.status < 300,
                    status: response.status,
                    getHeader: name => getRawHeader(response.responseHeaders, name),
                    json: () => Promise.resolve(response.response ?? JSON.parse(response.responseText)),
                });
            },
            onerror: () => reject(new Error('Network request failed')),
        });
    });
}

function getRetryDelayMs(response: JsonHttpResponse): number | undefined {
    const retryAfter = response.getHeader('retry-after');
    if (retryAfter) {
        const seconds = Number(retryAfter);
        const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
        if (Number.isFinite(delay) && delay >= 0) return delay;
    }

    const resetSeconds = Number(response.getHeader('x-ratelimit-reset'));
    if (!Number.isFinite(resetSeconds) || resetSeconds <= 0) return undefined;

    const serverDate = Date.parse(response.getHeader('date') ?? '');
    const referenceTime = Number.isFinite(serverDate) ? serverDate : Date.now();
    return Math.max(0, resetSeconds * 1000 - referenceTime);
}

export class MusicBrainzRequests {
    private pendingRequests: ScheduledRequest[] = [];
    private requestTimer: ReturnType<typeof setTimeout> | undefined;
    private requestInFlight = false;
    private nextRequestAt = 0;
    private rateLimitResetAt = 0;
    private consecutiveRequestFailures = 0;

    /**
     * Queues a JSON GET and retries server and network failures within five minutes.
     * Retries pause the whole queue when MusicBrainz signals that it is rate-limiting requests.
     */
    getJSON<T>(url: string, notFoundValue?: T): Promise<T> {
        const retryDeadline = Date.now() + 5 * 60 * 1000;
        return new Promise((resolve, reject) => {
            const retry = (error: unknown, serverDelayMs = 0): void => {
                const retryDelayMs = this.recordRequestFailure(serverDelayMs);
                if (Date.now() + retryDelayMs <= retryDeadline) {
                    setTimeout(() => this.scheduleRequest(doRequest, true), retryDelayMs);
                } else {
                    reject(error);
                }
            };

            const doRequest = async (): Promise<void> => {
                let response: JsonHttpResponse;
                try {
                    response = await requestJSON(url);
                } catch (error) {
                    // Extension throttling and ordinary network failures both arrive without an HTTP status.
                    retry(error);
                    return;
                }

                const serverDelayMs = getRetryDelayMs(response) ?? 0;
                if (!response.ok) {
                    const error = new Error(`MusicBrainz returned HTTP ${response.status}`);
                    if (response.status >= 500 && response.status < 600) {
                        retry(error, serverDelayMs);
                    } else {
                        this.consecutiveRequestFailures = 0;
                        if (response.status === 404 && notFoundValue !== undefined) {
                            resolve(notFoundValue);
                        } else {
                            reject(error);
                        }
                    }
                    return;
                }

                this.consecutiveRequestFailures = 0;
                if (response.getHeader('x-ratelimit-remaining') === '0') this.pauseRequests(serverDelayMs);
                try {
                    resolve((await response.json()) as T);
                } catch (error) {
                    reject(error);
                }
            };

            this.scheduleRequest(doRequest);
        });
    }

    private scheduleRequest(request: ScheduledRequest, priority = false): void {
        if (priority) this.pendingRequests.unshift(request);
        else this.pendingRequests.push(request);
        this.runNextRequest();
    }

    private recordRequestFailure(serverDelayMs: number): number {
        this.consecutiveRequestFailures += 1;
        const retryDelayMs = Math.max(serverDelayMs, Math.min(30_000, 1000 * 2 ** (this.consecutiveRequestFailures - 1)));
        this.pauseRequests(retryDelayMs);
        return retryDelayMs;
    }

    private pauseRequests(delayMs: number): void {
        this.rateLimitResetAt = Math.max(this.rateLimitResetAt, Date.now() + delayMs);
    }

    private runNextRequest(): void {
        if (this.requestTimer || this.requestInFlight || this.pendingRequests.length === 0) return;

        const now = Date.now();
        const runAt = Math.max(now, this.nextRequestAt, this.rateLimitResetAt);
        const delay = runAt - now;
        if (delay > 0) {
            this.requestTimer = setTimeout(
                () => {
                    this.requestTimer = undefined;
                    this.runNextRequest();
                },
                Math.min(delay, 2_147_483_647),
            );
            return;
        }

        const request = this.pendingRequests.shift()!;
        this.nextRequestAt = now + 1000;
        this.requestInFlight = true;
        void Promise.resolve()
            .then(request)
            .catch(() => undefined)
            .finally(() => {
                this.requestInFlight = false;
                this.runNextRequest();
            });
    }
}
