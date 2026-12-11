import React from 'react';
import {
  Wrench,
  LayoutDashboard,
  ClipboardList,
  Users,
  Package,
  FileText,
  Building2,
  LogIn,
  LogOut,
  UserPlus,
  Car,
  UserCheck,
  Phone,
  CreditCard,
  ShieldAlert,
  Smartphone,
  Download,
  Sparkles,
  FileSpreadsheet,
  MessageSquare,
  RotateCcw,
  Trash2,
  Share2,
  Settings,
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { Workshop } from '../types/tallerya';
import { getEffectivePlanInfo } from '../utils/planUtils';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  workOrdersCount: number;
  lowStockCount: number;
  remindersCount?: number;
  onOpenImportModal: () => void;
  onOpenGoogleSheetsModal?: () => void;
  onOpenWhatsAppReminders?: () => void;
  onResetDemoData?: () => void;
  currentUser: FirebaseUser | null;
  workshop: Workshop | null;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onSignOut: () => void;
  onOpenClientLookup: () => void;
  onOpenMechanicsModal: () => void;
  onOpenSubscriptionModal: () => void;
  onOpenAdminPanel?: () => void;
  onOpenDeleteData?: () => void;
  onInstallApp?: () => void;
  onOpenGuideAssistant?: () => void;
  onCopyClientPortalLink?: () => void;
  onOpenClientPortal?: () => void;
}

