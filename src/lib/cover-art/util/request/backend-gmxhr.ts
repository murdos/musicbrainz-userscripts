import { GMxmlHttpRequest } from '~/lib/cover-art/compat';

import { AbortedError, NetworkError, TimeoutError } from './errors';
import type { RequestMethod, RequestOptions } from './request-options';
import type { Response } from './response';
import { createTextResponse } from './response';
import { ResponseHeadersImpl } from './response';

function createGMXHRResponse(options: RequestOptions | undefined, rawResponse: Tampermonkey.Response<never>): Response {
    const responseType = options?.responseType ?? 'text';
    const baseResponse = {
        headers: new ResponseHeadersImpl(rawResponse.responseHeaders),
        url: rawResponse.finalUrl,
        status: rawResponse.status,
        statusText: rawResponse.statusText,
        rawResponse,
    };

    switch (responseType) {
        case 'text':
            return createTextResponse(baseResponse, rawResponse.responseText);

        case 'blob':
            return {
                ...baseResponse,
                blob: rawResponse.response as Blob,
            };

        case 'arraybuffer':
            return {
                ...baseResponse,
                arrayBuffer: rawResponse.response as ArrayBuffer,
            };
    }
}

export function performGMXHRRequest(method: RequestMethod, url: URL | string, options?: RequestOptions): Promise<Response> {
    return new Promise((resolve, reject) => {
        GMxmlHttpRequest({
            method,
            url: url instanceof URL ? url.href : url,
            headers: options?.headers,
            data: options?.body,
            responseType: options?.responseType,

            onload: rawResponse => {
                resolve(createGMXHRResponse(options, rawResponse));
            },
            onerror: () => {
                reject(new NetworkError(url));
            },
            onabort: () => {
                reject(new AbortedError(url));
            },
            ontimeout: () => {
                reject(new TimeoutError(url));
            },

            onprogress: options?.onProgress,
        } as Tampermonkey.Request<never>);
    });
}
