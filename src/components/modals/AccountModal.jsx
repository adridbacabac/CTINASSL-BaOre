import React from "react";
import { KeyRound, Plus, Save, Users, X } from "lucide-react";
import { PasswordInput } from "../layout/PasswordInput";
import { roleLockReason, PASSWORD_RULES_MESSAGE } from "../../lib/accounts";
import { ACCOUNT_NAME_MAX, USERNAME_MAX } from "../../lib/constants";

const titles = {
  create: "Add an account",
  edit: "Edit account",
  password: "Reset password",
};

function FieldError({ message }) {
  return message ? <span className="field-error">{message}</span> : null;
}

function PasswordField({
  value,
  onChange,
  error,
  id = "account-password",
  title = "Password",
  hint = true,
  placeholder = "At least 8 characters",
}) {
  return (
    <label htmlFor={id}>
      {title}
      <PasswordInput
        id={id}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={id === "account-current-password" ? "current-password" : "new-password"}
        invalid={Boolean(error)}
        label={title.toLowerCase()}
      />
      {hint && <span className="field-hint">{PASSWORD_RULES_MESSAGE}</span>}
      <FieldError message={error} />
    </label>
  );
}

export function AccountModal({
  accountModal,
  setAccountModal,
  accountForm,
  setAccountForm,
  saveAccount,
  accountPending,
  accounts,
  currentUser,
  fieldErrors = {},
}) {
  React.useEffect(() => {
    if (!accountModal) return undefined;
    const onKeyDown = (event) => {
      // A save in flight must not be interrupted by an accidental Escape.
      if (event.key === "Escape" && !accountPending) setAccountModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [accountModal, accountPending, setAccountModal]);

  if (!accountModal) return null;
  const { mode, account } = accountModal;
  const close = () => {
    if (!accountPending) setAccountModal(null);
  };
  const roleLocked = mode === "edit" ? roleLockReason(account, accounts, currentUser) : "";

  return (
        <div className="modal-shade" onMouseDown={(e) => {
          if (e.target === e.currentTarget) close();
        }}>
          <div className="product-modal" role="dialog" aria-modal="true" aria-label={titles[mode]}>
            <div className="modal-head">
              <div>
                <div className="eyebrow"><Users size={12} /> Store access</div>
                <h2>{titles[mode]}</h2>
              </div>
              <button type="button" className="close-btn" onClick={close}><X size={18} /></button>
            </div>
            <form onSubmit={saveAccount} className="product-form" noValidate>
              {mode === "password" ? (
                <>
                  <p>Set a new password for <strong>{account.name}</strong> ({account.username}). Their other signed-in sessions will end.</p>
                  <PasswordField
                    id="account-password-reset"
                    title="New password"
                    value={accountForm.password}
                    error={fieldErrors.password}
                    onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
                  />
                  <PasswordField
                    id="account-password-confirm"
                    title="Confirm new password"
                    hint={false}
                    placeholder="Re-enter new password"
                    value={accountForm.confirmPassword}
                    error={fieldErrors.confirmPassword}
                    onChange={(e) => setAccountForm({ ...accountForm, confirmPassword: e.target.value })}
                  />
                  <PasswordField
                    id="account-current-password"
                    title="Your current password"
                    hint={false}
                    placeholder="Enter your current password"
                    value={accountForm.currentPassword}
                    error={fieldErrors.currentPassword}
                    onChange={(e) => setAccountForm({ ...accountForm, currentPassword: e.target.value })}
                  />
                </>
              ) : (
                <>
                  <label>
                    Name
                    <input
                      value={accountForm.name}
                      maxLength={ACCOUNT_NAME_MAX}
                      aria-invalid={Boolean(fieldErrors.name)}
                      onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                      placeholder="Full name"
                    />
                    <FieldError message={fieldErrors.name} />
                  </label>
                  <div className="form-grid">
                    <label>
                      Email
                      <input
                        type="email"
                        value={accountForm.email}
                        aria-invalid={Boolean(fieldErrors.email)}
                        onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
                        placeholder="name@baore.com"
                      />
                      <FieldError message={fieldErrors.email} />
                    </label>
                    <label>
                      Username
                      <input
                        value={accountForm.username}
                        maxLength={USERNAME_MAX}
                        aria-invalid={Boolean(fieldErrors.username)}
                        onChange={(e) => setAccountForm({ ...accountForm, username: e.target.value })}
                        placeholder="username"
                        autoComplete="off"
                      />
                      <span className="field-hint">3–20 characters; start with a letter; letters, numbers, and _ only</span>
                      <FieldError message={fieldErrors.username} />
                    </label>
                  </div>
                  <div className="form-grid">
                    {mode === "create" && (
                      <PasswordField
                        value={accountForm.password}
                        error={fieldErrors.password}
                        onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
                      />
                    )}
                    <label>
                      Access
                      <select value={accountForm.role} disabled={Boolean(roleLocked)} title={roleLocked || undefined} onChange={(e) => setAccountForm({ ...accountForm, role: e.target.value })}>
                        <option value="user">Employee</option>
                        <option value="admin">Admin</option>
                      </select>
                    </label>
                  </div>
                  {roleLocked && <p>{roleLocked}</p>}
                </>
              )}
              <div className="form-actions">
                <button type="button" className="secondary-btn" onClick={close} disabled={accountPending}>Cancel</button>
                <button type="submit" className="primary-btn" disabled={accountPending}>
                  {mode === "create" && <><Plus size={15} /> Add account</>}
                  {mode === "edit" && <><Save size={15} /> Save changes</>}
                  {mode === "password" && <><KeyRound size={15} /> Reset password</>}
                </button>
              </div>
            </form>
          </div>
        </div>
  );
}
