"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
const eventhandling_1 = __importDefault(require("./eventhandling"));
const util_1 = require("./util");
class Env {
    constructor() {
        this.addEvents(["background", "foreground"]);
        this.mode = typeof (window) !== 'undefined' ? 'browser' : 'node';
        if (this.mode === 'browser') {
            this.setBrowserPrefixedNames();
            document.addEventListener(this.visibilityChangeEvent, this.setVisibility.bind(this), false);
            this.setVisibility();
        }
    }
    setBrowserPrefixedNames() {
        if (this.mode !== 'browser') {
            return;
        }
        if (typeof document.hidden !== "undefined") {
            this.hiddenProperty = "hidden";
            this.visibilityChangeEvent = "visibilitychange";
        }
        else if (typeof document["mozHidden"] !== "undefined") {
            this.hiddenProperty = "mozHidden";
            this.visibilityChangeEvent = "mozvisibilitychange";
        }
        else if (typeof document["msHidden"] !== "undefined") {
            this.hiddenProperty = "msHidden";
            this.visibilityChangeEvent = "msvisibilitychange";
        }
        else if (typeof document["webkitHidden"] !== "undefined") {
            this.hiddenProperty = "webkitHidden";
            this.visibilityChangeEvent = "webkitvisibilitychange";
        }
    }
    setVisibility() {
        if (document[this.hiddenProperty]) {
            this.goBackground();
        }
        else {
            this.goForeground();
        }
    }
    isBrowser() {
        return this.mode === "browser";
    }
    isNode() {
        return this.mode === "node";
    }
    goBackground() {
        this._emit("background");
    }
    goForeground() {
        this._emit("foreground");
    }
    static _rs_init( /* remoteStorage */) {
        return;
    }
    static _rs_cleanup( /* remoteStorage */) {
        return;
    }
}
(0, util_1.applyMixins)(Env, [eventhandling_1.default]);
module.exports = Env;
//# sourceMappingURL=env.js.map