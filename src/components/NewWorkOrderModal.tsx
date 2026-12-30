import React, { useState, useRef, useEffect, useMemo } from 'react';
import { WorkOrder, Client, Vehicle, Mechanic, MantenimientoChecklist, InventoryItem, ServiceItem } from '../types/tallerya';
import { Car, User, Wrench, ShieldAlert, Users, Plus, CheckSquare, Sparkles, Clock, Check, Package, Trash2, AlertCircle, Calendar, Search, X, ArrowLeft } from 'lucide-react';
import { parseAndNormalizeDate, formatDateSpanish } from '../utils/dateUtils';
import { resolveAssignedMechanic, isDemoMechanicName } from '../utils/orderShareUtils';
import { matchesQuery } from '../utils/searchUtils';

interface NewWorkOrderModalProps {
  clients: Client[];
  mechanics?: Mechanic[];
  inventory?: InventoryItem[];
  preselectedClient?: Client;
  preselectedVehicle?: Vehicle;
  onClose: () => void;
  onCreateOrder: (order: WorkOrder) => void;
  onOpenMechanicsModal?: () => void;
}

export function NewWorkOrderModal({
  clients,
  mechanics = [],
  inventory = [],
  preselectedClient,
  preselectedVehicle,
  onClose,
  onCreateOrder,
  onOpenMechanicsModal,
}: NewWorkOrderModalProps) {
  // Client selection or new entry
  const [fechaIngreso, setFechaIngreso] = useState<string>(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [selectedClientId, setSelectedClientId] = useState<string>(preselectedClient?.id || '');
  const [clienteNombre, setClienteNombre] = useState(preselectedClient?.nombre || '');
  const [clienteTelefono, setClienteTelefono] = useState(preselectedClient?.telefono || '');
  const [patenteSearchQuery, setPatenteSearchQuery] = useState('');
  const [showPatenteResults, setShowPatenteResults] = useState(false);

  // Vehicle Info
  const [patente, setPatente] = useState(preselectedVehicle?.patente || '');
  const [marca, setMarca] = useState(preselectedVehicle?.marca || '');
  const [modelo, setModelo] = useState(preselectedVehicle?.modelo || '');
  const [anio, setAnio] = useState<number>(preselectedVehicle?.anio || 2021);
  const [kilometraje, setKilometraje] = useState<number>(preselectedVehicle?.kilometraje || 60000);
  const [nivelCombustible, setNivelCombustible] = useState<Vehicle['nivelCombustible']>(
    preselectedVehicle?.nivelCombustible || '1/2'
  );
  const [observacionesVisuales, setObservacionesVisuales] = useState(
    preselectedVehicle?.observacionesVisuales || ''
  );

  // Fault & Mechanic
  const [fallaReportada, setFallaReportada] = useState('');
  const [mecanicoAsignado, setMecanicoAsignado] = useState<string>(() => {
    return resolveAssignedMechanic('', mechanics);
  });
  const [totalEstimado, setTotalEstimado] = useState<number>(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Synchronize mechanic if mechanics change or load asynchronously
  useEffect(() => {
    const active = mechanics.filter((m) => m.activo);
    if (active.length > 0) {
      if (!mecanicoAsignado || isDemoMechanicName(mecanicoAsignado) || !mechanics.some((m) => m.nombre === mecanicoAsignado)) {
        setMecanicoAsignado(active[0].nombre);
      }
    } else if (isDemoMechanicName(mecanicoAsignado)) {
      setMecanicoAsignado('');
    }
  }, [mechanics]);

  // Services & Repuestos State
  const [servicios, setServicios] = useState<ServiceItem[]>([]);
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newServiceCost, setNewServiceCost] = useState<number | ''>('');

  // Repuestos State
  const [repuestoNombre, setRepuestoNombre] = useState('');
  const [repuestoPrecio, setRepuestoPrecio] = useState<number | ''>('');
  const [repuestoCantidad, setRepuestoCantidad] = useState<number>(1);
  const [selectedInventoryPartId, setSelectedInventoryPartId] = useState('');
  const [targetServiceId, setTargetServiceId] = useState('AUTO');

  // Maintenance Checklist
  const [enableMaintenance, setEnableMaintenance] = useState(false);
  const [intervaloKm, setIntervaloKm] = useState<number>(5000);
  const [customProximoKm, setCustomProximoKm] = useState<string>('');
  const [filtroAceite, setFiltroAceite] = useState(true);
  const [filtroAire, setFiltroAire] = useState(true);
  const [filtroCombustible, setFiltroCombustible] = useState(false);
  const [filtroHabitaculo, setFiltroHabitaculo] = useState(false);
  const [filtroCajaATF, setFiltroCajaATF] = useState(false);
  const [aceiteMotor, setAceiteMotor] = useState(true);
  const [tipoAceiteMotor, setTipoAceiteMotor] = useState('10W40 Semi sintético (5.000 km)');
  const [aceiteCajaAutomatica, setAceiteCajaAutomatica] = useState(false);
  const [aceiteCajaManual, setAceiteCajaManual] = useState(false);
  const [correaDistribucion, setCorreaDistribucion] = useState(false);
  const [bujias, setBujias] = useState(false);
  const [pastillasFreno, setPastillasFreno] = useState(false);

  // Auto calculate total sum of services + parts
  const totalManoObra = servicios.reduce((acc, s) => acc + (s.costoManoObra || 0), 0);
  const totalRepuestos = servicios.reduce((acc, s) => {
    return acc + (s.repuestosUtilizados || []).reduce((pSum, p) => pSum + (p.cantidad || 0) * (p.precioUnitario || 0), 0);
  }, 0);
  const totalGeneralCalculado = totalManoObra + totalRepuestos;

  const handleUpdateServiceDesc = (id: string, desc: string) => {
    setServicios((prev) =>
      prev.map((s) => (s.id === id ? { ...s, descripcion: desc } : s))
    );
  };

  const handleUpdateServiceCost = (id: string, cost: number) => {
    setServicios((prev) =>
      prev.map((s) => (s.id === id ? { ...s, costoManoObra: cost } : s))
    );
  };

  const handleAddService = () => {
    if (!newServiceDesc.trim()) return;
    const cost = typeof newServiceCost === 'number' ? newServiceCost : 0;
    const newServ: ServiceItem = {
      id: 's_' + Date.now(),
      descripcion: newServiceDesc.trim(),
      costoManoObra: cost,
      repuestosUtilizados: [],
    };
    setServicios((prev) => [...prev, newServ]);
    setNewServiceDesc('');
    setNewServiceCost('');
  };

  const handleRemoveService = (id: string) => {
    setServicios((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSelectInventoryRepuesto = (partId: string) => {
    setSelectedInventoryPartId(partId);
    if (!partId) return;
    const item = inventory.find((i) => i.id === partId);
    if (item) {
      setRepuestoNombre(item.nombre);
      setRepuestoPrecio(item.precioVenta);
    }
  };

  const handleAddRepuestoDirect = () => {
    if (!repuestoNombre.trim()) return;
    const price = typeof repuestoPrecio === 'number' ? repuestoPrecio : 0;
    const qty = Number(repuestoCantidad) || 1;

    const newRepuesto = {
      inventoryItemId: selectedInventoryPartId || undefined,
      repuestoId: selectedInventoryPartId || 'r_' + Date.now(),
      nombreRepuesto: repuestoNombre.trim(),
      cantidad: qty,
      precioUnitario: price,
    };

    setServicios((prev) => {
      let updatedServices = [...prev];
      if (updatedServices.length === 0 || targetServiceId === 'NEW') {
        const newServ: ServiceItem = {
          id: 's_' + Date.now(),
          descripcion: 'Repuestos e Insumos',
          costoManoObra: 0,
          repuestosUtilizados: [newRepuesto],
        };
        updatedServices.push(newServ);
      } else {
        let targetIdx = updatedServices.length - 1;
        if (targetServiceId !== 'AUTO') {
          const foundIdx = updatedServices.findIndex((s) => s.id === targetServiceId);
          if (foundIdx !== -1) targetIdx = foundIdx;
        }
        updatedServices[targetIdx] = {
          ...updatedServices[targetIdx],
          repuestosUtilizados: [...(updatedServices[targetIdx].repuestosUtilizados || []), newRepuesto],
        };
      }
      return updatedServices;
    });

    setRepuestoNombre('');
    setRepuestoPrecio('');
    setRepuestoCantidad(1);
    setSelectedInventoryPartId('');
  };

  const handleRemovePartFromService = (serviceId: string, partIndex: number) => {
    setServicios((prev) =>
      prev.map((s) => {
        if (s.id !== serviceId) return s;
        const updatedParts = (s.repuestosUtilizados || []).filter((_, idx) => idx !== partIndex);
        return { ...s, repuestosUtilizados: updatedParts };
      })
    );
  };

  const applyVehicleFields = (v: Vehicle) => {
    setPatente(v.patente || '');
    setMarca(v.marca || '');
    setModelo(v.modelo || '');
    setAnio(v.anio || 2021);
    setKilometraje(v.kilometraje || 0);
    if (v.nivelCombustible) {
      setNivelCombustible(v.nivelCombustible);
    }
    setObservacionesVisuales(v.observacionesVisuales || '');
    if (v.kilometraje) {
      setCustomProximoKm(String(Number(v.kilometraje) + (Number(intervaloKm) || 5000)));
    } else {
      setCustomProximoKm('');
    }
  };

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const found = clients.find((c) => c.id === clientId);
    if (found) {
      setClienteNombre(found.nombre);
      setClienteTelefono(found.telefono);
      if (found.vehiculos.length > 0) {
        applyVehicleFields(found.vehiculos[0]);
      }
    } else {
      setClienteNombre('');
      setClienteTelefono('');
      setPatente('');
      setMarca('');
      setModelo('');
      setAnio(2021);
      setKilometraje(60000);
      setObservacionesVisuales('');
      setCustomProximoKm('');
    }
  };

  const handleSelectClientAndVehicle = (client: Client, vehicle?: Vehicle) => {
    setSelectedClientId(client.id);
    setClienteNombre(client.nombre);
    setClienteTelefono(client.telefono);
    if (vehicle) {
      applyVehicleFields(vehicle);
    } else if (client.vehiculos.length > 0) {
      applyVehicleFields(client.vehiculos[0]);
    }
    setPatenteSearchQuery('');
    setShowPatenteResults(false);
  };

  const patenteSearchMatches = useMemo(() => {
    const q = patenteSearchQuery.trim();
    if (!q) return [];
    const results: Array<{ client: Client; vehicle?: Vehicle }> = [];

    clients.forEach((c) => {
      const clientMatches = matchesQuery(c.nombre, q) || matchesQuery(c.telefono, q);
      const vehicles = c.vehiculos || [];

      if (vehicles.length === 0) {
        if (clientMatches) {
          results.push({ client: c });
        }
        return;
      }

      vehicles.forEach((v) => {
        const vehicleMatches =
          matchesQuery(v.patente, q) ||
          matchesQuery(v.marca, q) ||
          matchesQuery(v.modelo, q);

        if (vehicleMatches || clientMatches) {
          results.push({ client: c, vehicle: v });
        }
      });
    });

    // Prioritize exact/patente matches first
    results.sort((a, b) => {
      const aPat = matchesQuery(a.vehicle?.patente, q) ? 0 : 1;
      const bPat = matchesQuery(b.vehicle?.patente, q) ? 0 : 1;
      return aPat - bPat;
    });

    return results.slice(0, 25);
  }, [clients, patenteSearchQuery]);

  const selectedClientObj = useMemo(
    () => clients.find((c) => c.id === selectedClientId),
    [clients, selectedClientId]
  );

  const applyIntervalDefaults = (km: number) => {
    setIntervaloKm(km);
    setEnableMaintenance(true);
    const calculatedTarget = Number(kilometraje || 0) + km;
    setCustomProximoKm(calculatedTarget > 0 ? String(calculatedTarget) : '');

    if (km === 5000) {
      setTipoAceiteMotor('10W40 Semi sintético (5.000 km)');
      setFiltroAceite(true);
      setFiltroAire(true);
      setAceiteMotor(true);
      setFiltroCombustible(false);
      setFiltroHabitaculo(false);
      setFiltroCajaATF(false);
      setAceiteCajaAutomatica(false);
      setAceiteCajaManual(false);
    } else if (km === 7000) {
      setTipoAceiteMotor('10W40 Semisintético (7.000 km)');
      setFiltroAceite(true);
      setFiltroAire(true);
      setAceiteMotor(true);
      setFiltroCombustible(false);
      setFiltroHabitaculo(false);
      setFiltroCajaATF(false);
      setAceiteCajaAutomatica(false);
      setAceiteCajaManual(false);
    } else if (km === 10000) {
      setTipoAceiteMotor('5W30 Sintético (10.000 km)');
      setFiltroAceite(true);
      setFiltroAire(true);
      setAceiteMotor(true);
      setFiltroCombustible(true);
      setFiltroHabitaculo(true);
      setFiltroCajaATF(false);
      setAceiteCajaAutomatica(false);
      setAceiteCajaManual(false);
    } else if (km === 20000) {
      setTipoAceiteMotor('5W30 Sintético (20.000 km)');
      setFiltroAceite(true);
      setFiltroAire(true);
      setFiltroCombustible(true);
      setFiltroHabitaculo(true);
      setAceiteMotor(true);
      setBujias(true);
      setPastillasFreno(true);
      setFiltroCajaATF(false);
      setAceiteCajaAutomatica(false);
      setAceiteCajaManual(false);
    } else if (km === 50000) {
      setFiltroAceite(true);
      setFiltroAire(true);
      setFiltroCombustible(true);
      setFiltroHabitaculo(true);
      setAceiteMotor(true);
      setAceiteCajaAutomatica(true); // Caja Automática ATF
      setFiltroCajaATF(true); // Filtro Caja ATF
    } else if (km === 100000) {
      setFiltroAceite(true);
      setFiltroAire(true);
      setFiltroCombustible(true);
      setFiltroHabitaculo(true);
      setAceiteMotor(true);
      setAceiteCajaAutomatica(true);
      setFiltroCajaATF(true);
      setCorreaDistribucion(true); // Correa de Distribución
      setBujias(true);
    }
  };

  // Calculation of months and estimated expiration date for next service
  const isCajaService = Boolean(aceiteCajaAutomatica || aceiteCajaManual || filtroCajaATF);
  const getMonthsForInterval = (km: number, isCaja: boolean) => {
    if (isCaja) return 24;
    if (km <= 5000) return 6;
    if (km === 7000) return 8;
    if (km === 10000 || km === 20000) return 12;
    if (km === 50000) return 24;
    if (km === 100000) return 36;
    return 12;
  };

  const mesesIntervalo = getMonthsForInterval(intervaloKm, isCajaService);
  const calculatedNextKm = Number(kilometraje || 0) + Number(intervaloKm || 5000);

  const fechaVencimientoEstimada = (() => {
    try {
      const d = new Date(parseAndNormalizeDate(fechaIngreso));
      d.setMonth(d.getMonth() + mesesIntervalo);
      return formatDateSpanish(d.toISOString());
    } catch {
      return '';
    }
  })();

  const autoFillMaintenanceSummary = () => {
    const items: string[] = [];
    if (aceiteMotor) items.push(`Aceite Motor (${tipoAceiteMotor})`);
    if (filtroAceite) items.push('Filtro de Aceite');
    if (filtroAire) items.push('Filtro de Aire');
    if (filtroCombustible) items.push('Filtro de Combustible');
    if (filtroHabitaculo) items.push('Filtro de Habitáculo/AA');
    if (filtroCajaATF) items.push('Filtro de Caja ATF');
    if (aceiteCajaAutomatica) items.push('Aceite Caja Automática (ATF)');
    if (aceiteCajaManual) items.push('Aceite Caja Manual');
    if (correaDistribucion) items.push('Kit Correa de Distribución');
    if (bujias) items.push('Juego de Bujías');
    if (pastillasFreno) items.push('Pastillas de Freno');

    const nextKm = Number(kilometraje || 0) + Number(intervaloKm || 10000);
    const summary = `Mantenimiento Preventivo ${intervaloKm.toLocaleString()} km. Incluye: ${items.join(', ')}. Próximo service a los ${nextKm.toLocaleString()} km.`;

    if (fallaReportada) {
      setFallaReportada((prev) => `${prev}\n[${summary}]`);
    } else {
      setFallaReportada(summary);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!clienteNombre.trim()) {
      setValidationError("Falta completar el Nombre del Cliente (Sección 1).");
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!patente.trim()) {
      setValidationError("Falta completar la Patente del Vehículo (Sección 2).");
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setValidationError(null);

    const vehicle: Vehicle = {
      id: 'v_' + Date.now(),
      patente: patente.toUpperCase().trim(),
      marca: marca.trim() || 'Vehículo',
      modelo: modelo.trim() || 'Modelo',
      anio: Number(anio) || 2020,
      kilometraje: Number(kilometraje) || 0,
      nivelCombustible,
      observacionesVisuales: observacionesVisuales.trim(),
    };

    const finalInterval = Number(intervaloKm) || 5000;
    const finalProximo = customProximoKm && Number(customProximoKm) > 0
      ? Number(customProximoKm)
      : (Number(kilometraje || 0) + finalInterval);

    const isMaintenanceMentioned = fallaReportada.toLowerCase().includes('5.000') ||
      fallaReportada.toLowerCase().includes('5000') ||
      fallaReportada.toLowerCase().includes('service') ||
      fallaReportada.toLowerCase().includes('mantenimiento');

    const mantenimientoObj: MantenimientoChecklist | undefined = (enableMaintenance || isMaintenanceMentioned)
      ? {
          intervaloKm: finalInterval,
          filtroAceite,
          filtroAire,
          filtroCombustible,
          filtroHabitaculo,
          filtroCajaATF,
          aceiteMotor,
          tipoAceiteMotor,
          aceiteCajaAutomatica,
          aceiteCajaManual,
          correaDistribucion,
          bujias,
          pastillasFreno,
          proximoKmService: finalProximo,
        }
      : undefined;

    const newOrder: WorkOrder = {
      id: 'wo_' + Date.now(),
      numeroOrden: `OT-${Math.floor(1040 + Math.random() * 500)}`,
      fechaIngreso: parseAndNormalizeDate(fechaIngreso),
      clienteId: selectedClientId || 'c_' + Date.now(),
      clienteNombre: clienteNombre.trim(),
      clienteTelefono: clienteTelefono.trim(),
      vehiculo: vehicle,
      fallaReportada: fallaReportada.trim() || 'Ingreso general de taller',
      estado: 'ingresado',
      mecanicoAsignado,
      servicios,
      totalEstimado: servicios.length > 0 ? totalGeneralCalculado : (Number(totalEstimado) || 0),
      mantenimiento: mantenimientoObj,
    };

    onCreateOrder(newOrder);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full flex flex-col max-h-[92vh] shadow-2xl border border-slate-200 overflow-hidden">
        {/* Fixed Header */}
        <div className="flex items-center justify-between border-b border-slate-100 p-4 sm:p-5 shrink-0 bg-white gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-base sm:text-lg">Ingreso de Vehículo - Nueva Órden de Trabajo</h3>
            <p className="text-xs text-slate-500">Formulario de recepción y check-in inicial</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
        </div>

        {/* Form wrapping scrollable body and fixed footer */}
        <form ref={formRef} onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Fecha de Ingreso del Vehiculo */}
            <div className="flex items-center justify-between bg-amber-50/80 p-3 rounded-xl border border-amber-200">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-xs font-bold text-slate-800">Fecha / Hora de Ingreso:</span>
              </div>
              <input
                type="datetime-local"
                required
                value={fechaIngreso}
                onChange={(e) => setFechaIngreso(e.target.value)}
                className="px-3 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-hidden focus:border-amber-500"
              />
            </div>
            {validationError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{validationError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setValidationError(null)}
                  className="text-rose-500 hover:text-rose-700 font-bold text-sm px-1"
                >
                  &times;
                </button>
              </div>
            )}

          {/* Client Selection */}
          <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1">
              <User className="w-4 h-4" />
              1. Propietario / Cliente
            </h4>

            {clients.length > 0 && (
              <div className="space-y-2.5">
                {/* Quick Search by Patente or Client */}
                <div className="relative bg-amber-50/90 p-2.5 rounded-xl border border-amber-300">
                  <label className="text-[11px] font-extrabold text-amber-950 flex items-center gap-1.5 uppercase tracking-wide">
                    <Search className="w-3.5 h-3.5 text-amber-600" />
                    Buscar Rápido por Patente o Cliente:
                  </label>
                  <div className="relative mt-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={patenteSearchQuery}
                      onFocus={() => setShowPatenteResults(true)}
                      onChange={(e) => {
                        setPatenteSearchQuery(e.target.value);
                        setShowPatenteResults(true);
                      }}
                      placeholder="Escribe la patente (ej: AE 452 XY), marca o nombre..."
                      className="w-full pl-9 pr-8 py-2 bg-white border border-amber-400 rounded-lg text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                    />
                    {patenteSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setPatenteSearchQuery('');
                          setShowPatenteResults(false);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
                        title="Limpiar búsqueda"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {showPatenteResults && patenteSearchQuery.trim().length > 0 && (
                    <div className="mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 z-20 relative">
                      {patenteSearchMatches.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-500">
                          No se encontró ninguna patente o cliente con "<strong className="text-slate-800">{patenteSearchQuery}</strong>". Puedes registrarlo abajo.
                        </div>
                      ) : (
                        patenteSearchMatches.map(({ client, vehicle }, idx) => (
                          <button
                            key={`${client.id}_${vehicle?.id || idx}`}
                            type="button"
                            onClick={() => handleSelectClientAndVehicle(client, vehicle)}
                            className="w-full text-left px-3 py-2.5 hover:bg-amber-50 transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                {vehicle?.patente && (
                                  <span className="px-2 py-0.5 bg-slate-900 text-amber-400 font-mono font-black text-[11px] rounded">
                                    {vehicle.patente}
                                  </span>
                                )}
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {client.nombre}
                                </span>
                                {client.telefono && (
                                  <span className="text-[11px] text-slate-500 font-medium">
                                    ({client.telefono})
                                  </span>
                                )}
                              </div>
                              {vehicle && (
                                <p className="text-[11px] text-slate-600 mt-0.5">
                                  {vehicle.marca} {vehicle.modelo} {vehicle.anio ? `(${vehicle.anio})` : ''} • {Number(vehicle.kilometraje || 0).toLocaleString('es-PY')} km
                                </p>
                              )}
                            </div>
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md shrink-0">
                              Seleccionar
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-500">O Seleccionar de la Lista de Clientes:</label>
                  <select
                    value={selectedClientId}
                    onChange={(e) => handleSelectClient(e.target.value)}
                    className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="">-- O registrar nuevo cliente --</option>
                    {clients.map((c) => {
                      const patentesStr = (c.vehiculos || [])
                        .map((v) => v.patente)
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <option key={c.id} value={c.id}>
                          {c.nombre} ({c.telefono || 'Sin tel'}){patentesStr ? ` — ${patentesStr}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Nombre Cliente *</label>
                <input
                  type="text"
                  required
                  value={clienteNombre}
                  onChange={(e) => setClienteNombre(e.target.value)}
                  placeholder="Ej. Carlos Rodríguez"
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Teléfono / WhatsApp</label>
                <input
                  type="text"
                  value={clienteTelefono}
                  onChange={(e) => setClienteTelefono(e.target.value)}
                  placeholder="+54 9 11..."
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {/* Vehicle Check-In */}
          <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1">
                <Car className="w-4 h-4" />
                2. Ficha del Vehículo
              </h4>

              {selectedClientObj && selectedClientObj.vehiculos.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-500">Vehículos del cliente:</span>
                  {selectedClientObj.vehiculos.map((v) => {
                    const isCurrent = v.patente.toUpperCase() === patente.toUpperCase();
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => applyVehicleFields(v)}
                        className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] border transition-colors ${
                          isCurrent
                            ? 'bg-slate-900 text-amber-400 border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400'
                        }`}
                      >
                        {v.patente} ({v.marca})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Patente *</label>
                <input
                  type="text"
                  required
                  value={patente}
                  onChange={(e) => setPatente(e.target.value)}
                  placeholder="AE 452 XY"
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold uppercase text-amber-900 bg-amber-50/50"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Marca</label>
                <input
                  type="text"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  placeholder="Toyota"
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Modelo</label>
                <input
                  type="text"
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  placeholder="Hilux"
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-xs font-semibold text-slate-700">Año</label>
                <input
                  type="number"
                  value={anio}
                  onChange={(e) => setAnio(Number(e.target.value))}
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              {/* Kilometraje Inicial (Agrandado a pedido del usuario) */}
              <div className="bg-amber-50/90 p-2.5 rounded-xl border border-amber-300 shadow-2xs">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-amber-950 uppercase tracking-wide">
                    Kilometraje Inicial *
                  </label>
                  {Number(kilometraje) > 0 && (
                    <span className="text-[10px] font-bold text-amber-900 bg-amber-200/90 px-1.5 py-0.5 rounded">
                      {Number(kilometraje).toLocaleString('es-PY')} km
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <input
                    type="number"
                    value={kilometraje || ''}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setKilometraje(val);
                      if (intervaloKm) {
                        setCustomProximoKm(String(val + Number(intervaloKm)));
                      }
                    }}
                    placeholder="Ej. 85000"
                    className="w-full p-2 bg-white border-2 border-amber-400 focus:border-amber-600 rounded-lg text-base sm:text-lg font-black text-slate-950 shadow-inner"
                  />
                  <span className="text-xs font-black text-amber-950 shrink-0">km</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Nivel Combustible</label>
                <select
                  value={nivelCombustible}
                  onChange={(e) => setNivelCombustible(e.target.value as any)}
                  className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                >
                  <option value="Reserva">Reserva</option>
                  <option value="1/4">1/4 Tanque</option>
                  <option value="1/2">1/2 Tanque</option>
                  <option value="3/4">3/4 Tanque</option>
                  <option value="Lleno">Lleno</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Observaciones visuales (rayones, golpes...)</label>
              <input
                type="text"
                value={observacionesVisuales}
                onChange={(e) => setObservacionesVisuales(e.target.value)}
                placeholder="Ej. Pequeño rayón en paragolpes trasero"
                className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Maintenance & Service Section */}
          <div className="space-y-3 bg-emerald-50/60 p-4 rounded-xl border border-emerald-200">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-emerald-600" />
                3. Service / Mantenimiento Preventivo por Kilometraje
              </h4>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-emerald-900 bg-white px-2.5 py-1 rounded-lg border border-emerald-300">
                <input
                  type="checkbox"
                  checked={enableMaintenance}
                  onChange={(e) => setEnableMaintenance(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Activar Service</span>
              </label>
            </div>

            <p className="text-[11px] text-slate-600">
              Selecciona el intervalo de mantenimiento para cargar automáticamente filtros, lubricantes, caja manual/automática o correa de distribución.
            </p>

            {/* Quick Interval Selector Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-slate-600 mr-1">Intervalos:</span>
              {[
                { km: 5000, label: '+ 5.000 km (6 meses - Motor)' },
                { km: 7000, label: '+ 7.000 km (8 meses - Motor)' },
                { km: 10000, label: '+ 10.000 km (12 meses - Motor)' },
                { km: 20000, label: '+ 20.000 km (12 meses)' },
                { km: 50000, label: '+ 50.000 km (24 meses - Caja ATF)' },
                { km: 100000, label: '+ 100.000 km (36 meses - Distribución)' },
              ].map((item) => (
                <button
                  key={item.km}
                  type="button"
                  onClick={() => applyIntervalDefaults(item.km)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border cursor-pointer ${
                    enableMaintenance && intervaloKm === item.km
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs ring-2 ring-emerald-400'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Live calculation bar sumando lo seleccionado y mostrando vencimiento por fecha */}
            {enableMaintenance && (
              <div className="bg-emerald-950/5 border border-emerald-300/80 rounded-xl p-2.5 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap text-xs text-slate-800">
                  <span className="font-bold text-slate-700">Km Inicial:</span>
                  <span className="font-black text-sm text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-300 shadow-2xs">
                    {Number(kilometraje || 0).toLocaleString('es-PY')} km
                  </span>
                  <span className="font-black text-emerald-700 text-xs">+ {Number(intervaloKm || 5000).toLocaleString('es-PY')} km</span>
                  <span className="font-bold text-slate-700">= Próximo Km:</span>
                  <span className="font-black text-sm text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300 shadow-2xs">
                    {calculatedNextKm.toLocaleString('es-PY')} km
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 bg-white/95 px-2.5 py-1 rounded-lg border border-emerald-300 shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Vencimiento por Fecha:</span>
                  <span className="font-black text-emerald-950 underline decoration-emerald-500">
                    {fechaVencimientoEstimada || 'Calculando...'}
                  </span>
                  <span className="text-[10px] text-emerald-700">({mesesIntervalo} meses)</span>
                </div>
              </div>
            )}

            {/* Checklist Items */}
            {enableMaintenance && (
              <div className="space-y-3 pt-2 border-t border-emerald-200">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs text-slate-800">
                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={filtroAceite}
                      onChange={(e) => setFiltroAceite(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Filtro de Aceite</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={filtroAire}
                      onChange={(e) => setFiltroAire(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Filtro de Aire</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={filtroCombustible}
                      onChange={(e) => setFiltroCombustible(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Filtro Combustible</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={filtroHabitaculo}
                      onChange={(e) => setFiltroHabitaculo(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Filtro Habitáculo (A/A)</span>
                  </label>

                  <label className={`flex items-center gap-2 p-2 rounded-lg border font-semibold ${
                    filtroCajaATF
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}>
                    <input
                      type="checkbox"
                      checked={filtroCajaATF}
                      onChange={(e) => setFiltroCajaATF(e.target.checked)}
                      className="rounded text-amber-600"
                    />
                    <span>Filtro Caja ATF</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={aceiteMotor}
                      onChange={(e) => setAceiteMotor(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Aceite de Motor</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={bujias}
                      onChange={(e) => setBujias(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Bujías de Encendido</span>
                  </label>

                  {/* Special heavy interval items */}
                  <label className={`flex items-center gap-2 p-2 rounded-lg border font-bold ${
                    aceiteCajaAutomatica
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}>
                    <input
                      type="checkbox"
                      checked={aceiteCajaAutomatica}
                      onChange={(e) => setAceiteCajaAutomatica(e.target.checked)}
                      className="rounded text-amber-600"
                    />
                    <span>Aceite Caja Auto (ATF)</span>
                  </label>

                  <label className={`flex items-center gap-2 p-2 rounded-lg border font-bold ${
                    aceiteCajaManual
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}>
                    <input
                      type="checkbox"
                      checked={aceiteCajaManual}
                      onChange={(e) => setAceiteCajaManual(e.target.checked)}
                      className="rounded text-amber-600"
                    />
                    <span>Aceite Caja Manual</span>
                  </label>

                  <label className={`flex items-center gap-2 p-2 rounded-lg border font-bold ${
                    correaDistribucion
                      ? 'bg-rose-100 border-rose-300 text-rose-900'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}>
                    <input
                      type="checkbox"
                      checked={correaDistribucion}
                      onChange={(e) => setCorreaDistribucion(e.target.checked)}
                      className="rounded text-rose-600"
                    />
                    <span>Correa de Distribución</span>
                  </label>

                  <label className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={pastillasFreno}
                      onChange={(e) => setPastillasFreno(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Pastillas de Freno</span>
                  </label>
                </div>

                {/* Oil Type & Next Service Calculation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700">Tipo / Viscosidad Aceite Motor:</label>
                    <input
                      type="text"
                      value={tipoAceiteMotor}
                      onChange={(e) => setTipoAceiteMotor(e.target.value)}
                      placeholder="Ej. 5W30 Sintético, 10W40 Semisintético"
                      className="w-full mt-1 p-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                    />
                  </div>

                  <div className="bg-emerald-100/80 p-3 rounded-xl border border-emerald-300 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-extrabold text-emerald-950 uppercase tracking-wider">
                        Próximo Service (km objetivo):
                      </p>
                      <button
                        type="button"
                        onClick={autoFillMaintenanceSummary}
                        className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] rounded shadow-xs flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-amber-300" />
                        <span>Copiar a Falla</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={customProximoKm || (Number(kilometraje || 0) + Number(intervaloKm || 5000))}
                        onChange={(e) => setCustomProximoKm(e.target.value)}
                        placeholder="Ej. 55000"
                        className="w-full p-2 bg-white border-2 border-emerald-500 rounded-lg text-sm sm:text-base font-black text-emerald-950 shadow-inner"
                      />
                      <span className="text-xs font-black text-emerald-900 shrink-0">km</span>
                    </div>

                    <div className="space-y-0.5 text-[10px] text-emerald-800 font-semibold">
                      <p>
                        Sumando seleccionado: <strong>{Number(kilometraje || 0).toLocaleString('es-PY')} km</strong> + <strong>{Number(intervaloKm || 5000).toLocaleString('es-PY')} km</strong> = <strong>{calculatedNextKm.toLocaleString('es-PY')} km</strong>
                      </p>
                      {fechaVencimientoEstimada && (
                        <p className="text-emerald-950 font-bold flex items-center gap-1 pt-0.5 border-t border-emerald-200">
                          <Calendar className="w-3 h-3 text-emerald-700 shrink-0" />
                          <span>Vencimiento por Fecha: <strong>{fechaVencimientoEstimada}</strong> ({mesesIntervalo} meses)</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fault & Mechanic */}
          <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1">
              <Wrench className="w-4 h-4" />
              4. Falla Reportada y Mecánico
            </h4>

            <div>
              <label className="text-xs font-semibold text-slate-700">Falla reportada por el cliente *</label>
              <textarea
                required
                rows={2}
                value={fallaReportada}
                onChange={(e) => setFallaReportada(e.target.value)}
                placeholder="Ej. Service 80.000km, ruido al frenar en caliente, cambio de filtro..."
                className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">Mecánico Asignado</label>
                  {onOpenMechanicsModal && (
                    <button
                      type="button"
                      onClick={onOpenMechanicsModal}
                      className="text-[11px] font-bold text-amber-600 hover:text-amber-700 hover:underline flex items-center gap-1"
                    >
                      <Users className="w-3 h-3" />
                      <span>Gestionar Lista</span>
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <select
                    value={mecanicoAsignado}
                    onChange={(e) => {
                      if (e.target.value === '__NEW__') {
                        const newName = prompt('Nombre del nuevo mecánico / personal:');
                        if (newName && newName.trim()) {
                          setMecanicoAsignado(newName.trim());
                        }
                      } else {
                        setMecanicoAsignado(e.target.value);
                      }
                    }}
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900"
                  >
                    {mechanics.filter((m) => m.activo).length === 0 && (
                      <option value="">-- Sin mecánico asignado (Equipo del Taller) --</option>
                    )}
                    {mecanicoAsignado &&
                      !isDemoMechanicName(mecanicoAsignado) &&
                      !mechanics.some((m) => m.nombre === mecanicoAsignado) && (
                        <option value={mecanicoAsignado}>{mecanicoAsignado}</option>
                      )}
                    {mechanics
                      .filter((m) => m.activo)
                      .map((m) => (
                        <option key={m.id} value={m.nombre}>
                          {m.nombre} {m.especialidad ? `(${m.especialidad})` : ''}
                        </option>
                      ))}
                    <option value="__NEW__" className="font-bold text-amber-700 bg-amber-50">
                      + Agregar / Escribir otro mecánico...
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Monto Estimado Inicial ($)</span>
                  {servicios.length > 0 && (
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                      Autocalculado por trabajos
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  value={servicios.length > 0 ? totalGeneralCalculado : totalEstimado}
                  onChange={(e) => setTotalEstimado(Number(e.target.value))}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
                  readOnly={servicios.length > 0}
                />
              </div>
            </div>
          </div>

          {/* 5. Trabajos a Realizar (Servicios & Mano de Obra) */}
          <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1.5">
              <Wrench className="w-4 h-4" />
              5. Trabajos a Realizar / Servicios
            </h4>

            {servicios.length > 0 && (
              <div className="space-y-2">
                {servicios.map((s, idx) => (
                  <div key={s.id} className="p-3 bg-white border border-slate-200 rounded-xl space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={s.descripcion}
                        onChange={(e) => handleUpdateServiceDesc(s.id, e.target.value)}
                        placeholder="Descripción de la tarea"
                        className="flex-1 p-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 text-xs"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-slate-500 text-[11px] font-medium">Mano obra $:</span>
                        <input
                          type="number"
                          value={s.costoManoObra}
                          onChange={(e) => handleUpdateServiceCost(s.id, Number(e.target.value))}
                          className="w-24 p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs font-bold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveService(s.id)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                        title="Eliminar este trabajo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {(s.repuestosUtilizados || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Repuestos:</span>
                        {(s.repuestosUtilizados || []).map((r, rIdx) => (
                          <span key={rIdx} className="bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold px-2 py-0.5 rounded flex items-center gap-1">
                            {r.nombreRepuesto} ({r.cantidad}x ${r.precioUnitario.toLocaleString('es-AR')})
                            <button
                              type="button"
                              onClick={() => handleRemovePartFromService(s.id, rIdx)}
                              className="hover:text-rose-700 font-bold ml-1"
                              title="Quitar repuesto"
                            >
                              &times;
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <div className="sm:col-span-8">
                <input
                  type="text"
                  placeholder="Ej. Cambio de pastillas de freno, Cambio de aceite..."
                  value={newServiceDesc}
                  onChange={(e) => setNewServiceDesc(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900"
                />
              </div>
              <div className="sm:col-span-4 flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder="Mano obra ($)"
                  value={newServiceCost}
                  onChange={(e) => setNewServiceCost(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleAddService}
                  disabled={!newServiceDesc.trim()}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-400 font-bold text-xs rounded-lg transition-colors flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Agregar</span>
                </button>
              </div>
            </div>
          </div>

          {/* 6. Repuestos / Materiales a Utilizar */}
          <div className="space-y-3 bg-amber-50/40 border border-amber-200/80 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-amber-500" />
              6. Cargar Repuestos / Insumos
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
              {/* Inventory dropdown */}
              <div className="sm:col-span-5">
                <select
                  value={selectedInventoryPartId}
                  onChange={(e) => handleSelectInventoryRepuesto(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900"
                >
                  <option value="">-- Buscar en Inventario o Escribir Manual --</option>
                  {inventory.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre} (Stock: {item.stockActual}) - ${item.precioVenta.toLocaleString('es-AR')}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Name */}
              <div className="sm:col-span-4">
                <input
                  type="text"
                  placeholder="Nombre repuesto"
                  value={repuestoNombre}
                  onChange={(e) => setRepuestoNombre(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900"
                />
              </div>

              {/* Price */}
              <div className="sm:col-span-3">
                <input
                  type="number"
                  placeholder="Precio ($)"
                  value={repuestoPrecio}
                  onChange={(e) => setRepuestoPrecio(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <label className="text-slate-600 font-semibold">Cant:</label>
                  <input
                    type="number"
                    min={1}
                    value={repuestoCantidad}
                    onChange={(e) => setRepuestoCantidad(Math.max(1, Number(e.target.value)))}
                    className="w-16 p-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-center text-slate-900"
                  />
                </div>

                {servicios.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <label className="text-slate-600 font-semibold">Asignar a:</label>
                    <select
                      value={targetServiceId}
                      onChange={(e) => setTargetServiceId(e.target.value)}
                      className="p-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 font-medium"
                    >
                      <option value="AUTO">Última tarea / Tarea actual</option>
                      {servicios.map((s, idx) => (
                        <option key={s.id} value={s.id}>
                          {idx + 1}. {s.descripcion || 'Sin título'}
                        </option>
                      ))}
                      <option value="NEW">+ Crear nueva línea "Repuestos"</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddRepuestoDirect}
                disabled={!repuestoNombre.trim()}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-xs transition-colors flex items-center gap-1 shadow-2xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Agregar Repuesto</span>
              </button>
            </div>
          </div>

          {/* Suma General / Resumen de Costos */}
          <div className="bg-slate-900 text-white p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-md mt-4">
            <div>
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider block">
                Suma General de la Órden
              </span>
              <div className="flex flex-wrap items-center gap-3 text-xs mt-1 text-slate-300 font-medium">
                <span>Mano de obra: <strong className="text-white">${totalManoObra.toLocaleString('es-AR')}</strong></span>
                <span>•</span>
                <span>Repuestos / Insumos: <strong className="text-white">${totalRepuestos.toLocaleString('es-AR')}</strong></span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">TOTAL ESTIMADO GENERAL</span>
              <span className="text-2xl font-extrabold text-amber-400">
                ${(servicios.length > 0 ? totalGeneralCalculado : Number(totalEstimado) || 0).toLocaleString('es-AR')}
              </span>
            </div>
          </div>

          </div>

          {/* Fixed Footer */}
          <div className="border-t border-slate-100 p-4 sm:p-5 shrink-0 bg-white flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs"
            >
              Crear Órden de Trabajo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
