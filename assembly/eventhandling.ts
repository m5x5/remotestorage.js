import log from './log';

export type EventHandler = () => void;

export class EventHandling {
  private _handlers: Map<string, Array<EventHandler>>;

  constructor() {
    this._handlers = new Map<string, Array<EventHandler>>();
  }

  /**
   * Register event names
   *
   * TODO see if necessary, or can be done on the fly in addEventListener
   *
   * @internal
   */
  addEvents(additionalEvents: string[]): void {
    for (let i = 0, l = additionalEvents.length; i < l; i++) {
      const evName = additionalEvents[i];
      this._addEvent(evName);
    }
  }

  /**
   * Install an event handler for the given event name
   *
   * Usually called via [`on()`](#on)
   */
  addEventListener (eventName: string, handler: EventHandler): void {
    // Check type for public consumption of API
    if (typeof (eventName) !== 'string') {
      throw new Error('Argument eventName should be a string');
    }
    if (typeof (handler) !== 'function') {
      throw new Error('Argument handler should be a function');
    }
    log('[EventHandling] Adding event listener: ' + eventName);
    this._validateEvent(eventName);
    const list = this._handlers.get(eventName);
    if (list) {
      list.push(handler);
    }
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
  on (eventName: string, handler: EventHandler): void {
    return this.addEventListener(eventName, handler);
  }

  /**
   * Remove a previously installed event handler
   */
  removeEventListener (eventName: string, handler: EventHandler): void {
    this._validateEvent(eventName);
    const list = this._handlers.get(eventName);
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      if (list[i] === handler) {
        list.splice(i, 1);
        return;
      }
    }
  }

  /**
   * @internal
   */
  _emit (eventName: string): void {
    this._validateEvent(eventName);
    const list = this._handlers.get(eventName);
    if (!list) return;
    const handlers = list.slice();
    for (let i = 0, l = handlers.length; i < l; i++) {
      const handler = handlers[i];
      handler();
    }
  }

  /**
   * @internal
   */
  _validateEvent (eventName: string): void {
    if (!this._handlers.has(eventName)) {
      throw new Error("Unknown event: " + eventName);
    }
  }

  /**
   * @internal
   */
  _delegateEvent (eventName: string, target: EventHandling): void {
    target.on(eventName, (): void => {
      this._emit(eventName);
    });
  }

  /**
   * @internal
   */
  _addEvent (eventName: string): void {
    if (!this._handlers.has(eventName)) {
      this._handlers.set(eventName, new Array<EventHandler>());
    }
  }
}

export default EventHandling;
