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
const env_1 = __importDefault(require("./env"));
const eventhandling_1 = __importDefault(require("./eventhandling"));
const config_1 = __importDefault(require("./config"));
const log_1 = __importDefault(require("./log"));
const util_1 = require("./util");
function getLatest(node) {
    if (typeof (node) !== 'object' || typeof (node.path) !== 'string') {
        return;
    }
    if ((0, util_1.isFolder)(node.path)) {
        if (node.local && node.local.itemsMap) {
            return node.local;
        }
        if (node.common && node.common.itemsMap) {
            return node.common;
        }
    }
    else {
        if (node.local) {
            if (node.local.body && node.local.contentType) {
                return node.local;
            }
            if (node.local.body === false) {
                return;
            }
        }
        if (node.common && node.common.body && node.common.contentType) {
            return node.common;
        }
    }
}
function isOutdated(nodes, maxAge) {
    for (const path in nodes) {
        if (nodes[path] && nodes[path].remote) {
            return true;
        }
        const nodeVersion = getLatest(nodes[path]);
        if (nodeVersion && nodeVersion.timestamp && (new Date().getTime()) - nodeVersion.timestamp <= maxAge) {
            return false;
        }
        else if (!nodeVersion) {
            return true;
        }
    }
    return true;
}
function makeNode(path) {
    const node = { path: path, common: {} };
    if ((0, util_1.isFolder)(path)) {
        node.common.itemsMap = {};
    }
    return node;
}
function updateFolderNodeWithItemName(node, itemName) {
    if (!node.common) {
        node.common = {
            itemsMap: {}
        };
    }
    if (!node.common.itemsMap) {
        node.common.itemsMap = {};
    }
    if (!node.local) {
        node.local = (0, util_1.deepClone)(node.common);
    }
    if (!node.local.itemsMap) {
        node.local.itemsMap = node.common.itemsMap;
    }
    node.local.itemsMap[itemName] = true;
    return node;
}
/**
 * This module defines functions that are mixed into remoteStorage.local when
 * it is instantiated (currently one of indexeddb.js, localstorage.js, or
 * inmemorystorage.js).
 *
 * All remoteStorage.local implementations should therefore implement
 * this.getNodes, this.setNodes, and this.forAllNodes. The rest is blended in
 * here to create a GPD (get/put/delete) interface which the BaseClient can
 * talk to.
 *
 * @interface
 */
