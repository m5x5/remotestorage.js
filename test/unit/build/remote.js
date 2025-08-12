"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RemoteBase = void 0;
const eventhandling_1 = __importDefault(require("./eventhandling"));
const util_1 = require("./util");
/**
 * The ancestor for WireClient, GoogleDrive & Dropbox
 */
class RemoteBase extends eventhandling_1.default {
    constructor(rs) {
        super();
        this.rs = rs;
        this.connected = false;
        // TODO: Should `online` be set true or false for all, here or in configure?
    }
    stopWaitingForToken() {
        if (!this.connected) {
            this._emit('not-connected');
        }
    }
    addQuotes(str) {
        if (typeof (str) !== 'string') {
            return str;
        }
        if (str === '*') {
            return '*';
        }
        return '"' + str + '"';
    }
    stripQuotes(str) {
        if (typeof (str) !== 'string') {
            return str;
        }
        return str.replace(/^["']|["']$/g, '');
    }
    isForbiddenRequestMethod(method, uri) {
        if (method === 'PUT' || method === 'DELETE') {
            return (0, util_1.isFolder)(uri);
        }
        else {
            return false;
        }
    }
}
exports.RemoteBase = RemoteBase;
//# sourceMappingURL=remote.js.map