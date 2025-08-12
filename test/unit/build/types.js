"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BaseClientTypes = void 0;
/**
 * - Manages and validates types of remoteStorage objects, using JSON-LD and
 *   JSON Schema
 * - Adds schema declaration/validation methods to BaseClient instances.
 **/
class BaseClientTypes {
    constructor() {
        /**
         * <alias> -> <uri>
         */
        this.uris = {};
        /**
         * Contains schema objects of all types known to the BaseClient instance
         *
         * <uri> -> <schema>
         */
        this.schemas = {};
        /**
         * <uri> -> <alias>
         */
        this.aliases = {};
    }
    /**
     * Called via public function BaseClient.declareType()
     *
     * @private
     */
    declare(moduleName, alias, uri, schema) {
        const fullAlias = moduleName + '/' + alias;
        if (schema.extends) {
            const parts = schema.extends.split('/');
            const extendedAlias = (parts.length === 1)
                ? moduleName + '/' + parts.shift()
                : parts.join('/');
            const extendedUri = this.uris[extendedAlias];
            if (!extendedUri) {
                throw "Type '" + fullAlias + "' tries to extend unknown schema '" + extendedAlias + "'";
            }
            schema.extends = this.schemas[extendedUri];
        }
        this.uris[fullAlias] = uri;
        this.aliases[uri] = fullAlias;
        this.schemas[uri] = schema;
    }
    resolveAlias(alias) {
        return this.uris[alias];
    }
    getSchema(uri) {
        return this.schemas[uri];
    }
    inScope(moduleName) {
        const ml = moduleName.length;
        const schemas = {};
        for (const alias in this.uris) {
            if (alias.substr(0, ml + 1) === moduleName + '/') {
                const uri = this.uris[alias];
                schemas[uri] = this.schemas[uri];
            }
        }
        return schemas;
    }
}
exports.BaseClientTypes = BaseClientTypes;
const Types = new BaseClientTypes();
exports.default = Types;
//# sourceMappingURL=types.js.map