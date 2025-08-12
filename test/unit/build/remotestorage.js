'use strict';
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RemoteStorage = void 0;
const config_1 = __importDefault(require("./config"));
const log_1 = __importDefault(require("./log"));
const util_1 = require("./util");
const access_1 = __importDefault(require("./access"));
const authorize_1 = __importDefault(require("./authorize"));
const baseclient_1 = __importDefault(require("./baseclient"));
const caching_1 = __importDefault(require("./caching"));
const eventhandling_1 = require("./eventhandling");
const googledrive_1 = __importDefault(require("./googledrive"));
const dropbox_1 = __importDefault(require("./dropbox"));
const discover_1 = __importDefault(require("./discover"));
const sync_error_1 = __importDefault(require("./sync-error"));
const unauthorized_error_1 = __importDefault(require("./unauthorized-error"));
const features_1 = __importDefault(require("./features"));
// TODO this is assigned to RemoteStorage.util later; check if still needed
const util = __importStar(require("./util"));
const globalContext = (0, util_1.getGlobalContext)();
// declare global {
//   interface Window { cordova: any };
// }
let hasLocalStorage;
// TODO document and/or refactor (seems weird)
function emitUnauthorized(r) {
    if (r.statusCode === 403 || r.statusCode === 401) {
        this._emit('error', new unauthorized_error_1.default());
    }
    return Promise.resolve(r);
}
/**
* Check if interval is valid: numeric and between 2s and 1hr inclusive
*/
function isValidInterval(interval) {
    return (typeof interval === 'number' &&
        interval >= 2000 &&
        interval <= 3600000);
}
var ApiKeyType;
(function (ApiKeyType) {
    ApiKeyType["GOOGLE"] = "googledrive";
    ApiKeyType["DROPBOX"] = "dropbox";
})(ApiKeyType || (ApiKeyType = {}));
/**
 * Create a `remoteStorage` class instance so:
 *
 * ```js
 * const remoteStorage = new RemoteStorage();
 * ```
 *
 * The constructor can optionally be called with a configuration object. This
 * example shows all default values:
 *
 * ```js
 * const remoteStorage = new RemoteStorage({
 *   cache: true,
 *   changeEvents: {
 *     local:    true,
 *     window:   false,
 *     remote:   true,
 *     conflict: true
 *   },
 *   cordovaRedirectUri: undefined,
 *   logging: false,
 *   modules: []
 * });
 * ```
 *
 * > [!NOTE]
 * > In the current version, it is only possible to use a single `remoteStorage`
 * > instance. You cannot connect to two different remotes in parallel yet.
 * > We intend to support this eventually.
 *
 * > [!TIP]
 * > For the change events configuration, you have to set all events
 * > explicitly.  Otherwise it disables the unspecified ones.
 *
 * ## Events
 *
 * You can add event handlers to your `remoteStorage` instance by using the
 * {@link on} function. For example:
 *
 * ```js
 * remoteStorage.on('connected', function() {
 *   // Storage account has been connected, let’s roll!
 * });
 * ```
 *
 * ### `ready`
 *
 * Emitted when all features are loaded and the RS instance is ready to be used
 * in your app
 *
 * ### `not-connected`
 *
 * Emitted when ready, but no storage connected ("anonymous mode")
 *
 * ### `connected`
 *
 * Emitted when a remote storage has been connected
 *
 * ### `disconnected`
 *
 * Emitted after disconnect
 *
 * ### `error`
 *
 * Emitted when an error occurs; receives an error object as argument
 *
 * There are a handful of known errors, which are identified by the `name`
 * property of the error object:
 *
 * * `Unauthorized`
 *
 *   Emitted when a network request resulted in a 401 or 403 response. You can
 *   use this event to handle invalid OAuth tokens in custom UI (i.e. when a
 *   stored token has been revoked or expired by the RS server).
 *
 * * `DiscoveryError`
 *
 *   A variety of storage discovery errors, e.g. from user address input
 *   validation, or user address lookup issues
 *
 * #### Example
 *
 * ```js
 * remoteStorage.on('error', err => console.log(err));
 *
 * // {
 * //   name: "Unauthorized",
 * //   message: "App authorization expired or revoked.",
 * //   stack: "Error↵  at new a.Unauthorized (vendor.js:65710:41870)"
 * // }
 * ```
 *
 * ### `connecting`
 *
 * Emitted before webfinger lookup
 *
 * ### `authing`
 *
 * Emitted before redirecting to the OAuth server
 *
 * ### `wire-busy`
 *
 * Emitted when a network request starts
 *
 * ### `wire-done`
 *
 * Emitted when a network request completes
 *
 * ### `sync-started`
 *
 * Emitted when a sync procedure has started.
 *
 * ### `sync-req-done`
 *
 * Emitted when a single sync request has finished. Callback functions
 * receive an object as argument, informing the client of remaining items
 * in the current sync task queue.
 *
 * #### Example
 *
 * ```js
 * remoteStorage.on('sync-req-done', result => console.log(result));
 * // { tasksRemaining: 21 }
 * ```
 *
 * > [!NOTE]
 * > The internal task queue holds at most 100 items at the same time,
 * > regardless of the overall amount of items to sync. Therefore, this number
 * > is only an indicator of sync status, not a precise amount of items left
 * > to sync. It can be useful to determine if your app should display any
 * > kind of sync status/progress information for the cycle or not.
 *
 * ### `sync-done`
 *
 * Emitted when a sync cycle has been completed and a new sync is scheduled.
 *
 * The callback function receives an object as argument, informing the client
 * if the sync process has completed successfully or not.
 *
 * #### Example
 *
 * ```js
 * remoteStorage.on('sync-done', result => console.log(result));
 * // { completed: true }
 * ```
 *
 * If `completed` is `false`, it means that some of the sync requests have
 * failed and will be retried in the next sync cycle (usually a few seconds
 * later in this case). This is not an unusual scenario on mobile networks or
 * when doing a large initial sync for example.
 *
 * For an app's user interface, you may want to consider the sync process as
 * ongoing in this case, and wait until your app sees a positive `completed`
 * status before updating the UI.
 *
 * ### `network-offline`
 *
 * Emitted once when a wire request fails for the first time, and
 * `remote.online` is set to false
 *
 * ### `network-online`
 *
 * Emitted once when a wire request succeeds for the first time after a failed
 * one, and `remote.online` is set back to true
 *
 * ### `sync-interval-change`
 *
 * Emitted when the sync interval changes
 */
