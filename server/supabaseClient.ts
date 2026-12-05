import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export class AuthServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'AuthServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface SupabaseConfigStatus {
  authConfigured: boolean;
  databaseConfigured: boolean;
  configured: boolean;
  missingVariables: string[];
}

export interface VerifiedAuthUser {
  id: string;
  email: string;
  displayName: string;
  emailConfirmed: boolean;
}

export interface AuthSessionResult {
  user: VerifiedAuthUser;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  needsEmailConfirmation: boolean;
}

export interface SupabaseAuthService {
  isConfigured(): boolean;
  signUp(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<AuthSessionResult>;
  signInWithPassword(input: {
    email: string;
    password: string;
  }): Promise<AuthSessionResult>;
  refreshSession(refreshToken: string): Promise<AuthSessionResult | null>;
  verifyAccessToken(accessToken: string): Promise<VerifiedAuthUser | null>;
  signOut(accessToken: string | null): Promise<void>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function readEnv(key: string): string {
  return process.env[key]?.trim() ?? '';
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const url = readEnv('SUPABASE_URL');
  const anonKey = readEnv('SUPABASE_ANON_KEY');
  const serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');

  const missingVariables: string[] = [];
  if (!url) missingVariables.push('SUPABASE_URL');
  if (!anonKey) missingVariables.push('SUPABASE_ANON_KEY');
  if (!serviceRoleKey) missingVariables.push('SUPABASE_SERVICE_ROLE_KEY');

  const authConfigured = Boolean(url && anonKey);
  const databaseConfigured = Boolean(url && serviceRoleKey);

  return {
    authConfigured,
    databaseConfigured,
    configured: authConfigured && databaseConfigured,
    missingVariables,
  };
}

export function isSupabaseAuthConfigured(): boolean {
  return getSupabaseConfigStatus().authConfigured;
}

export function isSupabaseDatabaseConfigured(): boolean {
  return getSupabaseConfigStatus().databaseConfigured;
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminKeyFingerprint = '';

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = readEnv('SUPABASE_URL');
  const serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    return null;
  }

  const fingerprint = `${url}:${serviceRoleKey.length}`;
  if (!cachedAdminClient || cachedAdminKeyFingerprint !== fingerprint) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    cachedAdminKeyFingerprint = fingerprint;
  }

  return cachedAdminClient;
}

export function createSupabaseAnonClient(): SupabaseClient | null {
  const url = readEnv('SUPABASE_URL');
  const anonKey = readEnv('SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

export function validateAuthCredentials(input: {
  email: unknown;
  password: unknown;
  displayName?: unknown;
  requireDisplayName?: boolean;
}): { email: string; password: string; displayName: string } {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new AuthServiceError(
      'Please enter a valid email address.',
      400,
      'INVALID_EMAIL',
    );
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new AuthServiceError(
      `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      400,
      'INVALID_PASSWORD',
    );
  }

  let displayName =
    typeof input.displayName === 'string' ? input.displayName.trim() : '';
  if (input.requireDisplayName) {
    if (!displayName) {
      displayName = email.split('@')[0] || 'Learner';
    }
    if (displayName.length > 120) {
      throw new AuthServiceError(
        'Display name must be 120 characters or fewer.',
        400,
        'INVALID_DISPLAY_NAME',
      );
    }
  }

  return { email, password, displayName };
}

function mapSupabaseUser(raw: {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): VerifiedAuthUser {
  const email = (raw.email ?? '').trim().toLowerCase();
  const metaName =
    raw.user_metadata && typeof raw.user_metadata.display_name === 'string'
      ? raw.user_metadata.display_name.trim()
      : raw.user_metadata && typeof raw.user_metadata.full_name === 'string'
        ? raw.user_metadata.full_name.trim()
        : '';
  const displayName = (metaName || email.split('@')[0] || 'Learner').slice(0, 120);
  return {
    id: raw.id,
    email,
    displayName,
    emailConfirmed: Boolean(raw.email_confirmed_at),
  };
}

export function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = authorizationHeader.match(/^Bearer\s+([A-Za-z0-9._-]+)$/i);
  return match ? match[1] : null;
}

export function createSupabaseAuthService(): SupabaseAuthService {
  const requireClient = (): SupabaseClient => {
    const client = createSupabaseAnonClient();
    if (!client) {
      throw new AuthServiceError(
        'Supabase Authentication is not configured yet on the server. Set SUPABASE_URL and SUPABASE_ANON_KEY to enable email/password accounts.',
        503,
        'SUPABASE_NOT_CONFIGURED',
      );
    }
    return client;
  };

  return {
    isConfigured: isSupabaseAuthConfigured,

    async signUp(input) {
      const client = requireClient();
      const { email, password, displayName } = validateAuthCredentials({
        email: input.email,
        password: input.password,
        displayName: input.displayName,
        requireDisplayName: true,
      });

      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
        },
      });

      if (error || !data.user) {
        const msg = error?.message ?? 'Unable to create your account right now.';
        const status =
          /already registered|already exists/i.test(msg)
            ? 409
            : /password|email/i.test(msg)
              ? 400
              : 502;
        throw new AuthServiceError(msg, status, 'SIGNUP_FAILED');
      }

      return {
        user: mapSupabaseUser(data.user),
        accessToken: data.session?.access_token ?? null,
        refreshToken: data.session?.refresh_token ?? null,
        expiresAt: data.session?.expires_at ?? null,
        needsEmailConfirmation: !data.session,
      };
    },

    async signInWithPassword(input) {
      const client = requireClient();
      const { email, password } = validateAuthCredentials({
        email: input.email,
        password: input.password,
      });

      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.user || !data.session) {
        throw new AuthServiceError(
          'Invalid email or password. Please verify your credentials and try again.',
          401,
          'INVALID_CREDENTIALS',
        );
      }

      return {
        user: mapSupabaseUser(data.user),
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
        needsEmailConfirmation: false,
      };
    },

    async refreshSession(refreshToken: string) {
      if (!refreshToken || !isSupabaseAuthConfigured()) {
        return null;
      }
      const client = createSupabaseAnonClient();
      if (!client) return null;

      const { data, error } = await client.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (error || !data.user || !data.session) {
        return null;
      }

      return {
        user: mapSupabaseUser(data.user),
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
        needsEmailConfirmation: false,
      };
    },

    async verifyAccessToken(accessToken: string) {
      if (!accessToken || !isSupabaseAuthConfigured()) {
        return null;
      }
      const client = createSupabaseAnonClient();
      if (!client) return null;

      const { data, error } = await client.auth.getUser(accessToken);
      if (error || !data.user) {
        return null;
      }
      return mapSupabaseUser(data.user);
    },

    async signOut(accessToken: string | null) {
      if (!accessToken || !isSupabaseAuthConfigured()) {
        return;
      }
      const admin = getSupabaseAdminClient();
      if (!admin) return;
      try {
        await admin.auth.admin.signOut(accessToken, 'local');
      } catch {
        // Best-effort server token revocation; cookies are cleared regardless
      }
    },
  };
}
