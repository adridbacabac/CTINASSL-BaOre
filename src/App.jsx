import React from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  History,
  Users,
} from "lucide-react";

import { categories } from "./lib/constants";
import { money } from "./lib/format";
import { landingPath, protectPath } from "./lib/access";
import { stockStatus, movementDelta, movementLabel, roleLabel } from "./lib/stock";
import { LoginScreen } from "./components/auth/LoginScreen";
import { SessionNotice } from "./components/auth/SessionNotice";
import { Sidebar } from "./components/layout/Sidebar";
import { Toast } from "./components/layout/Toast";
import { Topbar } from "./components/layout/Topbar";
import { AccountModal } from "./components/modals/AccountModal";
import { MovementModal } from "./components/modals/MovementModal";
import { ProductDetailModal } from "./components/modals/ProductDetailModal";
import { ProductModal } from "./components/modals/ProductModal";
import { DashboardPage } from "./components/pages/DashboardPage";
import { InventoryPage } from "./components/pages/InventoryPage";
import { ActivityPage } from "./components/pages/ActivityPage";
import { TeamPage } from "./components/pages/TeamPage";
import { AppStateProvider, useAppState } from "./state/AppState";

function LoginRoute() {
  const {
    authStatus,
    currentUser,
    username,
    setUsername,
    password,
    setPassword,
    loginError,
    setLoginError,
    loginPending,
    handleLogin,
    toast,
  } = useAppState();

  if (protectPath(authStatus, currentUser?.role ?? null, "/login") === "redirect-dashboard") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <LoginScreen
      username={username}
      setUsername={setUsername}
      password={password}
      setPassword={setPassword}
      loginError={loginError}
      setLoginError={setLoginError}
      loginPending={loginPending}
      handleLogin={handleLogin}
      toast={toast}
    />
  );
}

function RootRedirect() {
  const { authStatus } = useAppState();
  return <Navigate to={landingPath(authStatus)} replace />;
}

