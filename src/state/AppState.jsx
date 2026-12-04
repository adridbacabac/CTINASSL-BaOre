import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  archiveProductRequest,
  createAccountRequest,
  createProductRequest,
  deleteAccountRequest,
  listAccountsRequest,
  listArchivedProductsRequest,
  listMovementsRequest,
  listMyMovementsRequest,
  listProductsRequest,
  loginRequest,
  logoutRequest,
  recordMovementRequest,
  rememberSession,
  resetAccountPasswordRequest,
  restoreProductRequest,
  restoreSession,
  retrySession,
  productSummaryRequest,
  updateAccountRequest,
  updateProductRequest,
  listAuditRequest,
} from "../lib/api";
import {
  accountFormFor,
  createPayload,
  deleteBlockReason,
  removeAccountFrom,
  roleLockReason,
  updatePayload,
  upsertAccount,
  validateAccountFields,
  validateAccountForm,
  visibleMovements,
} from "../lib/accounts";
import {
  DEFAULT_PAGE_SIZE,
  emptyProduct,
  emptyAccount,
  employeeMovementTypes,
  adminMovementTypes,
  PRODUCT_BRAND,
  SKU_PREFIX_BY_CATEGORY,
} from "../lib/constants";
import {
  createProductPayload,
  defaultBatchCode,
  movementPayload,
  openingStockNeedsRefresh,
  sortProducts,
  updateProductPayload,
  validateMovementFields,
  validateProductFields,
} from "../lib/products";

const AppStateContext = createContext(null);
const emptySummary = {
  productCount: 0,
  totalUnits: 0,
  inventoryValue: 0,
  lowStockCount: 0,
  outOfStockCount: 0,
  restockCount: 0,
  nextSkus: Object.fromEntries(Object.entries(SKU_PREFIX_BY_CATEGORY).map(([category, prefix]) => [category, `${prefix}-001`])),
  recentProducts: [],
  restockProducts: [],
};
const emptyPagination = { page: 1, pageSize: DEFAULT_PAGE_SIZE, totalItems: 0, totalPages: 0 };

