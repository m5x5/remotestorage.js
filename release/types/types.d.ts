import { JsonSchemas, JsonSchema } from './interfaces/json_schema';
/**
 * - Manages and validates types of remoteStorage objects, using JSON-LD and
 *   JSON Schema
 * - Adds schema declaration/validation methods to BaseClient instances.
 **/
export declare class BaseClientTypes {
    uris: Map<string, string>;
    schemas: JsonSchemas;
    aliases: Map<string, string>;
    /**
     * Called via public function BaseClient.declareType()
     *
     * @private
     */
    declareType(moduleName: string, alias: string, uri: string, schema: JsonSchema): void;
    resolveAlias(alias: string): string;
    getSchema(uri: string): JsonSchema;
    inScope(moduleName: string): JsonSchemas;
    /**
     * Minimal validator supporting object type, required, and nested properties.
     */
    validateObject(schema: JsonSchema, value: Map<string, string>): bool;
}
declare const Types: BaseClientTypes;
export default Types;
//# sourceMappingURL=types.d.ts.map