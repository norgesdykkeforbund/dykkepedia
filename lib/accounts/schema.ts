// Kept separate from revisions so an anonymous save needs no account.
export const accountTables = {
  accounts: [
    `create table if not exists accounts (
    id text primary key, name text not null, name_key text not null unique,
    email text unique, role text not null default 'member' check(role in ('member','admin')),
    generation integer not null default 0, created integer not null,
    digest_frequency text check(digest_frequency in ('daily','weekly')), digest_since integer
  )`,
  ],
  credentials: [
    `create table if not exists credentials (
    id text primary key, account text not null references accounts(id), public_key text not null,
    counter integer not null, created integer not null, revoked integer
  )`,
    "create index if not exists credentials_owner on credentials(account)",
  ],
  sessions: [
    `create table if not exists sessions (
    digest text primary key, account text not null references accounts(id),
    credential text not null references credentials(id), created integer not null, expires integer not null
  )`,
    "create index if not exists sessions_expiry on sessions(expires)",
  ],
  account_tokens: [
    `create table if not exists account_tokens (
    digest text primary key, purpose text not null, payload text not null, expires integer not null
  )`,
    "create index if not exists account_tokens_expiry on account_tokens(expires)",
  ],
  profile_claims: [
    `create table if not exists profile_claims (
    id text primary key, account text not null references accounts(id), slug text not null,
    evidence text not null, status text not null default 'pending', created integer not null,
    reviewer text references accounts(id), reviewed integer, revoked_by text references accounts(id), revoked integer
  )`,
    "create unique index if not exists one_claim_per_profile on profile_claims(slug) where status='approved'",
    "create unique index if not exists one_active_claim on profile_claims(account) where status in ('pending','approved')",
  ],
  revision_authors: [
    `create table if not exists revision_authors (
    revision integer primary key references revisions(id), account text not null references accounts(id)
  )`,
    "create index if not exists author_history on revision_authors(account, revision)",
  ],
};