export function AppStateProvider({ children }) {
  const navigate = useNavigate();

  // Catalogue (products + movements)
  const [items, setItems] = useState([]);
  const [productsStatus, setProductsStatus] = useState("idle");
  const [productsError, setProductsError] = useState("");
  const [productSummary, setProductSummary] = useState(emptySummary);
  const [summaryStatus, setSummaryStatus] = useState("idle");
  const [summaryError, setSummaryError] = useState("");
  const [productPagination, setProductPagination] = useState(emptyPagination);
  const [archivedItems, setArchivedItems] = useState([]);
  const [archivedProductsStatus, setArchivedProductsStatus] = useState("idle");
  const [archivedProductsError, setArchivedProductsError] = useState("");
  const [archivedPagination, setArchivedPagination] = useState(emptyPagination);
  const [archiveView, setArchiveView] = useState(false);
  const [productPending, setProductPending] = useState(false);
  const [movements, setMovements] = useState([]);
  const [movementsStatus, setMovementsStatus] = useState("idle");
  const [movementsError, setMovementsError] = useState("");
  const [movementsPagination, setMovementsPagination] = useState(emptyPagination);
  const [movementPending, setMovementPending] = useState(false);
  const productRequest = useRef(0);
  const summaryRequest = useRef(0);
  const archivedRequest = useRef(0);
  const movementRequest = useRef(0);
  const productQuery = useRef({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  const archivedQuery = useRef({ page: 1, pageSize: DEFAULT_PAGE_SIZE, archived: "true" });
  const movementQuery = useRef({ page: 1, pageSize: DEFAULT_PAGE_SIZE });

  // Team accounts
  const [accounts, setAccounts] = useState([]);
  const [accountsStatus, setAccountsStatus] = useState("idle");
  const [accountsError, setAccountsError] = useState("");
  const [accountPending, setAccountPending] = useState(false);
  const [auditEntries, setAuditEntries] = useState([]);
  const [auditStatus, setAuditStatus] = useState("idle");
  const [auditError, setAuditError] = useState("");
  const [auditPagination, setAuditPagination] = useState(emptyPagination);

  // Session / login
  const [authStatus, setAuthStatus] = useState("loading");
  const [currentUser, setCurrentUser] = useState(null);
  const [sessionError, setSessionError] = useState("");
  const [loginPending, setLoginPending] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // UI chrome and modals
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All categories");
  const [productModal, setProductModal] = useState(false);
  const [detailModal, setDetailModal] = useState(null);
  const [shadeFamily, setShadeFamily] = useState(null);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [productFieldErrors, setProductFieldErrors] = useState({});
  const [movementModal, setMovementModal] = useState(null);
  const [movementForm, setMovementForm] = useState({ type: "sale", quantity: "", note: "", direction: "out", batchCode: "", expiryDate: "" });
  const [movementFieldErrors, setMovementFieldErrors] = useState({});
  const [accountModal, setAccountModal] = useState(null);
  const [accountFieldErrors, setAccountFieldErrors] = useState({});
  const [accountForm, setAccountForm] = useState(emptyAccount);
  const [toast, setToast] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = currentUser?.role === "admin";
  const displayName = currentUser?.name || "there";
  const movementTypes = isAdmin ? adminMovementTypes : employeeMovementTypes;

  useEffect(() => {
    // Earlier versions stored the catalogue, movements, accounts, and session id here.
    // Delete any leftover copies. The app does not read or write these keys.
    localStorage.removeItem("baore-session");
    localStorage.removeItem("baore-users");
    localStorage.removeItem("baore-items");
    localStorage.removeItem("baore-movements");
    let active = true;
    restoreSession().then((result) => {
      if (!active) return;
      applySession(result);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  function applySession(result) {
    if (result.status === "authenticated" && result.user) {
      setCurrentUser(result.user);
      setAuthStatus("authenticated");
      setSessionError("");
      return;
    }
    if (result.status === "unauthenticated") {
      setCurrentUser(null);
      setAuthStatus("unauthenticated");
      setSessionError("");
      return;
    }
    setAuthStatus("error");
    setSessionError(result.message || "The store server could not be reached. Try again.");
  }

  useEffect(() => {
    if (authStatus === "authenticated" && isAdmin) {
      loadAccounts();
      return;
    }
    setAccounts([]);
    setAccountsStatus("idle");
    setAccountsError("");
  }, [authStatus, isAdmin, currentUser?.id]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !currentUser?.id) {
      productRequest.current += 1;
      summaryRequest.current += 1;
      archivedRequest.current += 1;
      movementRequest.current += 1;
      setItems([]);
      setProductsStatus("idle");
      setProductsError("");
      setProductSummary(emptySummary);
      setSummaryStatus("idle");
      setSummaryError("");
      setProductPagination(emptyPagination);
      setArchivedItems([]);
      setArchivedProductsStatus("idle");
      setArchivedProductsError("");
      setArchivedPagination(emptyPagination);
      setArchiveView(false);
      setMovements([]);
      setMovementsStatus("idle");
      setMovementsError("");
      setMovementsPagination(emptyPagination);
      return;
    }
    archivedRequest.current += 1;
    setArchivedItems([]);
    setArchivedProductsStatus("idle");
    setArchivedProductsError("");
    setArchiveView(false);
    productQuery.current = { page: 1, pageSize: DEFAULT_PAGE_SIZE };
    archivedQuery.current = { page: 1, pageSize: DEFAULT_PAGE_SIZE, archived: "true" };
    movementQuery.current = { page: 1, pageSize: DEFAULT_PAGE_SIZE };
    loadCatalog(currentUser.role);
  }, [authStatus, currentUser?.id, currentUser?.role]);

  const myMovements = visibleMovements(movements, currentUser, "user");
  function goTo(nextPage) {
    navigate(`/${nextPage}`);
    setMobileOpen(false);
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (loginPending) return;
    setLoginPending(true);
    setLoginError("");
    try {
      const result = await loginRequest(username, password);
      if (!result.ok) {
        setLoginError(result.error);
        return;
      }
      rememberSession("authenticated", result.user);
      applySession({ status: "authenticated", user: result.user });
      setPassword("");
      setToast(`Welcome back, ${result.user.name}.`);
      navigate("/dashboard", { replace: true });
    } finally {
      setLoginPending(false);
    }
  }

  async function retrySessionCheck() {
    setAuthStatus("loading");
    setSessionError("");
    applySession(await retrySession());
  }

  async function handleLogout() {
    const result = await logoutRequest();
    if (!result.ok) {
      setToast(result.error);
      return;
    }
    rememberSession("unauthenticated", null);
    applySession({ status: "unauthenticated", user: null });
    setUsername("");
    setPassword("");
    setLoginError("");
    setMobileOpen(false);
    setProductModal(false);
    setDetailModal(null);
    setShadeFamily(null);
    setMovementModal(null);
    setAccountModal(null);
    navigate("/login", { replace: true });
  }

  async function loadAccounts() {
    setAccountsStatus("loading");
    setAccountsError("");
    const result = await listAccountsRequest();
    if (!result.ok) {
      if (await handleAccountRejection(result)) return;
      setAccountsStatus("error");
      setAccountsError(result.error);
      return;
    }
    setAccounts(result.accounts);
    setAccountsStatus("ready");
  }

  // Returns true when the session itself changed and the caller should stop.
  async function handleAccountRejection(result) {
    if (result.status === 401) {
      rememberSession("unauthenticated", null);
      applySession({ status: "unauthenticated", user: null });
      setAccountModal(null);
      setToast("Your session has ended. Sign in again.");
      navigate("/login", { replace: true });
      return true;
    }
    if (result.status === 403) {
      const session = await retrySession();
      applySession(session);
      if (session.status === "authenticated" && session.user?.role !== "admin") {
        setAccountModal(null);
        setToast("Your account no longer has admin access.");
        return true;
      }
    }
    return false;
  }

  async function reportAccountFailure(result) {
    if (await handleAccountRejection(result)) return;
    setToast(result.error);
    if (result.status === 404 || result.status === 409) loadAccounts();
  }

  function openAddAccount() {
    if (!isAdmin) return;
    setAccountForm(emptyAccount);
    setAccountFieldErrors({});
    setAccountModal({ mode: "create", account: null });
  }

  function openEditAccount(account) {
    if (!isAdmin) return;
    setAccountForm(accountFormFor(account));
    setAccountFieldErrors({});
    setAccountModal({ mode: "edit", account });
  }

  function openResetPassword(account) {
    if (!isAdmin) return;
    setAccountForm({ ...accountFormFor(account), password: "", confirmPassword: "", currentPassword: "" });
    setAccountFieldErrors({});
    setAccountModal({ mode: "password", account });
  }

  async function saveAccount(event) {
    event.preventDefault();
    if (!isAdmin || !accountModal || accountPending) return;
    const { mode, account } = accountModal;
    const fieldErrors = validateAccountFields(accountForm, mode);
    setAccountFieldErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      setToast(validateAccountForm(accountForm, mode));
      return;
    }

    let request;
    let success;
    if (mode === "create") {
      request = () => createAccountRequest(createPayload(accountForm));
      success = "Account added.";
    } else if (mode === "edit") {
      if (accountForm.role !== account.role && roleLockReason(account, accounts, currentUser)) {
        setToast(roleLockReason(account, accounts, currentUser));
        return;
      }
      const changes = updatePayload(accountForm, account);
      if (!changes) {
        setAccountModal(null);
        setToast("No changes to save.");
        return;
      }
      request = () => updateAccountRequest(account.id, changes);
      success = "Account updated.";
    } else {
      request = () => resetAccountPasswordRequest(account.id, {
        password: accountForm.password,
        confirmPassword: accountForm.confirmPassword,
        currentPassword: accountForm.currentPassword,
      });
      success = `Password reset. ${account.name} was signed out of other sessions.`;
    }

    setAccountPending(true);
    try {
      const result = await request();
      if (!result.ok) {
        await reportAccountFailure(result);
        return;
      }
      setAccounts((prev) => upsertAccount(prev, result.account));
      if (result.account.id === currentUser?.id) {
        const { createdAt, ...profile } = result.account;
        setCurrentUser(profile);
        rememberSession("authenticated", profile);
      }
      setAccountForm(emptyAccount);
      setAccountFieldErrors({});
      setAccountModal(null);
      setToast(success);
    } finally {
      setAccountPending(false);
    }
  }

  async function removeAccount(account) {
    if (!isAdmin || accountPending) return;
    const blocked = deleteBlockReason(account, accounts, currentUser);
    if (blocked) {
      setToast(blocked);
      return;
    }
    if (!window.confirm(`Remove ${account.name}?`)) return;
    setAccountPending(true);
    try {
      const result = await deleteAccountRequest(account.id);
      if (!result.ok) {
        await reportAccountFailure(result);
        return;
      }
      setAccounts((prev) => removeAccountFrom(prev, account.id));
      setToast("Account removed.");
    } finally {
      setAccountPending(false);
    }
  }

  async function loadProductPage(options = {}) {
    const query = { page: 1, pageSize: DEFAULT_PAGE_SIZE, ...options };
    productQuery.current = query;
    const requestId = productRequest.current + 1;
    productRequest.current = requestId;
    setProductsStatus("loading");
    setProductsError("");
    const productsResult = await listProductsRequest(query);
    if (productRequest.current !== requestId) return;
    if (!productsResult.ok) {
      if (await handleSessionFailure(productsResult)) return;
      setProductsStatus("error");
      setProductsError(productsResult.error);
      return null;
    }
    setItems(sortProducts(productsResult.products));
    setProductPagination(productsResult.pagination);
    setProductsStatus("ready");
    return productsResult.pagination;
  }

  async function loadProductSummary() {
    const requestId = summaryRequest.current + 1;
    summaryRequest.current = requestId;
    setSummaryStatus("loading");
    setSummaryError("");
    const result = await productSummaryRequest();
    if (summaryRequest.current !== requestId) return;
    if (!result.ok) {
      if (await handleSessionFailure(result)) return;
      setSummaryStatus("error");
      setSummaryError(result.error);
      return null;
    }
    setProductSummary(result.summary);
    setSummaryStatus("ready");
    return result.summary;
  }

  async function loadArchivedProducts(options = {}) {
    if (!isAdmin) return;
    const query = { page: 1, pageSize: DEFAULT_PAGE_SIZE, archived: "true", ...options };
    archivedQuery.current = query;
    const requestId = archivedRequest.current + 1;
    archivedRequest.current = requestId;
    setArchivedProductsStatus("loading");
    setArchivedProductsError("");
    const result = await listArchivedProductsRequest(query);
    if (archivedRequest.current !== requestId) return;
    if (!result.ok) {
      if (await handleSessionFailure(result)) return;
      setArchivedProductsStatus("error");
      setArchivedProductsError(result.error);
      return null;
    }
    setArchivedItems(sortProducts(result.products));
    setArchivedPagination(result.pagination);
    setArchivedProductsStatus("ready");
    return result.pagination;
  }

  function changeArchiveView(nextView) {
    setArchiveView(nextView);
    setDetailModal(null);
  }

  async function loadMovementPage(options = {}, role = currentUser?.role) {
    const query = { page: 1, pageSize: DEFAULT_PAGE_SIZE, ...options };
    movementQuery.current = query;
    const requestId = movementRequest.current + 1;
    movementRequest.current = requestId;
    setMovementsStatus("loading");
    setMovementsError("");
    const result = role === "admin"
      ? await listMovementsRequest(query)
      : await listMyMovementsRequest(query);
    if (movementRequest.current !== requestId) return "stale";
    if (!result.ok) {
      if (await handleSessionFailure(result)) return "session";
      setMovementsStatus("error");
      setMovementsError(result.error);
      return "error";
    }
    setMovements(result.movements);
    setMovementsPagination(result.pagination);
    setMovementsStatus("ready");
    setMovementsError("");
    return "ready";
  }

  async function loadCatalog(role) {
    await Promise.all([
      loadProductPage({ page: 1, pageSize: DEFAULT_PAGE_SIZE }),
      loadProductSummary(),
      loadMovementPage({ page: 1, pageSize: DEFAULT_PAGE_SIZE }, role),
    ]);
  }

  async function refreshMovements(role) {
    return loadMovementPage(movementQuery.current, role);
  }

  /**
   * Reloads only the stock movement list. The Activity screen uses this for its
   * retry button; `loadCatalog` would also refetch the product catalogue that
   * screen never renders.
   */
  async function loadMovements(options = {}) {
    return loadMovementPage(options);
  }

  const loadProductPageRef = useRef(loadProductPage);
  const loadArchivedProductsRef = useRef(loadArchivedProducts);
  const loadMovementPageRef = useRef(loadMovements);
  loadProductPageRef.current = loadProductPage;
  loadArchivedProductsRef.current = loadArchivedProducts;
  loadMovementPageRef.current = loadMovements;
  const loadProducts = React.useCallback((options) => loadProductPageRef.current(options), []);
  const loadArchives = React.useCallback((options) => loadArchivedProductsRef.current(options), []);
  const loadMovementsPage = React.useCallback((options) => loadMovementPageRef.current(options), []);

  async function refreshProductData() {
    await Promise.all([
      loadProductPage(productQuery.current),
      loadProductSummary(),
    ]);
  }

  async function loadAudit(options = {}) {
    setAuditStatus("loading");
    setAuditError("");
    const result = await listAuditRequest({ page: 1, pageSize: DEFAULT_PAGE_SIZE, ...options });
    if (!result.ok) {
      if (await handleSessionFailure(result)) return;
      setAuditStatus("error");
      setAuditError(result.error);
      return;
    }
    setAuditEntries(result.entries);
    setAuditPagination(result.pagination);
    setAuditStatus("ready");
  }

  async function handleSessionFailure(result) {
    if (result.status === 401) {
      rememberSession("unauthenticated", null);
      applySession({ status: "unauthenticated", user: null });
      setProductModal(false);
      setDetailModal(null);
      setMovementModal(null);
      setAccountModal(null);
      setToast("Your session has ended. Sign in again.");
      navigate("/login", { replace: true });
      return true;
    }
    if (result.status === 403) {
      const session = await retrySession();
      applySession(session);
      if (session.status !== "authenticated" || session.user?.role !== currentUser?.role) {
        setProductModal(false);
        setDetailModal(null);
        setMovementModal(null);
        setAccountModal(null);
        setToast(session.status === "authenticated" ? "Your access has changed." : "Your session has ended. Sign in again.");
        if (session.status !== "authenticated") navigate("/login", { replace: true });
        return true;
      }
    }
    return false;
  }

  function openAddProduct() {
    if (!isAdmin || productsStatus !== "ready") return;
    setEditId(null);
    setShadeFamily(null);
    setForm(emptyProduct);
    setProductFieldErrors({});
    setProductModal(true);
  }

  function openProductDetail(item) {
    setDetailModal(item);
  }

  /**
   * Adds another shade of an existing product. One record is one shade, so this is a
   * normal create with the family name, category, price, and next free SKU filled in.
   */
  async function openAddShade(item) {
    if (!isAdmin || productsStatus !== "ready") return;
    const summary = summaryStatus === "ready" ? productSummary : await loadProductSummary();
    if (!summary) {
      setToast(summaryError || "Could not load a SKU suggestion. Try again.");
      return;
    }
    const sku = summary.nextSkus[item.category];
    if (!sku) {
      setToast("No available SKU remains for this category.");
      return;
    }
    setDetailModal(null);
    setEditId(null);
    setShadeFamily(item.name);
    setForm({
      ...emptyProduct,
      name: item.name,
      category: item.category,
      sku,
      price: String(item.price),
      reorderPoint: String(item.reorderPoint),
    });
    setProductFieldErrors({});
    setProductModal(true);
  }

  function openEditProduct(item) {
    if (!isAdmin) return;
    setEditId(item.id);
    setShadeFamily(null);
    setForm({
      name: item.name,
      category: item.category,
      sku: item.sku,
      quantity: String(item.quantity),
      reorderPoint: String(item.reorderPoint),
      price: String(item.price),
      brand: PRODUCT_BRAND,
      shade: item.shade || "",
      imageUrl: item.imageUrl,
      imageFile: null,
    });
    setProductFieldErrors({});
    setProductModal(true);
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (!isAdmin || productPending) return;
    const mode = editId ? "edit" : "create";
    const fieldErrors = validateProductFields(form, mode);
    setProductFieldErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      setToast(Object.values(fieldErrors)[0]);
      return;
    }
    const current = editId ? items.find((product) => product.id === editId) : null;
    if (mode === "edit" && !current) {
      setToast("Product not found.");
      return;
    }
    const changes = mode === "edit" ? updateProductPayload(form, current) : null;
    if (mode === "edit" && !changes) {
      setProductModal(false);
      setToast("No changes to save.");
      return;
    }
    setProductPending(true);
    try {
      const result = mode === "create"
        ? await createProductRequest(createProductPayload(form))
        : await updateProductRequest(editId, changes);
      if (!result.ok) {
        if (await handleSessionFailure(result)) return;
        setToast(result.error);
        if (result.status === 404 || result.status === 409) refreshProductData();
        return;
      }
      await refreshProductData();
      if (mode === "create" && openingStockNeedsRefresh(result.product)) {
        await refreshMovements(currentUser.role);
      }
      setForm(emptyProduct);
      setEditId(null);
      setShadeFamily(null);
      setProductFieldErrors({});
      setProductModal(false);
      if (mode === "create") {
        setToast(shadeFamily ? `Shade added to ${shadeFamily}.` : "Product added to inventory.");
      } else {
        setToast("Product updated.");
      }
    } finally {
      setProductPending(false);
    }
  }

  async function archiveProduct(item) {
    if (!isAdmin || productPending) return;
    if (!window.confirm(`Archive ${item.name}? It will leave active inventory but can be restored anytime.`)) return;
    setProductPending(true);
    try {
      const result = await archiveProductRequest(item.id);
      if (!result.ok) {
        if (await handleSessionFailure(result)) return;
        setToast(result.error);
        if (result.status === 404 || result.status === 409) refreshProductData();
        return;
      }
      await Promise.all([
        refreshProductData(),
        loadArchivedProducts(archivedQuery.current),
      ]);
      setDetailModal((openProduct) => (openProduct?.id === item.id ? null : openProduct));
      setToast("Product archived. Restore it anytime from Archived products.");
    } finally {
      setProductPending(false);
    }
  }

  async function restoreProduct(item) {
    if (!isAdmin || productPending) return;
    setProductPending(true);
    try {
      const result = await restoreProductRequest(item.id);
      if (!result.ok) {
        if (await handleSessionFailure(result)) return;
        setToast(result.error);
        if (result.status === 404 || result.status === 409) loadArchivedProducts(archivedQuery.current);
        return;
      }
      await Promise.all([
        loadArchivedProducts(archivedQuery.current),
        refreshProductData(),
      ]);
      setDetailModal((openProduct) => (openProduct?.id === item.id ? null : openProduct));
      setToast("Product restored to active inventory.");
    } finally {
      setProductPending(false);
    }
  }

  function openMovement(item) {
    const type = isAdmin ? "restock" : "stock_out";
    setMovementModal(item);
    setMovementFieldErrors({});
    setMovementForm({
      type,
      quantity: "",
      note: "",
      direction: "out",
      batchCode: defaultBatchCode(type, item),
      expiryDate: "",
    });
  }

  async function saveMovement(event) {
    event.preventDefault();
    if (!movementModal || !currentUser || movementPending) return;
    const fieldErrors = validateMovementFields(movementForm, movementTypes, movementModal);
    setMovementFieldErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      setToast(Object.values(fieldErrors)[0]);
      return;
    }
    const productId = movementModal.id;
    setMovementPending(true);
    try {
      const result = await recordMovementRequest(movementPayload(movementForm, productId));
      if (!result.ok) {
        if (await handleSessionFailure(result)) return;
        setToast(result.error);
        if (result.status === 404 || result.status === 409) refreshProductData();
        return;
      }
      await Promise.all([
        loadProductPage(productQuery.current),
        loadProductSummary(),
        refreshMovements(currentUser.role),
      ]);
      setMovementFieldErrors({});
      setMovementModal(null);
      setToast("Stock movement saved.");
    } finally {
      setMovementPending(false);
    }
  }

  const value = {
    items,
    archivedItems,
    productSummary,
    summaryStatus,
    summaryError,
    productPagination,
    archivedProductsStatus,
    archivedProductsError,
    archivedPagination,
    loadArchivedProducts: loadArchives,
    archiveView,
    setArchiveView: changeArchiveView,
    productsStatus,
    productsError,
    productPending,
    loadProducts,
    loadProductSummary,
    accounts,
    accountsStatus,
    accountsError,
    accountPending,
    loadAccounts,
    movements,
    movementsStatus,
    movementsError,
    movementsPagination,
    movementPending,
    loadMovements: loadMovementsPage,
    username,
    setUsername,
    password,
    setPassword,
    loginError,
    setLoginError,
    search,
    setSearch,
    filter,
    setFilter,
    productModal,
    setProductModal,
    detailModal,
    setDetailModal,
    shadeFamily,
    editId,
    form,
    setForm,
    productFieldErrors,
    setProductFieldErrors,
    movementModal,
    setMovementModal,
    movementForm,
    setMovementForm,
    movementFieldErrors,
    setMovementFieldErrors,
    accountModal,
    setAccountModal,
    accountForm,
    setAccountForm,
    accountFieldErrors,
    auditEntries,
    auditStatus,
    auditError,
    auditPagination,
    loadAudit,
    toast,
    mobileOpen,
    setMobileOpen,
    authStatus,
    sessionError,
    loginPending,
    retrySessionCheck,
    currentUser,
    isAdmin,
    displayName,
    movementTypes,
    myMovements,
    goTo,
    handleLogin,
    handleLogout,
    openAddAccount,
    openEditAccount,
    openResetPassword,
    saveAccount,
    removeAccount,
    openAddProduct,
    openAddShade,
    openProductDetail,
    openEditProduct,
    saveProduct,
    archiveProduct,
    restoreProduct,
    openMovement,
    saveMovement,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error("useAppState must be used inside AppStateProvider");
  }
  return value;
}
