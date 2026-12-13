// Back office: staff roles, cost prices, stock history, order and request timelines, audit log.
exports.up = async (db) => {
  // Staff accounts and roles. Existing accounts become owners.
  await db.addColumn('admins', 'name', "VARCHAR(120) NOT NULL DEFAULT ''");
  await db.addColumn('admins', 'role', "ENUM('owner','sales','technician') NOT NULL DEFAULT 'owner'");
  await db.addColumn('admins', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
  await db.addColumn('admins', 'last_login_at', 'DATETIME NULL');
  await db.addColumn('admins', 'token_version', 'INT UNSIGNED NOT NULL DEFAULT 0');
  await db.addColumn('admins', 'must_change_password', 'TINYINT(1) NOT NULL DEFAULT 0');
  await db.exec("UPDATE admins SET name = 'Owner' WHERE name = ''");

  // Products: stock code, cost price for profit, low-stock warning level, extra photos.
  await db.addColumn('products', 'sku', 'VARCHAR(60) NULL');
  await db.addIndex('products', 'uq_products_sku', 'sku', { unique: true });
  await db.addColumn('products', 'cost_price', 'INT UNSIGNED NULL');
  await db.addColumn('products', 'low_stock_at', 'INT UNSIGNED NOT NULL DEFAULT 1');
  await db.addColumn('products', 'gallery', 'TEXT NULL');
  await db.addIndex('products', 'idx_products_brand', 'brand');
  await db.addIndex('products', 'idx_products_stock', 'is_active, stock');

  // Cost of each sold line, captured when the order is paid, so profit stays right after cost prices change.
  await db.addColumn('order_items', 'unit_cost', 'INT UNSIGNED NULL');

  await db.addColumn('orders', 'admin_note', 'TEXT NULL');
  await db.addColumn('orders', 'cancelled_at', 'DATETIME NULL');
  await db.addColumn('orders', 'updated_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');

  await db.exec(`CREATE TABLE IF NOT EXISTS order_events (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id INT UNSIGNED NOT NULL,
    type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NULL,
    note VARCHAR(1000) NULL,
    admin_id INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_order_events_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    INDEX idx_order_events (order_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await db.exec(`INSERT INTO order_events (order_id, type, status, note, created_at)
    SELECT o.id, 'status', 'pending', 'Order placed', o.created_at FROM orders o
    WHERE NOT EXISTS (SELECT 1 FROM order_events e WHERE e.order_id = o.id)`);

  // Every change to stock, with the reason and who made it.
  await db.exec(`CREATE TABLE IF NOT EXISTS stock_movements (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    product_id INT UNSIGNED NOT NULL,
    change_qty INT NOT NULL,
    balance_after INT NOT NULL,
    reason ENUM('initial','restock','sale','in_store_sale','return','damaged','correction','cancelled_order','import') NOT NULL,
    note VARCHAR(255) NULL,
    unit_cost INT UNSIGNED NULL,
    order_id INT UNSIGNED NULL,
    admin_id INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_stock_moves_product FOREIGN KEY (product_id) REFERENCES products(id),
    INDEX idx_stock_moves_product (product_id, created_at),
    INDEX idx_stock_moves_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await db.exec(`INSERT INTO stock_movements (product_id, change_qty, balance_after, reason, note)
    SELECT p.id, p.stock, p.stock, 'initial', 'Opening balance' FROM products p
    WHERE NOT EXISTS (SELECT 1 FROM stock_movements m WHERE m.product_id = p.id)`);

  // Service requests: who is handling it, the quote, private notes and a timeline.
  await db.addColumn('service_requests', 'assigned_to', 'INT UNSIGNED NULL');
  await db.addColumn('service_requests', 'quoted_price', 'INT UNSIGNED NULL');
  await db.addColumn('service_requests', 'internal_note', 'TEXT NULL');
  await db.addColumn('service_requests', 'updated_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
  await db.addIndex('service_requests', 'idx_requests_assigned', 'assigned_to');
  await db.exec(`CREATE TABLE IF NOT EXISTS request_events (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    request_id INT UNSIGNED NOT NULL,
    type VARCHAR(20) NOT NULL,
    note VARCHAR(1000) NULL,
    admin_id INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_request_events FOREIGN KEY (request_id) REFERENCES service_requests(id) ON DELETE CASCADE,
    INDEX idx_request_events (request_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  // Who did what in the back office.
  await db.exec(`CREATE TABLE IF NOT EXISTS audit_log (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    admin_id INT UNSIGNED NULL,
    action VARCHAR(60) NOT NULL,
    entity VARCHAR(40) NULL,
    entity_id VARCHAR(40) NULL,
    details TEXT NULL,
    ip VARCHAR(45) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_entity (entity, entity_id),
    INDEX idx_audit_admin (admin_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
};
