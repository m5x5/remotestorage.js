export declare class JsonSchema {
    extendsUri: string;
    extendsRef: JsonSchema | null;
    typeName: string;
    requiredKeys: Array<string>;
    properties: Map<string, JsonSchema>;
    constructor(extendsUri?: string);
}
export type JsonSchemas = Map<string, JsonSchema>;
//# sourceMappingURL=json_schema.d.ts.map