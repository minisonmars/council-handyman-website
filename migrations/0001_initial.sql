-- Quote requests and the job sheet details added to them.
CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',

  -- From the council
  council TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_role TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  category TEXT NOT NULL,
  urgency TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  meeting_date TEXT,
  po_number TEXT,
  location_text TEXT NOT NULL,
  lat REAL,
  lng REAL,
  access_notes TEXT,

  -- Photo upload window for the person who submitted the request
  upload_token TEXT,
  upload_expires_at TEXT,
  notified INTEGER NOT NULL DEFAULT 0,

  -- Job sheet, filled in by Council Handyman
  work_date TEXT,
  work_done TEXT,
  materials TEXT,
  time_spent TEXT,
  notes_for_customer TEXT,
  internal_notes TEXT
);

CREATE INDEX idx_requests_created ON requests (created_at DESC);
CREATE INDEX idx_requests_status ON requests (status);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('request', 'before', 'after')),
  r2_key TEXT NOT NULL,
  caption TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_photos_request ON photos (request_id, kind, created_at);
