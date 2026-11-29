import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Input } from "../components/FormComponents";
import { LogoShield } from "../components/LogoShield";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || "/dashboard";

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const validate = () => {
    const newErrors = {};
    if (!formData.email.trim()) {
      newErrors.email = "El correo es obligatorio";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Correo inválido";
    }
    if (!formData.password) {
      newErrors.password = "La contraseña es obligatoria";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    const result = await login(formData.email, formData.password);
    if (result.success) {
      navigate(from, { replace: true });
    }
    setSubmitting(false);
  };

  return (
    <main className="login-page flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="login-panel grid w-full max-w-5xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm md:grid-cols-[0.9fr_1fr]">
        <aside className="login-aside">
          <div className="flex items-center gap-3">
            <LogoShield className="size-12 shrink-0" />
            <div>
              <p className="login-brand-kicker">UNIVERSIDAD NACIONAL DE COLOMBIA</p>
              <p className="login-brand-name">SIVEP</p>
            </div>
          </div>

          <div>
            <p className="login-overline">GESTIÓN AGROPECUARIA</p>
            <h2 className="login-panel-title">Inventario, ventas y producción</h2>
            <p className="login-panel-copy">
              Gestión interna de los procesos diarios de la Granja El Cairo.
            </p>
            <ul className="login-module-list" aria-label="Áreas del sistema">
              <li>Inventario</li>
              <li>Ventas</li>
              <li>Producción</li>
            </ul>
          </div>

          <p className="login-aside-footer">GRANJA EL CAIRO · SEDE ORINOQUÍA</p>
        </aside>

        <section className="login-form-panel" aria-labelledby="login-title">
          <Link to="/" className="login-back-link">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Volver al inicio
          </Link>

          <div className="mb-8 mt-8">
            <p className="page-eyebrow">ACCESO INTERNO</p>
            <h1 id="login-title" className="text-2xl font-bold tracking-tight text-unal-secondary">
              Iniciar sesión
            </h1>
            <p className="mt-2 text-sm text-unal-secondary-light">
              Ingrese sus credenciales para continuar.
            </p>
          </div>

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <Input
            label="Correo electrónico"
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, email: e.target.value }))
            }
            error={errors.email}
            required
            placeholder="admin@sivep.unal.edu.co"
            autoComplete="email"
            autoFocus
          />

          <div className="relative">
            <Input
              label="Contraseña"
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, password: e.target.value }))
              }
              error={errors.password}
              required
              placeholder="••••••••"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-[38px] rounded p-1 text-unal-secondary-light transition-colors hover:text-unal-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-unal-primary"
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
            >
              {showPassword ? (
                <EyeOff className="w-5 h-5" />
              ) : (
                <Eye className="w-5 h-5" />
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <svg
                  className="animate-spin -ml-1 mr-2 h-5 w-5 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Iniciando sesión...
              </>
            ) : (
              "Iniciar sesión"
            )}
          </button>
        </form>

        {/* Datos de credenciales para superadmin  */}
        {/* <div className="mt-6 p-4 bg-gray-50 rounded-lg text-sm">
          <p className="font-medium text-unal-secondary mb-2">Credenciales de prueba:</p>
          <div className="space-y-1 text-unal-secondary-light font-mono text-xs">
            <p>Super Admin: <span className="font-mono">superadmin@sivep.unal.edu.co</span> / <span className="font-mono">Sivep2026*Admin</span></p>
          </div>
        </div> */}
        </section>
      </div>
    </main>
  );
}
