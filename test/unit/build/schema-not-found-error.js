"use strict";
class SchemaNotFound extends Error {
    constructor(uri) {
        super();
        const error = new Error("Schema not found: " + uri);
        error.name = "SchemaNotFound";
        return error;
    }
}
module.exports = SchemaNotFound;
//# sourceMappingURL=schema-not-found-error.js.map