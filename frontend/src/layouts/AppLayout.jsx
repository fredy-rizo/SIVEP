import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { Header } from '../components/Header';
import { PageTransition } from '../components/PageTransition';

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="min-h-screen bg-unal-background">
      <Sidebar open={sidebarOpen} onClose={closeSidebar} />
      <Header
        onMenuClick={() => setSidebarOpen(true)}
        sidebarOpen={sidebarOpen}
      />

      <div className="min-h-screen pt-16 lg:ml-64">
        <main id="main-content" className="mx-auto max-w-[1520px] p-4 sm:p-5 lg:p-8">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>

      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/45 lg:hidden"
          onClick={closeSidebar}
          aria-label="Cerrar menú de navegación"
        />
      )}
    </div>
  );
}
