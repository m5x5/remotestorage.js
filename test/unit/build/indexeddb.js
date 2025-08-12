"use strict";
/**
 * TODO rewrite, doesn't expose GPD anymore, it's in cachinglayer now
 *
 * This file exposes a get/put/delete interface, accessing data in an IndexedDB.
 *
 * There are multiple parts to this interface:
 *
 *   The RemoteStorage integration:
 *     - IndexedDB._rs_supported() determines if IndexedDB support
 *       is available. If it isn't, RemoteStorage won't initialize the feature.
 *     - IndexedDB._rs_init() initializes the feature. It returns
 *       a promise that is fulfilled as soon as the database has been opened and
 *       migrated.
 *
 *   The storage interface (IndexedDB object):
 *     - Usually this is accessible via "remoteStorage.local"
 *     - #get() takes a path and returns a promise.
 *     - #put() takes a path, body and contentType and also returns a promise.
 *     - #delete() takes a path and also returns a promise.
 *     - #on('change', ...) events, being fired whenever something changes in
 *       the storage. Change events roughly follow the StorageEvent pattern.
 *       They have "oldValue" and "newValue" properties, which can be used to
 *       distinguish create/update/delete operations and analyze changes in
 *       change handlers. In addition they carry a "origin" property, which
 *       is either "window", "local", or "remote". "remote" events are fired
 *       whenever a change comes in from Sync.
 *
 *   The sync interface (also on IndexedDB object):
 *     - #getNodes([paths]) returns the requested nodes in a promise.
 *     - #setNodes(map) stores all the nodes given in the (path -> node) map.
 *
 * @interface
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
const eventhandling_1 = __importDefault(require("./eventhandling"));
const cachinglayer_1 = __importDefault(require("./cachinglayer"));
const log_1 = __importDefault(require("./log"));
const util_1 = require("./util");
const DB_VERSION = 2;
const DEFAULT_DB_NAME = 'remotestorage';
// TODO very weird that this is re-assigned
let DEFAULT_DB;
class IndexedDB extends cachinglayer_1.default {
    constructor(database) {
        super();
        this.addEvents(['change', 'local-events-done']);
        this.db = database || DEFAULT_DB;
        if (!this.db) {
            // TODO shouldn't this throw an error?
            (0, log_1.default)("[IndexedDB] Failed to open DB");
            return undefined;
        }
        this.getsRunning = 0;
        this.putsRunning = 0;
        /**
         * Given a node for which uncommitted changes exist, this cache
         * stores either the entire uncommitted node, or false for a deletion.
         * The node's path is used as the key.
         *
         * changesQueued stores changes for which no IndexedDB transaction has
         * been started yet.
         */
        this.changesQueued = {};
        /**
         * Given a node for which uncommitted changes exist, this cache
         * stores either the entire uncommitted node, or false for a deletion.
         * The node's path is used as the key.
         *
         * At any time there is at most one IndexedDB transaction running.
         * changesRunning stores the changes that are included in that currently
         * running IndexedDB transaction, or if none is running, of the last one
         * that ran.
         */
        this.changesRunning = {};
        // TODO document
        this.commitSlownessWarning = null;
    }
    /**
     * TODO: Document
     */
    getNodes(paths) {
        return __awaiter(this, void 0, void 0, function* () {
            const misses = [], fromCache = {};
            for (let i = 0, len = paths.length; i < len; i++) {
                if (this.changesQueued[paths[i]] !== undefined) {
                    fromCache[paths[i]] = (0, util_1.deepClone)(this.changesQueued[paths[i]] || undefined);
                }
                else if (this.changesRunning[paths[i]] !== undefined) {
                    fromCache[paths[i]] = (0, util_1.deepClone)(this.changesRunning[paths[i]] || undefined);
                }
                else {
                    misses.push(paths[i]);
                }
            }
            if (misses.length > 0) {
                return this.getNodesFromDb(misses).then(function (nodes) {
                    for (const i in fromCache) {
                        nodes[i] = fromCache[i];
                    }
                    return nodes;
                });
            }
            else {
                return fromCache;
            }
        });
    }
    /**
     * TODO: Document
     */
    setNodes(nodes) {
        return __awaiter(this, void 0, void 0, function* () {
            for (const i in nodes) {
                this.changesQueued[i] = nodes[i] || false;
            }
            this.maybeFlush();
        });
    }
    /**
     * TODO: Document
     */
    maybeFlush() {
        if (this.putsRunning === 0) {
            this.flushChangesQueued();
        }
        else {
            if (!this.commitSlownessWarning) {
                this.commitSlownessWarning = global.setInterval(function () {
                    console.warn('WARNING: waited more than 10 seconds for previous commit to finish');
                }, 10000);
            }
        }
    }
    /**
     * TODO: Document
     */
    flushChangesQueued() {
        if (this.commitSlownessWarning) {
            clearInterval(this.commitSlownessWarning);
            this.commitSlownessWarning = null;
        }
        if (Object.keys(this.changesQueued).length > 0) {
            this.changesRunning = this.changesQueued;
            this.changesQueued = {};
            this.setNodesInDb(this.changesRunning).then(this.flushChangesQueued.bind(this));
        }
    }
    /**
     * Retrieve nodes from the database
     *
     * @internal
     */
    getNodesFromDb(paths) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['nodes'], 'readonly');
            const nodes = transaction.objectStore('nodes');
            const retrievedNodes = {};
            this.getsRunning++;
            paths.map((path) => {
                nodes.get(path).onsuccess = (evt) => {
                    retrievedNodes[path] = evt.target.result;
                };
            });
            transaction.oncomplete = () => {
                resolve(retrievedNodes);
                this.getsRunning--;
            };
            transaction.onerror = transaction.onabort = () => {
                reject('get transaction error/abort');
                this.getsRunning--;
            };
        });
    }
    /**
     * Store nodes in the database
     *
     * @internal
     */
    setNodesInDb(nodes) {
        return __awaiter(this, void 0, void 0, function* () {
            return new Promise((resolve, reject) => {
                const transaction = this.db.transaction(['nodes'], 'readwrite');
                const nodesStore = transaction.objectStore('nodes');
                const startTime = new Date().getTime();
                this.putsRunning++;
                (0, log_1.default)('[IndexedDB] Starting puts', nodes, this.putsRunning);
                for (const path in nodes) {
                    const node = nodes[path];
                    if (typeof (node) === 'object') {
                        try {
                            nodesStore.put(node);
                        }
                        catch (e) {
                            (0, log_1.default)('[IndexedDB] Error while putting', node, e);
                            throw e;
                        }
                    }
                    else {
                        try {
                            nodesStore.delete(path);
                        }
                        catch (e) {
                            (0, log_1.default)('[IndexedDB] Error while removing', nodesStore, node, e);
                            throw e;
                        }
                    }
                }
                transaction.oncomplete = () => {
                    this.putsRunning--;
                    (0, log_1.default)('[IndexedDB] Finished puts', nodes, this.putsRunning, (new Date().getTime() - startTime) + 'ms');
                    resolve();
                };
                transaction.onerror = () => {
                    this.putsRunning--;
                    reject('transaction error');
                };
                transaction.onabort = () => {
                    reject('transaction abort');
                    this.putsRunning--;
                };
            });
        });
    }
    /**
     * TODO: Document
     */
    // TODO add real types once known
    reset(callback) {
        const dbName = this.db.name;
        this.db.close();
        IndexedDB.clean(dbName, () => {
            IndexedDB.open(dbName, (err, other) => {
                if (err) {
                    (0, log_1.default)(`[IndexedDB] Error while resetting database ${dbName}:`, err);
                }
                else {
                    // hacky!
                    this.db = other;
                }
                if (typeof callback === 'function') {
                    callback(self);
                }
            });
        });
    }
    /**
     * TODO: Document
     */
    forAllNodes(cb) {
        return __awaiter(this, void 0, void 0, function* () {
            return new Promise((resolve /*, reject*/) => {
                const transaction = this.db.transaction(['nodes'], 'readonly');
                const cursorReq = transaction.objectStore('nodes').openCursor();
                cursorReq.onsuccess = (evt) => {
                    const cursor = evt.target.result;
                    if (cursor) {
                        cb(cursor.value);
                        cursor.continue();
                    }
                    else {
                        resolve();
                    }
                };
            });
        });
    }
    closeDB() {
        if (this.putsRunning === 0) { // check if we are currently writing to the DB
            this.db.close();
        }
        else {
            setTimeout(this.closeDB.bind(this), 100); // try again a little later
        }
    }
    /**
     * TODO: Document
     */
    // TODO add real types once known
    static open(name, callback) {
        const timer = setTimeout(function () {
            callback("timeout trying to open db");
        }, 10000);
        try {
            const req = indexedDB.open(name, DB_VERSION);
            req.onerror = function () {
                (0, log_1.default)('[IndexedDB] Opening DB failed', req);
                clearTimeout(timer);
                callback(req.error);
            };
            req.onupgradeneeded = function (event) {
                const db = req.result;
                (0, log_1.default)("[IndexedDB] Upgrade: from ", event.oldVersion, " to ", event.newVersion);
                if (event.oldVersion !== 1) {
                    (0, log_1.default)("[IndexedDB] Creating object store: nodes");
                    db.createObjectStore('nodes', { keyPath: 'path' });
                }
                (0, log_1.default)("[IndexedDB] Creating object store: changes");
                db.createObjectStore('changes', { keyPath: 'path' });
            };
            req.onsuccess = function () {
                clearTimeout(timer);
                // check if all object stores exist
                const db = req.result;
                if (!db.objectStoreNames.contains('nodes') || !db.objectStoreNames.contains('changes')) {
                    (0, log_1.default)("[IndexedDB] Missing object store. Resetting the database.");
                    IndexedDB.clean(name, function () {
                        IndexedDB.open(name, callback);
                    });
                    return;
                }
                callback(null, req.result);
            };
        }
        catch (error) {
            (0, log_1.default)("[IndexedDB] Failed to open database: " + error);
            (0, log_1.default)("[IndexedDB] Resetting database and trying again.");
            clearTimeout(timer);
            IndexedDB.clean(name, function () {
                IndexedDB.open(name, callback);
            });
        }
    }
    /**
     * Cleanup: Delete IndexedDB database
     */
    static clean(databaseName, callback) {
        const req = indexedDB.deleteDatabase(databaseName);
        req.onsuccess = function () {
            (0, log_1.default)(`[IndexedDB] Deleted database "${databaseName}"`);
            callback();
        };
        // TODO check if this does anything as onabort does not exist on type according to ts
        req.onerror = req.onabort = function (evt) {
            console.error('Failed to remove database "' + databaseName + '"', evt);
        };
    }
    /**
     * Initialize the IndexedDB backend.
     *
     * @param {Object} remoteStorage - RemoteStorage instance
     *
     * @protected
     */
    static _rs_init(remoteStorage) {
        return new Promise((resolve, reject) => {
            IndexedDB.open(DEFAULT_DB_NAME, function (err, db) {
                if (err) {
                    reject(err);
                }
                else {
                    DEFAULT_DB = db;
                    // TODO Use specific type
                    db.onerror = () => {
                        remoteStorage._emit('error', err);
                    };
                    resolve();
                }
            });
        });
    }
    /**
     * Inform about the availability of the IndexedDB backend.
     *
     * @param {Object} rs - RemoteStorage instance
     * @returns {Boolean}
     *
     * @protected
     */
    static _rs_supported() {
        return new Promise((resolve, reject) => {
            const context = (0, util_1.getGlobalContext)();
            // FIXME: this is causing an error in chrome
            // context.indexedDB = context.indexedDB    || context.webkitIndexedDB ||
            //                    context.mozIndexedDB || context.oIndexedDB      ||
            //                    context.msIndexedDB;
            // Detect browsers with known IndexedDb issues (e.g. Android pre-4.4)
            let poorIndexedDbSupport = false;
            if (typeof navigator !== 'undefined' &&
                navigator.userAgent.match(/Android (2|3|4\.[0-3])/)) {
                // Chrome and Firefox support IndexedDB
                if (!navigator.userAgent.match(/Chrome|Firefox/)) {
                    poorIndexedDbSupport = true;
                }
            }
            if ('indexedDB' in context && !poorIndexedDbSupport) {
                try {
                    const check = indexedDB.open("rs-check");
                    check.onerror = function ( /* event */) {
                        reject();
                    };
                    check.onsuccess = function ( /* event */) {
                        check.result.close();
                        indexedDB.deleteDatabase("rs-check");
                        resolve();
                    };
                }
                catch (e) {
                    reject();
                }
            }
            else {
                reject();
            }
        });
    }
    /**
     * Remove IndexedDB as a backend.
     *
     * @param {Object} remoteStorage - RemoteStorage instance
     *
     * @protected
     */
    static _rs_cleanup(remoteStorage) {
        return new Promise((resolve /*, reject*/) => {
            if (remoteStorage.local instanceof IndexedDB) {
                remoteStorage.local.closeDB();
            }
            IndexedDB.clean(DEFAULT_DB_NAME, resolve);
        });
    }
    diffHandler() {
        // empty
    }
}
(0, util_1.applyMixins)(IndexedDB, [eventhandling_1.default]);
module.exports = IndexedDB;
//# sourceMappingURL=indexeddb.js.map