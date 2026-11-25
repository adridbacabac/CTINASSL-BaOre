import React, { useState } from "react";
import { Eye, EyeOff, KeyRound, Plus, Save, Users, X } from "lucide-react";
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

function PasswordField({ value, onChange, error, id = "account-password" }) {
  const [visible, setVisible] = useState(false);
  return (
    <label htmlFor={id}>
      {id === "account-password-reset" ? "New password" : "Password"}
      <div className="password-field">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          aria-invalid={Boolean(error)}
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      <span className="field-hint">{PASSWORD_RULES_MESSAGE}</span>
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
          <div className="product-modal">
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
                    value={accountForm.password}
                    error={fieldErrors.password}
                    onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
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
