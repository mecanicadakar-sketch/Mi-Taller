import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  Users,
  Package,
  ClipboardList,
  Loader2,
  Download,
  RefreshCw,
  FileCode2,
  X,
  FileCheck2
} from 'lucide-react';
import {
  parseExcelFile,
  parseCsvContent,
  downloadExcelTemplate,
  mapSheetRowsToEntities,
  executeImportToFirestore,
  ParsedSheetData,
  ImportPreviewResult
} from '../services/googleDriveImportService';
import { Client, InventoryItem, WorkOrder } from '../types/tallerya';

interface GoogleSheetsImportModalProps {
  tallerId: string;
  onClose: () => void;
  onImportSuccess?: (data: { clients: Client[]; inventory: InventoryItem[]; workOrders: WorkOrder[] }) => void;
}

export function GoogleSheetsImportModal({
  tallerId,
  onClose,
  onImportSuccess,
}: GoogleSheetsImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheetName, setActiveSheetName] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [importType, setImportType] = useState<'auto' | 'clients' | 'inventory' | 'orders'>('auto');

  // Manual fallback paste mode
  const [manualMode, setManualMode] = useState<boolean>(false);
  const [pastedCsv, setPastedCsv] = useState<string>('');

  // Loading & status states
  const [loading, setLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Parsed results
  const [parsedData, setParsedData] = useState<ParsedSheetData | null>(null);
  const [previewResult, setPreviewResult] = useState<ImportPreviewResult | null>(null);

  // Success state
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSummary, setSaveSummary] = useState<{
    clientsSaved: number;
    inventorySaved: number;
    ordersSaved: number;
  } | null>(null);

  const processExcelFile = async (
    file: File,
    preferredSheet?: string,
    targetType: 'auto' | 'clients' | 'inventory' | 'orders' = importType
  ) => {
    const lowerName = file.name.toLowerCase();
    const isValidExt =
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.txt');

    if (!isValidExt) {
      setErrorMessage(
        'Formato de archivo no compatible. Selecciona un archivo Excel (.xlsx, .xls) o CSV (.csv).'
      );
      return;
    }

    try {
      setLoading(true);
      setErrorMessage('');
      setSaveSummary(null);
      setStatusMessage(`Leyendo archivo "${file.name}"...`);

      const data = await parseExcelFile(file, preferredSheet);
      setSelectedFile(file);
      setSheetNames(data.sheetNames);
      setActiveSheetName(data.activeSheetName);
      setParsedData(data);

      const mapped = mapSheetRowsToEntities(data.rows, tallerId, targetType);
      setPreviewResult(mapped);

      if (mapped.rawRowsCount === 0) {
        setErrorMessage('El archivo no contiene filas con datos en la hoja seleccionada.');
        setStatusMessage('');
      } else {
        setStatusMessage(
          `Se analizaron ${mapped.rawRowsCount} filas desde "${file.name}"${data.sheetNames.length > 1 ? ` (hoja: ${data.activeSheetName})` : ''}.`
        );
      }
    } catch (err: any) {
      console.error('Excel parse error:', err);
      setErrorMessage(
        'No se pudo leer el archivo Excel: ' + (err?.message || 'Verifica que el archivo no esté dañado o protegido con contraseña.')
      );
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processExcelFile(file);
    }
    // Reset input so re-selecting the same file still triggers onChange
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processExcelFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleSheetChange = (nextSheet: string) => {
    setActiveSheetName(nextSheet);
    if (selectedFile) {
      processExcelFile(selectedFile, nextSheet, importType);
    }
  };

  const handleImportTypeChange = (nextType: 'auto' | 'clients' | 'inventory' | 'orders') => {
    setImportType(nextType);
    if (parsedData && parsedData.rows.length > 0) {
      const mapped = mapSheetRowsToEntities(parsedData.rows, tallerId, nextType);
      setPreviewResult(mapped);
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setSheetNames([]);
    setActiveSheetName('');
    setParsedData(null);
    setPreviewResult(null);
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleAnalyzeManualText = () => {
    setErrorMessage('');
    setSaveSummary(null);

    if (!pastedCsv.trim()) {
      setErrorMessage('Por favor pega el contenido de la tabla de Excel o CSV.');
      return;
    }

    try {
      setLoading(true);
      setStatusMessage('Procesando texto CSV / Tabla...');
      const data = parseCsvContent(pastedCsv);
      setParsedData(data);

      const mapped = mapSheetRowsToEntities(data.rows, tallerId, importType);
      setPreviewResult(mapped);
      setStatusMessage(`Analizadas ${mapped.rawRowsCount} filas correctamente.`);
    } catch (err: any) {
      setErrorMessage('Error al procesar el texto: ' + (err?.message || String(err)));
    } finally {
      setLoading(false);
    }
  };

  // Execute import to Firestore
  const handleImportToFirebase = async () => {
    if (!previewResult) return;
    try {
      setSaving(true);
      setErrorMessage('');
      const res = await executeImportToFirestore(tallerId, {
        clients: previewResult.clients,
        inventory: previewResult.inventory,
        workOrders: previewResult.workOrders,
      });

      setSaveSummary(res);
      if (onImportSuccess && previewResult) {
        onImportSuccess({
          clients: previewResult.clients,
          inventory: previewResult.inventory,
          workOrders: previewResult.workOrders,
        });
      }

      // Auto close modal smoothly after 1.5 seconds
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setErrorMessage('Error al guardar en Firebase: ' + (err?.message || String(err)));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-5 sm:p-7 space-y-5 shadow-2xl border border-slate-200 my-6 max-h-[92vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-600 rounded-xl shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-slate-900 text-base sm:text-lg flex flex-wrap items-center gap-1.5">
                <span>Importar Archivos desde</span>
                <span className="text-emerald-600">Excel / PC</span>
              </h3>
              <p className="text-xs text-slate-500">
                Carga tus planillas .xlsx, .xls o .csv de clientes, vehículos, repuestos y órdenes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input Controls */}
        <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-emerald-600" />
              {manualMode ? 'Pegar datos desde Excel / CSV:' : 'Selecciona un archivo Excel desde tu PC:'}
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={downloadExcelTemplate}
                className="text-xs text-slate-600 hover:text-emerald-700 font-semibold flex items-center gap-1 cursor-pointer"
                title="Descargar una planilla Excel de ejemplo con las columnas recomendadas"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Descargar plantilla Excel</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setManualMode(!manualMode);
                  setErrorMessage('');
                  setStatusMessage('');
                }}
                className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold underline flex items-center gap-1 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {manualMode ? 'Subir archivo Excel' : 'Pegar texto CSV/Tabla'}
              </button>
            </div>
          </div>

          {!manualMode ? (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.txt"
                onChange={handleFileInputChange}
                className="hidden"
              />

              {!selectedFile ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all ${
                    isDragging
                      ? 'border-emerald-500 bg-emerald-50 scale-[1.01]'
                      : 'border-slate-300 bg-white hover:border-emerald-500 hover:bg-emerald-50/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                    {loading ? (
                      <Loader2 className="w-6 h-6 animate-spin" />
                    ) : (
                      <Upload className="w-6 h-6" />
                    )}
                  </div>
                  <p className="text-sm font-extrabold text-slate-900">
                    {loading ? 'Analizando archivo Excel...' : 'Haz clic aquí o arrastra tu archivo Excel'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Formatos compatibles: <strong>.xlsx</strong>, <strong>.xls</strong> y <strong>.csv</strong>
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
                      <FileCheck2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {selectedFile.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {(selectedFile.size / 1024).toFixed(1)} KB
                        {sheetNames.length > 1 ? ` • ${sheetNames.length} hojas detectadas` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      Cambiar archivo
                    </button>
                    <button
                      type="button"
                      onClick={handleClearFile}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Quitar archivo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Sheet selector when workbook has multiple tabs */}
              {sheetNames.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-600">Hoja del Excel:</span>
                  <select
                    value={activeSheetName}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
                  >
                    {sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <textarea
              rows={4}
              value={pastedCsv}
              onChange={(e) => setPastedCsv(e.target.value)}
              placeholder="Pega aquí el contenido copiado de Excel (separado por comas o tabulaciones)..."
              className="w-full p-3 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          )}

          {/* Import Entity Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Tipo de Datos:</span>
              <select
                value={importType}
                onChange={(e) => handleImportTypeChange(e.target.value as any)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                <option value="auto">Detección Automática</option>
                <option value="clients">Clientes y Vehículos</option>
                <option value="inventory">Inventario / Repuestos / Servicios</option>
                <option value="orders">Órdenes de Trabajo</option>
              </select>
            </div>

            {manualMode ? (
              <button
                type="button"
                onClick={handleAnalyzeManualText}
                disabled={loading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Analizar Datos</span>
                  </>
                )}
              </button>
            ) : (
              selectedFile && (
                <button
                  type="button"
                  onClick={() => processExcelFile(selectedFile, activeSheetName, importType)}
                  disabled={loading}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Procesando...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Volver a Analizar</span>
                    </>
                  )}
                </button>
              )
            )}
          </div>
        </div>

        {/* Status or Error Messages */}
        {statusMessage && !errorMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Results Preview */}
        {previewResult && (
          <div className="space-y-3 border border-slate-200 rounded-2xl p-4 bg-white">
            <h4 className="font-extrabold text-slate-900 text-sm flex flex-wrap items-center justify-between gap-2">
              <span>Vista Previa de Registros Detectados:</span>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                {previewResult.rawRowsCount} Filas Analizadas
              </span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Clients Card */}
              <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/50 space-y-1">
                <div className="flex items-center justify-between text-blue-900 font-bold text-xs">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Clientes & Vehículos</span>
                  </div>
                  <span className="bg-blue-600 text-white text-[11px] px-2 py-0.5 rounded-full">
                    {previewResult.clients.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {previewResult.clients.length > 0
                    ? `Ej: ${previewResult.clients[0].nombre}`
                    : 'Sin clientes detectados'}
                </p>
              </div>

              {/* Inventory Card */}
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 space-y-1">
                <div className="flex items-center justify-between text-amber-950 font-bold text-xs">
                  <div className="flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-amber-600" />
                    <span>Repuestos / Servicios</span>
                  </div>
                  <span className="bg-amber-500 text-slate-950 text-[11px] px-2 py-0.5 rounded-full">
                    {previewResult.inventory.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {previewResult.inventory.length > 0
                    ? `Ej: ${previewResult.inventory[0].nombre}`
                    : 'Sin items detectados'}
                </p>
              </div>

              {/* Work Orders Card */}
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1">
                <div className="flex items-center justify-between text-emerald-950 font-bold text-xs">
                  <div className="flex items-center gap-1.5">
                    <ClipboardList className="w-4 h-4 text-emerald-600" />
                    <span>Órdenes de Trabajo</span>
                  </div>
                  <span className="bg-emerald-600 text-white text-[11px] px-2 py-0.5 rounded-full">
                    {previewResult.workOrders.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {previewResult.workOrders.length > 0
                    ? `Ej: ${previewResult.workOrders[0].clienteNombre}`
                    : 'Sin órdenes detectadas'}
                </p>
              </div>
            </div>

            {/* First 3 Rows Preview Table */}
            {parsedData && parsedData.headers.length > 0 && (
              <div className="mt-3 overflow-x-auto max-h-40 border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      {parsedData.headers.slice(0, 6).map((h, i) => (
                        <th key={i} className="p-2 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedData.rows.slice(0, 3).map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {parsedData.headers.slice(0, 6).map((h, j) => (
                          <td key={j} className="p-2 text-slate-700 whitespace-nowrap">
                            {r[h] || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Save Summary Toast */}
        {saveSummary && (
          <div className="p-4 bg-emerald-500 text-slate-950 font-bold rounded-2xl shadow-lg space-y-1">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="w-5 h-5 text-slate-950" />
              <span>¡Importación Completada con Éxito!</span>
            </div>
            <div className="text-xs font-semibold text-slate-900 flex flex-wrap gap-4 pt-1">
              <span>{saveSummary.clientsSaved} Clientes guardados</span>
              <span>{saveSummary.inventorySaved} Items de Inventario guardados</span>
              <span>{saveSummary.ordersSaved} Órdenes guardadas</span>
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Cerrar
          </button>

          <div className="flex items-center gap-3">
            {previewResult && (
              <button
                onClick={handleImportToFirebase}
                disabled={saving || (previewResult.clients.length === 0 && previewResult.inventory.length === 0 && previewResult.workOrders.length === 0)}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Guardando en Firebase...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Confirmar e Importar a Firebase</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
