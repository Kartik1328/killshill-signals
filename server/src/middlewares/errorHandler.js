function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const response = {
    success: false,
    message: err.message || 'Internal Server Error',
  };

  if (err.errors) {
    response.errors = err.errors;
  }

  if (process.env.NODE_ENV !== 'production') {
    response.stack = err.stack;
  }

  console.error(`[error] ${req.method} ${req.path} → ${statusCode}: ${err.message}`);
  res.status(statusCode).json(response);
}

module.exports = errorHandler;