function AdminOnly({ children }) {
  const { authStatus, currentUser } = useAppState();
  const { pathname } = useLocation();
  if (protectPath(authStatus, currentUser?.role ?? null, pathname) !== "allow") {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function AuthBoundary({ children }) {
  const { authStatus, sessionError, retrySessionCheck } = useAppState();
  if (authStatus === "loading" || authStatus === "error") {
    return <SessionNotice status={authStatus} message={sessionError} onRetry={retrySessionCheck} />;
  }
  return children;
}

function AppShell() {
  const { pathname } = useLocation();
  const {
    currentUser,
    isAdmin,
    archivedItems,
    archiveView,
    archiveProduct,
    restoreProduct,
    mobileOpen,
    setMobileOpen,
    goTo,
    handleLogout,
    productModal,
    setProductModal,
    detailModal,
    setDetailModal,
    shadeFamily,
    editId,
    form,
    setForm,
    productFieldErrors,
    saveProduct,
    productPending,
    openMovement,
    openAddShade,
    items,
    movementModal,
    setMovementModal,
    movementForm,
    setMovementForm,
    movementFieldErrors,
    movementTypes,
    saveMovement,
    movementPending,
    accountModal,
    setAccountModal,
    accountForm,
    setAccountForm,
    accountFieldErrors,
    saveAccount,
    accountPending,
    accounts,
    toast,
  } = useAppState();

  const activePage = pathname.replace(/^\//, "").split("/")[0] || "dashboard";
  const nameSuggestions = React.useMemo(
    () => [...new Set(items.map((item) => item.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [items],
  );
  const navItems = [
    { name: "Dashboard", id: "dashboard", icon: LayoutDashboard },
    { name: isAdmin ? "Inventory" : "Floor stock", id: "inventory", icon: Package },
    ...(isAdmin
      ? [
          { name: "Activity", id: "activity", icon: History },
          { name: "Team", id: "team", icon: Users },
        ]
      : []),
  ];
  return (
    <div className="app-shell">
      <Sidebar
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        navItems={navItems}
        activePage={activePage}
        goTo={goTo}
        currentUser={currentUser}
        roleLabel={roleLabel}
        handleLogout={handleLogout}
      />

      <main className="main-area">
        <Topbar
          setMobileOpen={setMobileOpen}
        />

        <Outlet />

        <footer className="app-footer"><span>✦</span> Ba'Oré Cosmetics <span>·</span> Made for your beauty business</footer>
      </main>

      <ProductModal
        productModal={productModal}
        setProductModal={setProductModal}
        editId={editId}
        shadeFamily={shadeFamily}
        nameSuggestions={nameSuggestions}
        form={form}
        setForm={setForm}
        categories={categories}
        saveProduct={saveProduct}
        productPending={productPending}
        fieldErrors={productFieldErrors}
      />
      <ProductDetailModal
        product={detailModal}
        isAdmin={isAdmin}
        productPending={productPending}
        money={money}
        stockStatus={stockStatus}
        onStock={(shade) => {
          setDetailModal(null);
          openMovement(shade);
        }}
        onAddShade={openAddShade}
        onArchive={archiveProduct}
        onRestore={restoreProduct}
        onClose={() => setDetailModal(null)}
      />
      <MovementModal
        movementModal={movementModal}
        setMovementModal={setMovementModal}
        movementForm={movementForm}
        setMovementForm={setMovementForm}
        movementTypes={movementTypes}
        isAdmin={isAdmin}
        saveMovement={saveMovement}
        movementPending={movementPending}
        fieldErrors={movementFieldErrors}
      />
      <AccountModal
        accountModal={accountModal}
        setAccountModal={setAccountModal}
        accountForm={accountForm}
        setAccountForm={setAccountForm}
        saveAccount={saveAccount}
        accountPending={accountPending}
        accounts={accounts}
        currentUser={currentUser}
        fieldErrors={accountFieldErrors}
      />
      <Toast toast={toast} />
    </div>
  );
}

function ProtectedLayout() {
  const { authStatus, currentUser } = useAppState();
  const { pathname } = useLocation();
  const decision = protectPath(authStatus, currentUser?.role ?? null, pathname);
  if (decision === "redirect-login" || decision === "show-login") return <Navigate to="/login" replace />;
  return <AppShell />;
}

function DashboardRoute() {
  const {
    isAdmin,
    productSummary,
    summaryStatus,
    summaryError,
    movementsStatus,
    movementsError,
    loadProductSummary,
    loadMovements,
    goTo,
    myMovements,
  } = useAppState();

  return (
    <DashboardPage
      isAdmin={isAdmin}
      productSummary={productSummary}
      summaryStatus={summaryStatus}
      summaryError={summaryError}
      movementsStatus={movementsStatus}
      movementsError={movementsError}
      loadProductSummary={loadProductSummary}
      loadMovements={loadMovements}
      money={money}
      stockStatus={stockStatus}
      goTo={goTo}
      myMovements={myMovements}
      movementDelta={movementDelta}
      movementLabel={movementLabel}
    />
  );
}

function InventoryRoute() {
  const {
    isAdmin,
    openAddProduct,
    openProductDetail,
    items,
    archivedItems,
    productPagination,
    search,
    setSearch,
    filter,
    setFilter,
    openMovement,
    openEditProduct,
    productsStatus,
    productsError,
    productPending,
    movementPending,
    loadProducts,
    archivedProductsStatus,
    archivedProductsError,
    archivedPagination,
    loadArchivedProducts,
    archiveView,
    setArchiveView,
    archiveProduct,
    restoreProduct,
  } = useAppState();

  return (
    <InventoryPage
      isAdmin={isAdmin}
      openAddProduct={openAddProduct}
      openProductDetail={openProductDetail}
      items={items}
      archivedItems={archivedItems}
      productPagination={productPagination}
      archivedPagination={archivedPagination}
      money={money}
      search={search}
      setSearch={setSearch}
      filter={filter}
      setFilter={setFilter}
      categories={categories}
      stockStatus={stockStatus}
      openMovement={openMovement}
      openEditProduct={openEditProduct}
      archiveProduct={archiveProduct}
      productsStatus={productsStatus}
      productsError={productsError}
      productPending={productPending}
      movementPending={movementPending}
      loadProducts={loadProducts}
      archivedProductsStatus={archivedProductsStatus}
      archivedProductsError={archivedProductsError}
      loadArchivedProducts={loadArchivedProducts}
      archiveView={archiveView}
      setArchiveView={setArchiveView}
      restoreProduct={restoreProduct}
    />
  );
}

function ActivityRoute() {
  const {
    movements,
    movementsStatus,
    movementsError,
    movementsPagination,
    loadMovements,
    accounts,
    currentUser,
    auditEntries,
    auditStatus,
    auditError,
    auditPagination,
    loadAudit,
  } = useAppState();

  return (
    <ActivityPage
      movements={movements}
      movementsStatus={movementsStatus}
      movementsError={movementsError}
      movementsPagination={movementsPagination}
      loadMovements={loadMovements}
      accounts={accounts}
      currentUser={currentUser}
      movementDelta={movementDelta}
      movementLabel={movementLabel}
      auditEntries={auditEntries}
      auditStatus={auditStatus}
      auditError={auditError}
      auditPagination={auditPagination}
      loadAudit={loadAudit}
    />
  );
}

function TeamRoute() {
  const {
    openAddAccount,
    accounts,
    accountsStatus,
    accountsError,
    accountPending,
    loadAccounts,
    currentUser,
    openEditAccount,
    openResetPassword,
    removeAccount,
  } = useAppState();

  return (
    <TeamPage
      openAddAccount={openAddAccount}
      accounts={accounts}
      accountsStatus={accountsStatus}
      accountsError={accountsError}
      accountPending={accountPending}
      loadAccounts={loadAccounts}
      roleLabel={roleLabel}
      currentUser={currentUser}
      openEditAccount={openEditAccount}
      openResetPassword={openResetPassword}
      removeAccount={removeAccount}
    />
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/" element={<RootRedirect />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/dashboard" element={<DashboardRoute />} />
        <Route path="/inventory" element={<InventoryRoute />} />
        <Route path="/activity" element={<AdminOnly><ActivityRoute /></AdminOnly>} />
        <Route path="/team" element={<AdminOnly><TeamRoute /></AdminOnly>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppStateProvider>
        <AuthBoundary>
          <AppRoutes />
        </AuthBoundary>
      </AppStateProvider>
    </BrowserRouter>
  );
}
