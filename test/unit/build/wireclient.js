"use strict";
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
const authorize_1 = __importDefault(require("./authorize"));
const eventhandling_1 = __importDefault(require("./eventhandling"));
const unauthorized_error_1 = __importDefault(require("./unauthorized-error"));
const log_1 = __importDefault(require("./log"));
const util_1 = require("./util");
const requests_1 = require("./requests");
const remote_1 = require("./remote");
let hasLocalStorage;
const SETTINGS_KEY = 'remotestorage:wireclient';
const API_2012 = 1;
const API_00 = 2;
const API_01 = 3;
const API_02 = 4;
const API_HEAD = 5;
const STORAGE_APIS = {
    'draft-dejong-remotestorage-00': API_00,
    'draft-dejong-remotestorage-01': API_01,
    'draft-dejong-remotestorage-02': API_02,
    'https://www.w3.org/community/rww/wiki/read-write-web-00#simple': API_2012
};
function readSettings() {
    const settings = (0, util_1.getJSONFromLocalStorage)(SETTINGS_KEY) || {};
    const { userAddress, href, storageApi, token, properties } = settings;
    return { userAddress, href, storageApi, token, properties };
}
function determineCharset(mimeType) {
    let charset = 'utf-8';
    let charsetMatch;
    if (mimeType) {
        charsetMatch = mimeType.match(/charset=(.+)$/);
        if (charsetMatch) {
            charset = charsetMatch[1];
        }
    }
    return charset;
}
function isFolderDescription(body) {
    return ((body['@context'] === 'http://remotestorage.io/spec/folder-description')
        && (typeof (body['items']) === 'object'));
}
function isSuccessStatus(status) {
    return [201, 204, 304].indexOf(status) >= 0;
}
function isErrorStatus(status) {
    return [401, 403, 404, 412].indexOf(status) >= 0;
}
class WireClient extends remote_1.RemoteBase {
    constructor(rs) {
        super(rs);
        this._revisionCache = {};
        hasLocalStorage = (0, util_1.localStorageAvailable)();
        /**
         * Event: connected
         *   Fired when the wireclient connect method realizes that it is in
         *   possession of a token and href
         **/
        this.addEvents(['connected', 'not-connected']);
        if (hasLocalStorage) {
            const settings = readSettings();
            if (settings) {
                setTimeout(() => {
                    this.configure(settings);
                }, 0);
            }
        }
        if (this.connected) {
            setTimeout(this._emit.bind(this), 0, 'connected');
        }
    }
    get storageType() {
        if (this.storageApi) {
            const spec = this.storageApi.match(/draft-dejong-(remotestorage-\d\d)/);
            return spec ? spec[1] : '2012.04';
        }
        else {
            return undefined;
        }
    }
    _request(method, uri, token, headers, body, getEtag, fakeRevision) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.isForbiddenRequestMethod(method, uri)) {
                return Promise.reject(`Don't use ${method} on directories!`);
            }
            let revision;
            if (token !== authorize_1.default.IMPLIED_FAKE_TOKEN) {
                headers['Authorization'] = 'Bearer ' + token;
            }
            this.rs._emit('wire-busy', {
                method: method,
                isFolder: (0, util_1.isFolder)(uri)
            });
            return (0, requests_1.requestWithTimeout)(method, uri, {
                body: body,
                headers: headers,
                responseType: 'arraybuffer'
            }).then((response) => {
                if (!this.online) {
                    this.online = true;
                    this.rs._emit('network-online');
                }
                this.rs._emit('wire-done', {
                    method: method,
                    isFolder: (0, util_1.isFolder)(uri),
                    success: true
                });
                if (isErrorStatus(response.status)) {
                    (0, log_1.default)('[WireClient] Error response status', response.status);
                    if (getEtag) {
                        revision = this.stripQuotes(response.getResponseHeader('ETag'));
                    }
                    else {
                        revision = undefined;
                    }
                    if (response.status === 401) {
                        this.rs._emit('error', new unauthorized_error_1.default());
                    }
                    return Promise.resolve({ statusCode: response.status, revision: revision });
                }
                else if (isSuccessStatus(response.status) ||
                    (response.status === 200 && method !== 'GET')) {
                    revision = this.stripQuotes(response.getResponseHeader('ETag'));
                    (0, log_1.default)('[WireClient] Successful request', revision);
                    return Promise.resolve({ statusCode: response.status, revision: revision });
                }
                else {
                    const mimeType = response.getResponseHeader('Content-Type');
                    if (getEtag) {
                        revision = this.stripQuotes(response.getResponseHeader('ETag'));
                    }
                    else {
                        revision = (response.status === 200) ? fakeRevision : undefined;
                    }
                    const charset = determineCharset(mimeType);
                    if ((0, util_1.shouldBeTreatedAsBinary)(response.response, mimeType)) {
                        (0, log_1.default)('[WireClient] Successful request with unknown or binary mime-type', revision);
                        return Promise.resolve({
                            statusCode: response.status,
                            body: response.response,
                            contentType: mimeType,
                            revision: revision
                        });
                    }
                    else {
                        return (0, util_1.getTextFromArrayBuffer)(response.response, charset)
                            .then((textContent) => {
                            (0, log_1.default)('[WireClient] Successful request', revision);
                            return Promise.resolve({
                                statusCode: response.status,
                                body: textContent,
                                contentType: mimeType,
                                revision: revision
                            });
                        });
                    }
                }
            }, error => {
                if (this.online) {
                    this.online = false;
                    this.rs._emit('network-offline');
                }
                this.rs._emit('wire-done', {
                    method: method,
                    isFolder: (0, util_1.isFolder)(uri),
                    success: false
                });
                return Promise.reject(error);
            });
        });
    }
    /**
     * Sets the userAddress, href, storageApi, token, and properties of a
     * remote store. Also sets connected and online to true and emits the
     * 'connected' event, if both token and href are present.
     *
     * Parameters:
     *   settings - An object that may contain userAddress (string or null),
     *              href (string or null), storageApi (string or null), token (string
     *              or null), and/or properties (the JSON-parsed properties object
     *              from the user's WebFinger record, see section 10 of
     *              http://tools.ietf.org/html/draft-dejong-remotestorage-03
     *              or null).
     *              Fields that are not included (i.e. `undefined`), stay at
     *              their current value. To set a field, include that field
     *              with a `string` value. To reset a field, for instance when
     *              the user disconnected their storage, or you found that the
     *              token you have has expired, simply set that field to `null`.
     */
    configure(settings) {
        if (typeof settings !== 'object') {
            throw new Error('WireClient configure settings parameter should be an object');
        }
        if (typeof settings.userAddress !== 'undefined') {
            this.userAddress = settings.userAddress;
        }
        if (typeof settings.href !== 'undefined') {
            this.href = settings.href;
        }
        if (typeof settings.storageApi !== 'undefined') {
            this.storageApi = settings.storageApi;
        }
        if (typeof settings.token !== 'undefined') {
            this.token = settings.token;
        }
        if (typeof settings.properties !== 'undefined') {
            this.properties = settings.properties;
        }
        if (typeof this.storageApi === 'string') {
            const _storageApi = STORAGE_APIS[this.storageApi] || API_HEAD;
            this.supportsRevs = _storageApi >= API_00;
        }
        if (this.href && this.token) {
            this.connected = true;
            this.online = true;
            this._emit('connected');
        }
        else {
            this.connected = false;
        }
        if (hasLocalStorage) {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify({
                userAddress: this.userAddress,
                href: this.href,
                storageApi: this.storageApi,
                token: this.token,
                properties: this.properties
            }));
        }
    }
    get(path, options = {}) {
        if (!this.connected) {
            return Promise.reject('not connected (path: ' + path + ')');
        }
        const headers = {};
        if (this.supportsRevs) {
            if (options.ifNoneMatch) {
                headers['If-None-Match'] = this.addQuotes(options.ifNoneMatch);
            }
        }
        // commenting it out as this is doing nothing and jshint is complaining -les
        // else if (options.ifNoneMatch) {
        //   let oldRev = this._revisionCache[path];
        // }
        return this._request('GET', this.href + (0, util_1.cleanPath)(path), this.token, headers, undefined, this.supportsRevs, this._revisionCache[path])
            .then((r) => {
            if (!(0, util_1.isFolder)(path)) {
                return Promise.resolve(r);
            }
            let itemsMap = {};
            if (typeof (r.body) !== 'undefined') {
                try {
                    r.body = JSON.parse(r.body);
                }
                catch (e) {
                    return Promise.reject('Folder description at ' + this.href + (0, util_1.cleanPath)(path) + ' is not JSON');
                }
            }
            if (r.statusCode === 200 && typeof (r.body) === 'object') {
                // New folder listing received
                if (Object.keys(r.body).length === 0) {
                    // Empty folder listing of any spec
                    r.statusCode = 404;
                }
                else if (isFolderDescription(r.body)) {
                    // >= 02 spec
                    for (const item in r.body.items) {
                        this._revisionCache[path + item] = r.body.items[item].ETag;
                    }
                    itemsMap = r.body.items;
                }
                else {
                    // < 02 spec
                    Object.keys(r.body).forEach((key) => {
                        this._revisionCache[path + key] = r.body[key];
                        itemsMap[key] = { 'ETag': r.body[key] };
                    });
                }
                r.body = itemsMap;
                return Promise.resolve(r);
            }
            else {
                return Promise.resolve(r);
            }
        });
    }
    put(path, body, contentType, options = {}) {
        if (!this.connected) {
            return Promise.reject('not connected (path: ' + path + ')');
        }
        if ((!contentType.match(/charset=/)) && (body instanceof ArrayBuffer || (0, requests_1.isArrayBufferView)(body))) {
            contentType += '; charset=binary';
        }
        const headers = { 'Content-Type': contentType };
        if (this.supportsRevs) {
            if (options.ifMatch) {
                headers['If-Match'] = this.addQuotes(options.ifMatch);
            }
            if (options.ifNoneMatch) {
                headers['If-None-Match'] = this.addQuotes(options.ifNoneMatch);
            }
        }
        return this._request('PUT', this.href + (0, util_1.cleanPath)(path), this.token, headers, body, this.supportsRevs);
    }
    delete(path, options = {}) {
        if (!this.connected) {
            throw new Error('not connected (path: ' + path + ')');
        }
        if (!options) {
            options = {};
        }
        const headers = {};
        if (this.supportsRevs) {
            if (options.ifMatch) {
                headers['If-Match'] = this.addQuotes(options.ifMatch);
            }
        }
        return this._request('DELETE', this.href + (0, util_1.cleanPath)(path), this.token, headers, undefined, this.supportsRevs);
    }
    static _rs_init(remoteStorage) {
        remoteStorage.remote = new WireClient(remoteStorage);
        remoteStorage.remote.online = true;
    }
    static _rs_supported() {
        return typeof fetch === 'function' || typeof XMLHttpRequest === 'function';
    }
    static _rs_cleanup() {
        if (hasLocalStorage) {
            delete localStorage[SETTINGS_KEY];
        }
    }
}
(0, util_1.applyMixins)(WireClient, [eventhandling_1.default]);
module.exports = WireClient;
//# sourceMappingURL=wireclient.js.map