"use strict";
class SyncError extends Error {
    constructor(originalError) {
        super();
        this.name = 'SyncError';
        this.message = 'Sync failed: ';
        if (typeof originalError === 'string') {
            this.message += originalError;
        }
        else {
            this.message += originalError.message;
            this.stack = originalError.stack;
            this.originalError = originalError;
        }
    }
}
module.exports = SyncError;
//# sourceMappingURL=sync-error.js.map