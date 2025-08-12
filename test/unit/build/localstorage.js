"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const cachinglayer_1 = __importDefault(require("./cachinglayer"));
const eventhandling_1 = __importDefault(require("./eventhandling"));
const log_1 = __importDefault(require("./log"));
const util_1 = require("./util");
/**
 * localStorage caching adapter. Used when no IndexedDB available.
 **/
const NODES_PREFIX = "remotestorage:cache:nodes:";
const CHANGES_PREFIX = "remotestorage:cache:changes:";
function isRemoteStorageKey(key) {
    return key.substr(0, NODES_PREFIX.length) === NODES_PREFIX ||
        key.substr(0, CHANGES_PREFIX.length) === CHANGES_PREFIX;
}
function isNodeKey(key) {
    return key.substr(0, NODES_PREFIX.length) === NODES_PREFIX;
}
class LocalStorage extends cachinglayer_1.default {
    constructor() {
        super();
        this.addEvents(['change', 'local-events-done']);
    }
    // TODO use correct types
    diffHandler(...args) {
        return;
    }
    getNodes(paths) {
        const nodes = {};
        for (let i = 0, len = paths.length; i < len; i++) {
            try {
                const node = JSON.parse(localStorage.getItem(NODES_PREFIX + paths[i]));
                nodes[paths[i]] = node || undefined;
            }
            catch (e) {
                (0, log_1.default)(`[LocalStorage] Failed to get node: ${e.message}`);
                nodes[paths[i]] = undefined;
            }
        }
        return Promise.resolve(nodes);
    }
    setNodes(nodes) {
        for (const path in nodes) {
            localStorage.setItem(NODES_PREFIX + path, JSON.stringify(nodes[path]));
        }
        return Promise.resolve();
    }
    forAllNodes(cb) {
        let node;
        for (let i = 0, len = localStorage.length; i < len; i++) {
            if (isNodeKey(localStorage.key(i))) {
                try {
                    node = JSON.parse(localStorage.getItem(localStorage.key(i)));
                }
                catch (e) {
                    node = undefined;
                }
                if (node) {
                    cb(node);
                }
            }
        }
        return Promise.resolve();
    }
    /**
     * Initialize the LocalStorage backend.
     *
     * @protected
     */
    static _rs_init() {
        return;
    }
    /**
     * Inform about the availability of the LocalStorage backend.
     *
     * @protected
     */
    static _rs_supported() {
        return (0, util_1.localStorageAvailable)();
    }
    /**
     * Remove LocalStorage as a backend.
     *
     * @protected
     *
     * TODO: tests missing!
     */
    static _rs_cleanup() {
        const keys = [];
        (0, log_1.default)('[LocalStorage] Starting cleanup');
        for (let i = 0, len = localStorage.length; i < len; i++) {
            const key = localStorage.key(i);
            if (isRemoteStorageKey(key)) {
                keys.push(key);
            }
        }
        for (const key in keys) {
            (0, log_1.default)('[LocalStorage] Removing', key);
            localStorage.removeItem(key);
        }
        ;
    }
}
(0, util_1.applyMixins)(LocalStorage, [eventhandling_1.default]);
module.exports = LocalStorage;
//# sourceMappingURL=localstorage.js.map