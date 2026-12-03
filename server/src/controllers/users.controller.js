import { z } from "zod";
import { AUTH_COOKIE_NAME, authCookieOptions, sessionVersionOf, signAuthToken } from "../auth/session.js";
import { parseBody, parseObjectId } from "../http/validation.js";
import {
  ACCOUNT_NAME_MAX,
  ROLES,
  USERNAME_PATTERN,
} from "../models/constants.js";
import {
  accountProfile,
  createAccount,
  deleteAccount,
  listAccounts,
  resetAccountPassword,
  updateAccount,
} from "../services/accounts.js";
import {
  ACCOUNT_NAME_MESSAGE,
  hasMinLetters,
  passwordProblem,
  USERNAME_MESSAGE,
} from "../validation/fieldRules.js";
import { recordAuditById } from "../services/audit.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const nameSchema = z.string({ error: "Name is required." })
  .trim()
  .min(1, "Name is required.")
  .max(ACCOUNT_NAME_MAX, ACCOUNT_NAME_MESSAGE)
  .refine((value) => hasMinLetters(value, 3), ACCOUNT_NAME_MESSAGE);

const usernameSchema = z.string({ error: "Username is required." })
  .trim()
  .refine((value) => USERNAME_PATTERN.test(value), USERNAME_MESSAGE)
  .transform((value) => value.toLowerCase());

const emailSchema = z.string({ error: "Email is required." })
  .trim()
  .toLowerCase()
  .max(254, "Email must be 254 characters or fewer.")
  .regex(EMAIL, "Enter a valid email address.");

const passwordSchema = z.string({ error: "Password is required." })
  .superRefine((value, ctx) => {
    const problem = passwordProblem(value);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const roleSchema = z.enum(ROLES, { error: "Role must be admin or user." });

const createSchema = z.strictObject({
  name: nameSchema,
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema,
});

const updateSchema = z.strictObject({
  name: nameSchema.optional(),
  username: usernameSchema.optional(),
  email: emailSchema.optional(),
  role: roleSchema.optional(),
}).refine((value) => Object.keys(value).length > 0, "Send at least one field to update.");

const passwordResetSchema = z.strictObject({
  password: passwordSchema,
  confirmPassword: z.string({ error: "Confirm the new password." }),
  currentPassword: z.string({ error: "Your current password is required." }).min(1, "Your current password is required."),
}).refine((value) => value.password === value.confirmPassword, {
  message: "New passwords do not match.",
  path: ["confirmPassword"],
});

function accountId(req) {
  return parseObjectId(req.params.id, "Invalid account id.");
}

export function createUsersController(env) {
  return {
    async list(req, res) {
      res.json({ users: await listAccounts() });
    },

    async create(req, res) {
      const input = parseBody(createSchema, req.body);
      const user = await createAccount(input, { actorId: req.user.id, bcryptCost: env.bcryptCost });
      await recordAuditById(req.user.id, {
        action: "account_created",
        entityType: "account",
        entityId: user.id,
        summary: `Created account ${user.name} (${user.username}).`,
        after: { name: user.name, username: user.username, email: user.email, role: user.role },
      });
      res.status(201).json({ user });
    },

    async update(req, res) {
      const id = accountId(req);
      const changes = parseBody(updateSchema, req.body);
      const user = await updateAccount(id, changes, { actorId: req.user.id });
      await recordAuditById(req.user.id, {
        action: "account_updated",
        entityType: "account",
        entityId: id,
        summary: `Updated account ${user.name} (${user.username}).`,
        after: changes,
      });
      res.json({ user });
    },

    async resetPassword(req, res) {
      const id = accountId(req);
      const { password, currentPassword } = parseBody(passwordResetSchema, req.body);
      const user = await resetAccountPassword(id, password, currentPassword, {
        actorId: req.user.id,
        bcryptCost: env.bcryptCost,
      });
      if (id === req.user.id) {
        res.cookie(AUTH_COOKIE_NAME, signAuthToken(user._id, env, sessionVersionOf(user)), authCookieOptions(env));
      }
      await recordAuditById(req.user.id, {
        action: "account_password_reset",
        entityType: "account",
        entityId: id,
        summary: `Reset password for ${accountProfile(user).name}.`,
        after: { passwordChanged: true, otherSessionsRevoked: true },
      });
      res.json({ user: accountProfile(user), message: "Password updated. Other sessions for this account were signed out." });
    },

    async remove(req, res) {
      const id = accountId(req);
      await deleteAccount(id, { actorId: req.user.id });
      await recordAuditById(req.user.id, {
        action: "account_deleted",
        entityType: "account",
        entityId: id,
        summary: `Deleted account ${id}.`,
        before: { accountId: id },
        after: { deleted: true },
      });
      res.json({ message: "Account deleted." });
    },
  };
}
