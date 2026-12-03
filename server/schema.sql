-- FreeFit social. No login: a phone holds a random key and the server keeps only its hash.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  stats TEXT,
  stats_at INTEGER,
  created_at INTEGER NOT NULL
);

-- A friendship is a request from one person to another, accepted by the other.
CREATE TABLE IF NOT EXISTS friends (
  requester TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (requester, addressee)
);
CREATE INDEX IF NOT EXISTS idx_friends_addressee ON friends(addressee);
