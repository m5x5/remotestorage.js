"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const eventhandling_1 = __importDefault(require("./eventhandling"));
const cachinglayer_1 = __importDefault(require("./cachinglayer"));
const util_1 = require("./util");
/**
 * In-memory caching adapter. Used when no IndexedDB or localStorage
 * available.
 *
 * @class
 **/
class InMemoryStorage extends cachinglayer_1.default {
    constructor() {
        super();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        this._storage = {};
        this.addEvents(['change', 'local-events-done']);
    }
    getNodes(paths) {
        const nodes = {};
        for (let i = 0, len = paths.length; i < len; i++) {
            // Should use a clone of whatever we are retrieving to prevent
            // mutation, also to follow the same behavior as localStorage
            // and indexeddb.
            nodes[paths[i]] = (0, util_1.deepClone)(this._storage[paths[i]]);
        }
        return Promise.resolve(nodes);
    }
    setNodes(nodes) {
        for (const path in nodes) {
            if (nodes[path] === undefined) {
                delete this._storage[path];
            }
            else {
                this._storage[path] = nodes[path];
            }
        }
        return Promise.resolve();
    }
    forAllNodes(cb) {
        for (const path in this._storage) {
            cb(this._storage[path]);
        }
        return Promise.resolve();
    }
    diffHandler() {
        // empty
    }
    /**
     * Initialize the InMemoryStorage backend.
     *
     * @param {Object} remoteStorage - RemoteStorage instance
     *
     * @protected
     */
    static _rs_init() {
        // empty
    }
    /**
     * Inform about the availability of the InMemoryStorage backend.
     *
     * @returns {Boolean}
     *
     * @protected
     */
    static _rs_supported() {
        // In-memory storage is always supported
        return true;
    }
    /**
     * Remove InMemoryStorage as a backend.
     *
     * @protected
     */
    static _rs_cleanup() {
        // empty
    }
}
(0, util_1.applyMixins)(InMemoryStorage, [eventhandling_1.default]);
module.exports = InMemoryStorage;
//# sourceMappingURL=inmemorystorage.js.map