class CachingLayer {
    constructor() {
        // FIXME
        // this process of updating nodes needs to be heavily documented first, then
        // refactored. Right now it's almost impossible to refactor as there's no
        // explanation of why things are implemented certain ways or what the goal(s)
        // of the behavior are. -slvrbckt (+1 -les)
        this._updateNodesRunning = false;
        this._updateNodesQueued = [];
        const env = new env_1.default();
        if (env.isBrowser() && !!util_1.globalContext["BroadcastChannel"]) {
            this.broadcastChannel = new BroadcastChannel('remotestorage:changes');
            // Listen for change events from other tabs, and re-emit here
            this.broadcastChannel.onmessage = (event) => {
                this.emitChange(event.data);
            };
        }
    }
    // --------------------------------------------------
    // TODO: improve our code structure so that this function
    // could call sync.queueGetRequest directly instead of needing
    // this hacky third parameter as a callback
    get(path, maxAge, queueGetRequest) {
        return __awaiter(this, void 0, void 0, function* () {
            if (typeof (maxAge) === 'number') {
                return this.getNodes((0, util_1.pathsFromRoot)(path))
                    .then((objs) => {
                    const item = getLatest(objs[path]);
                    if (isOutdated(objs, maxAge)) {
                        return queueGetRequest(path);
                    }
                    else if (item) {
                        return {
                            statusCode: 200,
                            body: item.body || item.itemsMap,
                            contentType: item.contentType
                        };
                    }
                    else {
                        return { statusCode: 404 };
                    }
                });
            }
            else {
                return this.getNodes([path])
                    .then((objs) => {
                    const item = getLatest(objs[path]);
                    if (item) {
                        if ((0, util_1.isFolder)(path)) {
                            for (const i in item.itemsMap) {
                                // the hasOwnProperty check here is only because our jshint settings require it:
                                if (item.itemsMap.hasOwnProperty(i) && item.itemsMap[i] === false) {
                                    delete item.itemsMap[i];
                                }
                            }
                        }
                        return {
                            statusCode: 200,
                            body: item.body || item.itemsMap,
                            contentType: item.contentType
                        };
                    }
                    else {
                        return { statusCode: 404 };
                    }
                });
            }
        });
    }
    put(path, body, contentType) {
        return __awaiter(this, void 0, void 0, function* () {
            const paths = (0, util_1.pathsFromRoot)(path);
            function _processNodes(nodePaths, nodes) {
                try {
                    for (let i = 0, len = nodePaths.length; i < len; i++) {
                        const nodePath = nodePaths[i];
                        let node = nodes[nodePath];
                        let previous;
                        if (!node) {
                            nodes[nodePath] = node = makeNode(nodePath);
                        }
                        // Document
                        if (i === 0) {
                            previous = getLatest(node);
                            node.local = {
                                body: body,
                                contentType: contentType,
                                previousBody: (previous ? previous.body : undefined),
                                previousContentType: (previous ? previous.contentType : undefined),
                            };
                        }
                        // Folder
                        else {
                            const itemName = nodePaths[i - 1].substring(nodePath.length);
                            node = updateFolderNodeWithItemName(node, itemName);
                        }
                    }
                    return nodes;
                }
                catch (e) {
                    (0, log_1.default)('[Cachinglayer] Error during PUT', nodes, e);
                    throw e;
                }
            }
            return this._updateNodes(paths, _processNodes);
        });
    }
    delete(path, remoteConnected) {
        return __awaiter(this, void 0, void 0, function* () {
            const paths = (0, util_1.pathsFromRoot)(path);
            return this._updateNodes(paths, function (nodePaths, nodes) {
                for (let i = 0, len = nodePaths.length; i < len; i++) {
                    const nodePath = nodePaths[i];
                    const node = nodes[nodePath];
                    let previous;
                    if (!node) {
                        console.error('Cannot delete non-existing node ' + nodePath);
                        continue;
                    }
                    if (i === 0) {
                        // Document
                        previous = getLatest(node);
                        node.local = {
                            body: remoteConnected ? false : undefined,
                            previousBody: (previous ? previous.body : undefined),
                            previousContentType: (previous ? previous.contentType : undefined),
                        };
                    }
                    else {
                        // Folder
                        if (!node.local) {
                            node.local = (0, util_1.deepClone)(node.common);
                        }
                        const itemName = nodePaths[i - 1].substring(nodePath.length);
                        delete node.local.itemsMap[itemName];
                        if (Object.getOwnPropertyNames(node.local.itemsMap).length > 0) {
                            // This folder still contains other items, don't remove any further ancestors
                            break;
                        }
                    }
                }
                return nodes;
            });
        });
    }
    flush(path) {
        return this._getAllDescendentPaths(path).then((paths) => {
            return this.getNodes(paths);
        }).then((nodes) => {
            for (const nodePath in nodes) {
                const node = nodes[nodePath];
                if (node && node.common && node.local) {
                    this.emitChange({
                        path: node.path,
                        origin: 'local',
                        oldValue: (node.local.body === false ? undefined : node.local.body),
                        newValue: (node.common.body === false ? undefined : node.common.body)
                    });
                }
                nodes[nodePath] = undefined;
            }
            return this.setNodes(nodes);
        });
    }
    /**
     * Emit a change event
     */
    emitChange(obj) {
        if (config_1.default.changeEvents[obj.origin]) {
            this._emit('change', obj);
        }
    }
    fireInitial() {
        if (!config_1.default.changeEvents.local) {
            return;
        }
        this.forAllNodes((node) => {
            if ((0, util_1.isDocument)(node.path)) {
                const latest = getLatest(node);
                if (latest) {
                    this.emitChange({
                        path: node.path,
                        origin: 'local',
                        oldValue: undefined,
                        oldContentType: undefined,
                        newValue: latest.body,
                        newContentType: latest.contentType
                    });
                }
            }
        }).then(() => {
            this._emit('local-events-done');
        });
    }
    // TODO add proper type
    onDiff(diffHandler) {
        this.diffHandler = diffHandler;
    }
    _updateNodes(paths, _processNodes) {
        return new Promise((resolve, reject) => {
            this._doUpdateNodes(paths, _processNodes, {
                resolve: resolve,
                reject: reject
            });
        });
    }
    _doUpdateNodes(paths, _processNodes, promise) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this._updateNodesRunning) {
                this._updateNodesQueued.push({
                    paths: paths,
                    cb: _processNodes,
                    promise: promise
                });
                return;
            }
            this._updateNodesRunning = true;
            try {
                let nodes = yield this.getNodes(paths);
                const existingNodes = (0, util_1.deepClone)(nodes);
                const changeEvents = [];
                nodes = _processNodes(paths, nodes);
                for (const path in nodes) {
                    const node = nodes[path];
                    if ((0, util_1.equal)(node, existingNodes[path])) {
                        delete nodes[path];
                    }
                    else if ((0, util_1.isDocument)(path)) {
                        if (!(0, util_1.equal)(node.local.body, node.local.previousBody) ||
                            node.local.contentType !== node.local.previousContentType) {
                            changeEvents.push({
                                path: path,
                                origin: 'window',
                                oldValue: node.local.previousBody,
                                newValue: node.local.body === false ? undefined : node.local.body,
                                oldContentType: node.local.previousContentType,
                                newContentType: node.local.contentType
                            });
                        }
                        if (node.local.body === undefined) {
                            // no remote connected, remove deleted node from cache immediately
                            nodes[path] = undefined;
                        }
                        else {
                            delete node.local.previousBody;
                            delete node.local.previousContentType;
                        }
                    }
                }
                yield this.setNodes(nodes);
                this._emitChangeEvents(changeEvents);
                promise.resolve({ statusCode: 200 });
            }
            catch (err) {
                promise.reject(err);
            }
            this._updateNodesRunning = false;
            const nextJob = this._updateNodesQueued.shift();
            if (nextJob) {
                yield this._doUpdateNodes(nextJob.paths, nextJob.cb, nextJob.promise);
            }
        });
    }
    _emitChangeEvents(events) {
        for (let i = 0, len = events.length; i < len; i++) {
            const change = events[i];
            this.emitChange(change);
            if (this.diffHandler) {
                this.diffHandler(change.path);
            }
            if (!!this.broadcastChannel && change.origin === "window") {
                this.broadcastChannel.postMessage(change); // Broadcast to other tabs
            }
        }
    }
    _getAllDescendentPaths(path) {
        if ((0, util_1.isFolder)(path)) {
            return this.getNodes([path]).then((nodes) => {
                const allPaths = [path];
                const latest = getLatest(nodes[path]);
                const itemNames = Object.keys(latest.itemsMap);
                const calls = itemNames.map((itemName) => {
                    return this._getAllDescendentPaths(path + itemName).then((paths) => {
                        for (let i = 0, len = paths.length; i < len; i++) {
                            allPaths.push(paths[i]);
                        }
                    });
                });
                return Promise.all(calls).then(() => {
                    return allPaths;
                });
            });
        }
        else {
            return Promise.resolve([path]);
        }
    }
    // treated as private but made public for unit testing
    _getInternals() {
        return {
            getLatest: getLatest,
            makeNode: makeNode,
            isOutdated: isOutdated
        };
    }
}
(0, util_1.applyMixins)(CachingLayer, [eventhandling_1.default]);
module.exports = CachingLayer;
//# sourceMappingURL=cachinglayer.js.map