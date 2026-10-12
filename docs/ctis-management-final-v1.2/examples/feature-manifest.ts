/** DESIGN EXAMPLE ONLY: target for src/config/navigation.ts in CTIS Hub. */
export type PermissionCode = `${string}:${'read' | 'create' | 'update' | 'delete' | 'manage' | 'test' | 'sync'}`;
export type IconKey =
  | 'dashboard' | 'stakeholders' | 'calendar' | 'documents'
  | 'finance' | 'server' | 'reports' | 'settings' | 'plug';

export type NavItem =
  | { kind: 'link'; id: string; label: string; href: `/${string}`; icon: IconKey; permission: PermissionCode; featureFlag?: string }
  | { kind: 'group'; id: string; label: string; icon: IconKey; children: Array<{ id: string; label: string; href: `/${string}`; permission: PermissionCode; featureFlag?: string }> }
  | { kind: 'hidden'; id: string; href: `/${string}`; permission: PermissionCode };

export type FeatureManifest = {
  id: string;
  owner: string;
  description: string;
  version: string;
  permissions: PermissionCode[];
  routes: string[];
  nav?: NavItem;
  apiTags: string[];
  eventTypes?: string[];
  docs: string[];
};

// Stakeholder: *direct link* to table; its profile is intentionally not in sidebar.
export const stakeholdersManifest: FeatureManifest = {
  id: 'stakeholders', owner: 'CTIS Stakeholder Team', version: '1.0.0',
  description: 'Stakeholder register with detail tabs and integrated IP/whitelist view',
  permissions: ['stakeholders:read', 'stakeholders:create', 'stakeholders:update'],
  routes: ['/stakeholders', '/stakeholders/[id]'],
  nav: { kind: 'link', id: 'stakeholders', label: 'Stakeholder', href: '/stakeholders', icon: 'stakeholders', permission: 'stakeholders:read' },
  apiTags: ['Stakeholders', 'StakeholderSecurity'],
  docs: ['STAKEHOLDER_TABLE_SPEC.md'],
};

export const adminNav: NavItem = {
  kind: 'group', id: 'admin', label: 'Administrasi', icon: 'settings',
  children: [
    { id: 'admin.users', label: 'Pengguna & Role', href: '/admin/users', permission: 'users:read' },
    { id: 'admin.integrations', label: 'Integrasi & Otomasi', href: '/admin/integrations', permission: 'integrations:read' },
    { id: 'admin.audit', label: 'Audit Log', href: '/admin/audit', permission: 'audit:read' },
  ],
};

// Rendering MUST filter by actual server-derived permissions and feature flags.
// Server API independently reauthorizes every read/write.
