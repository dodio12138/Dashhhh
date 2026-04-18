function nowIso() {
  return new Date().toISOString();
}

function createErrorResponse(code, message, status = 400) {
  return {
    status,
    body: {
      error: {
        code,
        message,
        timestamp: nowIso(),
      },
    },
  };
}

module.exports = {
  nowIso,
  createErrorResponse,
};