"use strict";
class UnauthorizedError extends Error {
    constructor(message, options = {}) {
        super();
        this.name = 'Unauthorized';
        if (typeof message === 'undefined') {
            this.message = 'App authorization expired or revoked.';
        }
        else {
            this.message = message;
        }
        if (typeof options.code !== 'undefined') {
            this.code = options.code;
        }
        this.stack = (new Error()).stack;
    }
}
module.exports = UnauthorizedError;
//# sourceMappingURL=unauthorized-error.js.map