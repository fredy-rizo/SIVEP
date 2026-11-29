import { useLocation } from 'react-router-dom';
import { Menu, Sun, Moon } from 'lucide-react';
import { useEffect, useState } from 'react';

const routeTitles = [
  ['/dashboard', 'Resumen operativo'],
  ['/ventas/nueva', 'Nueva venta'],
  ['/ventas', 'Ventas'],
  ['/efectivo', 'Validación de efectivo'],
  ['/inventario', 'Inventario'],
  ['/productos', 'Productos'],
  ['/clientes', 'Clientes'],
  ['/reportes', 'Reportes'],
  ['/mi-plan', 'Mi plan'],
  ['/usuarios', 'Usuarios'],
  ['/admin/monetizacion', 'Monetización'],
];

export function Header({ onMenuClick, sidebarOpen = false }) {
  const { pathname } = useLocation();
  const pageTitle = routeTitles.find(([route]) => pathname.startsWith(route))?.[1] || 'SIVEP';
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('sivep-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('sivep-theme', dark ? 'dark' : 'light');
    } catch {}
  }, [dark]);

  return (
    <header className="fixed left-0 right-0 top-0 z-40 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 lg:left-64 lg:px-7">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onMenuClick}
          className="-ml-1 rounded-lg p-2 text-unal-secondary transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-unal-primary lg:hidden"
          aria-label="Abrir menú"
          aria-controls="sivep-main-navigation"
          aria-expanded={sidebarOpen}
        >
          <Menu className="size-5" strokeWidth={2} />
        </button>
        <div className="min-w-0">
          <p className="header-kicker">SIVEP <span aria-hidden="true">/</span> GRANJA EL CAIRO</p>
          <div className="flex min-w-0 items-baseline gap-2 sm:gap-3">
            <h1 className="header-title">{pageTitle}</h1>
            <span className="header-subtitle">UNAL · Sede Orinoquía</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setDark((previous) => !previous)}
        className="ml-3 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-unal-secondary transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-unal-primary"
        aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'}
        aria-pressed={dark}
        title={dark ? 'Modo claro' : 'Modo oscuro'}
      >
        {dark ? (
          <Sun className="size-[18px]" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Moon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
        )}
      </button>
    </header>
  );
}
