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
Object.defineProperty(exports, "__esModule", { value: true });
exports.Sync = void 0;
const config_1 = __importDefault(require("./config"));
const env_1 = __importDefault(require("./env"));
const eventhandling_1 = __importDefault(require("./eventhandling"));
const log_1 = __importDefault(require("./log"));
const authorize_1 = __importDefault(require("./authorize"));
const sync_error_1 = __importDefault(require("./sync-error"));
const unauthorized_error_1 = __importDefault(require("./unauthorized-error"));
const util_1 = require("./util");
let setupSync, syncOnConnect;
function taskFor(action, path, promise) {
    return { action, path, promise };
}
function nodeChanged(node, etag) {
    return node.common.revision !== etag &&
        (!node.remote || node.remote.revision !== etag);
}
function isStaleChild(node) {
    return !!node.remote && !!node.remote.revision &&
        !node.remote.itemsMap && !node.remote.body;
}
function hasCommonRevision(node) {
    return !!node.common && !!node.common.revision;
}
function hasNoRemoteChanges(node) {
    if (node.remote && node.remote.revision &&
        node.remote.revision !== node.common.revision) {
        return false;
    }
    return (node.common.body === undefined && node.remote.body === false) ||
        (node.remote.body === node.common.body &&
            node.remote.contentType === node.common.contentType);
}
function mergeMutualDeletion(node) {
    if (node.remote && node.remote.body === false &&
        node.local && node.local.body === false) {
        delete node.local;
    }
    return node;
}
function handleVisibility(env, rs) {
    function handleChange(isForeground) {
        const oldValue = rs.getCurrentSyncInterval();
        config_1.default.isBackground = !isForeground;
        const newValue = rs.getCurrentSyncInterval();
        rs._emit('sync-interval-change', { oldValue: oldValue, newValue: newValue });
    }
    env.on('background', () => handleChange(false));
    env.on('foreground', () => handleChange(true));
}
/**
 * This class basically does six things:
 *
 * - retrieve the remote version of relevant documents and folders
 * - add all local and remote documents together into one tree
 * - push local documents out if they don't exist remotely
 * - push local changes out to remote documents (conditionally, to avoid race
 *   conditions where both have changed)
 * - adopt the local version of a document to its remote version if both exist
 *   and they differ
 * - delete the local version of a document if it was deleted remotely
 * - if any GET requests were waiting for remote data, resolve them once this
 *   data comes in.
 *
 * It does this using requests to documents and folders. Whenever a folder GET
 * comes in, it gives information about all the documents it contains (this is
 * the `markChildren` function).
 */
