export type {
  User,
  AuthIdentity,
  Session,
  SecurityEvent,
  CreateUserInput,
  CreateAuthIdentityInput,
  CreateSessionInput,
  CreateSecurityEventInput,
  SecurityEventCursorPosition,
  SecurityEventPageQueryParams,
  SecurityEventPagedResult,
  IdentityRepository,
  IdentityResult,
  IdentityRepositoryError,
  ApiKey,
  ServicePrincipal,
  CreateServicePrincipalInput,
  CreateApiKeyInput,
  ApiKeyCursorPosition,
  ApiKeyPageQueryParams,
  ApiKeyPagedResult,
  UpdateUserProfileInput,
} from "./types.js";

export { createIdentityRepository } from "./repository.js";

// Delegated tokens for assistants (cookpool-mcp MC-2).
export type { Delegation, CreateDelegationInput, DelegationsRepository } from "./delegations.js";
export { createDelegationsRepository } from "./delegations.js";

// One-time handoff codes into another app (cookpool-spliteco SE-4).
export type { HandoffCode, CreateHandoffCodeInput, HandoffRefusal, ConsumeHandoffResult, HandoffRepository } from "./handoff.js";
export { createHandoffRepository } from "./handoff.js";

// SplitEco sign-in links and their encrypted tokens (cookpool-on-spliteco SX-3).
export type { SplitecoLink, UpsertSplitecoLinkInput, SplitecoLinksRepository } from "./spliteco-links.js";
export { createSplitecoLinksRepository } from "./spliteco-links.js";
