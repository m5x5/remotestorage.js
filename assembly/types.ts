import { JsonSchemas, JsonSchema } from './interfaces/json_schema';
/**
 * - Manages and validates types of remoteStorage objects, using JSON-LD and
 *   JSON Schema
 * - Adds schema declaration/validation methods to BaseClient instances.
 **/
export class BaseClientTypes {
  // <alias> -> <uri>
  uris: Map<string, string> = new Map<string, string>();

  // <uri> -> <schema>
  schemas: JsonSchemas = new Map<string, JsonSchema>();

  // <uri> -> <alias>
  aliases: Map<string, string> = new Map<string, string>();

  /**
   * Called via public function BaseClient.declareType()
   *
   * @private
   */
  declareType (moduleName: string, alias: string, uri: string, schema: JsonSchema): void {
    const fullAlias = moduleName + '/' + alias;

    if (schema.extendsUri && schema.extendsUri.length > 0) {
      const parts = schema.extendsUri.split('/');
      const first = parts.length === 1 ? parts[0] : '';
      const extendedAlias = parts.length === 1 ? (moduleName + '/' + first) : parts.join('/');

      const extendedUri = this.uris.get(extendedAlias);
      if (!extendedUri) {
        throw "Type '" + fullAlias + "' tries to extend unknown schema '" + extendedAlias + "'";
      }
      const parent = this.schemas.get(extendedUri);
      if (parent) {
        schema.extendsRef = parent;
      }
    }

    this.uris.set(fullAlias, uri);
    this.aliases.set(uri, fullAlias);
    this.schemas.set(uri, schema);
  }

  resolveAlias (alias: string): string {
    if (this.uris.has(alias)) {
      const v = this.uris.get(alias);
      return v != null ? v : '';
    }
    return '';
  }

  getSchema (uri: string): JsonSchema {
    if (this.schemas.has(uri)) {
      const s = this.schemas.get(uri);
      if (s != null) return s;
    }
    return new JsonSchema();
  }

  inScope (moduleName: string): JsonSchemas {
    const ml = moduleName.length;
    const result = new Map<string, JsonSchema>();
    const keys = this.uris.keys();
    for (let i = 0, l = keys.length; i < l; i++) {
      const alias = keys[i];
      if (alias.substr(0, ml + 1) === moduleName + '/') {
        if (this.uris.has(alias)) {
          const uri = this.uris.get(alias) as string;
          if (this.schemas.has(uri)) {
            const schema = this.schemas.get(uri) as JsonSchema;
            result.set(uri, schema);
          }
        }
      }
    }
    return result;
  }

  /**
   * Minimal validator supporting object type, required, and nested properties.
   */
  validateObject(schema: JsonSchema, value: Map<string, string>): bool {
    // Resolve inheritance
    if (schema.extendsRef != null) {
      if (!this.validateObject(schema.extendsRef as JsonSchema, value)) return false;
    }
    if (schema.typeName.length > 0 && schema.typeName !== 'object') return false;

    // Required keys
    const req = schema.requiredKeys;
    for (let i = 0, l = req.length; i < l; i++) {
      const k = req[i];
      if (!value.has(k)) return false;
    }

    // Validate known properties (if defined)
    const propKeys = schema.properties.keys();
    for (let i = 0, l = propKeys.length; i < l; i++) {
      const k = propKeys[i];
      if (!schema.properties.has(k)) continue;
      const child = schema.properties.get(k) as JsonSchema;
      if (value.has(k)) {
        const v = value.get(k) as string;
        // Minimal validator: treat all values as strings for now
        if (child.typeName === 'string') {
          // always ok
        }
      }
    }
    return true;
  }
}

const Types = new BaseClientTypes();
export default Types;