class Sync {
    constructor(remoteStorage) {
        /**
         * Maximum number of parallel requests to execute
         */
        this.numThreads = 10;
        /**
         * Paths queued for sync, sometimes with callbacks
         */
        this._tasks = {};
        /**
         * Promises of currently running sync tasks per path
         */
        this._running = {};
        /**
         * Start times of current sync per path
         */
        this._timeStarted = {};
        /**
         * Holds finished tasks for orderly processing
         */
        this._finishedTasks = [];
        this.rs = remoteStorage;
        this.rs.local.onDiff(path => {
            this.addTask(path);
            this.doTasks();
        });
        this.rs.caching.onActivate((path) => {
            this.addTask(path);
            this.doTasks();
        });
        this.addEvents(['done', 'req-done']);
    }
    /**
     * Return current time
     */
    now() {
        return new Date().getTime();
    }
    /**
     * When getting a path from the caching layer, this function might be handed
     * in to first check if it was updated on the remote, in order to fulfill a
     * maxAge requirement
     */
    queueGetRequest(path) {
        return __awaiter(this, void 0, void 0, function* () {
            return new Promise((resolve, reject) => {
                if (!this.rs.remote.connected) {
                    reject('cannot fulfill maxAge requirement - remote is not connected');
                }
                else if (!this.rs.remote.online) {
                    reject('cannot fulfill maxAge requirement - remote is not online');
                }
                else {
                    this.addTask(path, function () {
                        this.rs.local.get(path).then(r => resolve(r));
                    }.bind(this));
                    this.doTasks();
                }
            });
        });
    }
    corruptServerItemsMap(itemsMap) {
        if ((typeof (itemsMap) !== 'object') || (Array.isArray(itemsMap))) {
            return true;
        }
        for (const itemName in itemsMap) {
            const item = itemsMap[itemName];
            if (typeof (item) !== 'object') {
                return true;
            }
            if (typeof (item.ETag) !== 'string') {
                return true;
            }
            if ((0, util_1.isFolder)(itemName)) {
                if (itemName.substring(0, itemName.length - 1).indexOf('/') !== -1) {
                    return true;
                }
            }
            else {
                if (itemName.indexOf('/') !== -1) {
                    return true;
                }
            }
        }
        return false;
    }
    corruptItemsMap(itemsMap) {
        if ((typeof (itemsMap) !== 'object') || (Array.isArray(itemsMap))) {
            return true;
        }
        for (const path in itemsMap) {
            if (typeof itemsMap[path] !== 'boolean') {
                return true;
            }
        }
        return false;
    }
    corruptRevision(rev) {
        return ((typeof (rev) !== 'object') ||
            (Array.isArray(rev)) ||
            (rev.revision && typeof (rev.revision) !== 'string') ||
            (rev.body && typeof (rev.body) !== 'string' && typeof (rev.body) !== 'object') ||
            (rev.contentType && typeof (rev.contentType) !== 'string') ||
            (rev.contentLength && typeof (rev.contentLength) !== 'number') ||
            (rev.timestamp && typeof (rev.timestamp) !== 'number') ||
            (rev.itemsMap && this.corruptItemsMap(rev.itemsMap)));
    }
    isCorrupt(node) {
        return ((typeof (node) !== 'object') ||
            (Array.isArray(node)) ||
            (typeof (node.path) !== 'string') ||
            (this.corruptRevision(node.common)) ||
            (node.local && this.corruptRevision(node.local)) ||
            (node.remote && this.corruptRevision(node.remote)) ||
            (node.push && this.corruptRevision(node.push)));
    }
    hasTasks() {
        return Object.keys(this._tasks).length > 0;
    }
    /**
     * Collect sync tasks for changed nodes
     */
    collectDiffTasks() {
        return __awaiter(this, void 0, void 0, function* () {
            let num = 0;
            return this.rs.local.forAllNodes((node) => {
                if (num > 100) {
                    return;
                }
                if (this.isCorrupt(node)) {
                    (0, log_1.default)('[Sync] WARNING: corrupt node in local cache', node);
                    if (typeof (node) === 'object' && node.path) {
                        this.addTask(node.path);
                        num++;
                    }
                }
                else if (this.needsFetch(node) &&
                    this.rs.access.checkPathPermission(node.path, 'r')) {
                    this.addTask(node.path);
                    num++;
                }
                else if ((0, util_1.isDocument)(node.path) && this.needsPush(node) &&
                    this.rs.access.checkPathPermission(node.path, 'rw')) {
                    this.addTask(node.path);
                    num++;
                }
            })
                .then(() => num);
        });
    }
    inConflict(node) {
        return (!!node.local && !!node.remote &&
            (node.remote.body !== undefined || !!node.remote.itemsMap));
    }
    needsRefresh(node) {
        if (node.common) {
            if (!node.common.timestamp) {
                return true;
            }
            return (this.now() - node.common.timestamp > config_1.default.syncInterval);
        }
        return false;
    }
    needsFetch(node) {
        if (this.inConflict(node)) {
            return true;
        }
        if (node.common &&
            node.common.itemsMap === undefined &&
            node.common.body === undefined) {
            return true;
        }
        if (node.remote &&
            node.remote.itemsMap === undefined &&
            node.remote.body === undefined) {
            return true;
        }
        return false;
    }
    needsPush(node) {
        if (this.inConflict(node)) {
            return false;
        }
        if (node.local && !node.push) {
            return true;
        }
    }
    needsRemotePut(node) {
        return node.local && typeof (node.local.body) === "string";
    }
    needsRemoteDelete(node) {
        return node.local && node.local.body === false;
    }
    getParentPath(path) {
        const parts = path.match(/^(.*\/)([^\/]+\/?)$/);
        if (parts) {
            return parts[1];
        }
        else {
            throw new Error('Not a valid path: "' + path + '"');
        }
    }
    deleteChildPathsFromTasks() {
        for (const path in this._tasks) {
            const paths = (0, util_1.pathsFromRoot)(path);
            for (let i = 1; i < paths.length; i++) {
                if (this._tasks[paths[i]]) {
                    // move pending promises to parent task
                    if (Array.isArray(this._tasks[path]) && this._tasks[path].length) {
                        Array.prototype.push.apply(this._tasks[paths[i]], this._tasks[path]);
                    }
                    delete this._tasks[path];
                }
            }
        }
    }
    /**
     * Collect tasks to refresh highest outdated folder in tree
     */
    collectRefreshTasks() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.rs.local.forAllNodes((node) => {
                let parentPath;
                if (this.needsRefresh(node)) {
                    try {
                        parentPath = this.getParentPath(node.path);
                    }
                    catch (e) {
                        // node.path is already '/', can't take parentPath
                    }
                    if (parentPath && this.rs.access.checkPathPermission(parentPath, 'r')) {
                        this.addTask(parentPath);
                    }
                    else if (this.rs.access.checkPathPermission(node.path, 'r')) {
                        this.addTask(node.path);
                    }
                }
            });
            this.deleteChildPathsFromTasks();
        });
    }
    /**
     * Flush nodes from cache after sync to remote
     */
    flush(nodes) {
        for (const path in nodes) {
            // Strategy is 'FLUSH' and no local changes exist
            if (this.rs.caching.checkPath(path) === 'FLUSH' &&
                nodes[path] && !nodes[path].local) {
                (0, log_1.default)('[Sync] Flushing', path);
                nodes[path] = undefined; // Cause node to be flushed from cache
            }
        }
        return nodes;
    }
    /**
     * Sync one path
     */
    doTask(path) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.rs.local.getNodes([path]).then((nodes) => {
                const node = nodes[path];
                // First fetch:
                if (typeof (node) === 'undefined') {
                    return taskFor('get', path, this.rs.remote.get(path));
                }
                // Fetch known-stale child:
                else if (isStaleChild(node)) {
                    return taskFor('get', path, this.rs.remote.get(path));
                }
                // Push PUT:
                else if (this.needsRemotePut(node)) {
                    node.push = (0, util_1.deepClone)(node.local);
                    node.push.timestamp = this.now();
                    return this.rs.local.setNodes(this.flush(nodes)).then(() => {
                        let options;
                        if (hasCommonRevision(node)) {
                            options = { ifMatch: node.common.revision };
                        }
                        else {
                            // Initial PUT (fail if something is already there)
                            options = { ifNoneMatch: '*' };
                        }
                        return taskFor('put', path, this.rs.remote.put(path, node.push.body, // TODO string | ArrayBuffer?
                        node.push.contentType, options));
                    });
                }
                // Push DELETE:
                else if (this.needsRemoteDelete(node)) {
                    node.push = { body: false, timestamp: this.now() };
                    return this.rs.local.setNodes(this.flush(nodes)).then(() => {
                        if (hasCommonRevision(node)) {
                            return taskFor('delete', path, this.rs.remote.delete(path, { ifMatch: node.common.revision }));
                        }
                        else { // Ascertain current common or remote revision first
                            return taskFor('get', path, this.rs.remote.get(path));
                        }
                    });
                }
                // Conditional refresh:
                else if (hasCommonRevision(node)) {
                    return taskFor('get', path, this.rs.remote.get(path, { ifNoneMatch: node.common.revision }));
                }
                else {
                    return taskFor('get', path, this.rs.remote.get(path));
                }
            });
        });
    }
    /**
     * Merge/process folder node items after updates from remote
     */
    autoMergeFolder(node) {
        if (node.remote.itemsMap) {
            node.common = node.remote;
            delete node.remote;
            if (node.common.itemsMap) {
                for (const itemName in node.common.itemsMap) {
                    if (!node.local.itemsMap[itemName]) {
                        // Indicates the node is either newly being fetched, or
                        // has been deleted locally (whether or not leading to
                        // conflict); before listing it in local listings, check
                        // if a local deletion exists.
                        node.local.itemsMap[itemName] = false;
                    }
                }
                for (const itemName in node.local.itemsMap) {
                    if (!node.common.itemsMap[itemName]) {
                        // When an item appears in a folder's local itemsMap, but
                        // not in remote/common, it may or may not have been
                        // changed or deleted locally. The local itemsMap may
                        // only contain it, beause the item existed when
                        // *another* local item was changed, so we need to make
                        // sure that it's checked/processed again, so it will be
                        // deleted if there's no local change waiting to be
                        // pushed out.
                        this.addTask(node.path + itemName);
                    }
                }
                if ((0, util_1.equal)(node.local.itemsMap, node.common.itemsMap)) {
                    delete node.local;
                }
            }
        }
        return node;
    }
    /**
     * Merge/process document node items after updates from remote
     */
    autoMergeDocument(node) {
        var _a;
        if (hasNoRemoteChanges(node)) {
            node = mergeMutualDeletion(node);
            delete node.remote;
        }
        else if (node.remote.body !== undefined) {
            if (node.remote.body === false && ((_a = node.local) === null || _a === void 0 ? void 0 : _a.body) === false) {
                // Deleted on both sides, nothing to do
            }
            else {
                (0, log_1.default)('[Sync] Emitting conflict event');
                setTimeout(this.rs.local.emitChange.bind(this.rs.local), 10, {
                    origin: 'conflict',
                    path: node.path,
                    oldValue: node.local.body,
                    newValue: node.remote.body,
                    lastCommonValue: node.common.body,
                    oldContentType: node.local.contentType,
                    newContentType: node.remote.contentType,
                    lastCommonContentType: node.common.contentType
                });
            }
            if (node.remote.body === false) {
                node.common = {};
            }
            else {
                node.common = node.remote;
            }
            delete node.remote;
            delete node.local;
        }
        return node;
    }
    /**
     * Merge/process node items after various updates from remote
     */
    autoMerge(node) {
        if (!node.remote) {
            if (node.common.body) {
                this.rs.local.emitChange({
                    origin: 'remote',
                    path: node.path,
                    oldValue: node.common.body,
                    newValue: undefined,
                    oldContentType: node.common.contentType,
                    newContentType: undefined
                });
            }
            return;
        }
        // Local changes
        if (node.local) {
            if ((0, util_1.isFolder)(node.path)) {
                return this.autoMergeFolder(node);
            }
            else {
                return this.autoMergeDocument(node);
            }
        }
        if ((0, util_1.isFolder)(node.path)) {
            if (node.remote.itemsMap !== undefined) {
                node.common = node.remote;
                delete node.remote;
            }
        }
        else {
            if (node.remote.body !== undefined) {
                const change = {
                    origin: 'remote',
                    path: node.path,
                    oldValue: (node.common.body === false ? undefined : node.common.body),
                    newValue: (node.remote.body === false ? undefined : node.remote.body),
                    oldContentType: node.common.contentType,
                    newContentType: node.remote.contentType
                };
                if (change.oldValue !== undefined || change.newValue !== undefined) {
                    this.rs.local.emitChange(change);
                }
                if (node.remote.body === false) {
                    return; // no remote, so delete
                }
                node.common = node.remote;
                delete node.remote;
            }
        }
        return node;
    }
    updateCommonTimestamp(path, revision) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.rs.local.getNodes([path]).then((nodes) => {
                if (nodes[path] &&
                    nodes[path].common &&
                    nodes[path].common.revision === revision) {
                    nodes[path].common.timestamp = this.now();
                }
                return this.rs.local.setNodes(this.flush(nodes));
            });
        });
    }
    /**
     * After successful GET of a folder, mark its children/items for
     * changes and further processing
     */
    markChildren(path, itemsMap, changedNodes, missingChildren) {
        return __awaiter(this, void 0, void 0, function* () {
            const paths = [];
            const meta = {};
            const recurse = {};
            for (const item in itemsMap) {
                paths.push(path + item);
                meta[path + item] = itemsMap[item];
            }
            for (const childName in missingChildren) {
                paths.push(path + childName);
            }
            const nodes = yield this.rs.local.getNodes(paths);
            let cachingStrategy;
            let node;
            for (const nodePath in nodes) {
                node = nodes[nodePath];
                if (meta[nodePath]) {
                    if (node && node.common) {
                        if (nodeChanged(node, meta[nodePath].ETag)) {
                            changedNodes[nodePath] = (0, util_1.deepClone)(node);
                            changedNodes[nodePath].remote = {
                                revision: meta[nodePath].ETag,
                                timestamp: this.now()
                            };
                            changedNodes[nodePath] = this.autoMerge(changedNodes[nodePath]);
                        }
                    }
                    else {
                        cachingStrategy = this.rs.caching.checkPath(nodePath);
                        if (cachingStrategy === 'ALL') {
                            changedNodes[nodePath] = {
                                path: nodePath,
                                common: {
                                    timestamp: this.now()
                                },
                                remote: {
                                    revision: meta[nodePath].ETag,
                                    timestamp: this.now()
                                }
                            };
                        }
                    }
                    if (changedNodes[nodePath] && meta[nodePath]['Content-Type']) {
                        changedNodes[nodePath].remote.contentType = meta[nodePath]['Content-Type'];
                    }
                    if (changedNodes[nodePath] && meta[nodePath]['Content-Length']) {
                        changedNodes[nodePath].remote.contentLength = meta[nodePath]['Content-Length'];
                    }
                }
                else if (missingChildren[nodePath.substring(path.length)] && node && node.common) {
                    if (node.common.itemsMap) {
                        for (const commonItem in node.common.itemsMap) {
                            recurse[nodePath + commonItem] = true;
                        }
                    }
                    if (node.local && node.local.itemsMap) {
                        for (const localItem in node.local.itemsMap) {
                            recurse[nodePath + localItem] = true;
                        }
                    }
                    if (node.remote || (0, util_1.isFolder)(nodePath)) {
                        changedNodes[nodePath] = undefined;
                    }
                    else {
                        changedNodes[nodePath] = this.autoMerge(node);
                        if (typeof changedNodes[nodePath] === 'undefined') {
                            const parentPath = this.getParentPath(nodePath);
                            const parentNode = changedNodes[parentPath];
                            const itemName = nodePath.substring(path.length);
                            if (parentNode && parentNode.local) {
                                delete parentNode.local.itemsMap[itemName];
                                if ((0, util_1.equal)(parentNode.local.itemsMap, parentNode.common.itemsMap)) {
                                    delete parentNode.local;
                                }
                            }
                        }
                    }
                }
            }
            const changedNodes2 = yield this.markRemoteDeletions(Object.keys(recurse), changedNodes);
            if (changedNodes2) {
                yield this.rs.local.setNodes(this.flush(changedNodes2));
            }
        });
    }
    /**
     * Recursively process paths to mark documents as remotely deleted
     * where applicable
     */
    markRemoteDeletions(paths, changedNodes) {
        return __awaiter(this, void 0, void 0, function* () {
            if (paths.length === 0) {
                return changedNodes;
            }
            const nodes = yield this.rs.local.getNodes(paths);
            const subPaths = {};
            function collectSubPaths(folder, path) {
                if (folder && folder.itemsMap) {
                    for (const itemName in folder.itemsMap) {
                        subPaths[path + itemName] = true;
                    }
                }
            }
            for (const path in nodes) {
                const node = nodes[path];
                if (!node) {
                    continue;
                }
                if ((0, util_1.isFolder)(path)) {
                    collectSubPaths(node.common, path);
                    collectSubPaths(node.local, path);
                }
                else {
                    if (node.common && typeof (node.common.body) !== undefined) {
                        changedNodes[path] = (0, util_1.deepClone)(node);
                        changedNodes[path].remote = {
                            body: false,
                            timestamp: this.now()
                        };
                        changedNodes[path] = this.autoMerge(changedNodes[path]);
                    }
                }
            }
            // Recurse whole tree depth levels at once:
            const changedNodes2 = yield this.markRemoteDeletions(Object.keys(subPaths), changedNodes);
            if (changedNodes2) {
                yield this.rs.local.setNodes(this.flush(changedNodes2));
            }
        });
    }
    /**
     * Complete a successful GET request
     */
    completeFetch(path, bodyOrItemsMap, contentType, revision) {
        return __awaiter(this, void 0, void 0, function* () {
            let paths;
            let parentPath;
            const pathsFromRootArr = (0, util_1.pathsFromRoot)(path);
            if ((0, util_1.isFolder)(path)) {
                paths = [path];
            }
            else {
                parentPath = pathsFromRootArr[1];
                paths = [path, parentPath];
            }
            const nodes = yield this.rs.local.getNodes(paths);
            const parentNode = nodes[parentPath];
            const missingChildren = {};
            let node = nodes[path];
            let itemName;
            function collectMissingChildren(folder) {
                if (folder && folder.itemsMap) {
                    for (itemName in folder.itemsMap) {
                        if (!bodyOrItemsMap[itemName]) {
                            missingChildren[itemName] = true;
                        }
                    }
                }
            }
            if (typeof (node) !== 'object' ||
                node.path !== path ||
                typeof (node.common) !== 'object') {
                node = { path: path, common: {} };
                nodes[path] = node;
            }
            node.remote = {
                revision: revision,
                timestamp: this.now()
            };
            if ((0, util_1.isFolder)(path)) {
                collectMissingChildren(node.common);
                collectMissingChildren(node.remote);
                node.remote.itemsMap = {};
                for (itemName in bodyOrItemsMap) {
                    node.remote.itemsMap[itemName] = true;
                }
            }
            else {
                node.remote.body = bodyOrItemsMap;
                node.remote.contentType = contentType;
                if (parentNode && parentNode.local && parentNode.local.itemsMap) {
                    itemName = path.substring(parentPath.length);
                    if (bodyOrItemsMap !== false) {
                        parentNode.local.itemsMap[itemName] = true;
                    }
                    else {
                        if (parentNode.local.itemsMap[itemName]) {
                            // node is 404 on remote, can safely be removed from
                            // parent's local itemsMap now
                            delete parentNode.local.itemsMap[itemName];
                        }
                    }
                    if ((0, util_1.equal)(parentNode.local.itemsMap, parentNode.common.itemsMap)) {
                        delete parentNode.local;
                    }
                }
            }
            nodes[path] = this.autoMerge(node);
            return { toBeSaved: nodes, missingChildren };
        });
    }
    /**
     * Handle successful PUT or DELETE request
     */
    completePush(path, action, conflict, revision) {
        return __awaiter(this, void 0, void 0, function* () {
            const nodes = yield this.rs.local.getNodes([path]);
            const node = nodes[path];
            if (!node.push) {
                this.stopped = true;
                throw new Error('completePush called but no push version!');
            }
            if (conflict) {
                (0, log_1.default)('[Sync] We have a conflict');
                if (!node.remote || node.remote.revision !== revision) {
                    node.remote = {
                        revision: revision || 'conflict',
                        timestamp: this.now()
                    };
                    delete node.push;
                }
                nodes[path] = this.autoMerge(node);
            }
            else {
                node.common = {
                    revision: revision,
                    timestamp: this.now()
                };
                if (action === 'put') {
                    node.common.body = node.push.body;
                    node.common.contentType = node.push.contentType;
                    if ((0, util_1.equal)(node.local.body, node.push.body) &&
                        node.local.contentType === node.push.contentType) {
                        delete node.local;
                    }
                    delete node.push;
                }
                else if (action === 'delete') {
                    if (node.local.body === false) { // No new local changes since push; flush it.
                        nodes[path] = undefined;
                    }
                    else {
                        delete node.push;
                    }
                }
            }
            yield this.rs.local.setNodes(this.flush(nodes));
        });
    }
    /**
     * Remove push item from cached nodes that failed to sync
     */
    dealWithFailure(path) {
        return __awaiter(this, void 0, void 0, function* () {
            const nodes = yield this.rs.local.getNodes([path]);
            if (nodes[path]) {
                delete nodes[path].push;
                return this.rs.local.setNodes(this.flush(nodes));
            }
        });
    }
    interpretStatus(statusCode) {
        const status = {
            statusCode: statusCode,
            successful: undefined,
            conflict: undefined,
            unAuth: undefined,
            notFound: undefined,
            changed: undefined,
            networkProblems: undefined
        };
        if (typeof statusCode === 'string' &&
            (statusCode === 'offline' || statusCode === 'timeout')) {
            status.successful = false;
            status.networkProblems = true;
            return status;
        }
        else if (typeof statusCode === 'number') {
            const series = Math.floor(statusCode / 100);
            status.successful = (series === 2 ||
                statusCode === 304 ||
                statusCode === 412 ||
                statusCode === 404),
                status.conflict = (statusCode === 412);
            status.unAuth = ((statusCode === 401 && this.rs.remote.token !== authorize_1.default.IMPLIED_FAKE_TOKEN) ||
                statusCode === 402 ||
                statusCode === 403);
            status.notFound = (statusCode === 404);
            status.changed = (statusCode !== 304);
            return status;
        }
    }
    /**
     * Handle successful GET request
     */
    handleGetResponse(path, status, bodyOrItemsMap, contentType, revision) {
        return __awaiter(this, void 0, void 0, function* () {
            if (status.notFound) {
                bodyOrItemsMap = (0, util_1.isFolder)(path) ? {} : false;
            }
            if (status.changed) {
                const data = yield this.completeFetch(path, bodyOrItemsMap, contentType, revision);
                if ((0, util_1.isFolder)(path)) {
                    if (this.corruptServerItemsMap(bodyOrItemsMap)) {
                        (0, log_1.default)('[Sync] WARNING: Discarding corrupt folder description from server for ' + path);
                        return false;
                    }
                    yield this.markChildren(path, bodyOrItemsMap, data.toBeSaved, data.missingChildren);
                }
                else {
                    yield this.rs.local.setNodes(this.flush(data.toBeSaved));
                }
            }
            else {
                yield this.updateCommonTimestamp(path, revision);
            }
            return true;
        });
    }
    /**
     * Handle response of executed request
     */
    handleResponse(path, action, r) {
        return __awaiter(this, void 0, void 0, function* () {
            const status = this.interpretStatus(r.statusCode);
            if (status.successful) {
                if (action === 'get') {
                    return this.handleGetResponse(path, status, r.body, r.contentType, r.revision);
                }
                else if (action === 'put' || action === 'delete') {
                    return this.completePush(path, action, status.conflict, r.revision).then(function () {
                        return true;
                    });
                }
                else {
                    throw new Error(`cannot handle response for unknown action ${action}`);
                }
            }
            else {
                // Unsuccessful
                let error;
                if (status.unAuth) {
                    error = new unauthorized_error_1.default();
                }
                else if (status.networkProblems) {
                    error = new sync_error_1.default('Network request failed.');
                }
                else {
                    error = new Error('HTTP response code ' + status.statusCode + ' received.');
                }
                return this.dealWithFailure(path).then(() => {
                    this.rs._emit('error', error);
                    throw error;
                });
            }
        });
    }
    /**
     * Execute/finish running tasks, one at a time
     */
    finishTask(task_1) {
        return __awaiter(this, arguments, void 0, function* (task, queueTask = true) {
            if (task.action === undefined) {
                delete this._running[task.path];
                return;
            }
            if (queueTask) {
                (0, log_1.default)("[Sync] queue finished task:", task.path);
                this._finishedTasks.push(task);
                if (this._finishedTasks.length > 1) {
                    (0, log_1.default)("[Sync] delaying finished task:", task.path);
                    return;
                }
            }
            (0, log_1.default)("[Sync] run task:", task.path);
            let res;
            try {
                res = yield task.promise;
            }
            catch (err) {
                (0, log_1.default)('[Sync] wire client rejects its promise', task.path, task.action, err);
                res = { statusCode: 'offline' };
            }
            try {
                const completed = yield this.handleResponse(task.path, task.action, res);
                this.finishSuccessfulTask(task, completed);
            }
            catch (err) {
                this.finishUnsuccessfulTask(task, err);
            }
        });
    }
    finishSuccessfulTask(task, completed) {
        return __awaiter(this, void 0, void 0, function* () {
            this._finishedTasks.shift();
            delete this._timeStarted[task.path];
            delete this._running[task.path];
            if (completed) {
                if (this._tasks[task.path]) {
                    for (let i = 0; i < this._tasks[task.path].length; i++) {
                        this._tasks[task.path][i]();
                    }
                    delete this._tasks[task.path];
                }
            }
            this.rs._emit('sync-req-done', {
                tasksRemaining: Object.keys(this._tasks).length
            });
            if (this._finishedTasks.length > 0) {
                yield this.finishTask(this._finishedTasks[0], false);
                return;
            }
            yield this.collectTasks(false).then(() => {
                // See if there are any more tasks that are not refresh tasks
                if (!this.hasTasks() || this.stopped) {
                    if (!this.done) {
                        this.done = true;
                    }
                    this.rs._emit('sync-done', { completed: true });
                }
                else {
                    // Use a 10ms timeout to let the JavaScript runtime catch its breath
                    // (and hopefully force an IndexedDB auto-commit?), and also to cause
                    // the threads to get staggered and get a good spread over time:
                    setTimeout(() => { this.doTasks(); }, 10);
                }
            });
        });
    }
    finishUnsuccessfulTask(task, err) {
        return __awaiter(this, void 0, void 0, function* () {
            (0, log_1.default)('[Sync]', err.message);
            this._finishedTasks.shift();
            delete this._timeStarted[task.path];
            delete this._running[task.path];
            this.rs._emit('sync-req-done', {
                tasksRemaining: Object.keys(this._tasks).length
            });
            if (this._finishedTasks.length > 0) {
                yield this.finishTask(this._finishedTasks[0], false);
                return;
            }
            if (!this.done) {
                this.done = true;
                this.rs._emit('sync-done', { completed: false });
            }
        });
    }
    /**
     * Determine how many tasks we want to have
     */
    tasksWanted() {
        if (!this.rs.remote.connected) {
            // Nothing to sync if no remote connected
            return 0;
        }
        if (this.rs.remote.online) {
            // Run as many tasks as threads are available/configured
            return this.numThreads;
        }
        else {
            // Only run 1 task when we're offline
            return 1;
        }
    }
    /**
     * Check if more tasks can be queued, and start running
     * tasks
     *
     * @returns {Boolean} `true` when all tasks have been started or
     *                    there's nothing to do, `false` if we could
     *                    or want to run more
     */
    doTasks() {
        const numToHave = this.tasksWanted();
        const numToAdd = numToHave - Object.keys(this._running).length;
        if (numToAdd <= 0) {
            return true;
        }
        // `this.done` is `true` for immediate sync and `false` for
        // periodic sync
        if (this.hasTasks() && !this.done) {
            this.rs._emit('sync-started');
        }
        let numAdded = 0, path;
        for (path in this._tasks) {
            if (!this._running[path]) {
                this._timeStarted[path] = this.now();
                this._running[path] = this.doTask(path).then(this.finishTask.bind(this));
                numAdded++;
                if (numAdded >= numToAdd) {
                    break;
                }
            }
        }
        return (numAdded >= numToAdd);
    }
    /**
     * Collect any potential sync tasks if none are queued
     */
    collectTasks() {
        return __awaiter(this, arguments, void 0, function* (alsoCheckRefresh = true) {
            if (this.hasTasks() || this.stopped) {
                return;
            }
            const numDiffs = yield this.collectDiffTasks();
            if (numDiffs > 0) {
                return;
            }
            if (alsoCheckRefresh) {
                return this.collectRefreshTasks();
            }
        });
    }
    /**
     * Add a sync task for the given path
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    addTask(path, cb) {
        if (!this._tasks[path]) {
            this._tasks[path] = [];
        }
        if (typeof (cb) === 'function') {
            this._tasks[path].push(cb);
        }
    }
    /**
     * Start a sync procedure
     */
    sync() {
        return __awaiter(this, void 0, void 0, function* () {
            this.done = false;
            if (!this.doTasks()) {
                try {
                    yield this.collectTasks();
                }
                catch (e) {
                    (0, log_1.default)('[Sync] Sync error', e);
                    throw new Error('Local cache unavailable');
                }
                ;
                this.doTasks();
            }
        });
    }
    static _rs_init(remoteStorage) {
        setupSync = function () {
            // if (!config.cache) return false
            const env = new env_1.default();
            if (env.isBrowser()) {
                handleVisibility(env, remoteStorage);
            }
            if (!remoteStorage.sync) {
                // Call this now that all other modules are also ready:
                remoteStorage.sync = new Sync(remoteStorage);
                if (remoteStorage.syncStopped) {
                    (0, log_1.default)('[Sync] Initializing with sync stopped');
                    remoteStorage.sync.stopped = true;
                    delete remoteStorage.syncStopped;
                }
            }
            remoteStorage.setupSyncCycle();
        };
        syncOnConnect = function () {
            remoteStorage.removeEventListener('connected', syncOnConnect);
            remoteStorage.startSync();
        };
        remoteStorage.on('ready', setupSync);
        remoteStorage.on('connected', syncOnConnect);
    }
    static _rs_cleanup(remoteStorage) {
        remoteStorage.stopSync();
        remoteStorage.removeEventListener('ready', setupSync);
        remoteStorage.removeEventListener('connected', syncOnConnect);
        remoteStorage.sync = undefined;
        delete remoteStorage.sync;
    }
}
exports.Sync = Sync;
(0, util_1.applyMixins)(Sync, [eventhandling_1.default]);
exports.default = Sync;
//# sourceMappingURL=sync.js.map