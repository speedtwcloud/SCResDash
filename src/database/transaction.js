// The write-transaction helper for the SQLite and MySQL connections.
//
// The outermost call takes the write lock before the action reads anything
// (BEGIN IMMEDIATE in SQLite, a named lock in MySQL), so a read/modify/write
// sequence cannot be interleaved with another writer. Statements the action runs
// on the same connection join the transaction, also after an await. A call made
// while a transaction is already open becomes a savepoint, so helpers that need a
// transaction can call one another. Keep network calls out of the action: the
// transaction holds the write lock until it ends.
function transaction(connection, action) {
  return connection.transaction(action);
}

function inTransaction(connection) {
  return connection.inTransaction;
}

module.exports = { transaction, inTransaction };
