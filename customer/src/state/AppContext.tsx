import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  api,
  clearSession,
  getApiBaseUrl,
  getCurrentProfile,
  getCurrentTokens,
  initApiConfig,
  onSessionExpired,
  saveSession,
  setApiBaseUrl,
  updateStoredProfile,
  type Tokens,
} from "../api";
import { UserFacingError, userMessage } from "../utils/errors";
import type {
  Address,
  Booking,
  CartItem,
  CatalogResponse,
  Package,
  ResolvedLocation,
  Service,
  UserProfile,
} from "../types";

export type TabName = "home" | "services" | "bookings" | "account";

interface AppContextType {
  // Navigation
  activeTab: TabName;
  setActiveTab: (tab: TabName) => void;
  /**
   * Returns to the previous main screen (tab + category). Returns false when
   * there is nowhere to go back to, so the OS can handle it (exit the app).
   */
  goBack: () => boolean;

  // Catalog
  catalog: CatalogResponse | null;
  loadingCatalog: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;

  // Location
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  selectedPincode: string;
  setSelectedPincode: (pin: string) => void;
  /** Exact place the customer picked in location search (pre-fills new addresses). */
  selectedLocation: ResolvedLocation | null;
  setSelectedLocation: (loc: ResolvedLocation | null) => void;

  // Cart
  cartItems: CartItem[];
  addToCart: (service: Service, pkg: Package, quantity?: number) => void;
  updateQuantity: (serviceId: string, pkgId: string, delta: number) => void;
  removeFromCart: (serviceId: string, pkgId: string) => void;
  clearCart: () => void;
  cartTotalPaise: number;
  cartItemCount: number;

  /** Asks the Home category grid to open one of its choice popups (by tile key). */
  homeSheetRequest: string | null;
  openHomeSheet: (tileKey: string | null) => void;

  // Selected Service for modal view
  detailService: Service | null;
  setDetailService: (service: Service | null) => void;

  // Modals
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setIsAuthOpen: (open: boolean) => void;
  isLocationModalOpen: boolean;
  setIsLocationModalOpen: (open: boolean) => void;
  isIntroOpen: boolean;
  setIsIntroOpen: (open: boolean) => void;
  isHelpModalOpen: boolean;
  setIsHelpModalOpen: (open: boolean) => void;
  isRatingModalOpen: boolean;
  setIsRatingModalOpen: (open: boolean) => void;
  ratingBooking: Booking | null;
  setRatingBooking: (b: Booking | null) => void;
  activeTrackingBooking: Booking | null;
  setActiveTrackingBooking: (b: Booking | null) => void;

  // Addresses
  savedAddresses: Address[];
  selectedAddressId: string;
  setSelectedAddressId: (id: string) => void;
  addSavedAddress: (addr: Address) => void;
  /** Replaces a saved address in place after it was edited. */
  replaceSavedAddress: (addr: Address) => void;
  refreshAddresses: () => Promise<void>;

  // Bumped whenever bookings change (new booking, cancel) so lists reload.
  bookingsVersion: number;
  notifyBookingsChanged: () => void;

  // User Auth
  user: UserProfile | null;
  tokens: Tokens | null;
  signIn: (tokens: Tokens, profile: UserProfile) => Promise<void>;
  signOut: () => Promise<void>;
  /** Saves name / email to the backend and the local profile. Throws on failure. */
  updateProfile: (changes: { name?: string; email?: string }) => Promise<void>;

  // Backend URL management
  currentApiUrl: string;
  changeApiUrl: (url: string) => Promise<void>;

