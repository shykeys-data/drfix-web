// Payment and stock safety (from the architecture review).
exports.up = async (db) => {
  // Orders that need a human: e.g. paid but not enough stock left to fulfil.
  await db.addColumn('orders', 'needs_attention', 'TINYINT(1) NOT NULL DEFAULT 0');
  await db.addColumn('orders', 'attention_reason', 'VARCHAR(255) NULL');
  // Whether this order's items have been taken out of stock (so a cancel knows whether to put them back).
  await db.addColumn('orders', 'stock_taken', 'TINYINT(1) NOT NULL DEFAULT 0');
  await db.exec("UPDATE orders SET stock_taken = 1 WHERE status IN ('paid','processing','shipped','completed')");

  // One Paystack reference can only ever belong to one order.
  await db.addIndex('orders', 'uq_orders_paystack_ref', 'paystack_reference', { unique: true });
  await db.addIndex('orders', 'idx_orders_created', 'created_at');
  await db.addIndex('orders', 'idx_orders_paid', 'paid_at');
  await db.addIndex('orders', 'idx_orders_phone', 'phone');
  await db.addIndex('orders', 'idx_orders_attention', 'needs_attention');

  // Every payment notification is recorded once; a replayed webhook finds its row already there and is ignored.
  await db.exec(`CREATE TABLE IF NOT EXISTS payment_events (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider VARCHAR(20) NOT NULL DEFAULT 'paystack',
    reference VARCHAR(100) NOT NULL,
    event VARCHAR(60) NOT NULL,
    order_id INT UNSIGNED NULL,
    amount BIGINT NULL,
    outcome VARCHAR(40) NOT NULL DEFAULT 'received',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payment_event (provider, reference, event),
    INDEX idx_payment_events_order (order_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
};
