class SchemaNotFound extends Error {
  constructor(uri: string) {
    super("Schema not found: " + uri);
    this.name = "SchemaNotFound";
  }
}

export default SchemaNotFound;