  // Filter / Search
  selectedCategorySlug: string | null;
  setSelectedCategorySlug: (slug: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

/** Same per-line cap as the website cart. */
export const MAX_ITEM_QUANTITY = 10;

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTabState] = useState<TabName>("home");
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedCity, setSelectedCity] = useState("Chennai");
  const [selectedPincode, setSelectedPincode] = useState("600020");
  const [selectedLocation, setSelectedLocation] = useState<ResolvedLocation | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [detailService, setDetailService] = useState<Service | null>(null);
  const [homeSheetRequest, openHomeSheet] = useState<string | null>(null);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isIntroOpen, setIsIntroOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isRatingModalOpen, setIsRatingModalOpen] = useState(false);
  const [ratingBooking, setRatingBooking] = useState<Booking | null>(null);
  const [activeTrackingBooking, setActiveTrackingBooking] = useState<Booking | null>(null);

  // Addresses always come from the backend for the signed-in user; never placeholders.
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [bookingsVersion, setBookingsVersion] = useState(0);
  const notifyBookingsChanged = useCallback(() => setBookingsVersion((v) => v + 1), []);

  const addSavedAddress = (addr: Address) => {
    setSavedAddresses((prev) => [addr, ...prev.filter((a) => a.id !== addr.id)]);
    setSelectedAddressId(addr.id);
  };

  const replaceSavedAddress = (addr: Address) => {
    setSavedAddresses((prev) => {
      const next = prev.map((a) => (a.id === addr.id ? addr : addr.is_default ? { ...a, is_default: false } : a));
      return next.some((a) => a.id === addr.id) ? next : [addr, ...next];
    });
  };

  const refreshAddresses = useCallback(async () => {
    if (!getCurrentTokens()) {
      setSavedAddresses([]);
      setSelectedAddressId("");
      return;
    }
    try {
      const { addresses } = await api.addresses();
      setSavedAddresses(addresses);
      setSelectedAddressId((current) =>
        addresses.some((a) => a.id === current)
          ? current
          : (addresses.find((a) => a.is_default) ?? addresses[0])?.id ?? ""
      );
    } catch {
      // Keep whatever we had; checkout shows its own error if addresses can't load.
    }
  }, []);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [currentApiUrl, setCurrentApiUrl] = useState(getApiBaseUrl());

  /** Fills name / email from /auth/me/ (sign-in only returns id and phone). */
  const refreshProfile = useCallback(async () => {
    const base = getCurrentProfile();
    if (!base || !getCurrentTokens()) return;
    try {
      const me = await api.me();
      const merged: UserProfile = {
        ...base,
        phone_e164: me.phone_e164 || base.phone_e164,
        name: me.full_name || undefined,
        email: me.email || undefined,
      };
      await updateStoredProfile(merged);
      setUser(merged);
    } catch {
      // Keep the stored profile; the account screen still shows the phone number.
    }
  }, []);

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);

  // ---- Screen history for the back gesture / Android back button ----
  // Refs hold the state as of the last render, so a category change made in the
  // same tap as a tab change still records the screen the user came from.
  const navRef = useRef<{ tab: TabName; category: string | null }>({ tab: "home", category: null });
  const historyRef = useRef<{ tab: TabName; category: string | null }[]>([]);
  useEffect(() => {
    navRef.current = { tab: activeTab, category: selectedCategorySlug };
  }, [activeTab, selectedCategorySlug]);

  const setActiveTab = useCallback((tab: TabName) => {
    const from = navRef.current;
    if (tab === "home") {
      // Home is the root: going there clears the trail so back then exits.
      historyRef.current = [];
    } else if (from.tab !== tab || tab === "services") {
      historyRef.current = [...historyRef.current, from].slice(-20);
    }
    setActiveTabState(tab);
  }, []);

  const goBack = useCallback((): boolean => {
    const prev = historyRef.current.pop();
    if (prev) {
      setSelectedCategorySlug(prev.category);
      setActiveTabState(prev.tab);
      return true;
    }
    if (navRef.current.tab !== "home") {
      setSelectedCategorySlug(null);
      setActiveTabState("home");
      return true;
    }
    return false;
  }, []);
  const [searchQuery, setSearchQuery] = useState("");

  const refreshCatalog = async () => {
    if (!catalog) setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await api.catalog();
      setCatalog(data);
    } catch (err: any) {
      if (!catalog) {
        setCatalogError(userMessage(err, "Couldn't load services. Please try again."));
      }
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    initApiConfig().then((url) => {
      if (!mounted) return;
      setCurrentApiUrl(url);
      setUser(getCurrentProfile());
      setTokens(getCurrentTokens());
      refreshCatalog();
      refreshAddresses();
      refreshProfile();
    });
    // Login expired: sign out quietly and show the sign-in sheet, no error message.
    // The cart closes first so the sign-in sheet isn't hidden behind it.
    const unsubscribe = onSessionExpired(() => {
      setUser(null);
      setTokens(null);
      setSavedAddresses([]);
      setSelectedAddressId("");
      setIsCartOpen(false);
      setIsAuthOpen(true);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const addToCart = (service: Service, pkg: Package, quantity = 1) => {
    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.service.id === service.id && item.pkg.id === pkg.id
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: Math.min(MAX_ITEM_QUANTITY, next[existingIdx].quantity + quantity),
        };
        return next;
      }
      return [...prev, { id: `${service.id}-${pkg.id}`, service, pkg, quantity }];
    });
  };

  const updateQuantity = (serviceId: string, pkgId: string, delta: number) => {
    setCartItems((prev) => {
      return prev
        .map((item) => {
          if (item.service.id === serviceId && item.pkg.id === pkgId) {
            const nextQty = Math.min(MAX_ITEM_QUANTITY, item.quantity + delta);
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const removeFromCart = (serviceId: string, pkgId: string) => {
    setCartItems((prev) =>
      prev.filter((item) => !(item.service.id === serviceId && item.pkg.id === pkgId))
    );
  };

  const clearCart = () => {
    setCartItems([]);
  };

  const cartItemCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  const cartTotalPaise = cartItems.reduce((acc, item) => {
    const unitPaise =
      item.pkg.price_paise ?? item.service.starting_price_paise ?? 0;
    return acc + unitPaise * item.quantity;
  }, 0);

  const signIn = async (newTokens: Tokens, profile: UserProfile) => {
    await saveSession(newTokens, profile);
    setUser(profile);
    setTokens(newTokens);
    setIsAuthOpen(false);
    await Promise.all([refreshAddresses(), refreshProfile()]);
    notifyBookingsChanged();
  };

  const updateProfile = async (changes: { name?: string; email?: string }) => {
    const base = getCurrentProfile();
    if (!base) throw new UserFacingError("Please sign in to continue.");
    const me = await api.updateMe({
      ...(changes.name !== undefined ? { full_name: changes.name } : {}),
      ...(changes.email !== undefined ? { email: changes.email } : {}),
    });
    const merged: UserProfile = {
      ...base,
      name: me.full_name || undefined,
      email: me.email || undefined,
    };
    await updateStoredProfile(merged);
    setUser(merged);
  };

  const signOut = async () => {
    await api.logout().catch(() => undefined);
    await clearSession();
    setUser(null);
    setTokens(null);
    setSavedAddresses([]);
    setSelectedAddressId("");
    notifyBookingsChanged();
  };

  const changeApiUrl = async (newUrl: string) => {
    await setApiBaseUrl(newUrl);
    setCurrentApiUrl(newUrl);
    await refreshCatalog();
  };

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        goBack,
        catalog,
        loadingCatalog,
        catalogError,
        refreshCatalog,
        selectedCity,
        setSelectedCity,
        selectedPincode,
        setSelectedPincode,
        selectedLocation,
        setSelectedLocation,
        cartItems,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        cartTotalPaise,
        cartItemCount,
        detailService,
        setDetailService,
        homeSheetRequest,
        openHomeSheet,
        isCartOpen,
        setIsCartOpen,
        isAuthOpen,
        setIsAuthOpen,
        isLocationModalOpen,
        setIsLocationModalOpen,
        isIntroOpen,
        setIsIntroOpen,
        isHelpModalOpen,
        setIsHelpModalOpen,
        isRatingModalOpen,
        setIsRatingModalOpen,
        ratingBooking,
        setRatingBooking,
        activeTrackingBooking,
        setActiveTrackingBooking,
        savedAddresses,
        selectedAddressId,
        setSelectedAddressId,
        addSavedAddress,
        replaceSavedAddress,
        refreshAddresses,
        bookingsVersion,
        notifyBookingsChanged,
        user,
        tokens,
        signIn,
        signOut,
        updateProfile,
        currentApiUrl,
        changeApiUrl,
        selectedCategorySlug,
        setSelectedCategorySlug,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
