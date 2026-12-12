-- Starter catalogue. Prices are NULL on purpose: the owner sets real prices in the admin panel.
-- Products without a price show "Price on request" and a WhatsApp button instead of Add to cart.

INSERT IGNORE INTO categories (slug, name, sort_order) VALUES
  ('phones', 'Phones', 1),
  ('laptops', 'Laptops', 2),
  ('tablets', 'Tablets', 3),
  ('printers', 'Printers & consumables', 4),
  ('accessories', 'Accessories', 5),
  ('smartwatches', 'Smartwatches', 6),
  ('starlink', 'Starlink', 7),
  ('desktops', 'Custom desktops', 8);

INSERT IGNORE INTO products (slug, name, brand, category_id, item_condition, storage, description, specs, stock, is_featured, is_deal) VALUES
  ('iphone-13-pro-max-256gb', 'iPhone 13 Pro Max', 'Apple', (SELECT id FROM categories WHERE slug='phones'), 'pre-owned', '256GB',
   'Checked by our technicians before sale. Comes with a 1-month DrFix warranty.',
   'Display: 6.7" Super Retina XDR, 120Hz\nChip: A15 Bionic\nCameras: Triple 12MP rear\nBattery health: [BATTERY %]', 1, 1, 1),
  ('iphone-14-128gb', 'iPhone 14', 'Apple', (SELECT id FROM categories WHERE slug='phones'), 'new', '128GB', 'Brand new, sealed.', 'Display: 6.1" Super Retina XDR\nChip: A15 Bionic', 1, 1, 0),
  ('galaxy-s22-ultra-256gb', 'Samsung Galaxy S22 Ultra', 'Samsung', (SELECT id FROM categories WHERE slug='phones'), 'pre-owned', '256GB', 'Checked by our technicians. 1-month DrFix warranty.', 'Display: 6.8" Dynamic AMOLED 2X\nS Pen included', 1, 0, 1),
  ('galaxy-a54-128gb', 'Samsung Galaxy A54', 'Samsung', (SELECT id FROM categories WHERE slug='phones'), 'new', '128GB', 'Brand new, sealed.', '', 1, 0, 0),
  ('tecno-camon-20-pro-256gb', 'Tecno Camon 20 Pro', 'Tecno', (SELECT id FROM categories WHERE slug='phones'), 'new', '256GB', 'Brand new, sealed.', '', 1, 0, 0),
  ('infinix-note-30-128gb', 'Infinix Note 30', 'Infinix', (SELECT id FROM categories WHERE slug='phones'), 'new', '128GB', 'Brand new, sealed.', '', 1, 0, 0),
  ('hp-elitebook-840-g8', 'HP EliteBook 840 G8', 'HP', (SELECT id FROM categories WHERE slug='laptops'), 'new', '512GB', 'Business laptop, brand new.', '', 1, 1, 1),
  ('macbook-air-m1', 'MacBook Air M1 13"', 'Apple', (SELECT id FROM categories WHERE slug='laptops'), 'pre-owned', '256GB', 'Checked by our technicians. 1-month DrFix warranty.', '', 1, 0, 1),
  ('lenovo-ideapad-slim-5', 'Lenovo IdeaPad Slim 5', 'Lenovo', (SELECT id FROM categories WHERE slug='laptops'), 'new', '512GB', 'Brand new.', '', 1, 1, 0),
  ('ipad-air-5-64gb', 'iPad Air (5th gen)', 'Apple', (SELECT id FROM categories WHERE slug='tablets'), 'pre-owned', '64GB', 'Checked by our technicians. 1-month DrFix warranty.', '', 1, 1, 0),
  ('hp-85a-toner', 'HP 85A toner cartridge', 'HP', (SELECT id FROM categories WHERE slug='printers'), 'new', '', 'Original HP LaserJet toner.', '', 5, 1, 0),
  ('usb-c-20w-charger', '20W USB-C fast charger', 'Apple', (SELECT id FROM categories WHERE slug='accessories'), 'new', '', 'Fast charger for iPhone and iPad.', '', 10, 0, 0),
  ('apple-watch-se-44mm', 'Apple Watch SE 44mm', 'Apple', (SELECT id FROM categories WHERE slug='smartwatches'), 'new', '', 'Brand new.', '', 1, 0, 1),
  ('starlink-standard-kit', 'Starlink Standard Kit', 'Starlink', (SELECT id FROM categories WHERE slug='starlink'), 'new', '', 'Buy the kit and we install it anywhere in Nigeria.', '', 1, 1, 0);

INSERT IGNORE INTO settings (name, value) VALUES
  ('delivery_fee', '0'),
  ('returns_policy', '[RETURNS POLICY]'),
  ('delivery_info', '[DELIVERY TIMES AND FEES]'),
  ('shop_address', '[SHOP ADDRESS]');
