import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, onFirestoreQuotaExhausted, FIRESTORE_UPGRADE_URL } from './lib/firebase';
import {
  subscribeToWorkshopCollections,
  saveClient,
  saveInventoryItem,
  updateStock,
  saveWorkOrder,
  updateWorkOrderStatus,
  saveBudget,
  deleteBudget,
  saveMechanic,
  deleteMechanic,
  deleteWorkOrder,
  deleteClient,
  deleteInventoryItem,
  updateWorkshopSubscription,
  validateAndApplyLicenseCodeInFirestore,
  createWorkshopProfile,
  syncLocalDataToCloud,
  isDemoItem
} from './services/tallerService';

import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { WorkOrdersView } from './components/WorkOrdersView';
import { ClientsView } from './components/ClientsView';
import { InventoryView } from './components/InventoryView';
import { BudgetView } from './components/BudgetView';
import { WorkOrderDetailModal } from './components/WorkOrderDetailModal';
import { NewWorkOrderModal } from './components/NewWorkOrderModal';
import { ImportChatModal } from './components/ImportChatModal';
import { AuthModal } from './components/AuthModal';
import { ClientLookupModal } from './components/ClientLookupModal';
import { MechanicsModal } from './components/MechanicsModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { InstallAppBanner } from './components/InstallAppBanner';
import { GoogleSheetsImportModal } from './components/GoogleSheetsImportModal';
import { WhatsAppReminderModal } from './components/WhatsAppReminderModal';
import { DeleteDataModal } from './components/DeleteDataModal';
import { GuideAssistantModal } from './components/GuideAssistantModal';
import { WorkshopSettingsView } from './components/WorkshopSettingsView';
import { ClientPortalView } from './components/ClientPortalView';
import { useToast } from './context/ToastContext';
import { deduplicateClients, deduplicateWorkOrders } from './services/googleDriveImportService';
import { calculateReminders } from './services/whatsappReminderService';
import { isDemoMechanicName } from './utils/orderShareUtils';
import { getEffectivePlanInfo, countUniqueVehicles } from './utils/planUtils';
import {
  pushBrowserHistoryStep,
  ensureExitGuardHistoryStep,
  consumeTopBackHandler,
  useBackButtonModal,
} from './utils/backNavigation';

import {
  INITIAL_CLIENTS,
  INITIAL_INVENTORY,
  INITIAL_WORK_ORDERS,
  INITIAL_BUDGETS,
  INITIAL_MECHANICS,
} from './data/mockData';

import { Client, WorkOrder, InventoryItem, Budget, Vehicle, OrderStatus, Workshop, Mechanic } from './types/tallerya';
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Package,
  FileText,
  Building2,
  Sparkles,
  CloudCheck,
  User,
  Menu,
  X,
  Car,
  CreditCard,
  Check,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';

