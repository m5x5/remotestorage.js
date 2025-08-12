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
const log_1 = __importDefault(require("./log"));
function shareFirst(path) {
    return (this.backend === 'dropbox' &&
        !!path.match(/^\/public\/.*[^\/]$/));
}
function defaultMaxAge(context) {
    if ((typeof context.remote === 'object') &&
        context.remote.connected && context.remote.online) {
        return 2 * context.getSyncInterval();
    }
    else {
        (0, log_1.default)('Not setting default maxAge, because remote is offline or not connected');
        return false;
    }
}
const SyncedGetPutDelete = {
    get: function (path, maxAge) {
        if (!this.local) {
            return this.remote.get(path);
        }
        else {
            if (typeof maxAge === 'undefined') {
                maxAge = defaultMaxAge(this);
            }
            else if (typeof maxAge !== 'number' && maxAge !== false) {
                return Promise.reject(`Argument 'maxAge' must be 'false' or a number`);
            }
            return this.local.get(path, maxAge, this.sync.queueGetRequest.bind(this.sync));
        }
    },
    put: function (path, body, contentType) {
        if (shareFirst.bind(this)(path)) {
            return SyncedGetPutDelete._wrapBusyDone.call(this, this.remote.put(path, body, contentType));
        }
        else if (this.local) {
            return this.local.put(path, body, contentType);
        }
        else {
            return SyncedGetPutDelete._wrapBusyDone.call(this, this.remote.put(path, body, contentType));
        }
    },
    'delete': function (path, remoteConnected) {
        if (this.local) {
            return this.local.delete(path, remoteConnected);
        }
        else {
            return SyncedGetPutDelete._wrapBusyDone.call(this, this.remote.delete(path, remoteConnected));
        }
    },
    _wrapBusyDone: function (result) {
        return __awaiter(this, void 0, void 0, function* () {
            this._emit('wire-busy');
            return result.then((r) => {
                this._emit('wire-done', { success: true });
                return Promise.resolve(r);
            }, (err) => {
                this._emit('wire-done', { success: false });
                return Promise.reject(err);
            });
        });
    }
};
module.exports = SyncedGetPutDelete;
//# sourceMappingURL=syncedgetputdelete.js.map