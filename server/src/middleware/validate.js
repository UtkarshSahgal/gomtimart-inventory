// Parses req.body / req.query / req.params with Zod and stores the clean result in req.valid.
// Express 5 makes req.query read-only, so parsed values live on req.valid instead.
function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    for (const part of ['body', 'query', 'params']) {
      if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
    }
    next();
  };
}

module.exports = { validate };
