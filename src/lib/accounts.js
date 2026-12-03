import {
  ACCOUNT_NAME_MAX,
  USERNAME_MAX,
  USERNAME_MIN,
  USERNAME_PATTERN,
} from "./constants.js";
import {
  ACCOUNT_NAME_MESSAGE,
  hasMinLetters,
  PASSWORD_RULES_MESSAGE,
  passwordProblem,
  USERNAME_MESSAGE,
} from "./validation.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Stock movements recorded before backend sign-in stored these browser-only ids.
// Used only to show who recorded those movements, never for access decisions.
const LEGACY_MOVEMENT_USERNAMES = { "admin-1": "admin", "user-1": "employee" };

export { PASSWORD_RULES_MESSAGE };

export function accountFormFor(account) {
  return {
    name: account.name,
    email: account.email,
    username: account.username,
    password: "",
    confirmPassword: "",
    currentPassword: "",
    role: account.role === "admin" ? "admin" : "user",
  };
}

export function validateAccountFields(form, mode) {
  const errors = {};
  if (mode === "password") {
    const problem = passwordProblem(form.password);
    if (problem) {
      errors.password = problem;
    } else if (form.password !== form.confirmPassword) {
      errors.confirmPassword = "New passwords do not match.";
    }
    if (!form.currentPassword) errors.currentPassword = "Enter your current password to confirm this change.";
    return errors;
  }

  const name = form.name.trim();
  const username = form.username.trim();
  const email = form.email.trim().toLowerCase();

  if (!name) errors.name = "Name is required.";
  else if (name.length > ACCOUNT_NAME_MAX || !hasMinLetters(name, 3)) errors.name = ACCOUNT_NAME_MESSAGE;

  if (!EMAIL.test(email) || email.length > 254) errors.email = "Enter a valid email address.";

  if (!USERNAME_PATTERN.test(username)) errors.username = USERNAME_MESSAGE;
  else if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) errors.username = USERNAME_MESSAGE;

  if (mode === "create") {
    const problem = passwordProblem(form.password);
    if (problem) errors.password = problem;
  }

  return errors;
}

export function validateAccountForm(form, mode) {
  const errors = validateAccountFields(form, mode);
  return Object.values(errors)[0] || "";
}

export function createPayload(form) {
  return {
    name: form.name.trim(),
    username: form.username.trim(),
    email: form.email.trim(),
    password: form.password,
    role: form.role === "admin" ? "admin" : "user",
  };
}

export function updatePayload(form, account) {
  const changes = {};
  const name = form.name.trim();
  const username = form.username.trim().toLowerCase();
  const email = form.email.trim().toLowerCase();
  const role = form.role === "admin" ? "admin" : "user";
  if (name !== account.name) changes.name = name;
  if (username !== account.username) changes.username = username;
  if (email !== account.email) changes.email = email;
  if (role !== account.role) changes.role = role;
  return Object.keys(changes).length ? changes : null;
}

export function adminCount(accounts) {
  return accounts.filter((account) => account.role === "admin").length;
}

export function isLastAdmin(account, accounts) {
  return account.role === "admin" && adminCount(accounts) <= 1;
}

export function isSelf(account, currentUser) {
  return Boolean(account && currentUser && account.id === currentUser.id);
}

export function deleteBlockReason(account, accounts, currentUser) {
  if (isSelf(account, currentUser)) return "You cannot delete your own account.";
  if (isLastAdmin(account, accounts)) return "Keep at least one administrator account.";
  return "";
}

export function roleLockReason(account, accounts, currentUser) {
  if (isSelf(account, currentUser)) return "You cannot remove your own administrator access.";
  if (isLastAdmin(account, accounts)) return "Keep at least one administrator account.";
  return "";
}

export function upsertAccount(accounts, account) {
  const index = accounts.findIndex((existing) => existing.id === account.id);
  if (index === -1) return [...accounts, account];
  return accounts.map((existing) => (existing.id === account.id ? account : existing));
}

export function removeAccountFrom(accounts, id) {
  return accounts.filter((account) => account.id !== id);
}

export function movementBelongsTo(movement, user) {
  if (!user) return false;
  if (movement.userId === user.id) return true;
  return LEGACY_MOVEMENT_USERNAMES[movement.userId] === user.username;
}

export function visibleMovements(movements, user, role) {
  if (role === "admin") return movements;
  return movements.filter((movement) => movementBelongsTo(movement, user));
}

export function movementStaff(movement, accounts, currentUser) {
  const people = currentUser ? [...accounts, currentUser] : accounts;
  return people.find((person) => movementBelongsTo(movement, person)) ?? null;
}
