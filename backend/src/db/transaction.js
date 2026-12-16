export function runTransaction(db, operation) {
  return db.transaction(operation);
}
