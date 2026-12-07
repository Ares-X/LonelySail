CREATE TABLE bottles (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  world INTEGER NOT NULL CHECK (world = 1),
  zone INTEGER NOT NULL,
  x INTEGER NOT NULL CHECK (x >= -314112 AND x < -237312),
  z INTEGER NOT NULL CHECK (z >= 34816 AND z <= 73216),
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  hidden_at INTEGER
);
CREATE INDEX bottles_nearby ON bottles(world, zone, created_at DESC, id DESC) WHERE hidden_at IS NULL;
CREATE INDEX bottles_owner ON bottles(owner_id, created_at DESC, id DESC);
CREATE INDEX bottles_expiry ON bottles(expires_at);

CREATE TABLE reports (
  bottle_id TEXT NOT NULL REFERENCES bottles(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (bottle_id, reporter_id)
);
CREATE INDEX reports_review ON reports(created_at DESC);

CREATE TABLE admissions (
  challenge TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL,
  action TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  network_key TEXT NOT NULL,
  admitted_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX admissions_owner ON admissions(owner_id, action, admitted_at);
CREATE INDEX admissions_network ON admissions(network_key, action, admitted_at);
CREATE INDEX admissions_expiry ON admissions(expires_at);

CREATE TABLE daily_usage (
  day INTEGER NOT NULL,
  action TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (day, action)
);
CREATE TRIGGER admissions_usage AFTER INSERT ON admissions BEGIN
  INSERT INTO daily_usage(day, action, total) VALUES (NEW.admitted_at / 86400000, NEW.action, 1)
  ON CONFLICT(day, action) DO UPDATE SET total = total + 1;
END;