export default function App() {
  const { showSuccess, showError, showInfo } = useToast();
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Auth & Multi-tenant State
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [workshop, setWorkshop] = useState<Workshop | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  // Auth Modal State
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Client Public Lookup & Subscription Modal State
  const [showClientLookupModal, setShowClientLookupModal] = useState<boolean>(false);
  const [showMechanicsModal, setShowMechanicsModal] = useState<boolean>(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState<boolean>(false);
  const [subscriptionLimitNotice, setSubscriptionLimitNotice] = useState<string | null>(null);
  const [showAdminPanelModal, setShowAdminPanelModal] = useState<boolean>(false);
  const [firestoreQuotaReached, setFirestoreQuotaReached] = useState<boolean>(false);
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState<boolean>(false);

  // Mobile drawer state
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Core Data State
  const [clients, setClients] = useState<Client[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);

  // Syncing status feedback
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Modals State
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [showNewWorkOrderModal, setShowNewWorkOrderModal] = useState<false | boolean>(false);
  const [showImportModal, setShowImportModal] = useState<false | boolean>(false);
  const [showGoogleSheetsModal, setShowGoogleSheetsModal] = useState<boolean>(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState<boolean>(false);
  const [showDeleteDataModal, setShowDeleteDataModal] = useState<boolean>(false);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);

  // Dedicated Client Portal Mode
  const [isClientPortalMode, setIsClientPortalMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('portal') === 'cliente' || params.get('modo') === 'cliente' || !!params.get('patente');
  });
  const [initialPortalPatente] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('patente') || '';
  });
  const handleCopyClientPortalLink = () => {
    const baseUrl = window.location.origin + window.location.pathname + '?portal=cliente';
    navigator.clipboard.writeText(baseUrl);
    showSuccess('Enlace Copiado', 'El link del Portal de Clientes fue copiado al portapapeles.');
  };

  const [remindersRefreshTick, setRemindersRefreshTick] = useState(0);

  useEffect(() => {
    const refreshReminders = () => setRemindersRefreshTick((t) => t + 1);
    window.addEventListener('mitaller-reminders-updated', refreshReminders);
    window.addEventListener('storage', refreshReminders);
    return () => {
      window.removeEventListener('mitaller-reminders-updated', refreshReminders);
      window.removeEventListener('storage', refreshReminders);
    };
  }, []);

  const remindersCount = useMemo(() => {
    const list = calculateReminders(workOrders, clients);
    return list.filter(
      (r) => !r.yaNotificado && (r.estadoRecordatorio === 'overdue' || r.estadoRecordatorio === 'due_soon')
    ).length;
  }, [workOrders, clients, remindersRefreshTick]);

  const planInfo = useMemo(
    () => getEffectivePlanInfo(workshop, currentUser?.email),
    [workshop, currentUser?.email]
  );

  const uniqueVehiclesCount = useMemo(() => countUniqueVehicles(clients), [clients]);

  const handleOpenGoogleSheetsModal = () => {
    if (!planInfo.allowGoogleDriveImport) {
      const msg =
        'El Plan A Básico no incluye Importar Archivos desde Excel. Actualiza al Plan B Pro Taller (hasta 100 vehículos) o Plan C Anual Pro (Ilimitado).';
      setSubscriptionLimitNotice(msg);
      setShowSubscriptionModal(true);
      showError('Función Plan B / C', msg);
      return;
    }
    setShowGoogleSheetsModal(true);
  };

  // Preselected info for launching new work order
  const [preselectedClient, setPreselectedClient] = useState<Client | undefined>();
  const [preselectedVehicle, setPreselectedVehicle] = useState<Vehicle | undefined>();

  // Mobile / browser Back button & main menu navigation support
  const activeTabRef = useRef<string>(activeTab);
  activeTabRef.current = activeTab;
  const tabHistoryRef = useRef<string[]>(['dashboard']);

  const navigateToTab = useCallback((nextTab: string) => {
    if (nextTab === activeTabRef.current) return;
    if (nextTab === 'dashboard') {
      tabHistoryRef.current = ['dashboard'];
      setActiveTab('dashboard');
      return;
    }
    pushBrowserHistoryStep(`tab-${nextTab}`);
    tabHistoryRef.current = [...tabHistoryRef.current.filter((t) => t !== nextTab), nextTab];
    setActiveTab(nextTab);
  }, []);

  const goBackToMainMenu = useCallback(() => {
    tabHistoryRef.current = ['dashboard'];
    setActiveTab('dashboard');
  }, []);

  // Register open overlays with the hardware/browser Back button stack
  useBackButtonModal(mobileMenuOpen, () => setMobileMenuOpen(false), 'mobile-menu');
  useBackButtonModal(!!selectedOrder, () => setSelectedOrder(null), 'order-detail');
  useBackButtonModal(showNewWorkOrderModal, () => setShowNewWorkOrderModal(false), 'new-work-order');
  useBackButtonModal(showWhatsAppModal, () => setShowWhatsAppModal(false), 'whatsapp-reminders');
  useBackButtonModal(showClientLookupModal, () => setShowClientLookupModal(false), 'client-lookup');
  useBackButtonModal(showSubscriptionModal, () => {
    setShowSubscriptionModal(false);
    setSubscriptionLimitNotice(null);
  }, 'subscription-modal');
  useBackButtonModal(showMechanicsModal, () => setShowMechanicsModal(false), 'mechanics-modal');
  useBackButtonModal(showAdminPanelModal, () => setShowAdminPanelModal(false), 'admin-panel-modal');
  useBackButtonModal(showGoogleSheetsModal, () => setShowGoogleSheetsModal(false), 'google-sheets-modal');
  useBackButtonModal(showDeleteDataModal, () => setShowDeleteDataModal(false), 'delete-data-modal');
  useBackButtonModal(showGuideModal, () => setShowGuideModal(false), 'guide-modal');
  useBackButtonModal(showImportModal, () => setShowImportModal(false), 'import-chat-modal');
  useBackButtonModal(showAuthModal, () => setShowAuthModal(false), 'auth-modal');

  const [showExitPrompt, setShowExitPrompt] = useState(false);
  const lastBackExitAttemptRef = useRef<number>(0);
  const exitPromptTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isClientPortalMode) return;
    ensureExitGuardHistoryStep();

    const handlePopState = () => {
      if (consumeTopBackHandler()) {
        return;
      }
      const stack = tabHistoryRef.current;
      if (stack.length > 1) {
        const nextStack = stack.slice(0, -1);
        tabHistoryRef.current = nextStack;
        const prevTab = nextStack[nextStack.length - 1] || 'dashboard';
        setActiveTab(prevTab);
        if (prevTab === 'dashboard') {
          ensureExitGuardHistoryStep();
        }
        return;
      }
      if (activeTabRef.current !== 'dashboard') {
        tabHistoryRef.current = ['dashboard'];
        setActiveTab('dashboard');
        ensureExitGuardHistoryStep();
        return;
      }

      // Already on main screen with no open modals: require double Back tap within 2.5s to exit
      const now = Date.now();
      if (now - lastBackExitAttemptRef.current < 2500) {
        lastBackExitAttemptRef.current = 0;
        if (exitPromptTimeoutRef.current) {
          clearTimeout(exitPromptTimeoutRef.current);
          exitPromptTimeoutRef.current = null;
        }
        setShowExitPrompt(false);
        window.history.back();
        return;
      }

      lastBackExitAttemptRef.current = now;
      setShowExitPrompt(true);
      if (exitPromptTimeoutRef.current) {
        clearTimeout(exitPromptTimeoutRef.current);
      }
      exitPromptTimeoutRef.current = setTimeout(() => {
        setShowExitPrompt(false);
        exitPromptTimeoutRef.current = null;
      }, 2500);

      ensureExitGuardHistoryStep();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitPromptTimeoutRef.current) {
        clearTimeout(exitPromptTimeoutRef.current);
        exitPromptTimeoutRef.current = null;
      }
    };
  }, [isClientPortalMode]);

  // Firebase Auth & Firestore Subscription Listener
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    const unsubscribeQuota = onFirestoreQuotaExhausted((exhausted) => {
      if (exhausted) {
        setFirestoreQuotaReached(true);
      }
    });
    return () => {
      unsubscribeAuth();
      unsubscribeQuota();
    };
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setWorkshop(null);
      const storedClients = localStorage.getItem('mitaller_guest_clients');
      const storedInventory = localStorage.getItem('mitaller_guest_inventory');
      const storedWorkOrders = localStorage.getItem('mitaller_guest_workOrders');
      const storedBudgets = localStorage.getItem('mitaller_guest_budgets');
      const storedMechanics = localStorage.getItem('mitaller_guest_mechanics');

      if (storedClients !== null) {
        try {
          const parsed = JSON.parse(storedClients).filter((c: any) => !isDemoItem(c));
          setClients(parsed);
          localStorage.setItem('mitaller_guest_clients', JSON.stringify(parsed));
        } catch (e) { setClients([]); }
      } else {
        setClients([]);
        localStorage.setItem('mitaller_guest_clients', JSON.stringify([]));
      }

      if (storedInventory !== null) {
        try {
          const parsed = JSON.parse(storedInventory).filter((i: any) => !isDemoItem(i));
          setInventory(parsed);
          localStorage.setItem('mitaller_guest_inventory', JSON.stringify(parsed));
        } catch (e) { setInventory([]); }
      } else {
        setInventory([]);
        localStorage.setItem('mitaller_guest_inventory', JSON.stringify([]));
      }

      if (storedWorkOrders !== null) {
        try {
          const parsed = JSON.parse(storedWorkOrders).filter((o: any) => !isDemoItem(o));
          setWorkOrders(parsed);
          localStorage.setItem('mitaller_guest_workOrders', JSON.stringify(parsed));
        } catch (e) { setWorkOrders([]); }
      } else {
        setWorkOrders([]);
        localStorage.setItem('mitaller_guest_workOrders', JSON.stringify([]));
      }

      if (storedBudgets !== null) {
        try {
          const parsed = JSON.parse(storedBudgets).filter((b: any) => !isDemoItem(b));
          setBudgets(parsed);
          localStorage.setItem('mitaller_guest_budgets', JSON.stringify(parsed));
        } catch (e) { setBudgets([]); }
      } else {
        setBudgets([]);
        localStorage.setItem('mitaller_guest_budgets', JSON.stringify([]));
      }

      if (storedMechanics !== null) {
        try {
          const parsed = JSON.parse(storedMechanics).filter((m: any) => !isDemoItem(m));
          setMechanics(parsed);
          localStorage.setItem('mitaller_guest_mechanics', JSON.stringify(parsed));
        } catch (e) { setMechanics([]); }
      } else {
        setMechanics([]);
        localStorage.setItem('mitaller_guest_mechanics', JSON.stringify([]));
      }
      return;
    }

    // Load user cached local data initially so UI responds instantly
    const userClientsKey = `mitaller_${currentUser.uid}_clients`;
    const userInventoryKey = `mitaller_${currentUser.uid}_inventory`;
    const userOrdersKey = `mitaller_${currentUser.uid}_workOrders`;
    const userBudgetsKey = `mitaller_${currentUser.uid}_budgets`;
    const userMechanicsKey = `mitaller_${currentUser.uid}_mechanics`;

    const cClients = localStorage.getItem(userClientsKey);
    if (cClients) { try { setClients(JSON.parse(cClients).filter((c: any) => !isDemoItem(c))); } catch (e) {} }
    const cInventory = localStorage.getItem(userInventoryKey);
    if (cInventory) { try { setInventory(JSON.parse(cInventory).filter((i: any) => !isDemoItem(i))); } catch (e) {} }
    const cOrders = localStorage.getItem(userOrdersKey);
    if (cOrders) { try { setWorkOrders(JSON.parse(cOrders).filter((o: any) => !isDemoItem(o))); } catch (e) {} }
    const cBudgets = localStorage.getItem(userBudgetsKey);
    if (cBudgets) { try { setBudgets(JSON.parse(cBudgets).filter((b: any) => !isDemoItem(b))); } catch (e) {} }
    const cMechanics = localStorage.getItem(userMechanicsKey);
    if (cMechanics) { try { setMechanics(JSON.parse(cMechanics).filter((m: any) => !isDemoItem(m))); } catch (e) {} }

    // Sync any unsynced local/guest items to cloud on login
    syncLocalDataToCloud(currentUser.uid).catch((err) => {
      console.warn('Error syncing initial local data to cloud:', err);
    });

    // Subscribe to Firestore for logged in user's tallerId
    setIsSyncing(true);
    const unsubscribeFirestore = subscribeToWorkshopCollections(
      currentUser.uid,
      async (data) => {
        setIsSyncing(false);

        if (data.clients && Array.isArray(data.clients)) {
          const cleanClients = data.clients.filter((c: any) => !isDemoItem(c));
          setClients(cleanClients);
          localStorage.setItem(userClientsKey, JSON.stringify(cleanClients));
        }

        if (data.inventory && Array.isArray(data.inventory)) {
          const cleanInventory = data.inventory.filter((i: any) => !isDemoItem(i));
          setInventory(cleanInventory);
          localStorage.setItem(userInventoryKey, JSON.stringify(cleanInventory));
        }

        if (data.workOrders && Array.isArray(data.workOrders)) {
          const cleanOrders = data.workOrders.filter((o: any) => !isDemoItem(o));
          setWorkOrders(cleanOrders);
          localStorage.setItem(userOrdersKey, JSON.stringify(cleanOrders));
        }

        if (data.budgets && Array.isArray(data.budgets)) {
          const cleanBudgets = data.budgets.filter((b: any) => !isDemoItem(b));
          setBudgets(cleanBudgets);
          localStorage.setItem(userBudgetsKey, JSON.stringify(cleanBudgets));
        }

        if (data.mechanics && Array.isArray(data.mechanics)) {
          const cleanMechanics = data.mechanics.filter((m: any) => !isDemoItem(m));
          setMechanics(cleanMechanics);
          localStorage.setItem(userMechanicsKey, JSON.stringify(cleanMechanics));
        }

        const isMasterUser =
          currentUser.email?.toLowerCase() === 'mecanicadakar@gmail.com' ||
          currentUser.uid === '8zOO1dluXNhwYkxQFbAI1KetnQ2' ||
          currentUser.uid === '8zOO1dluXNhwYkxQFbAl1KetnQ2';

        const normalizeWorkshopName = (w: Workshop): Workshop => {
          const currentName = (w.nombreTaller || '').trim();
          if (
            (isMasterUser && !currentName) ||
            /^(taller(\s+de)?\s+)?mecanicadakar$/i.test(currentName) ||
            /^taller(\s+de)?\s+mec[aá]nica\s+dakar$/i.test(currentName)
          ) {
            return { ...w, nombreTaller: 'Mecánica Dakar' };
          }
          return w;
        };

        if (data.workshop) {
          const normalizedWorkshop = normalizeWorkshopName(data.workshop);
          setWorkshop(normalizedWorkshop);
          localStorage.setItem(`mitaller_${currentUser.uid}_workshop`, JSON.stringify(normalizedWorkshop));
          localStorage.setItem('mitaller_workshop_profile', JSON.stringify(normalizedWorkshop));
        } else {
          // Check cached workshop profile
          const cachedProfileStr = localStorage.getItem(`mitaller_${currentUser.uid}_workshop`) || localStorage.getItem('mitaller_workshop_profile');
          let cachedProfile: Workshop | null = null;
          if (cachedProfileStr) {
            try { cachedProfile = JSON.parse(cachedProfileStr); } catch (e) {}
          }

          if (cachedProfile) {
            const normalizedCached = normalizeWorkshopName(cachedProfile);
            setWorkshop(normalizedCached);
            await createWorkshopProfile(normalizedCached);
          } else {
            // Auto-create initial workshop profile doc in Firestore if missing
            const defaultName = isMasterUser
              ? 'Mecánica Dakar'
              : currentUser.displayName
              ? `Taller de ${currentUser.displayName}`
              : currentUser.email
              ? `Taller ${currentUser.email.split('@')[0]}`
              : 'Mecánica Dakar';

            const newWorkshop: Workshop = {
              id: currentUser.uid,
              nombreTaller: defaultName,
              nombreOwner: isMasterUser ? 'Mecánica Dakar' : (currentUser.displayName || 'Propietario'),
              email: currentUser.email || '',
              telefono: currentUser.phoneNumber || '',
              direccion: '',
              createdAt: new Date().toISOString(),
              subscription: isMasterUser
                ? {
                    plan: 'anual',
                    status: 'active',
                    trialEndsAt: new Date().toISOString(),
                    subscriptionEndsAt: new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000).toISOString(),
                    maxWorkOrders: 999999,
                    maxVehicles: 999999,
                  }
                : {
                    plan: 'trial',
                    status: 'trial',
                    trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
                    maxWorkOrders: 50,
                    maxVehicles: 50,
                  },
            };
            setWorkshop(newWorkshop);
            try {
              await createWorkshopProfile(newWorkshop);
            } catch (err) {
              console.warn('Could not auto-create workshop profile:', err);
            }
          }
        }
      }
    );

    return () => unsubscribeFirestore();
  }, [currentUser]);

  // Automatically repair existing work orders in memory/local cache without triggering bulk Firestore writes
  useEffect(() => {
    const active = mechanics.filter((m) => m.activo);
    const hasLegacyDemoMechanic = workOrders.some(
      (o) => isDemoMechanicName(o.mecanicoAsignado) && !mechanics.some((m) => m.nombre === o.mecanicoAsignado)
    );

    if (hasLegacyDemoMechanic) {
      setWorkOrders((prev) => {
        const next = prev.map((o) => {
          if (isDemoMechanicName(o.mecanicoAsignado) && !mechanics.some((m) => m.nombre === o.mecanicoAsignado)) {
            const repairedName = active.length > 0 ? active[0].nombre : '';
            return { ...o, mecanicoAsignado: repairedName };
          }
          return o;
        });
        const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      });
    }
  }, [mechanics, workOrders.length]);

  // Auth Action Handlers
  const handleOpenAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setShowAuthModal(true);
  };

  const handleResetDemoData = () => {
    localStorage.setItem('mitaller_guest_clients', JSON.stringify([]));
    localStorage.setItem('mitaller_guest_inventory', JSON.stringify([]));
    localStorage.setItem('mitaller_guest_workOrders', JSON.stringify([]));
    localStorage.setItem('mitaller_guest_budgets', JSON.stringify([]));
    localStorage.setItem('mitaller_guest_mechanics', JSON.stringify([]));

    setClients([]);
    setInventory([]);
    setWorkOrders([]);
    setBudgets([]);
    setMechanics([]);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setWorkshop(null);
    handleResetDemoData();
  };

  const handleDeleteWorkOrder = async (orderId: string) => {
    setWorkOrders((prev) => {
      const next = prev.filter((o) => o.id !== orderId);
      const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_workOrders');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_workOrders', JSON.stringify(guestItems.filter((o: any) => o.id !== orderId)));
        }
      }
    } catch (e) {}

    if (currentUser) {
      await deleteWorkOrder(orderId);
    }
  };

  const handleDeleteMultipleWorkOrders = async (orderIds: string[]) => {
    if (!orderIds || orderIds.length === 0) return;
    const idsSet = new Set(orderIds);
    setWorkOrders((prev) => {
      const next = prev.filter((o) => !idsSet.has(o.id));
      const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_workOrders');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_workOrders', JSON.stringify(guestItems.filter((o: any) => !idsSet.has(o.id))));
        }
      }
    } catch (e) {}

    if (currentUser) {
      for (const id of orderIds) {
        try { await deleteWorkOrder(id); } catch (e) {}
      }
    }
  };

  const handleDeleteMultipleClients = async (clientIds: string[]) => {
    if (!clientIds || clientIds.length === 0) return;
    const idsSet = new Set(clientIds);
    setClients((prev) => {
      const next = prev.filter((c) => !idsSet.has(c.id));
      const key = currentUser ? `mitaller_${currentUser.uid}_clients` : 'mitaller_guest_clients';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_clients');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_clients', JSON.stringify(guestItems.filter((c: any) => !idsSet.has(c.id))));
        }
      }
    } catch (e) {}

    if (currentUser) {
      for (const id of clientIds) {
        try { await deleteClient(id); } catch (e) {}
      }
    }
  };

  const handleDeleteMultipleBudgets = async (budgetIds: string[]) => {
    if (!budgetIds || budgetIds.length === 0) return;
    const idsSet = new Set(budgetIds);
    setBudgets((prev) => {
      const next = prev.filter((b) => !idsSet.has(b.id));
      const key = currentUser ? `mitaller_${currentUser.uid}_budgets` : 'mitaller_guest_budgets';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_budgets');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_budgets', JSON.stringify(guestItems.filter((b: any) => !idsSet.has(b.id))));
        }
      }
    } catch (e) {}

    if (currentUser) {
      for (const id of budgetIds) {
        try { await deleteBudget(id); } catch (e) {}
      }
    }
  };

  const handleDeleteMultipleInventory = async (inventoryIds: string[]) => {
    if (!inventoryIds || inventoryIds.length === 0) return;
    const idsSet = new Set(inventoryIds);
    setInventory((prev) => {
      const next = prev.filter((i) => !idsSet.has(i.id));
      const key = currentUser ? `mitaller_${currentUser.uid}_inventory` : 'mitaller_guest_inventory';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_inventory');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_inventory', JSON.stringify(guestItems.filter((i: any) => !idsSet.has(i.id))));
        }
      }
    } catch (e) {}

    if (currentUser) {
      for (const id of inventoryIds) {
        try { await deleteInventoryItem(id); } catch (e) {}
      }
    }
  };

  const handleDeleteMultipleMechanics = async (mechanicIds: string[]) => {
    if (!mechanicIds || mechanicIds.length === 0) return;
    const idsSet = new Set(mechanicIds);
    setMechanics((prev) => {
      const next = prev.filter((m) => !idsSet.has(m.id));
      const key = currentUser ? `mitaller_${currentUser.uid}_mechanics` : 'mitaller_guest_mechanics';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_mechanics');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_mechanics', JSON.stringify(guestItems.filter((m: any) => !idsSet.has(m.id))));
        }
      }
    } catch (e) {}

    if (currentUser) {
      for (const id of mechanicIds) {
        try { await deleteMechanic(id); } catch (e) {}
      }
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    setClients((prev) => {
      const next = prev.filter((c) => c.id !== clientId);
      const key = currentUser ? `mitaller_${currentUser.uid}_clients` : 'mitaller_guest_clients';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_clients');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_clients', JSON.stringify(guestItems.filter((c: any) => c.id !== clientId)));
        }
      }
    } catch (e) {}

    if (currentUser) {
      await deleteClient(clientId);
    }
  };

  const handleBulkClearData = async (options: {
    deleteWorkOrders: boolean;
    deleteClients: boolean;
    deleteBudgets: boolean;
    deleteInventory: boolean;
    deleteMechanics: boolean;
  }) => {
    if (options.deleteWorkOrders) {
      if (currentUser) {
        for (const wo of workOrders) {
          try { await deleteWorkOrder(wo.id); } catch (e) {}
        }
      }
      setWorkOrders([]);
      const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
      localStorage.setItem(key, JSON.stringify([]));
      localStorage.setItem('mitaller_guest_workOrders', JSON.stringify([]));
    }

    if (options.deleteClients) {
      if (currentUser) {
        for (const c of clients) {
          try { await deleteClient(c.id); } catch (e) {}
        }
      }
      setClients([]);
      const key = currentUser ? `mitaller_${currentUser.uid}_clients` : 'mitaller_guest_clients';
      localStorage.setItem(key, JSON.stringify([]));
      localStorage.setItem('mitaller_guest_clients', JSON.stringify([]));
    }

    if (options.deleteBudgets) {
      if (currentUser) {
        for (const b of budgets) {
          try { await deleteBudget(b.id); } catch (e) {}
        }
      }
      setBudgets([]);
      const key = currentUser ? `mitaller_${currentUser.uid}_budgets` : 'mitaller_guest_budgets';
      localStorage.setItem(key, JSON.stringify([]));
      localStorage.setItem('mitaller_guest_budgets', JSON.stringify([]));
    }

    if (options.deleteInventory) {
      if (currentUser) {
        for (const item of inventory) {
          try { await deleteInventoryItem(item.id); } catch (e) {}
        }
      }
      setInventory([]);
      const key = currentUser ? `mitaller_${currentUser.uid}_inventory` : 'mitaller_guest_inventory';
      localStorage.setItem(key, JSON.stringify([]));
      localStorage.setItem('mitaller_guest_inventory', JSON.stringify([]));
    }

    if (options.deleteMechanics) {
      if (currentUser) {
        for (const m of mechanics) {
          try { await deleteMechanic(m.id); } catch (e) {}
        }
      }
      setMechanics([]);
      const key = currentUser ? `mitaller_${currentUser.uid}_mechanics` : 'mitaller_guest_mechanics';
      localStorage.setItem(key, JSON.stringify([]));
      localStorage.setItem('mitaller_guest_mechanics', JSON.stringify([]));
    }
  };

  // Handlers
  const handleAddClient = async (newClient: Client) => {
    const idxPreview = clients.findIndex((c) => c.id === newClient.id);
    const nextClientsPreview =
      idxPreview >= 0 ? clients.map((c, i) => (i === idxPreview ? newClient : c)) : [newClient, ...clients];
    const nextVehiclesCount = countUniqueVehicles(nextClientsPreview);

    if (
      planInfo.maxVehicles !== Infinity &&
      nextVehiclesCount > uniqueVehiclesCount &&
      nextVehiclesCount > planInfo.maxVehicles
    ) {
      const msg = `Has alcanzado el límite de ${planInfo.maxVehicles} vehículos de tu ${planInfo.displayName}. Actualiza al Plan B (hasta 100 vehículos) o Plan C (Ilimitado).`;
      setSubscriptionLimitNotice(msg);
      setShowSubscriptionModal(true);
      showError('Límite de Vehículos Alcanzado', msg);
      return;
    }

    setClients((prev) => {
      const idx = prev.findIndex((c) => c.id === newClient.id);
      const next = idx >= 0 ? prev.map((c, i) => (i === idx ? newClient : c)) : [newClient, ...prev];
      const key = currentUser ? `mitaller_${currentUser.uid}_clients` : 'mitaller_guest_clients';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await saveClient(newClient, currentUser.uid);
    }
  };

  const handleAddInventoryItem = async (newItem: InventoryItem) => {
    setInventory((prev) => {
      const idx = prev.findIndex((i) => i.id === newItem.id);
      const next = idx >= 0 ? prev.map((item, i) => (i === idx ? newItem : item)) : [newItem, ...prev];
      const key = currentUser ? `mitaller_${currentUser.uid}_inventory` : 'mitaller_guest_inventory';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await saveInventoryItem(newItem, currentUser.uid);
    }
  };

  const handleUpdateStock = async (itemId: string, newStock: number) => {
    setInventory((prev) => {
      const next = prev.map((item) => (item.id === itemId ? { ...item, stockActual: newStock } : item));
      const key = currentUser ? `mitaller_${currentUser.uid}_inventory` : 'mitaller_guest_inventory';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await updateStock(itemId, newStock);
    }
  };

  const handleDeleteInventoryItem = async (itemId: string) => {
    setInventory((prev) => {
      const next = prev.filter((i) => i.id !== itemId);
      const key = currentUser ? `mitaller_${currentUser.uid}_inventory` : 'mitaller_guest_inventory';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_inventory');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_inventory', JSON.stringify(guestItems.filter((i: any) => i.id !== itemId)));
        }
      }
    } catch (e) {}

    if (currentUser) {
      await deleteInventoryItem(itemId);
    }
  };

  const handleCreateWorkOrder = async (newOrder: WorkOrder) => {
    const cleanPatente = (newOrder.vehiculo?.patente || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const alreadyRegistered =
      cleanPatente && cleanPatente !== 'SP'
        ? clients.some((c) =>
            c.vehiculos?.some((v) => (v.patente || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() === cleanPatente)
          )
        : clients.some((c) => c.id === newOrder.clienteId && c.vehiculos?.some((v) => v.patente === newOrder.vehiculo?.patente));

    if (
      planInfo.maxVehicles !== Infinity &&
      !alreadyRegistered &&
      uniqueVehiclesCount + 1 > planInfo.maxVehicles
    ) {
      const msg = `Has alcanzado el límite de ${planInfo.maxVehicles} vehículos de tu ${planInfo.displayName}. Actualiza al Plan B (hasta 100 vehículos) o Plan C (Ilimitado).`;
      setSubscriptionLimitNotice(msg);
      setShowSubscriptionModal(true);
      showError('Límite de Vehículos Alcanzado', msg);
      return;
    }

    setWorkOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === newOrder.id);
      const next = idx >= 0 ? prev.map((o, i) => (i === idx ? newOrder : o)) : [newOrder, ...prev];
      const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });

    // Check client vehicle update locally
    setClients((prev) => {
      const existingClientIndex = prev.findIndex((c) => c.id === newOrder.clienteId);
      let updatedClients = [...prev];
      if (existingClientIndex >= 0) {
        const client = { ...updatedClients[existingClientIndex] };
        const vehicleExists = client.vehiculos.some((v) => v.patente === newOrder.vehiculo.patente);
        if (!vehicleExists) {
          client.vehiculos = [...client.vehiculos, newOrder.vehiculo];
          updatedClients[existingClientIndex] = client;
        }
      } else {
        const newClient: Client = {
          id: newOrder.clienteId,
          nombre: newOrder.clienteNombre,
          telefono: newOrder.clienteTelefono,
          email: '',
          vehiculos: [newOrder.vehiculo],
        };
        updatedClients = [newClient, ...prev];
      }
      const key = currentUser ? `mitaller_${currentUser.uid}_clients` : 'mitaller_guest_clients';
      localStorage.setItem(key, JSON.stringify(updatedClients));
      return updatedClients;
    });

    if (currentUser) {
      await saveWorkOrder(newOrder, currentUser.uid);
      const existingClient = clients.find((c) => c.id === newOrder.clienteId);
      if (existingClient) {
        const vehicleExists = existingClient.vehiculos.some((v) => v.patente === newOrder.vehiculo.patente);
        if (!vehicleExists) {
          const updatedClient = {
            ...existingClient,
            vehiculos: [...existingClient.vehiculos, newOrder.vehiculo],
          };
          await saveClient(updatedClient, currentUser.uid);
        }
      } else {
        const newClient: Client = {
          id: newOrder.clienteId,
          nombre: newOrder.clienteNombre,
          telefono: newOrder.clienteTelefono,
          email: '',
          vehiculos: [newOrder.vehiculo],
        };
        await saveClient(newClient, currentUser.uid);
      }
    }

    showSuccess(
      'Orden de Trabajo Creada',
      `Se registró la OT ${newOrder.numeroOrden} para ${newOrder.vehiculo?.marca || ''} ${newOrder.vehiculo?.modelo || ''} (${newOrder.vehiculo?.patente || ''}).`
    );
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: OrderStatus) => {
    const statusLabels: Record<OrderStatus, string> = {
      ingresado: 'Ingresado',
      diagnostico: 'En Diagnóstico',
      reparacion: 'En Reparación',
      repuestos: 'En Reparación (Esp. Repuestos)',
      listo: 'Listo p/ Entrega',
      entregado: 'Entregado',
    };
    const targetOrder = workOrders.find((o) => o.id === orderId);

    setWorkOrders((prev) => {
      const next = prev.map((o) => (o.id === orderId ? { ...o, estado: newStatus } : o));
      const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await updateWorkOrderStatus(orderId, newStatus);
    }

    showSuccess(
      'Estado de OT Actualizado',
      targetOrder
        ? `La OT ${targetOrder.numeroOrden} (${targetOrder.vehiculo?.patente || ''}) pasó a estado "${statusLabels[newStatus] || newStatus}".`
        : `La orden de trabajo cambió a "${statusLabels[newStatus] || newStatus}".`
    );
  };

  const handleUpdateOrderDetails = async (updated: WorkOrder) => {
    setWorkOrders((prev) => {
      const next = prev.map((o) => (o.id === updated.id ? updated : o));
      const key = currentUser ? `mitaller_${currentUser.uid}_workOrders` : 'mitaller_guest_workOrders';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await saveWorkOrder(updated, currentUser.uid);
    }

    showSuccess(
      'Orden de Trabajo Guardada',
      `Se actualizaron los datos y servicios de la OT ${updated.numeroOrden} (${updated.vehiculo?.patente || ''}).`
    );
  };

  const handleAddBudget = async (newBudget: Budget) => {
    setBudgets((prev) => {
      const idx = prev.findIndex((b) => b.id === newBudget.id);
      const next = idx >= 0 ? prev.map((b, i) => (i === idx ? newBudget : b)) : [newBudget, ...prev];
      const key = currentUser ? `mitaller_${currentUser.uid}_budgets` : 'mitaller_guest_budgets';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await saveBudget(newBudget, currentUser.uid);
    }
  };

  const handleUpdateBudget = async (updated: Budget) => {
    setBudgets((prev) => {
      const next = prev.map((b) => (b.id === updated.id ? updated : b));
      const key = currentUser ? `mitaller_${currentUser.uid}_budgets` : 'mitaller_guest_budgets';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await saveBudget(updated, currentUser.uid);
    }
  };

  const handleDeleteBudget = async (budgetId: string) => {
    setBudgets((prev) => {
      const next = prev.filter((b) => b.id !== budgetId);
      const key = currentUser ? `mitaller_${currentUser.uid}_budgets` : 'mitaller_guest_budgets';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_budgets');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_budgets', JSON.stringify(guestItems.filter((b: any) => b.id !== budgetId)));
        }
      }
    } catch (e) {}

    if (currentUser) {
      await deleteBudget(budgetId);
    }
  };

  const handleAddMechanic = async (newMechanic: Mechanic) => {
    setMechanics((prev) => {
      const idx = prev.findIndex((m) => m.id === newMechanic.id);
      const next = idx >= 0 ? prev.map((m, i) => (i === idx ? newMechanic : m)) : [newMechanic, ...prev];
      const key = currentUser ? `mitaller_${currentUser.uid}_mechanics` : 'mitaller_guest_mechanics';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    if (currentUser) {
      await saveMechanic(newMechanic, currentUser.uid);
    }
  };

  const handleDeleteMechanic = async (mechanicId: string) => {
    setMechanics((prev) => {
      const next = prev.filter((m) => m.id !== mechanicId);
      const key = currentUser ? `mitaller_${currentUser.uid}_mechanics` : 'mitaller_guest_mechanics';
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
    try {
      const guestRaw = localStorage.getItem('mitaller_guest_mechanics');
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        if (Array.isArray(guestItems)) {
          localStorage.setItem('mitaller_guest_mechanics', JSON.stringify(guestItems.filter((m: any) => m.id !== mechanicId)));
        }
      }
    } catch (e) {}

    if (currentUser) {
      await deleteMechanic(mechanicId);
    }
  };

  const handleToggleMechanicStatus = async (mechanicId: string, currentStatus: boolean) => {
    const target = mechanics.find((m) => m.id === mechanicId);
    if (target) {
      const updated = { ...target, activo: !currentStatus };
      setMechanics((prev) => {
        const next = prev.map((m) => (m.id === mechanicId ? updated : m));
        const key = currentUser ? `mitaller_${currentUser.uid}_mechanics` : 'mitaller_guest_mechanics';
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      });
      if (currentUser) {
        await saveMechanic(updated, currentUser.uid);
      }
    }
  };

  const handleActivateLicense = async (code: string): Promise<boolean> => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return false;

    const tallerId = currentUser?.uid || 'demo-taller';
    const tallerName = workshop?.nombreTaller || currentUser?.displayName || currentUser?.email || 'Mi Taller';
    const tallerEmail = currentUser?.email || workshop?.email || undefined;

    const result = await validateAndApplyLicenseCodeInFirestore(tallerId, tallerName, cleanCode, tallerEmail);

    if (result.success) {
      const resolvedPlan = result.plan || 'pro';
      const resolvedDays =
        result.days || (resolvedPlan === 'anual' || resolvedPlan === 'enterprise' ? 365 : resolvedPlan === 'pro' ? 180 : 30);
      const resolvedMaxVehicles =
        resolvedPlan === 'anual' || resolvedPlan === 'enterprise' ? 999999 : resolvedPlan === 'pro' ? 100 : 50;
      const resolvedMaxOrders = resolvedPlan === 'basico' ? 500 : 999999;

      const updatedSub = {
        plan: resolvedPlan,
        status: 'active' as const,
        trialEndsAt: workshop?.subscription?.trialEndsAt || new Date().toISOString(),
        subscriptionEndsAt: new Date(Date.now() + resolvedDays * 24 * 60 * 60 * 1000).toISOString(),
        maxWorkOrders: resolvedMaxOrders,
        maxVehicles: resolvedMaxVehicles,
        licenseCode: cleanCode,
      };

      if (workshop) {
        setWorkshop({
          ...workshop,
          licenseCode: cleanCode,
          subscription: updatedSub,
        });
      } else {
        setWorkshop({
          id: tallerId,
          nombreTaller: tallerName,
          nombreOwner: currentUser?.displayName || 'Propietario',
          email: currentUser?.email || 'taller@mitaller.com',
          telefono: '',
          direccion: '',
          createdAt: new Date().toISOString(),
          licenseCode: cleanCode,
          subscription: updatedSub,
        });
      }
      setSubscriptionLimitNotice(null);
      return true;
    }
    return false;
  };

  const handleNewOrderForVehicle = (client: Client, vehicle: Vehicle) => {
    setPreselectedClient(client);
    setPreselectedVehicle(vehicle);
    setShowNewWorkOrderModal(true);
  };

  const handleImportContent = async (pastedText: string) => {
    const customOrder: WorkOrder = {
      id: 'wo_imported_' + Date.now(),
      numeroOrden: 'OT-IMPORTADA',
      fechaIngreso: new Date().toISOString(),
      clienteId: 'c_imp',
      clienteNombre: 'Proyecto Importado desde Chat',
      clienteTelefono: '+54 9 11 0000-0000',
      vehiculo: {
        id: 'v_imp',
        patente: 'IMPORT',
        marca: 'Personalizado',
        modelo: 'MiTaller',
        anio: 2026,
        kilometraje: 0,
        nivelCombustible: 'Lleno',
        observacionesVisuales: 'Migrado desde chat previo.',
      },
      fallaReportada: `Contenido Importado: "${pastedText.slice(0, 150)}..."`,
      diagnosticoTecnico: pastedText,
      estado: 'ingresado',
      mecanicoAsignado: 'Asistente IA',
      servicios: [],
      totalEstimado: 0,
    };

    if (currentUser) {
      await saveWorkOrder(customOrder, currentUser.uid);
    } else {
      setWorkOrders((prev) => [customOrder, ...prev]);
    }
    navigateToTab('orders');
  };

  const totalWorkOrdersCount = workOrders.length;
  const lowStockCount = inventory.filter((i) => i.stockActual <= i.stockMinimo).length;

  if (isClientPortalMode) {
    return (
      <ClientPortalView
        initialPatente={initialPortalPatente}
        localWorkOrders={workOrders}
        workshopInfo={workshop}
      />
    );
  }

  return (
    <div className="flex h-screen w-full max-w-full bg-slate-50 overflow-hidden font-sans antialiased text-slate-900 flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={navigateToTab}
          workOrdersCount={totalWorkOrdersCount}
          lowStockCount={lowStockCount}
          remindersCount={remindersCount}
          onOpenImportModal={() => setShowImportModal(true)}
          onOpenGoogleSheetsModal={handleOpenGoogleSheetsModal}
          onOpenWhatsAppReminders={() => setShowWhatsAppModal(true)}
          onResetDemoData={handleResetDemoData}
          currentUser={currentUser}
          workshop={workshop}
          onOpenAuth={handleOpenAuth}
          onSignOut={handleSignOut}
          onOpenClientLookup={() => setShowClientLookupModal(true)}
          onOpenMechanicsModal={() => setShowMechanicsModal(true)}
          onOpenSubscriptionModal={() => {
            setSubscriptionLimitNotice(null);
            setShowSubscriptionModal(true);
          }}
          onOpenAdminPanel={() => setShowAdminPanelModal(true)}
          onOpenGuideAssistant={() => setShowGuideModal(true)}
          onCopyClientPortalLink={handleCopyClientPortalLink}
          onOpenClientPortal={() => setIsClientPortalMode(true)}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full overflow-y-auto overflow-x-hidden pb-20 md:pb-0">
        {/* Firestore Daily Quota Warning Banner */}
        {firestoreQuotaReached && !quotaBannerDismissed && (
          <div className="bg-rose-950 text-rose-50 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border-b border-rose-800 z-30">
            <div className="flex items-start sm:items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>Límite diario de escrituras en Firestore alcanzado:</strong> Tus cambios siguen guardándose localmente en este dispositivo. La cuota gratuita diaria se restablece a la medianoche (hora del Pacífico), o puedes revisar/ampliar el plan en Firebase Console.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={FIRESTORE_UPGRADE_URL}
                target="_blank"
                rel="noreferrer"
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 text-[11px]"
              >
                <span>Ver Base de Datos</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                onClick={() => setQuotaBannerDismissed(true)}
                className="p-1 text-rose-200 hover:text-white rounded-md"
                title="Ocultar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Guest Mode Cloud Banner */}
        {!currentUser && (
          <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white px-3 sm:px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shadow-xs z-30">
            <div className="flex items-center gap-2">
              <span className="p-1 bg-blue-500/20 rounded-md text-amber-400">
                <Building2 className="w-3.5 h-3.5" />
              </span>
              <span>
                <strong>Modo Demostración:</strong> Registra tu taller gratis para guardar tus clientes, stock y órdenes en tu propia cuenta en la nube.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleOpenAuth('login')}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1 rounded-md transition-colors flex items-center gap-1.5 text-[11px] shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Acceder / Registrar Taller
              </button>
            </div>
          </div>
        )}

        <Header
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onNewWorkOrder={() => {
            setPreselectedClient(undefined);
            setPreselectedVehicle(undefined);
            setShowNewWorkOrderModal(true);
          }}
          onNewBudget={() => navigateToTab('budgets')}
          currentUser={currentUser}
          workshop={workshop}
          onOpenAuth={handleOpenAuth}
          onSignOut={handleSignOut}
          onOpenClientLookup={() => setShowClientLookupModal(true)}
          onOpenSubscriptionModal={() => {
            setSubscriptionLimitNotice(null);
            setShowSubscriptionModal(true);
          }}
          onOpenGoogleSheetsModal={handleOpenGoogleSheetsModal}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          workOrders={workOrders}
          clients={clients}
          inventory={inventory}
          budgets={budgets}
          onSelectOrder={setSelectedOrder}
          onNavigateTab={navigateToTab}
          isSyncing={isSyncing}
          onOpenGuideAssistant={() => setShowGuideModal(true)}
          onCopyClientPortalLink={handleCopyClientPortalLink}
          onOpenClientPortal={() => setIsClientPortalMode(true)}
        />

        <main className="flex-1">
          {activeTab === 'dashboard' && (
            <DashboardView
              workOrders={workOrders}
              inventory={inventory}
              onSelectOrder={setSelectedOrder}
              onNewWorkOrder={() => {
                setPreselectedClient(undefined);
                setPreselectedVehicle(undefined);
                setShowNewWorkOrderModal(true);
              }}
              onNavigateTab={navigateToTab}
              onOpenGoogleSheetsModal={handleOpenGoogleSheetsModal}
              allowGoogleDriveImport={planInfo.allowGoogleDriveImport}
              onOpenWhatsAppReminders={() => setShowWhatsAppModal(true)}
              onCopyClientPortalLink={handleCopyClientPortalLink}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              isSyncing={isSyncing}
            />
          )}

          {activeTab === 'orders' && (
            <WorkOrdersView
              workOrders={workOrders}
              onSelectOrder={setSelectedOrder}
              onNewWorkOrder={() => {
                setPreselectedClient(undefined);
                setPreselectedVehicle(undefined);
                setShowNewWorkOrderModal(true);
              }}
              onUpdateStatus={handleUpdateOrderStatus}
              onDeleteOrder={handleDeleteWorkOrder}
              onDeleteMultipleOrders={handleDeleteMultipleWorkOrders}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              isSyncing={isSyncing}
              onBackToDashboard={goBackToMainMenu}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsView
              clients={clients}
              workOrders={workOrders}
              workshop={workshop}
              onAddClient={handleAddClient}
              onUpdateClient={handleAddClient}
              onDeleteClient={handleDeleteClient}
              onDeleteMultipleClients={handleDeleteMultipleClients}
              onNewWorkOrderForVehicle={handleNewOrderForVehicle}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              onBackToDashboard={goBackToMainMenu}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              inventory={inventory}
              onAddItem={handleAddInventoryItem}
              onUpdateStock={handleUpdateStock}
              onDeleteItem={handleDeleteInventoryItem}
              onDeleteMultipleInventory={handleDeleteMultipleInventory}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              onBackToDashboard={goBackToMainMenu}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetView
              budgets={budgets}
              clients={clients}
              workOrders={workOrders}
              workshop={workshop}
              onAddBudget={handleAddBudget}
              onUpdateBudget={handleUpdateBudget}
              onDeleteBudget={handleDeleteBudget}
              onDeleteMultipleBudgets={handleDeleteMultipleBudgets}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              onBackToDashboard={goBackToMainMenu}
            />
          )}

          {activeTab === 'settings' && (
            <WorkshopSettingsView
              workshop={workshop}
              onUpdateWorkshop={(updated) => setWorkshop(updated)}
              onCopyClientPortalLink={handleCopyClientPortalLink}
              onBackToDashboard={goBackToMainMenu}
            />
          )}
        </main>
      </div>

      {/* Mobile Sidebar Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex">
          <div className="w-72 max-w-[85vw] bg-slate-900 h-full flex flex-col relative shadow-2xl overflow-y-auto">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 z-10 p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/80 border border-slate-700"
              title="Cerrar Menú"
            >
              <X className="w-5 h-5" />
            </button>
            <Sidebar
              activeTab={activeTab}
              setActiveTab={(tab) => {
                navigateToTab(tab);
                setMobileMenuOpen(false);
              }}
              workOrdersCount={totalWorkOrdersCount}
              lowStockCount={lowStockCount}
              remindersCount={remindersCount}
              onOpenImportModal={() => {
                setShowImportModal(true);
                setMobileMenuOpen(false);
              }}
              onOpenGoogleSheetsModal={() => {
                setMobileMenuOpen(false);
                handleOpenGoogleSheetsModal();
              }}
              onOpenWhatsAppReminders={() => {
                setShowWhatsAppModal(true);
                setMobileMenuOpen(false);
              }}
              currentUser={currentUser}
              workshop={workshop}
              onOpenAuth={(mode) => {
                handleOpenAuth(mode);
                setMobileMenuOpen(false);
              }}
              onSignOut={() => {
                handleSignOut();
                setMobileMenuOpen(false);
              }}
              onOpenClientLookup={() => {
                setShowClientLookupModal(true);
                setMobileMenuOpen(false);
              }}
              onOpenMechanicsModal={() => {
                setShowMechanicsModal(true);
                setMobileMenuOpen(false);
              }}
              onOpenSubscriptionModal={() => {
                setSubscriptionLimitNotice(null);
                setShowSubscriptionModal(true);
                setMobileMenuOpen(false);
              }}
              onOpenAdminPanel={() => {
                setShowAdminPanelModal(true);
                setMobileMenuOpen(false);
              }}
            />
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 z-40 px-1 py-1.5 flex items-center justify-between text-slate-400 text-[10px] font-medium w-full max-w-full">
        <button
          onClick={() => navigateToTab('dashboard')}
          className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-lg ${
            activeTab === 'dashboard' ? 'text-amber-400 font-bold' : 'hover:text-white'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="truncate max-w-full">Inicio</span>
        </button>

        <button
          onClick={() => navigateToTab('orders')}
          className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-lg relative ${
            activeTab === 'orders' ? 'text-amber-400 font-bold' : 'hover:text-white'
          }`}
        >
          <ClipboardList className="w-5 h-5" />
          <span className="truncate max-w-full">Órdenes</span>
          {totalWorkOrdersCount > 0 && (
            <span className="absolute top-0 right-1.5 bg-amber-500 text-slate-950 font-bold px-1 rounded-full text-[9px] leading-tight">
              {totalWorkOrdersCount}
            </span>
          )}
        </button>

        <button
          onClick={() => navigateToTab('clients')}
          className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-lg ${
            activeTab === 'clients' ? 'text-amber-400 font-bold' : 'hover:text-white'
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="truncate max-w-full">Clientes</span>
        </button>

        <button
          onClick={() => navigateToTab('inventory')}
          className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-lg relative ${
            activeTab === 'inventory' ? 'text-amber-400 font-bold' : 'hover:text-white'
          }`}
        >
          <Package className="w-5 h-5" />
          <span className="truncate max-w-full">Stock</span>
          {lowStockCount > 0 && (
            <span className="absolute top-0 right-1.5 bg-red-500 text-white font-bold px-1 rounded-full text-[9px] leading-tight">
              !
            </span>
          )}
        </button>

        {/* Subscription Plan Button for Mobile */}
        <button
          onClick={() => setShowSubscriptionModal(true)}
          className="flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-lg text-amber-400 font-extrabold hover:text-amber-300"
        >
          <CreditCard className="w-5 h-5 text-amber-400" />
          <span className="truncate max-w-full">Plan</span>
        </button>

        {/* Mobile Full Menu Drawer Trigger */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-lg text-slate-300 hover:text-white font-bold"
        >
          <Menu className="w-5 h-5 text-slate-300" />
          <span>Menú</span>
        </button>
      </div>

      {/* MODALS */}
      <SubscriptionModal
        isOpen={showSubscriptionModal}
        onClose={() => {
          setShowSubscriptionModal(false);
          setSubscriptionLimitNotice(null);
        }}
        workshop={workshop}
        currentUserEmail={currentUser?.email}
        vehiclesCount={uniqueVehiclesCount}
        limitNotice={subscriptionLimitNotice}
        onActivateLicense={handleActivateLicense}
      />

      <AdminPanelModal
        isOpen={showAdminPanelModal}
        onClose={() => setShowAdminPanelModal(false)}
        currentUserEmail={currentUser?.email}
      />

      <MechanicsModal
        isOpen={showMechanicsModal}
        onClose={() => setShowMechanicsModal(false)}
        mechanics={mechanics}
        onAddMechanic={handleAddMechanic}
        onDeleteMechanic={handleDeleteMechanic}
        onDeleteMultipleMechanics={handleDeleteMultipleMechanics}
        onToggleStatus={handleToggleMechanicStatus}
      />

      <ClientLookupModal
        isOpen={showClientLookupModal}
        onClose={() => setShowClientLookupModal(false)}
        localWorkOrders={workOrders}
        mechanics={mechanics}
      />

      {selectedOrder && (
        <WorkOrderDetailModal
          order={selectedOrder}
          inventory={inventory}
          mechanics={mechanics}
          onClose={() => setSelectedOrder(null)}
          onUpdateOrder={handleUpdateOrderDetails}
          onDeleteOrder={handleDeleteWorkOrder}
          onOpenMechanicsModal={() => setShowMechanicsModal(true)}
        />
      )}

      {showNewWorkOrderModal && (
        <NewWorkOrderModal
          clients={clients}
          mechanics={mechanics}
          inventory={inventory}
          preselectedClient={preselectedClient}
          preselectedVehicle={preselectedVehicle}
          onClose={() => setShowNewWorkOrderModal(false)}
          onCreateOrder={handleCreateWorkOrder}
          onOpenMechanicsModal={() => setShowMechanicsModal(true)}
        />
      )}

      {showImportModal && (
        <ImportChatModal
          onClose={() => setShowImportModal(false)}
          onImportContent={handleImportContent}
        />
      )}

      {showGoogleSheetsModal && (
        <GoogleSheetsImportModal
          tallerId={currentUser?.uid || workshop?.id || 'demo-taller'}
          onClose={() => setShowGoogleSheetsModal(false)}
          onImportSuccess={async (data) => {
            if (data) {
              const activeUid = currentUser?.uid;

              if (data.clients.length > 0) {
                setClients((prev) => {
                  const updated = deduplicateClients([...data.clients, ...prev]);
                  try {
                    localStorage.setItem('mitaller_guest_clients', JSON.stringify(updated));
                    if (activeUid) {
                      localStorage.setItem(`mitaller_${activeUid}_clients`, JSON.stringify(updated));
                    }
                  } catch (e) {}
                  return updated;
                });
              }
              if (data.inventory.length > 0) {
                setInventory((prev) => {
                  const invMap = new Map<string, InventoryItem>();
                  prev.forEach((i) => invMap.set(i.id, i));
                  data.inventory.forEach((i) => invMap.set(i.id, i));
                  const updated = Array.from(invMap.values());
                  try {
                    localStorage.setItem('mitaller_guest_inventory', JSON.stringify(updated));
                    if (activeUid) {
                      localStorage.setItem(`mitaller_${activeUid}_inventory`, JSON.stringify(updated));
                    }
                  } catch (e) {}
                  return updated;
                });
              }
              if (data.workOrders.length > 0) {
                setWorkOrders((prev) => {
                  const updated = deduplicateWorkOrders([...data.workOrders, ...prev]);
                  try {
                    localStorage.setItem('mitaller_guest_workOrders', JSON.stringify(updated));
                    if (activeUid) {
                      localStorage.setItem(`mitaller_${activeUid}_workOrders`, JSON.stringify(updated));
                    }
                  } catch (e) {}
                  return updated;
                });
              }

              // GoogleSheetsImportModal ya ejecutó executeImportToFirestore; no re-sincronizar dos veces.
            }
          }}
        />
      )}

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        initialMode={authMode}
      />

      <InstallAppBanner />

      <WhatsAppReminderModal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        workOrders={workOrders}
        clients={clients}
        tallerNombre={workshop?.nombreTaller || 'MiTaller Mecánico'}
        onUpdateWorkOrder={handleUpdateOrderDetails}
      />

      <DeleteDataModal
        isOpen={showDeleteDataModal}
        onClose={() => setShowDeleteDataModal(false)}
        workOrders={workOrders}
        clients={clients}
        budgets={budgets}
        inventory={inventory}
        mechanics={mechanics}
        workOrdersCount={workOrders.length}
        clientsCount={clients.length}
        budgetsCount={budgets.length}
        inventoryCount={inventory.length}
        mechanicsCount={mechanics.length}
        onClearData={handleBulkClearData}
        onDeleteSpecificWorkOrders={handleDeleteMultipleWorkOrders}
        onDeleteSpecificClients={handleDeleteMultipleClients}
        onDeleteSpecificBudgets={handleDeleteMultipleBudgets}
        onDeleteSpecificInventory={handleDeleteMultipleInventory}
        onDeleteSpecificMechanics={handleDeleteMultipleMechanics}
      />

      <GuideAssistantModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onOpenNewWorkOrder={() => {
          setPreselectedClient(undefined);
          setPreselectedVehicle(undefined);
          setShowNewWorkOrderModal(true);
        }}
        onNavigateTab={navigateToTab}
        onOpenAuth={() => handleOpenAuth('login')}
      />

      {showExitPrompt && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-full bg-slate-900/95 text-white text-xs sm:text-sm font-semibold shadow-2xl border border-amber-500/50 backdrop-blur-md whitespace-nowrap"
        >
          Presiona Atrás otra vez para salir de la app
        </div>
      )}
    </div>
  );
}
