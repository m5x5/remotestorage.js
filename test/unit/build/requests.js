"use strict";
/**
 * This file implements an HTTP request with timeout, on top of fetch or XHR.
 * The returned value always looks like an XHR.
 * It is used by authorize.ts, wireclient.ts, googledrive.ts and dropbox.ts.
 * The timeout is set by RemoteStorage#setRequestTimeout(timeout)
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isArrayBufferView = void 0;
exports.retryAfterMs = retryAfterMs;
exports.requestWithTimeout = requestWithTimeout;
const log_1 = __importDefault(require("./log"));
const config_1 = __importDefault(require("./config"));
/**
 * Extracts a retry interval from header,
 * defaulting to three tries and a pause, within sync interval
 * */
function retryAfterMs(xhr) {
    const serverMs = parseInt(xhr.getResponseHeader('Retry-After')) * 1000;
    if (serverMs >= 1000) { // sanity check
        return serverMs;
    }
    else { // value is NaN if no such header, or malformed
        // three tries and a pause, within sync interval,
        // with lower & upper bounds
        return Math.max(1500, Math.min(60000, Math.round(config_1.default.syncInterval / (2.9 + Math.random() * 0.2))));
    }
}
if (typeof ((global || window).ArrayBufferView) === 'function') {
    exports.isArrayBufferView = function (object) {
        return object && (object instanceof (global || window).ArrayBufferView);
    };
}
else {
    const arrayBufferViews = [
        Int8Array, Uint8Array, Int16Array, Uint16Array,
        Int32Array, Uint32Array, Float32Array, Float64Array
    ];
    exports.isArrayBufferView = function (object) {
        for (let i = 0; i < 8; i++) {
            if (object instanceof arrayBufferViews[i]) {
                return true;
            }
        }
        return false;
    };
}
function requestWithTimeout(method, url, options) {
    return __awaiter(this, void 0, void 0, function* () {
        if (typeof fetch === 'function') {
            return _fetchRequestWithTimeout(method, url, options);
        }
        else if (typeof XMLHttpRequest === 'function') {
            return _xhrRequestWithTimeout(method, url, options);
        }
        else {
            return Promise.reject('[Requests] You need to add a polyfill for fetch or XMLHttpRequest');
        }
    });
}
function _fetchRequestWithTimeout(method, url, options) {
    return __awaiter(this, void 0, void 0, function* () {
        const abortController = typeof AbortController === 'function' ?
            new AbortController() :
            null;
        let timeoutId;
        const timeoutPromise = new Promise((_resolve, reject) => {
            timeoutId = setTimeout(() => {
                if (abortController) {
                    abortController.abort();
                }
                reject('timeout');
            }, config_1.default.requestTimeout);
        });
        let syntheticXhr;
        const responseHeaders = {};
        const networkPromise = fetch(url, {
            method: method,
            headers: options.headers,
            body: options.body,
            signal: abortController ? abortController.signal : undefined
        }).then((response) => {
            (0, log_1.default)('[requests fetch]', response);
            response.headers.forEach((value, headerName) => {
                responseHeaders[headerName.toUpperCase()] = value;
            });
            syntheticXhr = {
                readyState: 4,
                status: response.status,
                statusText: response.statusText,
                response: undefined,
                getResponseHeader: (headerName) => {
                    return responseHeaders[headerName.toUpperCase()] || null;
                },
                // responseText: 'foo',
                responseType: options.responseType,
                responseURL: url,
            };
            switch (options.responseType) {
                case 'arraybuffer':
                    return response.arrayBuffer();
                case 'blob':
                    return response.blob();
                case 'json':
                    return response.json();
                case undefined:
                case '':
                case 'text':
                    return response.text();
                default: // document
                    throw new Error("responseType 'document' is not currently supported using fetch");
            }
        }).then((processedBody) => {
            syntheticXhr.response = processedBody;
            if (!options.responseType || options.responseType === 'text') {
                syntheticXhr.responseText = processedBody;
            }
            return syntheticXhr;
        }).finally(() => {
            clearTimeout(timeoutId);
        });
        return Promise.race([networkPromise, timeoutPromise]);
    });
}
function _xhrRequestWithTimeout(method, url, options) {
    return __awaiter(this, void 0, void 0, function* () {
        return new Promise((resolve, reject) => {
            (0, log_1.default)('[requests XHR]', method, url);
            let timedOut = false;
            const timer = setTimeout(() => {
                timedOut = true;
                reject('timeout');
            }, config_1.default.requestTimeout);
            const xhr = new XMLHttpRequest();
            xhr.open(method, url, true);
            if (options.responseType) {
                xhr.responseType = options.responseType;
            }
            if (options.headers) {
                for (const key in options.headers) {
                    xhr.setRequestHeader(key, options.headers[key]);
                }
            }
            xhr.onload = () => {
                if (timedOut) {
                    return;
                }
                clearTimeout(timer);
                resolve(xhr);
            };
            xhr.onerror = (error) => {
                if (timedOut) {
                    return;
                }
                clearTimeout(timer);
                reject(error);
            };
            let body = options.body;
            if (typeof (body) === 'object' && !(0, exports.isArrayBufferView)(body) && body instanceof ArrayBuffer) {
                body = new Uint8Array(body);
            }
            xhr.send(body);
        });
    });
}
//# sourceMappingURL=requests.js.map