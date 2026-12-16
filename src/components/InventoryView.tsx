import React, { useState } from 'react';
import { InventoryItem } from '../types/tallerya';
import { Search, Plus, Package, AlertTriangle, ArrowUpDown, Edit3, Trash2, CheckCircle2, CheckSquare, Square, RefreshCw, ArrowLeft } from 'lucide-react';
import { matchesQuery } from '../utils/searchUtils';
import { useBackButtonModal } from '../utils/backNavigation';

interface InventoryViewProps {
  inventory: InventoryItem[];
  onAddItem: (item: InventoryItem) => void;
  onUpdateStock: (itemId: string, newStock: number) => void;
  onDeleteItem?: (itemId: string) => void;
  onDeleteMultipleInventory?: (inventoryIds: string[]) => Promise<void>;
  searchTerm?: string;
  setSearchTerm?: (term: string) => void;
  onBackToDashboard?: () => void;
}

export function InventoryView({
  inventory,
  onAddItem,
  onUpdateStock,
  onDeleteItem,
  onDeleteMultipleInventory,
  searchTerm = '',
  setSearchTerm,
  onBackToDashboard,
}: InventoryViewProps) {
  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('todas');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);

  // Batch deletion state
  const [selectedInventoryIds, setSelectedInventoryIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  useBackButtonModal(showAddModal, () => {
    setShowAddModal(false);
    setEditingItem(null);
  }, 'inventory-add-modal');
  useBackButtonModal(!!itemToDelete, () => setItemToDelete(null), 'inventory-delete-modal');
  useBackButtonModal(showBatchDeleteConfirm, () => setShowBatchDeleteConfirm(false), 'inventory-batch-delete');

  // Form states
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Lubricantes');
  const [stockActual, setStockActual] = useState(10);
  const [stockMinimo, setStockMinimo] = useState(3);
  const [precioCosto, setPrecioCosto] = useState(10000);
  const [precioVenta, setPrecioVenta] = useState(15000);
  const [ubicacion, setUbicacion] = useState('Estantería A-1');

  const categories = ['todas', ...Array.from(new Set(inventory.map((i) => i.categoria)))];

  const activeSearch = searchTerm !== undefined && searchTerm !== '' ? searchTerm : localSearch;

  const filteredItems = inventory.filter((item) => {
    const matchesCat = selectedCategory === 'todas' || item.categoria === selectedCategory;
    const q = activeSearch.trim();
    const matchesQ =
      !q ||
      matchesQuery(item.nombre, q) ||
      matchesQuery(item.codigo, q) ||
      matchesQuery(item.categoria, q) ||
      matchesQuery(item.ubicacion, q);
    return matchesCat && matchesQ;
  });

  const openNewItemModal = () => {
    setEditingItem(null);
    setCodigo('');
    setNombre('');
    setCategoria('Lubricantes');
    setStockActual(10);
    setStockMinimo(3);
    setPrecioCosto(10000);
    setPrecioVenta(15000);
    setUbicacion('Estantería A-1');
    setShowAddModal(true);
  };

  const openEditItemModal = (item: InventoryItem) => {
    setEditingItem(item);
    setCodigo(item.codigo);
    setNombre(item.nombre);
    setCategoria(item.categoria);
    setStockActual(item.stockActual);
    setStockMinimo(item.stockMinimo);
    setPrecioCosto(item.precioCosto);
    setPrecioVenta(item.precioVenta);
    setUbicacion(item.ubicacion);
    setShowAddModal(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !codigo.trim()) return;

    const itemToSave: InventoryItem = {
      id: editingItem ? editingItem.id : 'inv_' + Date.now(),
      codigo: codigo.toUpperCase().trim(),
      nombre: nombre.trim(),
      categoria,
      stockActual: Number(stockActual),
      stockMinimo: Number(stockMinimo),
      precioCosto: Number(precioCosto),
      precioVenta: Number(precioVenta),
      ubicacion: ubicacion.trim() || 'Depósito',
    };

    onAddItem(itemToSave);
    setShowAddModal(false);
    setEditingItem(null);

    // Reset
    setCodigo('');
    setNombre('');
  };

  const toggleSelectInventory = (id: string) => {
    setSelectedInventoryIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const allFilteredAreSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => selectedInventoryIds.includes(item.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredAreSelected) {
      const filteredIds = new Set(filteredItems.map((i) => i.id));
      setSelectedInventoryIds((prev) => prev.filter((id) => !filteredIds.has(id)));
    } else {
      const filteredIds = filteredItems.map((i) => i.id);
      setSelectedInventoryIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleConfirmBatchDelete = async () => {
    if (selectedInventoryIds.length === 0) return;
    setIsBatchDeleting(true);
    try {
      if (onDeleteMultipleInventory) {
        await onDeleteMultipleInventory(selectedInventoryIds);
      } else if (onDeleteItem) {
        for (const id of selectedInventoryIds) {
          await onDeleteItem(id);
        }
      }
      setSelectedInventoryIds([]);
      setShowBatchDeleteConfirm(false);
    } catch (e) {
      console.error('Error eliminando repuestos en lote:', e);
    } finally {
      setIsBatchDeleting(false);
    }
  };

  return (
    <div className="p-6 space-y-6 relative pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="space-y-1.5">
          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl border border-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
              <span>Volver al Menú Principal</span>
            </button>
          )}
          <div>
            <h2 className="text-xl font-bold text-slate-900">Inventario y Repuestos</h2>
            <p className="text-xs text-slate-500">Control de existencia de filtros, aceites, piezas y líquidos</p>
          </div>
        </div>

        <button
          onClick={openNewItemModal}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Nuevo Repuesto
        </button>
      </div>

      {/* Filter and Category Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={activeSearch}
            onChange={(e) => {
              if (setSearchTerm) setSearchTerm(e.target.value);
              setLocalSearch(e.target.value);
            }}
            placeholder="Buscar repuesto por código o nombre..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          />
        </div>

        {/* Categories Pills */}
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg shrink-0 capitalize transition-colors ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-amber-400'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <th className="p-3.5 w-10 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    className="text-slate-400 hover:text-amber-500 transition-colors"
                    title={allFilteredAreSelected ? 'Desmarcar visibles' : 'Marcar visibles'}
                  >
                    {allFilteredAreSelected ? (
                      <CheckSquare className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300" />
                    )}
                  </button>
                </th>
                <th className="p-3.5">Código / Ubicación</th>
                <th className="p-3.5">Repuesto / Descripción</th>
                <th className="p-3.5">Categoría</th>
                <th className="p-3.5 text-center">Stock Actual</th>
                <th className="p-3.5 text-right">Precio Costo</th>
                <th className="p-3.5 text-right">Precio Venta</th>
                <th className="p-3.5 text-center">Ajustar Stock</th>
                <th className="p-3.5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const isLowStock = item.stockActual <= item.stockMinimo;
                const margin = Math.round(((item.precioVenta - item.precioCosto) / item.precioCosto) * 100);
                const isSelected = selectedInventoryIds.includes(item.id);

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-red-50/40' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="p-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleSelectInventory(item.id)}
                        className="text-slate-400 hover:text-red-500 transition-colors"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-red-500" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300" />
                        )}
                      </button>
                    </td>
                    <td className="p-3.5">
                      <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md text-[11px]">
                        {item.codigo}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">{item.ubicacion}</p>
                    </td>

                    <td className="p-3.5">
                      <p className="font-bold text-slate-900 text-xs sm:text-sm">{item.nombre}</p>
                    </td>

                    <td className="p-3.5">
                      <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 font-semibold text-[11px] rounded-full">
                        {item.categoria}
                      </span>
                    </td>

                    <td className="p-3.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-xs ${
                          isLowStock
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {isLowStock && <AlertTriangle className="w-3 h-3 text-amber-600" />}
                        {item.stockActual} un.
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">Mínimo: {item.stockMinimo}</p>
                    </td>

                    <td className="p-3.5 text-right font-medium text-slate-600">
                      ${item.precioCosto.toLocaleString('es-AR')}
                    </td>

                    <td className="p-3.5 text-right">
                      <span className="font-bold text-slate-900">${item.precioVenta.toLocaleString('es-AR')}</span>
                      <p className="text-[10px] text-emerald-600 font-bold">+{margin}% marg.</p>
                    </td>

                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                        <button
                          onClick={() => onUpdateStock(item.id, Math.max(0, item.stockActual - 1))}
                          className="w-6 h-6 bg-white hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md shadow-2xs flex items-center justify-center"
                          title="Restar 1"
                        >
                          -
                        </button>
                        <span className="w-8 text-center font-bold text-xs">{item.stockActual}</span>
                        <button
                          onClick={() => onUpdateStock(item.id, item.stockActual + 1)}
                          className="w-6 h-6 bg-white hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md shadow-2xs flex items-center justify-center"
                          title="Sumar 1"
                        >
                          +
                        </button>
                      </div>
                    </td>

                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => openEditItemModal(item)}
                          className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                          title="Editar repuesto"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {onDeleteItem && (
                          <button
                            onClick={() => setItemToDelete(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Eliminar repuesto"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Batch Action Bar */}
      {selectedInventoryIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-4 animate-in slide-in-from-bottom duration-200">
          <div className="flex items-center gap-2 font-bold text-xs">
            <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-black">
              {selectedInventoryIds.length}
            </span>
            <span>Repuestos seleccionados</span>
          </div>

          <div className="h-4 w-px bg-slate-700" />

          <button
            onClick={() => setSelectedInventoryIds([])}
            className="px-2.5 py-1.5 text-slate-400 hover:text-white font-semibold text-xs transition-colors"
          >
            Deseleccionar
          </button>

          <button
            onClick={() => setShowBatchDeleteConfirm(true)}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            <span>Eliminar Seleccionados ({selectedInventoryIds.length})</span>
          </button>
        </div>
      )}

      {/* Batch Delete Confirm Modal */}
      {showBatchDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-3 bg-red-50 rounded-2xl">
                <AlertTriangle className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">¿Eliminar Repuestos Seleccionados?</h3>
                <p className="text-xs text-slate-500">
                  Esta acción eliminará {selectedInventoryIds.length} ítems de inventario.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
              Se eliminarán de forma permanente los repuestos e insumos seleccionados del inventario. ¿Deseas continuar?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBatchDeleteConfirm(false)}
                disabled={isBatchDeleting}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={handleConfirmBatchDelete}
                disabled={isBatchDeleting}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center gap-2"
              >
                {isBatchDeleting ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{isBatchDeleting ? 'Eliminando...' : 'Sí, Eliminar Seleccionados'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2">
              <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                {editingItem ? 'Editar Repuesto de Inventario' : 'Agregar Repuesto al Inventario'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingItem(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver</span>
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Código de Pieza *</label>
                  <input
                    type="text"
                    required
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    placeholder="ACE-5W30"
                    className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Categoría</label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                    className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="Lubricantes">Lubricantes</option>
                    <option value="Filtros">Filtros</option>
                    <option value="Frenos">Frenos</option>
                    <option value="Encendido">Encendido</option>
                    <option value="Motor">Motor</option>
                    <option value="Fluidos">Fluidos</option>
                    <option value="Varios">Varios</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Nombre / Descripción *</label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Filtro de Aceite Hilux"
                  className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Stock Inicial</label>
                  <input
                    type="number"
                    value={stockActual}
                    onChange={(e) => setStockActual(Number(e.target.value))}
                    className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Stock Mínimo Alerta</label>
                  <input
                    type="number"
                    value={stockMinimo}
                    onChange={(e) => setStockMinimo(Number(e.target.value))}
                    className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Precio Costo ($)</label>
                  <input
                    type="number"
                    value={precioCosto}
                    onChange={(e) => setPrecioCosto(Number(e.target.value))}
                    className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Precio Venta ($)</label>
                  <input
                    type="number"
                    value={precioVenta}
                    onChange={(e) => setPrecioVenta(Number(e.target.value))}
                    className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Ubicación en Taller</label>
                <input
                  type="text"
                  value={ubicacion}
                  onChange={(e) => setUbicacion(e.target.value)}
                  placeholder="Estantería A-1"
                  className="w-full mt-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 text-xs text-slate-600 hover:text-slate-900 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs"
                >
                  {editingItem ? 'Guardar Cambios' : 'Guardar en Inventario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Item Deletion Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2 bg-rose-50 rounded-xl">
                <Trash2 className="w-6 h-6 text-rose-600" />
              </div>
              <h3 className="font-bold text-base text-slate-900">¿Eliminar Repuesto?</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ¿Estás seguro de eliminar el repuesto <strong className="text-slate-900">{itemToDelete.nombre}</strong> (Código: {itemToDelete.codigo}) del inventario? Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (onDeleteItem && itemToDelete) {
                    onDeleteItem(itemToDelete.id);
                  }
                  setItemToDelete(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors"
              >
                Eliminar Repuesto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
