const defaults = {
  400: "INVALID_INPUT",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  503: "UNAVAILABLE",
};
export class ServiceError extends Error {
  constructor(status, message, code = defaults[status] ?? "INTERNAL_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function conflict(code, message) {
  throw new ServiceError(409, message, code);
}

export function notFound() {
  throw new ServiceError(404, "Resource not found");
}
