// Minimal JSON Schema representation compatible with AssemblyScript.
// Extend as needed during migration without external dependencies.

export class JsonSchema {
  // When a schema extends another, store its URI here until resolved
  extendsUri: string;
  // Resolved reference to the parent schema if available
  extendsRef: JsonSchema | null;
  // Basic type name: 'object' | 'string' | 'number' | 'boolean'
  typeName: string;
  // Required keys for object type
  requiredKeys: Array<string>;
  // Property schemas for object type
  properties: Map<string, JsonSchema>;

  constructor(extendsUri: string = "") {
    this.extendsUri = extendsUri;
    this.extendsRef = null;
    this.typeName = "";
    this.requiredKeys = new Array<string>();
    this.properties = new Map<string, JsonSchema>();
  }
}

export type JsonSchemas = Map<string, JsonSchema>;
