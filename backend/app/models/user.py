"""
Incident DB model, User Auth, Agent Traces, and shared DB infrastructure.

Stores every incident report produced by the multi-agent detection pipeline,
agent execution traces, mitigation actions, chat history, demo sessions,
and user authentication data.
"""

from datetime import datetime, timezone
import os
from pathlib import Path

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    role = Column(String, nullable=False, default="analyst")  # admin | analyst | viewer
    is_verified = Column(Boolean, default=False)
    otp_code = Column(String, nullable=True)
    otp_expires_at = Column(DateTime, nullable=True)
    otp_attempts = Column(Integer, default=0)
    otp_last_sent_at = Column(DateTime, nullable=True)
    otp_send_count = Column(Integer, default=0)
    otp_send_window_start = Column(DateTime, nullable=True)
    full_name = Column(String, nullable=True)
    failed_login_attempts = Column(Integer, default=0)
    locked_until = Column(DateTime, nullable=True)
    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
    # ---- per-user settings ----
    email_alerts_critical = Column(Boolean, default=False)
    flow_window_seconds = Column(Integer, default=5)
    risk_threshold = Column(String, default="High")  # "Low" | "Medium" | "High" | "Critical"


class IncidentRecord(Base):
    """Persisted incident reports from the multi-agent detection pipeline."""

    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    request_id = Column(String, unique=True, nullable=False, index=True)
    run_id = Column(String, nullable=True, index=True)
    timestamp = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        index=True,
    )
    # Detection fields
    source_ip = Column(String, nullable=True)          # target/source IP from monitoring
    destination_ip = Column(String, nullable=True)     # destination IP if available
    protocol = Column(String, nullable=True)           # TCP/UDP/ICMP etc.
    attack_type = Column(String, nullable=False)        # prediction label
    confidence = Column(Float, nullable=False)
    risk_label = Column(String, nullable=False)         # Low|Medium|High|Critical
    risk_score = Column(Float, nullable=False, default=0.0)
    
    # Lifecycle status:
    # Detected | Analyzing | Awaiting Review | Approved | Responding | Contained | Verified | Resolved | Rejected | Failed | Rolled Back
    status = Column(String, nullable=False, default="Awaiting Review", index=True)
    mitigated = Column(Boolean, default=False)

    # Source tag: "live" | "test" | "manual_simulate" | "virtual_lab" | "dataset_replay" | "pcap_offline"
    source = Column(String, nullable=False, default="test", index=True)

    # Compact evidence summary (first statement) for list view
    evidence_summary = Column(Text, nullable=True)

    # Full pipeline report as JSON string for detail view
    full_report = Column(Text, nullable=True)

    # Total pipeline latency in ms
    pipeline_latency_ms = Column(Float, nullable=True)

    # SOC-style alert correlation: occurrence count and last-seen timestamp
    occurrence_count = Column(Integer, nullable=False, default=1)
    last_seen_at = Column(DateTime, nullable=True)


class AgentExecutionTrace(Base):
    """Execution telemetry for each agent in the multi-agent pipeline."""

    __tablename__ = "agent_execution_traces"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(Integer, nullable=True, index=True)
    run_id = Column(String, nullable=False, index=True)
    agent_name = Column(String, nullable=False, index=True)
    status = Column(String, nullable=False)  # success | failed | fallback | skipped
    latency_ms = Column(Float, nullable=False, default=0.0)
    input_summary = Column(Text, nullable=True)
    output_summary = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    timestamp = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        index=True,
    )


