// A typed error that the Express error handler turns into a clean JSON response.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = (what) => new AppError(404, "NOT_FOUND", `${what} not found`);
export const badRequest = (msg) => new AppError(400, "BAD_REQUEST", msg);
