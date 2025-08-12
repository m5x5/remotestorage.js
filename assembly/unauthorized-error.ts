class UnauthorizedError extends Error {
  code: string;

  constructor(message: string = 'App authorization expired or revoked.', code: string = '') {
    super(message);
    this.name = 'Unauthorized';
    this.code = code;
  }
}

export default UnauthorizedError;