class MitigationAction(Base):
    """Audit log and status tracker for mitigation actions."""

    __tablename__ = "mitigation_actions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(Integer, nullable=True, index=True)
    action_type = Column(String, nullable=False)  # isolate_device | block_source_ip | rate_limit_traffic | terminate_connection
    target = Column(String, nullable=False)       # IP, port, or interface target
    status = Column(String, nullable=False, default="Pending")  # Pending | Approved | Executed | Verified | Failed | Rolled Back
    parameters_json = Column(Text, nullable=True)
    approved_by = Column(String, nullable=True)   # User email or "system_auto"
    executed_at = Column(DateTime, nullable=True)
    verified_at = Column(DateTime, nullable=True)
    rollback_supported = Column(Boolean, default=True)
    rolled_back_at = Column(DateTime, nullable=True)
    audit_log = Column(Text, nullable=True)
    is_simulated = Column(Boolean, default=False)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class ChatConversation(Base):
    """AI SOC Assistant conversation session."""

    __tablename__ = "chat_conversations"

    id = Column(String, primary_key=True)  # UUID
    title = Column(String, nullable=False, default="New SOC Consultation")
    user_id = Column(Integer, nullable=True)
    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class ChatMessage(Base):
    """Messages in an AI SOC Assistant conversation."""

    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    conversation_id = Column(String, ForeignKey("chat_conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    sender = Column(String, nullable=False)  # "user" | "assistant" | "system"
    content = Column(Text, nullable=False)
    tool_calls_json = Column(Text, nullable=True)
    citations_json = Column(Text, nullable=True)
    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class DemoSession(Base):
    """Demonstration and Virtual IoT Laboratory state tracker."""

    __tablename__ = "demo_sessions"

    id = Column(String, primary_key=True)  # UUID
    mode = Column(String, nullable=False)  # "virtual_lab" | "dataset_replay" | "pcap_offline"
    status = Column(String, nullable=False, default="idle")  # idle | running | paused | stopped | completed | failed
    progress = Column(Float, nullable=False, default=0.0)    # 0.0 to 100.0
    total_samples = Column(Integer, nullable=False, default=0)
    processed_samples = Column(Integer, nullable=False, default=0)
    detected_attacks = Column(Integer, nullable=False, default=0)
    config_json = Column(Text, nullable=True)
    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class TrustedDevice(Base):
    """Pinned/trusted device registry for guaranteed demo classification."""

    __tablename__ = "trusted_devices"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ip = Column(String, nullable=False)
    mac = Column(String, nullable=False, unique=True, index=True)
    device_type = Column(String, nullable=False)  # User-confirmed device type
    nickname = Column(String, nullable=True)      # e.g. "Demo Camera"
    pinned_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
    last_seen_ip = Column(String, nullable=False)


class TrafficSample(Base):
    """Time-series traffic samples captured during monitoring cycles."""

    __tablename__ = "traffic_samples"

    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        index=True,
    )
    source_ip = Column(String, nullable=True)
    packet_rate = Column(Float, nullable=False, default=0.0)
    risk_score = Column(Float, nullable=False, default=0.0)
    prediction = Column(String, nullable=False, default="Benign")


class IncidentNote(Base):
    """Analyst investigation and response notes attached to incidents."""

    __tablename__ = "incident_notes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    incident_id = Column(Integer, nullable=False, index=True)
    author_email = Column(String, nullable=False)
    note = Column(Text, nullable=False)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class AuditLogEntry(Base):
    """Persistent security and operational audit trail."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        index=True,
    )
    actor_email = Column(String, nullable=True, index=True)
    actor_role = Column(String, nullable=True)
    action = Column(String, nullable=False, index=True)
    category = Column(String, nullable=False, default="system", index=True)  # auth|mitigation|incident|lab|device|system
    target_type = Column(String, nullable=True)
    target_id = Column(String, nullable=True)
    details_json = Column(Text, nullable=True)
    ip_address = Column(String, nullable=True)


class NotificationRecord(Base):
    """Persistent user/system notifications synced with SSE events."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, nullable=True, index=True)  # None = broadcast to authenticated SOC users
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String, nullable=False, default="info")  # critical|high|medium|info|success
    category = Column(String, nullable=False, default="system")
    incident_id = Column(Integer, nullable=True)
    is_read = Column(Boolean, default=False)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        index=True,
    )


class SystemConfig(Base):
    """Persistent administrator-managed system policy settings."""

    __tablename__ = "system_config"

    key = Column(String, primary_key=True)
    value = Column(String, nullable=False)
    updated_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
    updated_by = Column(String, nullable=True)


# ---- DB engine ----------------------------------------------------------------