export function Sidebar({
  activeTab,
  setActiveTab,
  workOrdersCount,
  lowStockCount,
  remindersCount = 0,
  onOpenImportModal,
  onOpenGoogleSheetsModal,
  onOpenWhatsAppReminders,
  onResetDemoData,
  currentUser,
  workshop,
  onOpenAuth,
  onSignOut,
  onOpenClientLookup,
  onOpenMechanicsModal,
  onOpenSubscriptionModal,
  onOpenAdminPanel,
  onOpenDeleteData,
  onInstallApp,
  onOpenGuideAssistant,
  onCopyClientPortalLink,
  onOpenClientPortal,
}: SidebarProps) {
  const planInfo = getEffectivePlanInfo(workshop, currentUser?.email);
  const isPaidPlan = planInfo.planKey !== 'trial';

  const menuItems = [
    {
      id: 'dashboard',
      label: 'Panel Principal',
      icon: LayoutDashboard,
    },
    {
      id: 'orders',
      label: 'Órdenes de Trabajo',
      icon: ClipboardList,
      badge: workOrdersCount > 0 ? workOrdersCount : undefined,
    },
    {
      id: 'clients',
      label: 'Clientes y Vehículos',
      icon: Users,
    },
    {
      id: 'inventory',
      label: 'Inventario / Repuestos',
      icon: Package,
      badge: lowStockCount > 0 ? `${lowStockCount} !` : undefined,
      badgeColor: 'bg-amber-500 text-white',
    },
    {
      id: 'budgets',
      label: 'Presupuestos',
      icon: FileText,
    },
    {
      id: 'settings',
      label: 'Configurar Taller',
      icon: Settings,
    },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 border-r border-slate-800">
      {/* Brand Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-400 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
            <Wrench className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="font-extrabold text-white text-lg tracking-tight leading-none">
              <span className="text-amber-400">Mi</span>Taller
            </h1>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Gestión Multi-Taller</p>
            <a
              href="https://wa.me/595975635770"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 mt-1 transition-colors"
            >
              <Phone className="w-3 h-3 shrink-0 text-amber-400" />
              <span>Contacto: +595975635770</span>
            </a>
          </div>
        </div>
      </div>

      {/* Workshop Profile / Cloud Account Card */}
      <div className="p-3 mx-3 mt-3 bg-slate-800/90 border border-slate-700/80 rounded-xl space-y-2">
        {currentUser ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-extrabold text-emerald-400 tracking-wider flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Nube Sincronizada
              </span>
              <button
                onClick={onSignOut}
                className="text-[11px] text-slate-400 hover:text-red-400 flex items-center gap-1 transition-colors font-medium"
                title="Cerrar sesión"
              >
                <LogOut className="w-3 h-3" />
                Salir
              </button>
            </div>

            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                <p className="text-xs font-bold text-white truncate">
                  {workshop?.nombreTaller || 'Mi Taller Mecánico'}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 text-[10px] font-black rounded-md uppercase tracking-wider shrink-0 ${
                  planInfo.planKey === 'anual' || planInfo.planKey === 'pro'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : planInfo.planKey === 'basico'
                    ? 'bg-blue-500 text-white shadow-xs'
                    : 'bg-slate-700 text-amber-300 border border-slate-600'
                }`}
              >
                {planInfo.planKey === 'trial' ? 'TRIAL' : planInfo.shortBadge}
              </span>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-700/60">
              <span className="truncate max-w-[110px]" title={workshop?.nombreOwner || currentUser.email || ''}>
                {workshop?.nombreOwner ? `Dueño: ${workshop.nombreOwner}` : currentUser.email}
              </span>
              <span className="font-mono text-slate-300 bg-slate-900/80 px-1.5 py-0.5 rounded-sm border border-slate-700/50 text-[10px] shrink-0">
                Cód: <span className="text-amber-300 font-bold">{workshop?.licenseCode || workshop?.subscription?.licenseCode || 'PRO-XZ6EM-2026'}</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-center py-0.5">
            <div className="flex items-center justify-center gap-1.5 text-amber-400 font-semibold text-xs">
              <Building2 className="w-4 h-4" />
              <span>¿Tienes tu propio taller?</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              Registra tu taller gratis para guardar tus clientes y datos en tu propia cuenta.
            </p>
            <div className="pt-1">
              <button
                onClick={() => onOpenAuth('login')}
                className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Acceder / Registrar Taller</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
        <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Módulos del Taller
        </div>

        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all duration-150 ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-md shadow-amber-500/10'
                  : 'hover:bg-slate-800/80 text-slate-400 hover:text-slate-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`px-2 py-0.5 text-xs rounded-full font-bold ${
                    item.badgeColor || (isActive ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-slate-300')
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <button
          onClick={onOpenMechanicsModal}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm hover:bg-slate-800/80 text-slate-400 hover:text-slate-100 transition-all"
        >
          <UserCheck className="w-5 h-5 text-amber-400" />
          <span>Mecánicos / Personal</span>
        </button>

        {onOpenGuideAssistant && (
          <button
            onClick={onOpenGuideAssistant}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-sm bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 transition-all shadow-xs"
          >
            <div className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
              <span>Asistente Guía</span>
            </div>
            <span className="px-2 py-0.5 text-[10px] rounded-full font-extrabold bg-amber-500 text-slate-950 uppercase tracking-wider">
              AYUDA
            </span>
          </button>
        )}

        {onOpenWhatsAppReminders && (
          <button
            onClick={onOpenWhatsAppReminders}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-sm bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-all shadow-xs"
          >
            <div className="flex items-center gap-3">
              <MessageSquare className="w-5 h-5 text-emerald-400" />
              <span>Recordatorios WhatsApp</span>
            </div>
            {remindersCount > 0 ? (
              <span className="px-2 py-0.5 text-[10px] rounded-full font-extrabold bg-emerald-500 text-slate-950 uppercase tracking-wider animate-pulse">
                {remindersCount}
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] rounded-full font-extrabold bg-emerald-500/20 text-emerald-300 uppercase tracking-wider">
                AUTO
              </span>
            )}
          </button>
        )}

        {onOpenGoogleSheetsModal && (
          <button
            onClick={onOpenGoogleSheetsModal}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-xs border ${
              planInfo.allowGoogleDriveImport
                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800/70 hover:bg-slate-800 text-slate-300 border-slate-700'
            }`}
            title={
              planInfo.allowGoogleDriveImport
                ? 'Importar datos desde Google Drive / Sheets'
                : 'Disponible en Plan B Pro Taller y Plan C Anual Pro'
            }
          >
            <div className="flex items-center gap-3">
              <FileSpreadsheet className={`w-5 h-5 ${planInfo.allowGoogleDriveImport ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span>Importar Google Drive</span>
            </div>
            {planInfo.allowGoogleDriveImport ? (
              <span className="px-2 py-0.5 text-[10px] rounded-full font-extrabold bg-emerald-500 text-slate-950 uppercase tracking-wider">
                SHEETS
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] rounded-full font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase tracking-wider">
                PLAN B/C
              </span>
            )}
          </button>
        )}

        <button
          onClick={onOpenSubscriptionModal}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border border-amber-500/30 text-amber-300 hover:text-amber-200 hover:bg-amber-500/25 transition-all shadow-xs"
        >
          <div className="flex items-center gap-3">
            <CreditCard className="w-5 h-5 text-amber-400" />
            <span className="font-bold">Suscripción & Plan</span>
          </div>
          <span className="px-2 py-0.5 text-[10px] rounded-full font-bold bg-amber-500 text-slate-950 uppercase tracking-wider">
            {isPaidPlan ? planInfo.shortBadge : 'Pagar / Plan'}
          </span>
        </button>

        {onInstallApp && (
          <button
            onClick={onInstallApp}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold text-sm bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-all shadow-xs"
          >
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-emerald-400" />
              <span>Instalar App</span>
            </div>
            <span className="px-2 py-0.5 text-[10px] rounded-full font-extrabold bg-emerald-500 text-slate-950 uppercase tracking-wider">
              GRATIS
            </span>
          </button>
        )}

        {onOpenAdminPanel && (
          <button
            onClick={onOpenAdminPanel}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm hover:bg-slate-800 text-slate-400 hover:text-amber-400 border border-slate-800 transition-all shadow-xs"
          >
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
              <span className="font-semibold">Panel Administrador</span>
            </div>
            <span className="px-2 py-0.5 text-[10px] rounded-full font-bold bg-slate-800 text-amber-400 border border-amber-500/30 uppercase tracking-wider">
              Admin
            </span>
          </button>
        )}

        {currentUser && onOpenDeleteData && (
          <button
            onClick={onOpenDeleteData}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm hover:bg-red-950/50 text-red-400 hover:text-red-300 border border-red-900/40 transition-all shadow-xs"
          >
            <div className="flex items-center gap-3">
              <Trash2 className="w-5 h-5 text-red-400" />
              <span className="font-bold">Eliminar Datos</span>
            </div>
            <span className="px-2 py-0.5 text-[10px] rounded-full font-bold bg-red-950 text-red-400 border border-red-800 uppercase tracking-wider">
              Borrar
            </span>
          </button>
        )}

        <div className="pt-3 border-t border-slate-800 mt-3 space-y-2">
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Servicios para Clientes & Conductores
          </div>
          <div className="space-y-2">
            {onCopyClientPortalLink && (
              <button
                onClick={onCopyClientPortalLink}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold text-sm bg-emerald-950/60 border border-emerald-800/80 text-emerald-400 hover:bg-emerald-900/60 transition-all shadow-xs"
              >
                <Share2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="text-left">
                  <span className="block leading-tight font-extrabold">Copiar Link para Clientes</span>
                  <span className="text-[10px] text-emerald-300/80 font-normal">Para enviar por WhatsApp</span>
                </div>
              </button>
            )}

            <button
              onClick={onOpenClientLookup}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-amber-500/10 to-amber-500/5 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-all shadow-xs"
            >
              <Car className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="text-left">
                <span className="block leading-tight font-bold">Consulta por Patente</span>
                <span className="text-[10px] text-slate-400 font-normal">Historial online para clientes</span>
              </div>
            </button>
          </div>
        </div>
      </nav>
    </aside>
  );
}