class RemoteStorage {
    constructor(cfg) {
        /**
         * Pending get/put/delete calls
         * @internal
         */
        this._pending = [];
        /**
         * TODO: document
         * @internal
         */
        this._cleanups = [];
        /**
         * TODO: document
         * @internal
         */
        this._pathHandlers = { change: {} };
        /**
         * Holds OAuth app keys for Dropbox, Google Drive
         * @internal
         */
        this.apiKeys = {};
        //
        // FEATURES INITIALIZATION
        //
        /**
         * @internal
         */
        this._init = features_1.default.loadFeatures;
        /**
         * @internal
         */
        this.features = features_1.default.features;
        /**
         * @internal
         */
        this.loadFeature = features_1.default.loadFeature;
        /**
         * @internal
         */
        this.featureSupported = features_1.default.featureSupported;
        /**
         * @internal
         */
        this.featureDone = features_1.default.featureDone;
        /**
         * @internal
         */
        this.featuresDone = features_1.default.featuresDone;
        /**
         * @internal
         */
        this.featuresLoaded = features_1.default.featuresLoaded;
        /**
         * @internal
         */
        this.featureInitialized = features_1.default.featureInitialized;
        /**
         * @internal
         */
        this.featureFailed = features_1.default.featureFailed;
        /**
         * @internal
         */
        this.hasFeature = features_1.default.hasFeature;
        /**
         * @internal
         */
        this._setCachingModule = features_1.default._setCachingModule;
        /**
         * @internal
         */
        this._collectCleanupFunctions = features_1.default._collectCleanupFunctions;
        /**
         * @internal
         */
        this._fireReady = features_1.default._fireReady;
        /**
         * @internal
         */
        this.initFeature = features_1.default.initFeature;
        // Initial configuration property settings.
        // TODO use modern JS to merge object properties
        if (typeof cfg === 'object') {
            (0, util_1.extend)(config_1.default, cfg);
        }
        this.addEvents([
            'ready', 'authing', 'connecting', 'connected', 'disconnected',
            'not-connected', 'conflict', 'error', 'features-loaded',
            'sync-interval-change', 'sync-started', 'sync-req-done', 'sync-done',
            'wire-busy', 'wire-done', 'network-offline', 'network-online'
        ]);
        this._setGPD({
            get: this._pendingGPD('get'),
            put: this._pendingGPD('put'),
            delete: this._pendingGPD('delete')
        });
        hasLocalStorage = (0, util_1.localStorageAvailable)();
        if (hasLocalStorage) {
            this.apiKeys = (0, util_1.getJSONFromLocalStorage)('remotestorage:api-keys') || {};
            const backendType = localStorage.getItem('remotestorage:backend');
            if (backendType === 'dropbox' || backendType === 'googledrive') {
                this.setBackend(backendType);
            }
            else {
                this.setBackend('remotestorage');
            }
        }
        // Keep a reference to the orginal `on` function
        const origOn = this.on;
        this.on = function (eventName, handler) {
            if (this._allLoaded) {
                // check if the handler should be called immediately, because the
                // event has happened already
                switch (eventName) {
                    case 'features-loaded':
                        setTimeout(handler, 0);
                        break;
                    case 'ready':
                        if (this.remote) {
                            setTimeout(handler, 0);
                        }
                        break;
                    case 'connected':
                        if (this.remote && this.remote.connected) {
                            setTimeout(handler, 0);
                        }
                        break;
                    case 'not-connected':
                        if (this.remote && !this.remote.connected) {
                            setTimeout(handler, 0);
                        }
                        break;
                }
            }
            return origOn.call(this, eventName, handler);
        };
        // load all features and emit `ready`
        this._init();
        this.fireInitial = function () {
            // When caching is turned on, emit change events with origin "local" for
            // all cached documents
            if (this.local) {
                setTimeout(this.local.fireInitial.bind(this.local), 0);
            }
        }.bind(this);
        this.on('ready', this.fireInitial.bind(this));
        this.loadModules();
    }
    /**
     * Indicating if remoteStorage is currently connected.
     */
    get connected() {
        return this.remote.connected;
    }
    /**
     * Load all modules passed as arguments
     *
     * @internal
     */
    loadModules() {
        config_1.default.modules.forEach(this.addModule.bind(this));
    }
    /**
     * Initiate the OAuth authorization flow.
     *
     * @internal
     */
    authorize(options) {
        this.access.setStorageType(this.remote.storageApi);
        if (typeof options.scope === 'undefined') {
            options.scope = this.access.scopeParameter;
        }
        if (globalContext.cordova) {
            options.redirectUri = config_1.default.cordovaRedirectUri;
        }
        else {
            const location = authorize_1.default.getLocation();
            let redirectUri = location.origin;
            if (location.pathname !== '/') {
                redirectUri += location.pathname;
            }
            options.redirectUri = redirectUri;
        }
        if (typeof options.clientId === 'undefined') {
            options.clientId = options.redirectUri.match(/^(https?:\/\/[^/]+)/)[0];
        }
        authorize_1.default.authorize(this, options);
    }
    /**
     * TODO: document
     * @internal
     */
    impliedauth(storageApi, redirectUri) {
        // TODO shouldn't these be default argument values?
        storageApi = storageApi || this.remote.storageApi;
        redirectUri = redirectUri || String(document.location);
        (0, log_1.default)('ImpliedAuth proceeding due to absent authURL; storageApi = ' + storageApi + ' redirectUri = ' + redirectUri);
        // Set a fixed access token, signalling to not send it as Bearer
        this.remote.configure({
            token: authorize_1.default.IMPLIED_FAKE_TOKEN
        });
        document.location.href = redirectUri;
    }
    /**
     * Connect to a remoteStorage server.
     *
     * Discovers the WebFinger profile of the given user address and initiates
     * the OAuth dance.
     *
     * This method must be called *after* all required access has been claimed.
     * When using the connect widget, it will call this method when the user
     * clicks/taps the "connect" button.
     *
     * Special cases:
     *
     * 1. If a bearer token is supplied as second argument, the OAuth dance
     *    will be skipped and the supplied token be used instead. This is
     *    useful outside of browser environments, where the token has been
     *    acquired in a different way.
     *
     * 2. If the Webfinger profile for the given user address doesn't contain
     *    an auth URL, the library will assume that client and server have
     *    established authorization among themselves, which will omit bearer
     *    tokens in all requests later on. This is useful for example when using
     *    Kerberos and similar protocols.
     *
     * @param userAddress - The user address (user@host) or URL to connect to.
     * @param token       - (optional) A bearer token acquired beforehand
     *
     * @example
     * remoteStorage.connect('user@example.com');
     */
    connect(userAddress, token) {
        this.setBackend('remotestorage');
        if (userAddress.indexOf('@') < 0 && !userAddress.match(/^(https?:\/\/)?[^\s\/$\.?#]+\.[^\s]*$/)) {
            this._emit('error', new RemoteStorage.DiscoveryError("Not a valid user address or URL."));
            return;
        }
        // Prefix URL with https:// if it's missing
        if (userAddress.indexOf('@') < 0 && !userAddress.match(/^https?:\/\//)) {
            userAddress = `https://${userAddress}`;
        }
        if (globalContext.cordova) {
            if (typeof config_1.default.cordovaRedirectUri !== 'string') {
                this._emit('error', new RemoteStorage.DiscoveryError("Please supply a custom HTTPS redirect URI for your Cordova app"));
                return;
            }
            if (!globalContext.cordova.InAppBrowser) {
                this._emit('error', new RemoteStorage.DiscoveryError("Please include the InAppBrowser Cordova plugin to enable OAuth"));
                return;
            }
        }
        this.remote.configure({
            userAddress: userAddress
        });
        this._emit('connecting');
        (0, discover_1.default)(userAddress).then((info) => {
            this._emit('authing');
            info.userAddress = userAddress;
            this.remote.configure(info);
            if (!this.remote.connected) {
                if (info.authURL) {
                    if (typeof token === 'undefined') {
                        // Normal authorization step; the default way to connect
                        this.authorize({ authURL: info.authURL });
                    }
                    else if (typeof token === 'string') {
                        // Token supplied directly by app/developer/user
                        (0, log_1.default)('Skipping authorization sequence and connecting with known token');
                        this.remote.configure({ token: token });
                    }
                    else {
                        throw new Error("Supplied bearer token must be a string");
                    }
                }
                else {
                    // In lieu of an excplicit authURL, assume that the browser and
                    // server handle any authorization needs; for instance, TLS may
                    // trigger the browser to use a client certificate, or a 401 Not
                    // Authorized response may make the browser send a Kerberos ticket
                    // using the SPNEGO method.
                    this.impliedauth();
                }
            }
        }, ( /*err*/) => {
            this._emit('error', new RemoteStorage.DiscoveryError("No storage information found for this user address."));
        });
    }
    /**
     * Reconnect the remote server to get a new authorization.
     *
     * Useful when not using the connect widget and encountering an
     * `Unauthorized` event.
     */
    reconnect() {
        this.remote.configure({ token: null });
        if (this.backend === 'remotestorage') {
            this.connect(this.remote.userAddress);
        }
        else {
            this.remote.connect();
        }
    }
    /**
     * "Disconnect" from remote server to terminate current session.
     *
     * This method clears all stored settings and deletes the entire local
     * cache.
     */
    disconnect() {
        if (this.remote) {
            this.remote.configure({
                userAddress: null,
                href: null,
                storageApi: null,
                token: null,
                properties: null
            });
        }
        this._setGPD({
            get: this._pendingGPD('get'),
            put: this._pendingGPD('put'),
            delete: this._pendingGPD('delete')
        });
        const n = this._cleanups.length;
        let i = 0;
        const oneDone = () => {
            i++;
            if (i >= n) {
                this._init();
                (0, log_1.default)('Cleanups done, emitting "disconnected" event');
                this._emit('disconnected');
            }
        };
        if (n > 0) {
            this._cleanups.forEach((cleanup) => {
                const cleanupResult = cleanup(this);
                if (typeof (cleanupResult) === 'object' && typeof (cleanupResult.then) === 'function') {
                    cleanupResult.then(oneDone);
                }
                else {
                    oneDone();
                }
            });
        }
        else {
            oneDone();
        }
    }
    /**
     * @internal
     */
    setBackend(backendType) {
        this.backend = backendType;
        if (hasLocalStorage) {
            if (typeof backendType !== 'undefined') {
                localStorage.setItem('remotestorage:backend', backendType);
            }
            else {
                localStorage.removeItem('remotestorage:backend');
            }
        }
    }
    /**
     * Add a `change` event handler for the given path. Whenever a change
     * happens (as determined by the local backend, such as e.g.
     * `RemoteStorage.IndexedDB`), and the affected path is equal to or below the
     * given 'path', the given handler is called.
     *
     * > [!TIP]
     * > You should usually not use this method, but instead use the
     * > `change` events provided by {@link BaseClient}.
     *
     * @param path - Absolute path to attach handler to
     * @param handler - A function to handle the change
     *
     * @example
     * remoteStorage.onChange('/bookmarks/', function() {
     *   // your code here
     * })
     */
    onChange(path, handler) {
        if (!this._pathHandlers.change[path]) {
            this._pathHandlers.change[path] = [];
        }
        this._pathHandlers.change[path].push(handler);
    }
    /**
     * Enable remoteStorage debug logging.
     *
     * Usually done when instantiating remoteStorage:
     *
     * ```js
     * const remoteStorage = new RemoteStorage({ logging: true });
     * ```
     */
    enableLog() {
        config_1.default.logging = true;
    }
    /**
     * Disable remoteStorage debug logging
     */
    disableLog() {
        config_1.default.logging = false;
    }
    /**
     * Log something to the debug log
     *
     * @internal
     */
    log(...args) {
        log_1.default.apply(RemoteStorage, args);
    }
    /**
     * Set the OAuth key/ID for GoogleDrive and/or Dropbox backend support.
     *
     * @param apiKeys - A config object
     *
     * @example
     * remoteStorage.setApiKeys({
     *   dropbox: 'your-app-key',
     *   googledrive: 'your-client-id'
     * });
     */
    setApiKeys(apiKeys) {
        const validTypes = [ApiKeyType.GOOGLE, ApiKeyType.DROPBOX];
        if (typeof apiKeys !== 'object' || !Object.keys(apiKeys).every(type => validTypes.includes(type))) {
            console.error('setApiKeys() was called with invalid arguments');
            return false;
        }
        Object.keys(apiKeys).forEach(type => {
            const key = apiKeys[type];
            if (!key) {
                delete this.apiKeys[type];
                return;
            }
            switch (type) {
                case ApiKeyType.DROPBOX:
                    this.apiKeys[ApiKeyType.DROPBOX] = { appKey: key };
                    if (typeof this.dropbox === 'undefined' ||
                        this.dropbox.clientId !== key) {
                        dropbox_1.default._rs_init(this);
                    }
                    break;
                case ApiKeyType.GOOGLE:
                    this.apiKeys[ApiKeyType.GOOGLE] = { clientId: key };
                    if (typeof this.googledrive === 'undefined' ||
                        this.googledrive.clientId !== key) {
                        googledrive_1.default._rs_init(this);
                    }
                    break;
            }
            return true;
        });
        if (hasLocalStorage) {
            localStorage.setItem('remotestorage:api-keys', JSON.stringify(this.apiKeys));
        }
    }
    /**
     * Set redirect URI to be used for the OAuth redirect within the
     * in-app-browser window in Cordova apps. See
     * [Usage in Cordova apps](../../../cordova) for details.
     *
     * @param uri - A valid HTTP(S) URI
     *
     * @example
     * remoteStorage.setCordovaRedirectUri('https://app.example.com');
     */
    setCordovaRedirectUri(uri) {
        if (typeof uri !== 'string' || !uri.match(/http(s)?:\/\//)) {
            throw new Error("Cordova redirect URI must be a URI string");
        }
        config_1.default.cordovaRedirectUri = uri;
    }
    //
    // GET/PUT/DELETE INTERFACE HELPERS
    //
    /**
     * TODO: document
     * @internal
     */
    _setGPD(impl, context) {
        function wrap(func) {
            return function (...args) {
                return func.apply(context, args)
                    .then(emitUnauthorized.bind(this));
            };
        }
        this.get = wrap(impl.get);
        this.put = wrap(impl.put);
        this.delete = wrap(impl.delete);
    }
    /**
     * TODO: document
     * @internal
     */
    _pendingGPD(methodName) {
        return (...args) => {
            const methodArguments = Array.prototype.slice.call(args);
            return new Promise((resolve, reject) => {
                this._pending.push({
                    method: methodName,
                    args: methodArguments,
                    promise: {
                        resolve: resolve,
                        reject: reject
                    }
                });
            });
        };
    }
    /**
     * TODO: document
     * @internal
     */
    _processPending() {
        this._pending.forEach((pending) => {
            try {
                this[pending.method](...pending.args).then(pending.promise.resolve, pending.promise.reject);
            }
            catch (e) {
                pending.promise.reject(e);
            }
        });
        this._pending = [];
    }
    //
    // CHANGE EVENT HANDLING
    //
    /**
     * TODO: document
     * @internal
     */
    _bindChange(object) {
        object.on('change', this._dispatchEvent.bind(this, 'change'));
    }
    /**
     * TODO: document
     * @internal
     */
    _dispatchEvent(eventName, event) {
        Object.keys(this._pathHandlers[eventName]).forEach((path) => {
            const pl = path.length;
            if (event.path.substr(0, pl) === path) {
                this._pathHandlers[eventName][path].forEach((handler) => {
                    const ev = {};
                    for (const key in event) {
                        ev[key] = event[key];
                    }
                    ev.relativePath = event.path.replace(new RegExp('^' + path), '');
                    try {
                        handler(ev);
                    }
                    catch (e) {
                        console.error("'change' handler failed: ", e, e.stack);
                        this._emit('error', e);
                    }
                });
            }
        });
    }
    /**
     * This method allows you to quickly instantiate a BaseClient, which you can
     * use to directly read and manipulate data in the connected storage account.
     *
     * Please use this method only for debugging and development, and choose or
     * create a [data module](../../../data-modules/) for your app to use.
     *
     * @param path - The base directory of the BaseClient that will be returned
     *               (with a leading and a trailing slash)
     *
     * @returns A client with the specified scope (category/base directory)
     *
     * @example
     * remoteStorage.scope('/pictures/').getListing('');
     * remoteStorage.scope('/public/pictures/').getListing('');
     */
    scope(path) {
        if (typeof (path) !== 'string') {
            throw 'Argument \'path\' of baseClient.scope must be a string';
        }
        if (!this.access.checkPathPermission(path, 'r')) {
            console.warn('WARNING: Please use remoteStorage.access.claim() to ask for access permissions first: https://remotestorage.io/rs.js/docs/api/access/classes/Access.html#claim');
        }
        return new baseclient_1.default(this, path);
    }
    /**
     * Get the value of the sync interval when application is in the foreground
     *
     * @returns A number of milliseconds
     *
     * @example
     * remoteStorage.getSyncInterval();
     * // 10000
     */
    getSyncInterval() {
        return config_1.default.syncInterval;
    }
    /**
     * Set the value of the sync interval when application is in the foreground
     *
     * @param interval - Sync interval in milliseconds (between 2000 and 3600000 [1 hour])
     *
     * @example
       remoteStorage.setSyncInterval(20000);
     */
    setSyncInterval(interval) {
        if (!isValidInterval(interval)) {
            throw interval + " is not a valid sync interval";
        }
        const oldValue = config_1.default.syncInterval;
        config_1.default.syncInterval = interval;
        this._emit('sync-interval-change', {
            oldValue: oldValue,
            newValue: interval
        });
    }
    /**
     * Get the value of the sync interval when application is in the background
     *
     * @returns A number of milliseconds
     *
     * @example
     * remoteStorage.getBackgroundSyncInterval();
     * // 60000
     */
    getBackgroundSyncInterval() {
        return config_1.default.backgroundSyncInterval;
    }
    /**
     * Set the value of the sync interval when the application is in the
     * background
     *
     * @param interval - Sync interval in milliseconds (between 2000 and 3600000 [1 hour])
     *
     * @example
     * remoteStorage.setBackgroundSyncInterval(90000);
     */
    setBackgroundSyncInterval(interval) {
        if (!isValidInterval(interval)) {
            throw interval + " is not a valid sync interval";
        }
        const oldValue = config_1.default.backgroundSyncInterval;
        config_1.default.backgroundSyncInterval = interval;
        this._emit('sync-interval-change', {
            oldValue: oldValue,
            newValue: interval
        });
    }
    /**
     * Get the value of the current sync interval. Can be background or
     * foreground, custom or default.
     *
     * @returns number of milliseconds
     *
     * @example
     * remoteStorage.getCurrentSyncInterval();
     * // 15000
     */
    getCurrentSyncInterval() {
        return config_1.default.isBackground ? config_1.default.backgroundSyncInterval : config_1.default.syncInterval;
    }
    /**
     * Get the value of the current network request timeout
     *
     * @returns A number of milliseconds
     *
     * @example
     * remoteStorage.getRequestTimeout();
     * // 30000
     */
    getRequestTimeout() {
        return config_1.default.requestTimeout;
    }
    /**
     * Set the timeout for network requests.
     *
     * @param timeout - Timeout in milliseconds
     *
     * @example
     * remoteStorage.setRequestTimeout(30000);
     */
    setRequestTimeout(timeout) {
        if (typeof timeout !== 'number') {
            throw timeout + " is not a valid request timeout";
        }
        config_1.default.requestTimeout = timeout;
    }
    /**
     * Add a handler to schedule periodic sync if sync enabled
     *
     * @internal
     */
    setupSyncCycle() {
        if (!this.sync || this.sync.stopped) {
            return;
        }
        (0, log_1.default)('[Sync] Setting up sync cycle');
        this.on('sync-done', () => {
            (0, log_1.default)('[Sync] Sync done. Setting timer to', this.getCurrentSyncInterval());
            if (this.sync && !this.sync.stopped) {
                if (this._syncTimer) {
                    clearTimeout(this._syncTimer);
                }
                this._syncTimer = setTimeout(this.sync.sync.bind(this.sync), this.getCurrentSyncInterval());
            }
        });
        this.sync.sync();
    }
    /**
     * Start synchronization with remote storage, downloading and uploading any
     * changes within the cached paths.
     *
     * Please consider: local changes will attempt sync immediately, and remote
     * changes should also be synced timely when using library defaults. So
     * this is mostly useful for letting users sync manually, when pressing a
     * sync button for example. This might feel safer to them sometimes, esp.
     * when shifting between offline and online a lot.
     *
     * @returns A Promise which resolves when the sync has finished
     */
    startSync() {
        if (!config_1.default.cache) {
            console.warn('Nothing to sync, because caching is disabled.');
            return Promise.resolve();
        }
        this.sync.stopped = false;
        this.syncStopped = false;
        return this.sync.sync();
    }
    /**
     * Stop the periodic synchronization.
     */
    stopSync() {
        clearTimeout(this._syncTimer);
        this._syncTimer = undefined;
        if (this.sync) {
            (0, log_1.default)('[Sync] Stopping sync');
            this.sync.stopped = true;
        }
        else {
            // The sync class has not been initialized yet, so we make sure it will
            // not start the syncing process as soon as it's initialized.
            (0, log_1.default)('[Sync] Will instantiate sync stopped');
            this.syncStopped = true;
        }
    }
    /**
     * Add remoteStorage data module
     *
     * @param module - A data module object
     *
     * @example
     *
     * Usually, you will import your data module from either a package or a local path.
     * Let's say you want to use the
     * [bookmarks module](https://github.com/raucao/remotestorage-module-bookmarks)
     * in order to load data stored from [Webmarks](https://webmarks.5apps.com) for
     * example:
     *
     * ```js
     * import Bookmarks from 'remotestorage-module-bookmarks';
     *
     * remoteStorage.addModule(Bookmarks);
     * ```
     *
     * You can also forgo this function entirely and add modules when creating your
     * remoteStorage instance:
     *
     * ```js
     * const remoteStorage = new RemoteStorage({ modules: [ Bookmarks ] });
     * ```
     *
     * After the module has been added, it can be used like so:
     *
     * ```js
     * remoteStorage.bookmarks.archive.getAll(false)
     *   .then(bookmarks => console.log(bookmarks));
     * ```
     */
    addModule(module) {
        const moduleName = module.name;
        const moduleBuilder = module.builder;
        Object.defineProperty(this, moduleName, {
            configurable: true,
            get: function () {
                const instance = this._loadModule(moduleName, moduleBuilder);
                Object.defineProperty(this, moduleName, {
                    value: instance
                });
                return instance;
            }
        });
        if (moduleName.indexOf('-') !== -1) {
            const camelizedName = moduleName.replace(/\-[a-z]/g, function (s) {
                return s[1].toUpperCase();
            });
            Object.defineProperty(this, camelizedName, {
                get: function () {
                    return this[moduleName];
                }
            });
        }
    }
    /**
     * Load module
     *
     * @private
     */
    _loadModule(moduleName, moduleBuilder) {
        if (moduleBuilder) {
            const module = moduleBuilder(new baseclient_1.default(this, '/' + moduleName + '/'), new baseclient_1.default(this, '/public/' + moduleName + '/'));
            return module.exports;
        }
        else {
            throw "Unknown module: " + moduleName;
        }
    }
}
exports.RemoteStorage = RemoteStorage;
RemoteStorage.SyncError = sync_error_1.default;
RemoteStorage.Unauthorized = unauthorized_error_1.default;
RemoteStorage.DiscoveryError = discover_1.default.DiscoveryError;
RemoteStorage.util = util;
// At this point the remoteStorage object has not been created yet. Only
// its prototype exists so far, so we define self-constructing properties on
// it, in order for devs not having to wait for feature loading before managing
// access and caching settings
Object.defineProperty(RemoteStorage.prototype, 'access', {
    configurable: true,
    get: function () {
        const access = new access_1.default();
        Object.defineProperty(this, 'access', { value: access });
        return access;
    },
});
Object.defineProperty(RemoteStorage.prototype, 'caching', {
    configurable: true,
    get: function () {
        const caching = new caching_1.default(this);
        Object.defineProperty(this, 'caching', { value: caching });
        return caching;
    }
});
(0, util_1.applyMixins)(RemoteStorage, [eventhandling_1.EventHandling]);
exports.default = RemoteStorage;
//# sourceMappingURL=remotestorage.js.map