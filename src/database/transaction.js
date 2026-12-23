// One write-transaction helper for the SQLite and MySQL connections.
//
// The outermost call takes the write lock before the action reads anything
// (BEGIN IMMEDIATE in SQLite, the named lock in MysqlDatabase.begin), so a
// read/modify/write sequence cannot be interleaved with another writer. A call
// made while a transaction is already open becomes a savepoint, so helpers that
// need a transaction can call one another. The action must be synchronous.
let sequence = 0;

function inTransaction(connection) {
  return connection.dialect === 'mysql' ? connection.inTransaction : connection.isTransaction;
}

function settle(result) {
  if (result && typeof result.then === 'function') {
    throw new TypeError('A database transaction action must be synchronous.');
  }
  return result;
}

function transaction(connection, action) {
  if (inTransaction(connection)) {
    const name = `dash_savepoint_${++sequence}`;
    connection.exec(`SAVEPOINT ${name}`);
    try {
      const result = settle(action());
      connection.exec(`RELEASE SAVEPOINT ${name}`);
      return result;
    } catch (error) {
      // A lost MySQL connection has already discarded the whole transaction.
      if (inTransaction(connection) && !connection.transactionLost) connection.exec(`ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`);
      throw error;
    }
  }
  connection.exec('BEGIN IMMEDIATE');
  try {
    const result = settle(action());
    connection.exec('COMMIT');
    return result;
  } catch (error) {
    if (inTransaction(connection)) {
      try {
        connection.exec('ROLLBACK');
      } catch {
        // Report the error that stopped the transaction, not the failed cleanup.
      }
    }
    throw error;
  }
}

module.exports = { transaction, inTransaction };
