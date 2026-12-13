import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { LogoShield } from './LogoShield';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  BarChart3,
  Settings,
  LogOut,
  ClipboardList,
  PlusCircle,
  X,
  CreditCard,
  Crown,
  BadgeDollarSign,
  Banknote,
} from 'lucide-react';

const navigationGroups = [
  {
    label: 'Resumen',
    items: [{ name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Operación diaria',
    items: [
      { name: 'Ventas', href: '/ventas', icon: ShoppingCart },
      { name: 'Nueva venta', href: '/ventas/nueva', icon: PlusCircle },
      { name: 'Efectivo', href: '/efectivo', icon: Banknote },
      { name: 'Inventario', href: '/inventario', icon: ClipboardList },
      { name: 'Productos', href: '/productos', icon: Package },
      { name: 'Clientes', href: '/clientes', icon: Users },
    ],
  },
  {
    label: 'Seguimiento',
    items: [
      { name: 'Reportes', href: '/reportes', icon: BarChart3 },
      { name: 'Mi plan', href: '/mi-plan', icon: CreditCard },
    ],
  },
];

const superAdminNavigation = [
  { name: 'Usuarios', href: '/usuarios', icon: Settings },
  { name: 'Monetización', href: '/admin/monetizacion', icon: BadgeDollarSign },
];

export function Sidebar({ open = false, onClose }) {
  const { user, logout, isSuperAdmin } = useAuth();
  const { planName } = usePlan();
  const groups = isSuperAdmin
    ? [...navigationGroups, { label: 'Administración', items: superAdminNavigation }]
    : navigationGroups;
  const initials = user?.full_name
    ?.split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => name[0])
    .join('')
    .toUpperCase() || 'S';

  return (
    <aside
      id="sivep-main-navigation"
      className={`fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col border-r border-gray-200 bg-white transition-transform duration-300 ${
        open ? 'translate-x-0' : '-translate-x-full'
      } lg:translate-x-0`}
    >
      <div className="flex h-16 items-center justify-between border-b border-gray-200 px-4">
        <div className="flex items-center gap-3">
          <LogoShield className="size-10 shrink-0" />
          <div className="flex flex-col leading-tight">
            <span className="text-lg font-bold tracking-tight text-unal-primary">SIVEP</span>
            <span className="sidebar-brand-caption">Gestión agropecuaria</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-2 text-unal-secondary transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-unal-primary lg:hidden"
          aria-label="Cerrar menú"
        >
          <X className="size-5" strokeWidth={2} />
        </button>
      </div>

      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h2 className="nav-group-label">{group.label}</h2>
            <div className="flex flex-col gap-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.name}
                  to={item.href}
                  onClick={onClose}
                  className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
                >
                  <item.icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span>{item.name}</span>
                </NavLink>
              ))}
            </div>
          </section>
        ))}
      </nav>

      <div className="border-t border-gray-200 p-3">
        {planName && (
          <div className="px-2 pb-3">
            <span className="badge badge-info gap-1">
              <Crown className="size-3" aria-hidden="true" /> Plan {planName}
            </span>
          </div>
        )}
        <div className="mb-2 flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gray-100">
            <span className="text-xs font-semibold text-unal-secondary">{initials}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-unal-secondary">{user?.full_name}</p>
            <p className="truncate text-xs capitalize text-unal-secondary-light">
              {user?.role?.replace('_', ' ')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2 text-sm font-medium text-unal-secondary transition-colors hover:bg-gray-50 hover:text-unal-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-unal-primary"
        >
          <LogOut className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
