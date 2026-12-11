// Mongoose plugin: documents can be inserted but never updated or deleted, through any Mongoose path.
// `label` names the collection in the error, e.g. "Visit records are append-only".
function appendOnly(schema, { label }) {
  const refuse = () => {
    throw new Error(`${label} are append-only`);
  };
  schema.pre(
    [
      'updateOne',
      'updateMany',
      'findOneAndUpdate',
      'findOneAndDelete',
      'findOneAndReplace',
      'replaceOne',
      'deleteMany',
    ],
    refuse,
  );
  // deleteOne is also a document method; block both forms
  schema.pre('deleteOne', { document: true, query: true }, refuse);
  schema.pre('bulkWrite', refuse);
  // Saving a new document is allowed; re-saving an edited one is not.
  schema.pre('save', function () {
    if (!this.isNew) refuse();
  });
}

module.exports = { appendOnly };
