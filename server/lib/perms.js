// What each staff role may do. The owner can do everything.
// sales: run the shop day to day, but can't see cost prices/profit, manage staff or change settings.
// technician: handles repair, Starlink and custom PC requests; can look products up.
const ROLES = ['owner', 'sales', 'technician'];

const GRANTS = {
  owner: ['*'],
  sales: [
    'dashboard', 'orders.view', 'orders.manage', 'customers', 'products.view', 'products.manage',
    'inventory', 'requests', 'reports'
  ],
  technician: ['requests', 'products.view']
};

function can(role, perm) {
  const g = GRANTS[role] || [];
  return g.includes('*') || g.includes(perm);
}

const ALL_PERMS = [
  'dashboard', 'orders.view', 'orders.manage', 'orders.cancel_paid', 'customers', 'products.view', 'products.manage',
  'inventory', 'requests', 'reports', 'costs', 'staff', 'settings', 'audit'
];
const permsFor = (role) => ALL_PERMS.filter((p) => can(role, p));

module.exports = { ROLES, can, permsFor };
