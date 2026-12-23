-- Private operator journal. Never store seller figures, answers or receipt references here.
CREATE TABLE IF NOT EXISTS staff_operation_audit (
  id INTEGER PRIMARY KEY,
  operator_id TEXT NOT NULL CHECK(length(operator_id) BETWEEN 1 AND 128 AND instr(operator_id,'@')=0),
  role TEXT NOT NULL CHECK(role IN ('research','finance')),
  action TEXT NOT NULL CHECK(action IN ('queue','answer','quote','deliver','revoke','pay')),
  target_id TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK((action='queue')=(target_id IS NULL)),
  CHECK(action='queue' OR (role='finance')=(action='pay')),
  UNIQUE(action,target_id)
);
