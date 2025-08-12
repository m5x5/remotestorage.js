class SyncError extends Error {
  originalMessage: string;

  constructor(originalMessage: string) {
    const message = 'Sync failed: ' + originalMessage;
    super(message);
    this.name = 'SyncError';
    this.originalMessage = originalMessage;
  }
}

export default SyncError;
