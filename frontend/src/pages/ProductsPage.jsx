import { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Filter,
  Edit,
  Power,
  PowerOff,
  Info,
  Trash2,
  AlertTriangle,
  Package,
  Upload,
  X,
} from "lucide-react";
import api from "../utils/api";
import { formatCOP } from "../utils/formatters";
import { DataTable } from "../components/DataTable";
import { Modal } from "../components/Modal";
import { Input, Select, FormError } from "../components/FormComponents";
import toast from "../utils/toast";

const CATEGORIES = ["Avícola", "Piscícola", "Apícola", "Porcino", "Otro"];

export function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [filters, setFilters] = useState({
    search: "",
    category: "",
    low_stock: "",
    is_active: "",
  });
  const [stats, setStats] = useState({ active: 0, inactive: 0, lowStock: 0 });
  const [showFilters, setShowFilters] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productToDeactivate, setProductToDeactivate] = useState(null);
  const [togglingActive, setTogglingActive] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    unit: "",
    current_price: "",
    current_stock: "",
    min_stock: "",
    category: "",
    description: "",
    image_url: "",
    is_active: true,
    variants: [],
  });
  const [errors, setErrors] = useState({});

  // Totales del catálogo para las tarjetas de resumen. Se consultan aparte de
  // la tabla para que no dependan de los filtros ni de la página actual.
  const fetchStats = async () => {
    try {
      const [activeRes, inactiveRes, lowStockRes] = await Promise.all([
        api.get("/products?limit=1&is_active=true"),
        api.get("/products?limit=1&is_active=false"),
        api.get("/products?limit=1&low_stock=true"),
      ]);
      setStats({
        active: activeRes.data.pagination.total,
        inactive: inactiveRes.data.pagination.total,
        lowStock: lowStockRes.data.pagination.total,
      });
    } catch {
      // Las tarjetas son informativas: si fallan, la tabla sigue funcionando.
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [productsRes, categoriesRes] = await Promise.all([
        api.get(
          `/products?page=${pagination.page}&limit=${pagination.limit}&search=${filters.search}&category=${filters.category}&low_stock=${filters.low_stock}&is_active=${filters.is_active}`,
        ),
        api.get("/products/categories"),
      ]);
      setProducts(productsRes.data.data);
      setCategories(categoriesRes.data.categories);
      setPagination((prev) => ({
        ...prev,
        total: productsRes.data.pagination.total,
        totalPages: productsRes.data.pagination.totalPages,
      }));
    } catch {
      toast.error("Error", "No se pudieron cargar los productos");
    } finally {
      setLoading(false);
    }
    fetchStats();
  };

  useEffect(() => {
    fetchData();
  }, [pagination.page, filters]);

  // Atajo de las tarjetas de resumen: aplica un filtro y vuelve a la página 1.
  const applyQuickFilter = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = "El nombre es obligatorio";
    if (!formData.unit.trim()) newErrors.unit = "La unidad es obligatoria";
    if (!formData.current_price || parseFloat(formData.current_price) < 0)
      newErrors.current_price = "Precio inválido";
    if (formData.current_stock === "" || parseFloat(formData.current_stock) < 0)
      newErrors.current_stock = "Stock inválido";
    if (formData.min_stock === "" || parseFloat(formData.min_stock) < 0)
      newErrors.min_stock = "Stock mínimo inválido";
    if (!formData.category.trim())
      newErrors.category = "La categoría es obligatoria";
    for (const variant of formData.variants) {
      if (!variant.name.trim() || !variant.unit_label.trim()) {
        newErrors.variants = "Cada presentación debe tener nombre y unidad";
        break;
      }
      if (!variant.price || parseFloat(variant.price) < 0) {
        newErrors.variants = "Cada presentación debe tener un precio válido";
        break;
      }
      if (!variant.stock_factor || parseFloat(variant.stock_factor) <= 0) {
        newErrors.variants =
          "El factor de stock debe ser mayor a cero (ej: 0,5 media cubeta)";
        break;
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const resetForm = () => {
    setFormData({
      name: "",
      unit: "",
      current_price: "",
      current_stock: "0",
      min_stock: "0",
      category: "",
      description: "",
      image_url: "",
      is_active: true,
      variants: [],
    });
    setErrors({});
    setEditingProduct(null);
    setUploadingImage(false);
  };

  const openModal = (product = null) => {
    resetForm();
    if (product) {
      setEditingProduct(product);
      const variants =
        Array.isArray(product.variants) && product.variants.length > 0
          ? product.variants.map((variant) => ({
              id: variant.id,
              name: variant.name,
              unit_label: variant.unit_label || product.unit,
              price: Number(variant.price),
              stock_factor: Number(variant.stock_factor),
            }))
          : [
              {
                id: null,
                name: product.unit,
                unit_label: product.unit,
                price: product.current_price,
                stock_factor: 1,
              },
            ];
      setFormData({
        name: product.name,
        unit: product.unit,
        // El precio de venta real es el de la primera presentación; se usa ese
        // para que el campo general y la presentación nunca se contradigan.
        current_price: variants[0]?.price ?? product.current_price,
        current_stock: Number(product.current_stock),
        min_stock: Number(product.min_stock),
        category: product.category,
        description: product.description || "",
        image_url: product.image_url || "",
        // MySQL devuelve 1/0 y Joi solo acepta booleanos: se normaliza aquí
        // para que guardar sin tocar la casilla no falle la validación.
        is_active: !!product.is_active,
        variants,
      });
    }
    setModalOpen(true);
  };

  const updateVariant = (index, field, value) => {
    setFormData((prev) => {
      const variants = prev.variants.map((variant, i) =>
        i === index ? { ...variant, [field]: value } : variant,
      );
      // El precio general refleja siempre la primera presentación.
      const current_price =
        index === 0 && field === "price" ? value : prev.current_price;
      return { ...prev, variants, current_price };
    });
  };

  const addVariantRow = () => {
    setFormData((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          id: null,
          name: "",
          unit_label: prev.unit || "",
          price: "",
          stock_factor: 1,
        },
      ],
    }));
  };

  const removeVariantRow = (index) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== index),
    }));
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const validTypes = ["image/jpeg", "image/png", "image/jpg", "image/webp"];
    if (!validTypes.includes(file.type)) {
      toast.error("Formato no válido", "Use JPG, PNG o WEBP");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Archivo muy grande", "La imagen no debe superar 10MB");
      return;
    }

    setUploadingImage(true);
    try {
      const imageData = new FormData();
      imageData.append("image", file);
      const response = await api.post("/products/upload-image", imageData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFormData((prev) => ({ ...prev, image_url: response.data.image_url }));
      toast.success("Imagen subida", "La imagen se guardó en Cloudinary");
    } catch (error) {
      toast.error(
        "Error",
        error.response?.data?.error || "No se pudo subir la imagen",
      );
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const data = {
        name: formData.name,
        unit: formData.unit,
        current_price:
          formData.variants.length > 0
            ? parseFloat(String(formData.variants[0].price).replace(',', '.'))
            : parseFloat(String(formData.current_price).replace(',', '.')),
        current_stock: parseFloat(String(formData.current_stock).replace(',', '.')),
        min_stock: parseFloat(String(formData.min_stock).replace(',', '.')),
        category: formData.category,
        description: formData.description || null,
        image_url: formData.image_url || null,
        is_active: formData.is_active,
        variants:
          formData.variants.length > 0
            ? formData.variants.map((variant, index) => ({
                id: variant.id || undefined,
                name: variant.name,
                unit_label: variant.unit_label,
                price: parseFloat(String(variant.price).replace(',', '.')),
                stock_factor: parseFloat(String(variant.stock_factor).replace(',', '.')),
                sort_order: index,
              }))
            : undefined,
      };

      if (editingProduct) {
        await api.put(`/products/${editingProduct.id}`, data);
        toast.success("Producto actualizado");
      } else {
        await api.post("/products", data);
        toast.success("Producto creado");
      }
      setModalOpen(false);
      fetchData();
    } catch (error) {
      toast.error("Error", error.response?.data?.error || "No se pudo guardar");
    } finally {
      setSubmitting(false);
    }
  };

  const setProductActive = async (product, isActive) => {
    try {
      await api.patch(`/products/${product.id}`, { is_active: isActive });
      toast.success(isActive ? "Producto activado" : "Producto desactivado");
      setProductToDeactivate(null);
      fetchData();
    } catch {
      toast.error("Error", "No se pudo cambiar el estado del producto");
    }
  };

  // Activar es inmediato; desactivar pide confirmación en una tarjeta, porque
  // el producto desaparece del inicio y del formulario de compra.
  const handleToggleActive = async (product) => {
    if (product.is_active) {
      setProductToDeactivate(product);
      return;
    }
    setTogglingActive(true);
    await setProductActive(product, true);
    setTogglingActive(false);
  };

  const confirmDeactivate = async () => {
    if (!productToDeactivate) return;
    setTogglingActive(true);
    await setProductActive(productToDeactivate, false);
    setTogglingActive(false);
  };

  const columns = [
    { key: "name", label: "Producto", sortable: true },
    { key: "unit", label: "Unidad" },
    {
      key: "category",
      label: "Categoría",
      render: (v) => <span className="badge badge-gray">{v}</span>,
    },
    {
      key: "current_price",
      label: "Precios",
      render: (v, row) => {
        const variants =
          Array.isArray(row.variants) && row.variants.length > 0
            ? row.variants
            : [{ name: row.unit, price: v }];
        return (
          <div className="space-y-0.5 text-xs">
            {variants.map((variant) => (
              <div key={variant.id ?? variant.name}>
                <span className="text-unal-secondary-light">{variant.name}: </span>
                <span className="font-medium">{formatCOP(variant.price)}</span>
              </div>
            ))}
          </div>
        );
      },
    },
    {
      key: "current_stock",
      label: "Stock",
      render: (v, row) => (
        <span
          className={
            Number(v) <= Number(row.min_stock) && v > 0
              ? "text-yellow-600 font-medium"
              : v === 0
                ? "text-red-600 font-medium"
                : ""
          }
        >
          {Number(v).toLocaleString('es-CO', { maximumFractionDigits: 3 })} {row.unit}
        </span>
      ),
      sortable: true,
    },
    { key: "min_stock", label: "Stock Mín", render: (v) => Number(v).toLocaleString('es-CO', { maximumFractionDigits: 3 }) },
    {
      key: "is_active",
      label: "Estado",
      render: (v) => (
        <span className={`badge ${v ? "badge-success" : "badge-gray"}`}>
          {v ? "Activo" : "Inactivo"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-unal-secondary">Productos</h1>
          <p className="text-unal-secondary-light">
            Catálogo de productos de la Granja El Cairo
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="w-4 h-4 mr-2" /> Filtros
          </button>
          <button className="btn-primary" onClick={() => openModal()}>
            <Plus className="w-4 h-4 mr-2" /> Nuevo producto
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => applyQuickFilter({ is_active: "", low_stock: "" })}
          className={`card p-4 text-left transition-colors hover:border-unal-primary ${
            filters.is_active === "" ? "border-unal-primary" : ""
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-unal-primary/10 text-unal-primary">
              <Package className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm text-unal-secondary-light">
                Productos activos
              </p>
              <p className="text-2xl font-bold text-unal-secondary">
                {stats.active}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            applyQuickFilter({ is_active: "false", low_stock: "" });
            setShowFilters(true);
          }}
          className={`card p-4 text-left transition-colors hover:border-yellow-500 ${
            filters.is_active === "false" ? "border-yellow-500" : ""
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-yellow-100 text-yellow-700">
              <Power className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm text-unal-secondary-light">
                Productos desactivados
              </p>
              <p className="text-2xl font-bold text-unal-secondary">
                {stats.inactive}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            applyQuickFilter({ is_active: "", low_stock: "true" });
            setShowFilters(true);
          }}
          className={`card p-4 text-left transition-colors hover:border-red-500 ${
            filters.low_stock === "true" ? "border-red-500" : ""
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-red-100 text-red-600">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm text-unal-secondary-light">Stock bajo</p>
              <p className="text-2xl font-bold text-unal-secondary">
                {stats.lowStock}
              </p>
            </div>
          </div>
        </button>
      </div>

      {showFilters && (
        <div className="card p-4 animate-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            <Input
              label="Buscar"
              placeholder="Nombre, descripción..."
              value={filters.search}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, search: e.target.value }));
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
            />
            <Select
              label="Categoría"
              value={filters.category}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, category: e.target.value }));
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
              options={[
                { value: "", label: "Todas" },
                ...categories.map((c) => ({ value: c, label: c })),
              ]}
            />
            <Select
              label="Stock"
              value={filters.low_stock}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, low_stock: e.target.value }));
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
              options={[
                { value: "", label: "Todos" },
                { value: "true", label: "Stock bajo" },
              ]}
            />
            <Select
              label="Estado"
              value={filters.is_active}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, is_active: e.target.value }));
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
              options={[
                { value: "", label: "Todos" },
                { value: "true", label: "Activos" },
                { value: "false", label: "Desactivados" },
              ]}
            />
            <div className="flex items-end">
              <button
                onClick={() => {
                  setFilters({
                    search: "",
                    category: "",
                    low_stock: "",
                    is_active: "",
                  });
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                className="btn-outline w-full"
              >
                Limpiar
              </button>
            </div>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        data={products}
        keyField="id"
        loading={loading}
        pagination={true}
        pageSize={pagination.limit}
        onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
        totalPages={pagination.totalPages}
        currentPage={pagination.page}
        totalItems={pagination.total}
        emptyMessage="No se encontraron productos"
        renderActions={(row) => (
          <div className="flex items-center justify-end gap-1">
            { Number(row.current_stock) <= Number(row.min_stock) && row.current_stock > 0 && (
              <span className="badge badge-warning mr-2 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Stock bajo
              </span>
            )}
            {row.current_stock === 0 && (
              <span className="badge badge-danger mr-2 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Sin stock
              </span>
            )}
            <button
              onClick={() => openModal(row)}
              className="p-2 text-unal-primary hover:bg-unal-primary/10 rounded-lg transition-colors"
              title="Editar"
            >
              <Edit className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleToggleActive(row)}
              className={`p-2 rounded-lg transition-colors ${
                row.is_active
                  ? "text-red-600 hover:bg-red-50"
                  : "text-green-600 hover:bg-green-50"
              }`}
              title={row.is_active ? "Desactivar" : "Activar"}
            >
              <Power className="w-4 h-4" />
            </button>
          </div>
        )}
      />

      <Modal
        isOpen={!!productToDeactivate}
        onClose={() => {
          if (!togglingActive) setProductToDeactivate(null);
        }}
        title="Desactivar producto"
        size="sm"
      >
        {productToDeactivate && (
          <div>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 ring-8 ring-amber-50">
                <PowerOff className="h-7 w-7 text-amber-600" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-unal-secondary">
                ¿Desactivar{" "}
                <span className="text-unal-primary">
                  “{productToDeactivate.name}”
                </span>
                ?
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-unal-secondary-light">
                Al aceptar, este producto{" "}
                <strong className="text-unal-secondary">
                  no se mostrará en el inicio
                </strong>{" "}
                ni en el formulario de compra.
              </p>
            </div>

            <div className="mt-5 flex items-start gap-3 rounded-lg border border-unal-primary/15 bg-unal-primary/5 p-3 text-left">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-unal-primary" />
              <p className="text-xs leading-relaxed text-unal-secondary-light">
                No se borra nada: el producto conserva su historial y podrás
                activarlo de nuevo cuando la granja vuelva a producirlo.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setProductToDeactivate(null)}
                disabled={togglingActive}
                className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeactivate}
                disabled={togglingActive}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <PowerOff className="h-4 w-4" />
                {togglingActive ? "Desactivando..." : "Sí, desactivar"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? "Editar producto" : "Nuevo producto"}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormError message={errors.general} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Nombre"
              id="name"
              value={formData.name}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              error={errors.name}
              required
              placeholder="Ej: Huevos"
            />
            <Select
              label="Categoría"
              id="category"
              value={formData.category}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, category: e.target.value }))
              }
              error={errors.category}
              required
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <Input
              label="Unidad"
              id="unit"
              value={formData.unit}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, unit: e.target.value }))
              }
              error={errors.unit}
              required
              placeholder="Ej: cubeta, kilogramo, unidad, litro"
            />
            <div>
              <Input
                label="Precio actual (COP)"
                id="current_price"
                type="number"
                step="0.01"
                min="0"
                value={formData.current_price}
                onChange={(e) => {
                  const value = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    current_price: value,
                    // Si hay presentaciones, el precio general edita la primera.
                    variants:
                      prev.variants.length > 0
                        ? prev.variants.map((variant, i) =>
                            i === 0 ? { ...variant, price: value } : variant,
                          )
                        : prev.variants,
                  }));
                }}
                error={errors.current_price}
                required
              />
              {formData.variants.length > 0 && (
                <p className="text-xs text-unal-secondary-light mt-1">
                  Este precio corresponde a la primera presentación. Cada
                  presentación tiene su propio precio abajo.
                </p>
              )}
            </div>
            <Input
              label="Stock actual"
              id="current_stock"
              type="number"
              min="0"
              step="0.001"
              value={formData.current_stock}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  current_stock: e.target.value,
                }))
              }
              error={errors.current_stock}
              required
            />
            <Input
              label="Stock mínimo"
              id="min_stock"
              type="number"
              min="0"
              value={formData.min_stock}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, min_stock: e.target.value }))
              }
              error={errors.min_stock}
              required
            />
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="label-field mb-0">Presentaciones</label>
                  <p className="text-xs text-unal-secondary-light">
                    Precio de venta y unidades de stock que descuenta cada una.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addVariantRow}
                  className="btn-secondary text-sm py-1 px-3"
                >
                  <Plus className="w-4 h-4 mr-1" /> Añadir
                </button>
              </div>
              {errors.variants && <FormError message={errors.variants} />}
              <div className="space-y-2">
                {formData.variants.length === 0 && (
                  <p className="text-sm text-unal-secondary-light border border-dashed rounded-lg p-3">
                    Sin presentaciones: al guardar se creará una con la unidad y
                    el precio actuales.
                  </p>
                )}
                {formData.variants.map((variant, index) => (
                  <div
                    key={variant.id ?? `new-${index}`}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-lg border border-gray-200 p-2"
                  >
                    <div className="sm:col-span-4">
                      <label className="text-xs text-unal-secondary-light">
                        Presentación
                      </label>
                      <input
                        className="input-field"
                        value={variant.name}
                        placeholder="Cubeta, media cubeta, tarro 465 g..."
                        onChange={(e) =>
                          updateVariant(index, "name", e.target.value)
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-unal-secondary-light">
                        Unidad
                      </label>
                      <input
                        className="input-field"
                        value={variant.unit_label}
                        placeholder="cubeta"
                        onChange={(e) =>
                          updateVariant(index, "unit_label", e.target.value)
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-unal-secondary-light">
                        Precio
                      </label>
                      <input
                        className="input-field"
                        type="number"
                        step="0.01"
                        min="0"
                        value={variant.price}
                        onChange={(e) =>
                          updateVariant(index, "price", e.target.value)
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-unal-secondary-light">
                        Factor stock
                      </label>
                      <input
                        className="input-field"
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={variant.stock_factor}
                        onChange={(e) =>
                          updateVariant(index, "stock_factor", e.target.value)
                        }
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeVariantRow(index)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                        title="Quitar presentación"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="label-field">Descripción</label>
              <textarea
                id="description"
                rows={3}
                className="input-field"
                value={formData.description}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                placeholder="Descripción opcional del producto..."
              />
            </div>
            <div className="md:col-span-2">
              <label className="label-field">Imagen del producto</label>
              {formData.image_url && (
                <div className="relative inline-block mb-3">
                  <img
                    src={formData.image_url}
                    alt="Vista previa del producto"
                    className="h-32 rounded-lg border border-gray-200 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, image_url: "" }))
                    }
                    className="absolute -top-2 -right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors"
                    title="Quitar imagen"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              <label
                htmlFor="product_image_file"
                className={`flex items-center justify-center gap-2 w-full px-4 py-2 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
                  uploadingImage
                    ? "border-gray-300 bg-gray-50 text-unal-secondary-light cursor-wait"
                    : "border-gray-300 hover:border-unal-primary hover:bg-gray-50 text-unal-secondary"
                }`}
              >
                {uploadingImage ? (
                  <>
                    <svg
                      className="animate-spin h-5 w-5"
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
                    Subiendo imagen...
                  </>
                ) : (
                  <>
                    <Upload className="w-5 h-5" />
                    {formData.image_url
                      ? "Cambiar imagen (se sube a Cloudinary)"
                      : "Subir imagen (se guarda en Cloudinary)"}
                  </>
                )}
              </label>
              <input
                id="product_image_file"
                type="file"
                accept="image/jpeg,image/png,image/jpg,image/webp"
                onChange={handleImageFileChange}
                disabled={uploadingImage}
                className="hidden"
              />
              <p className="mt-2 text-xs text-unal-secondary-light">
                JPG, PNG o WEBP • Máx. 10MB. O pega una URL manualmente:
              </p>
              <input
                id="image_url"
                type="url"
                className="input-field mt-1"
                value={formData.image_url}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    image_url: e.target.value,
                  }))
                }
                placeholder="https://ejemplo.com/imagen.jpg"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-4 border-t border-gray-200">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_active}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
                className="w-4 h-4 text-unal-primary border-gray-300 rounded focus:ring-unal-primary"
              />
              <span className="text-sm text-unal-secondary">Activo</span>
            </label>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting
                ? "Guardando..."
                : editingProduct
                  ? "Actualizar"
                  : "Crear"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