_env_db_path = os.getenv("KRONOS_DB_PATH")
_env_db_url = os.getenv("KRONOS_DATABASE_URL")
db_path = (
    Path(_env_db_path).resolve()
    if _env_db_path
    else (Path(__file__).resolve().parents[2] / "data" / "kronos.db")
)
_db_url = _env_db_url or f"sqlite:///{db_path}"

_is_sqlite = _db_url.startswith("sqlite")
_connect_args = {"check_same_thread": False, "timeout": 30} if _is_sqlite else {}

engine = create_engine(
    _db_url,
    connect_args=_connect_args,
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


if _is_sqlite:
    from sqlalchemy import event

    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=10000")
            if ":memory:" not in _db_url:
                cursor.execute("PRAGMA journal_mode=WAL")
        finally:
            cursor.close()


def init_db() -> None:
    if not _env_db_url:
        db_path.parent.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        try:
            # Users migrations
            result = conn.exec_driver_sql("PRAGMA table_info(users)")
            existing_columns = {row[1] for row in result.fetchall()}
            if existing_columns:
                if "role" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN role VARCHAR DEFAULT 'analyst'")
                if "failed_login_attempts" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER DEFAULT 0")
                if "locked_until" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN locked_until DATETIME")
                if "otp_attempts" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN otp_attempts INTEGER DEFAULT 0")
                if "otp_last_sent_at" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN otp_last_sent_at DATETIME")
                if "otp_send_count" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN otp_send_count INTEGER DEFAULT 0")
                if "otp_send_window_start" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN otp_send_window_start DATETIME")
                if "full_name" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN full_name VARCHAR")
                if "email_alerts_critical" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN email_alerts_critical BOOLEAN DEFAULT 0")
                if "flow_window_seconds" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN flow_window_seconds INTEGER DEFAULT 5")
                if "risk_threshold" not in existing_columns:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN risk_threshold VARCHAR DEFAULT 'High'")
                conn.commit()
        except Exception:
            pass

        try:
            # Incidents migrations
            result = conn.exec_driver_sql("PRAGMA table_info(incidents)")
            inc_cols = {row[1] for row in result.fetchall()}
            if inc_cols:
                if "occurrence_count" not in inc_cols:
                    conn.exec_driver_sql("ALTER TABLE incidents ADD COLUMN occurrence_count INTEGER DEFAULT 1")
                if "last_seen_at" not in inc_cols:
                    conn.exec_driver_sql("ALTER TABLE incidents ADD COLUMN last_seen_at DATETIME")
                if "run_id" not in inc_cols:
                    conn.exec_driver_sql("ALTER TABLE incidents ADD COLUMN run_id VARCHAR")
                if "status" not in inc_cols:
                    conn.exec_driver_sql("ALTER TABLE incidents ADD COLUMN status VARCHAR DEFAULT 'Awaiting Review'")
                if "destination_ip" not in inc_cols:
                    conn.exec_driver_sql("ALTER TABLE incidents ADD COLUMN destination_ip VARCHAR")
                if "protocol" not in inc_cols:
                    conn.exec_driver_sql("ALTER TABLE incidents ADD COLUMN protocol VARCHAR")
                conn.commit()
        except Exception:
            pass


def is_lab_enabled(db) -> bool:
    """Return True if the administrator has enabled Research / Developer Lab features."""
    row = db.query(SystemConfig).filter(SystemConfig.key == "lab_enabled").first()
    if row is None:
        return False
    return str(row.value).strip().lower() in ("1", "true", "yes", "on")


def set_lab_enabled(db, enabled: bool, actor_email: str | None = None) -> bool:
    """Persist administrator laboratory availability policy."""
    row = db.query(SystemConfig).filter(SystemConfig.key == "lab_enabled").first()
    val = "true" if enabled else "false"
    if row is None:
        row = SystemConfig(key="lab_enabled", value=val, updated_by=actor_email)
        db.add(row)
    else:
        row.value = val
        row.updated_by = actor_email
        row.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    return enabled


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Ensure database tables and migrations exist on module import
init_db()
