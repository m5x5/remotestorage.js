"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventHandling = void 0;
const log_1 = __importDefault(require("./log"));
class EventHandling {
    /**
     * Register event names
     *
     * TODO see if necessary, or can be done on the fly in addEventListener
     *
     * @internal
     */
    addEvents(additionalEvents) {
        additionalEvents.forEach(evName => this._addEvent(evName));
    }
    /**
     * Install an event handler for the given event name
     *
     * Usually called via [`on()`](#on)
     */
    addEventListener(eventName, handler) {
        // Check type for public consumption of API
        if (typeof (eventName) !== 'string') {
            throw new Error('Argument eventName should be a string');
        }
        if (typeof (handler) !== 'function') {
            throw new Error('Argument handler should be a function');
        }
        (0, log_1.default)('[EventHandling] Adding event listener', eventName);
        this._validateEvent(eventName);
        this._handlers[eventName].push(handler);
    }
    /**
     * Register an event handler for the given event name
     *
     * Alias for {@link addEventListener}
     *
     * @param eventName - Name of the event
     * @param handler - Function to handle the event
     *
     * @example
     * remoteStorage.on('connected', function() {
     *   console.log('storage account has been connected');
     * });
     */
    on(eventName, handler) {
        return this.addEventListener(eventName, handler);
    }
    /**
     * Remove a previously installed event handler
     */
    removeEventListener(eventName, handler) {
        this._validateEvent(eventName);
        const hl = this._handlers[eventName].length;
        for (let i = 0; i < hl; i++) {
            if (this._handlers[eventName][i] === handler) {
                this._handlers[eventName].splice(i, 1);
                return;
            }
        }
    }
    /**
     * @internal
     */
    _emit(eventName, ...args) {
        this._validateEvent(eventName);
        this._handlers[eventName].slice().forEach((handler) => {
            handler(...args);
        });
    }
    /**
     * @internal
     */
    _validateEvent(eventName) {
        if (!(eventName in this._handlers)) {
            throw new Error("Unknown event: " + eventName);
        }
    }
    /**
     * @internal
     */
    _delegateEvent(eventName, target) {
        target.on(eventName, (event) => {
            this._emit(eventName, event);
        });
    }
    /**
     * @internal
     */
    _addEvent(eventName) {
        if (typeof this._handlers === 'undefined') {
            this._handlers = {};
        }
        this._handlers[eventName] = [];
    }
}
exports.EventHandling = EventHandling;
exports.default = EventHandling;
//# sourceMappingURL=eventhandling.js.map