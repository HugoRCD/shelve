import type { User } from './User'

export type ApiKeyPermission = 'read' | 'write'

export type ApiKeyScopes = {
  teamIds?: number[]
  projectIds?: number[]
  environmentIds?: number[]
  permissions: ApiKeyPermission[]
  /**
   * Whose personal secrets the key reads along with a project's: all of them, or only `names`.
   * Set by the server for `shelve login` and for agents, never by the API key form.
   */
  personalSecrets?: { userId: number; names?: string[] }
}

/** An API key as listed in the app. Field names follow Better Auth's `apikey` model. */
export type ApiKey = {
  id: number;
  name: string;
  /** The key's first characters, shown in the UI. */
  start: string;
  scopes: ApiKeyScopes;
  allowedCidrs: string[];
  expiresAt: Date | null;
  lastRequest: Date | null;
  lastUsedIp: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** The ID of the user who owns the key. */
  referenceId: number;
  user?: User;
};

/** A team member's API key as the team's admins see it: its scopes only name the team's own teams, projects and environments. */
export type TeamApiKey = Pick<ApiKey, 'id' | 'name' | 'start' | 'scopes' | 'allowedCidrs' | 'expiresAt' | 'lastRequest' | 'createdAt'> & {
  user: Pick<User, 'id' | 'username' | 'email' | 'avatar'>;
};

/** A newly created API key, with the key itself, which is only returned once. */
export type ApiKeyWithSecret = ApiKey & {
  key: string;
};

export type CreateApiKeyInput = {
  name: string;
  scopes?: ApiKeyScopes;
  expiresIn?: number | null;
  allowedCidrs?: string[];
};
