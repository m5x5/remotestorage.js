// The entry file of the WebAssembly module for this migration sandbox.
// Import one simple module to start migration while keeping build green.
import config from './config';
import SchemaNotFound from './schema-not-found-error';
import SyncError from './sync-error';
import UnauthorizedError from './unauthorized-error';
import EventHandling from './eventhandling';
import Access from './access';
import Types from './types';
import { JsonSchema } from './interfaces/json_schema';

export function load(): void {
  console.log('load(): entering');
  // Touch an imported value to keep it in the build without side effects.
  const enableCache: bool = config.cache;
  if (enableCache) {
    // no-op branch to reference the variable
  }
  // Construct and immediately drop an instance to make sure class compiles
  const _e = new SchemaNotFound("__probe__");
  if (_e && enableCache) {
    // no-op
  }
  const _s = new SyncError("noop");
  if (_s && !enableCache) {
    // no-op
  }
  const _u = new UnauthorizedError();
  if (_u) {
    // no-op
  }
  // Instantiate a simple EventHandling to ensure it compiles
  const eh = new EventHandling();
  eh.addEvents(["ready", "connected"]);
  eh.on("ready", (): void => {});
  eh.on("connected", (): void => {});
  eh._emit("ready");
  console.log('load(): after events');
  // Create Access and exercise minimal behavior
  const access = new Access();
  access.claim('pictures', 'rw');
  access.claim('contacts', 'r');
  const _sp = access.scopeParameter;
  if (_sp.length > 0) {}
  // Touch Types singleton
  const aliasResolved = Types.resolveAlias('contacts/card');
  if (aliasResolved.length >= 0) {}
  console.log('load(): after resolveAlias');
  // Minimal schema validate example
  const person = new Map<string, string>();
  person.set('name', 'Max');
  const schema = new JsonSchema();
  schema.typeName = 'object';
  schema.requiredKeys.push('name');
  const ok = Types.validateObject(schema, person);
  if (!ok) {
    console.log('load(): schema validation failed');
    throw new Error('schema validation failed');
  }
}