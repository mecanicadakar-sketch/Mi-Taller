import { Client, SubscriptionPlan, Workshop } from '../types/tallerya';

export interface PlanDefinition {
  id: 'basico' | 'pro' | 'anual';
  codeLabel: string; // 'Plan A' | 'Plan B' | 'Plan C'
  name: string;
  shortName: string;
  billingLabel: string;
  maxVehicles: number; // Infinity for unlimited
  maxVehiclesLabel: string;
  discountBadge: string;
  promoDetail: string;
  allowGoogleDriveImport: boolean;
  features: { text: string; included: boolean; highlight?: boolean }[];
}

export const PLAN_DEFINITIONS: Record<'basico' | 'pro' | 'anual', PlanDefinition> = {
  basico: {
    id: 'basico',
    codeLabel: 'Plan A',
    name: 'Plan A Básico',
    shortName: 'Plan A',
    billingLabel: 'Mensual',
    maxVehicles: 50,
    maxVehiclesLabel: 'Hasta 50 Vehículos',
    discountBadge: 'Sin descuento',
    promoDetail: 'Pago mensual estándar sin descuento',
    allowGoogleDriveImport: false,
    features: [
      { text: 'Hasta 50 Vehículos registrados', included: true, highlight: true },
      { text: 'Sin descuento (tarifa mensual estándar)', included: true },
      { text: 'No incluye Importar de Google Drive', included: false },
      { text: 'Gestión de Clientes y Órdenes de trabajo', included: true },
      { text: 'Control de Repuestos e Inventario', included: true },
      { text: 'PDF, Impresión y Consulta por Patente', included: true },
    ],
  },
  pro: {
    id: 'pro',
    codeLabel: 'Plan B',
    name: 'Plan B Pro Taller',
    shortName: 'Plan B Pro',
    billingLabel: 'Mensual / Semestral',
    maxVehicles: 100,
    maxVehiclesLabel: 'Hasta 100 Vehículos',
    discountBadge: 'Paga 5, 1 mes gratis',
    promoDetail: 'Pagando 5 meses tienes 1 mes gratis (6 meses totales)',
    allowGoogleDriveImport: true,
    features: [
      { text: 'Hasta 100 Vehículos registrados', included: true, highlight: true },
      { text: 'Paga 5 meses y lleva 1 mes GRATIS', included: true, highlight: true },
      { text: 'Incluye Importar de Google Drive / Sheets', included: true, highlight: true },
      { text: 'Asignación de Múltiples Mecánicos', included: true },
      { text: 'Recordatorios WhatsApp y Presupuestos', included: true },
      { text: 'Soporte Directo y Prioritario', included: true },
    ],
  },
  anual: {
    id: 'anual',
    codeLabel: 'Plan C',
    name: 'Plan C Anual Pro',
    shortName: 'Plan C Anual',
    billingLabel: 'Anual',
    maxVehicles: Infinity,
    maxVehiclesLabel: 'Vehículos Ilimitados',
    discountBadge: 'Paga 10, 2 meses gratis',
    promoDetail: 'Pagando 10 meses tienes 2 meses gratis (12 meses totales)',
    allowGoogleDriveImport: true,
    features: [
      { text: 'Vehículos ILIMITADOS (sin tope)', included: true, highlight: true },
      { text: 'Paga 10 meses y lleva 2 meses GRATIS', included: true, highlight: true },
      { text: 'Incluye Importar de Google Drive / Sheets', included: true, highlight: true },
      { text: 'Todo lo incluido en el Plan B Pro Taller', included: true },
      { text: 'Configuración y migración inicial asistida', included: true },
      { text: 'Garantía de precio congelado', included: true },
    ],
  },
};

export function normalizePlanKey(plan?: SubscriptionPlan | string): 'trial' | 'basico' | 'pro' | 'anual' {
  if (!plan) return 'trial';
  if (plan === 'basico') return 'basico';
  if (plan === 'pro') return 'pro';
  if (plan === 'anual' || plan === 'enterprise') return 'anual';
  return 'trial';
}

export function isMasterWorkshop(workshop?: Workshop | null, userEmail?: string | null): boolean {
  const email = (userEmail || workshop?.email || '').toLowerCase().trim();
  const id = workshop?.id || '';
  return (
    email === 'mecanicadakar@gmail.com' ||
    id === '8zOO1dluXNhwYkxQFbAI1KetnQ2' ||
    id === '8zOO1dluXNhwYkxQFbAl1KetnQ2' ||
    id === 'mecanicadakar@gmail.com' ||
    workshop?.nombreOwner?.toLowerCase() === 'mecanicadakar'
  );
}

export function getEffectivePlanInfo(
  workshop?: Workshop | null,
  userEmail?: string | null
): {
  planKey: 'trial' | 'basico' | 'pro' | 'anual';
  displayName: string;
  shortBadge: string;
  maxVehicles: number;
  allowGoogleDriveImport: boolean;
} {
  if (isMasterWorkshop(workshop, userEmail)) {
    return {
      planKey: 'anual',
      displayName: PLAN_DEFINITIONS.anual.name,
      shortBadge: 'PLAN C PRO',
      maxVehicles: Infinity,
      allowGoogleDriveImport: true,
    };
  }

  const normalized = normalizePlanKey(workshop?.subscription?.plan);
  if (normalized === 'basico') {
    return {
      planKey: 'basico',
      displayName: PLAN_DEFINITIONS.basico.name,
      shortBadge: 'PLAN A (50v)',
      maxVehicles: 50,
      allowGoogleDriveImport: false,
    };
  }
  if (normalized === 'pro') {
    return {
      planKey: 'pro',
      displayName: PLAN_DEFINITIONS.pro.name,
      shortBadge: 'PLAN B PRO',
      maxVehicles: 100,
      allowGoogleDriveImport: true,
    };
  }
  if (normalized === 'anual') {
    return {
      planKey: 'anual',
      displayName: PLAN_DEFINITIONS.anual.name,
      shortBadge: 'PLAN C PRO',
      maxVehicles: Infinity,
      allowGoogleDriveImport: true,
    };
  }

  // Trial (14 días): permite probar hasta 50 vehículos y acceder a funciones de prueba
  return {
    planKey: 'trial',
    displayName: 'Prueba Gratuita',
    shortBadge: 'Pagar / Plan',
    maxVehicles: 50,
    allowGoogleDriveImport: true,
  };
}

export function countUniqueVehicles(clients: Client[]): number {
  const uniqueKeys = new Set<string>();
  clients.forEach((c) => {
    (c.vehiculos || []).forEach((v) => {
      const cleanPat = (v.patente || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      if (cleanPat && cleanPat !== 'SP') {
        uniqueKeys.add(`PAT_${cleanPat}`);
      } else {
        uniqueKeys.add(`ID_${c.id}_${v.id || `${v.marca}_${v.modelo}`}`);
      }
    });
  });
  return uniqueKeys.size;
}
