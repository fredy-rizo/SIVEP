import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { LogoShield } from './LogoShield';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  FileText,
  BarChart3,
  Settings,
  LogOut,
  AlertTriangle,
  ClipboardList,
  PlusCircle,
  X,
  CreditCard,
  Crown,
  BadgeDollarSign,
  Banknote
} from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Ventas', href: '/ventas', icon: ShoppingCart },
  { name: 'Nueva Venta', href: '/ventas/nueva', icon: PlusCircle },
  { name: 'Efectivo', href: '/efectivo', icon: Banknote },
  { name: 'Productos', href: '/productos', icon: Package },
  { name: 'Clientes', href: '/clientes', icon: Users },
  { name: 'Inventario', href: '/inventario', icon: ClipboardList },
  { name: 'Reportes', href: '/reportes', icon: BarChart3 },
  { name: 'Mi plan', href: '/mi-plan', icon: CreditCard },
];

const superAdminNavigation = [
  { name: 'Usuarios', href: '/usuarios', icon: Settings },
  { name: 'Monetización', href: '/admin/monetizacion', icon: BadgeDollarSign }
];

export function Sidebar({ open = false, onClose }) {
  const { user, logout, isSuperAdmin } = useAuth();
  const { planName } = usePlan();

  const items = [...navigation];
  if (isSuperAdmin) {
    items.push(...superAdminNavigation);
  }

  return (
    <aside className={`
      fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-white border-r border-gray-200
      flex flex-col transition-transform duration-300
      ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0
    `}>
      <div className="flex items-center justify-between h-16 px-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <LogoShield className="w-10 h-10" />
          <span className="font-bold text-unal-primary text-lg">SIVEP</span>
        </div>
        <button
          onClick={onClose}
          className="lg:hidden p-2 rounded-lg hover:bg-gray-100 text-unal-secondary"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" strokeWidth={2.5} />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {items.map((item) => {
          return (
            <NavLink
              key={item.name}
              to={item.href}
              onClick={onClose}
              className={({ isActive: active }) => `
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                ${active
                  ? 'bg-unal-primary text-white'
                  : 'text-unal-secondary hover:bg-gray-100 hover:text-unal-primary'
                }
              `}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" strokeWidth={2.5} />
              {item.name}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-gray-200">
        {planName && (
          <div className="px-3 pb-3">
            <span className="badge badge-info gap-1">
              <Crown className="w-3 h-3" /> Plan {planName}
            </span>
          </div>
        )}
        <div className="flex items-center gap-3 px-3 py-2 mb-3">
          <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
            <span className="text-sm font-medium text-unal-secondary">
              {user?.full_name?.split(' ').map(n => n[0]).join('').toUpperCase()}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-unal-secondary truncate">{user?.full_name}</p>
            <p className="text-xs text-unal-secondary-light capitalize">{user?.role?.replace('_', ' ')}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-unal-secondary hover:bg-gray-100 rounded-lg transition-colors"
        >
          <LogOut className="w-5 h-5" strokeWidth={2.5} />
          Cerrar sesión
        </button>
        <NavLink
          to="/acerca-de"
          className="block px-3 pt-4 text-[11px] leading-tight text-unal-secondary-light hover:text-unal-primary"
        >
          SIVEP v1.0 · UNAL Orinoquía · Acerca de
        </NavLink>
      </div>
    </aside>
  );
}