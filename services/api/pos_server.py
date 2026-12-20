"""Packaged FastAPI server entry point for the Admin installer.

This module does not change existing POS business logic. It adds a small
production launcher around ``app.main:app`` with:

- a database readiness retry (PostgreSQL starts as an independent service),
- configurable logging,
- graceful signal handling through uvicorn,
- a separate ``--migrate`` mode so Alembic runs only during install/upgrade,
- optional self-signed TLS certificate generation for trusted LAN HTTPS/WSS.

Development usage is unchanged: ``python -m uvicorn app.main:app ...``.
"""
from __future__ import annotations

import argparse
import getpass
import ipaddress
import json
import logging
import os
import re
import socket
import sys
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text


def _runtime_root() -> Path:
    """Writable directory next to pos-server.exe (or the source file)."""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def _ensure_default_env() -> None:
    env_file = _runtime_root() / ".env"
    if not env_file.exists():
        try:
            env_file.write_text(
                "DATABASE_URL=postgresql+psycopg2://postgres:YOUR_PASSWORD@127.0.0.1:5432/pos\n"
                "HOST=0.0.0.0\n"
                "PORT=8000\n",
                encoding="utf-8",
            )
        except OSError:
            pass


_ensure_default_env()
load_dotenv(dotenv_path=_runtime_root() / ".env")

LOG_DIR = Path(os.getenv("POS_LOG_DIR", Path.cwd() / "logs"))
LOG_DIR.mkdir(parents=True, exist_ok=True)


def runtime_root() -> Path:
    """Writable runtime directory containing .env and setup_complete.json."""
    return _runtime_root()


def resource_root() -> Path:
    """Bundled read-only resources (Alembic config and migration scripts)."""
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS", runtime_root()))
    return runtime_root()


def default_api_root() -> Path:
    """Backward-compatible alias for the bundled resource root."""
    return resource_root()


def env_file_path() -> Path:
    return runtime_root() / ".env"


def setup_marker_path() -> Path:
    return runtime_root() / "setup_complete.json"


DEFAULT_DATABASE_URL = "postgresql+psycopg2://postgres:postgres@127.0.0.1:5432/pos"
IDENTIFIER_RE = re.compile(r"^[A-Za-z0-9_-]+$")


def database_parts(url: str | None = None) -> dict[str, str | int]:
    """Read host/port/database/user/password from a SQLAlchemy URL."""
    from sqlalchemy.engine import make_url

    parsed = make_url(url or os.getenv("DATABASE_URL") or DEFAULT_DATABASE_URL)
    return {
        "host": parsed.host or "127.0.0.1",
        "port": int(parsed.port or 5432),
        "database": parsed.database or "pos",
        "username": parsed.username or "postgres",
        "password": parsed.password or "",
    }


def build_database_url(parts: dict[str, str | int]) -> str:
    user = quote_plus(str(parts["username"]))
    password = quote_plus(str(parts["password"]))
    return (
        f"postgresql+psycopg2://{user}:{password}@"
        f"{parts['host']}:{parts['port']}/{parts['database']}"
    )


def set_env_value(key: str, value: str) -> None:
    """Persist one key in .env and in the current process environment."""
    path = env_file_path()
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    output: list[str] = []
    replaced = False
    for line in lines:
        if line.strip().startswith(f"{key}="):
            output.append(f"{key}={value}")
            replaced = True
        else:
            output.append(line)
    if not replaced:
        output.append(f"{key}={value}")
    path.write_text("\n".join(output).rstrip() + "\n", encoding="utf-8")
    os.environ[key] = value


def mark_setup_complete(parts: dict[str, str | int]) -> None:
    """Best-effort marker; schema readiness is the authoritative check."""
    try:
        setup_marker_path().write_text(
            json.dumps(
                {
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                    "database": parts["database"],
                    "host": parts["host"],
                    "port": parts["port"],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
    except OSError as exc:  # noqa: BLE001 - marker is informational only
        logging.getLogger("pos.setup").warning("Could not write setup marker: %s", exc)


def database_is_ready() -> bool:
    """Quick connectivity + schema check; never waits/retries here."""
    engine = create_engine(os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL), pool_pre_ping=True)
    try:
        with engine.connect() as conn:
            inspector = inspect(conn)
            return inspector.has_table("users") and inspector.has_table("alembic_version")
    except Exception:  # noqa: BLE001 - any failure means setup is needed
        return False
    finally:
        engine.dispose()


def _sql_identifier(value: str) -> str:
    if not IDENTIFIER_RE.fullmatch(value):
        raise ValueError(f"Invalid PostgreSQL identifier: {value}")
    return f'"{value}"'


def verify_database_connection(url: str) -> None:
    """Raise if the configured database cannot be reached."""
    engine = create_engine(url, pool_pre_ping=True)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    finally:
        engine.dispose()


def create_database_if_missing(
    parts: dict[str, str | int], super_user: str, super_password: str
) -> None:
    """Create the app role/database when PostgreSQL blocks the first connection."""
    admin_parts = dict(parts)
    admin_parts["database"] = "postgres"
    admin_parts["username"] = super_user
    admin_parts["password"] = super_password
    engine = create_engine(build_database_url(admin_parts), isolation_level="AUTOCOMMIT")

    role = _sql_identifier(str(parts["username"]))
    database = _sql_identifier(str(parts["database"]))
    password_literal = str(parts["password"]).replace("'", "''")

    try:
        with engine.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_roles WHERE rolname=:name"), {"name": parts["username"]}
            ).scalar()
            if not exists:
                logging.getLogger("pos.setup").info("Creating database role '%s'", parts["username"])
                conn.execute(text(f"CREATE USER {role} WITH PASSWORD '{password_literal}'"))
            else:
                logging.getLogger("pos.setup").info("Updating password for role '%s'", parts["username"])
                conn.execute(text(f"ALTER ROLE {role} WITH PASSWORD '{password_literal}'"))

            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname=:name"), {"name": parts["database"]}
            ).scalar()
            if not exists:
                logging.getLogger("pos.setup").info("Creating database '%s'", parts["database"])
                conn.execute(text(f"CREATE DATABASE {database} OWNER {role}"))
    finally:
        engine.dispose()

    verify_database_connection(build_database_url(parts))


def prompt_database_setup() -> dict[str, str | int]:
    """Interactive first-run setup. Called only by --setup or an interactive launch."""
    if not sys.stdin.isatty():
        raise RuntimeError(
            "Database setup is required. Start POS Setup Database from the Start Menu "
            "or run 'pos-server.exe --setup' in a terminal to enter the PostgreSQL password once."
        )

    current = database_parts()
    print("POS first-run database setup")
    print("Enter the PostgreSQL connection details. The password is stored in .env and")
    print("will not be requested again on normal startup.")
    parts: dict[str, str | int] = {
        "host": input(f"  Host [{current['host']}]: ").strip() or current["host"],
        "port": input(f"  Port [{current['port']}]: ").strip() or current["port"],
        "database": input(f"  Database [{current['database']}]: ").strip() or current["database"],
        "username": input(f"  User [{current['username']}]: ").strip() or current["username"],
        "password": "",
    }
    parts["port"] = int(str(parts["port"]))

    while True:
        password = getpass.getpass("  Password (hidden): ")
        confirm = getpass.getpass("  Confirm password: ")
        if password == confirm:
            break
        print("Passwords do not match. Try again.")
    parts["password"] = password

    url = build_database_url(parts)
    os.environ["DATABASE_URL"] = url

    try:
        verify_database_connection(url)
    except Exception:  # noqa: BLE001 - locked/missing DB is handled below
        print("Could not connect with those details.")
        if str(parts["username"]) == "postgres":
            # Avoid asking the same PostgreSQL password twice on a fresh install.
            super_user = str(parts["username"])
            super_password = str(parts["password"])
        else:
            super_user = input("  PostgreSQL superuser [postgres]: ").strip() or "postgres"
            super_password = getpass.getpass("  Superuser password (blank if none): ")
        create_database_if_missing(parts, super_user, super_password)

    # Persist only after the connection and schema prerequisites are confirmed.
    set_env_value("DATABASE_URL", url)
    logging.getLogger("pos.setup").info("Running database migrations")
    run_migrations()
    mark_setup_complete(parts)
    print("Database setup complete. Normal startup will not ask for the password again.")
    return parts


def ensure_database_ready() -> None:
    """Run schema setup on first launch; prompt only when interactive setup is needed."""
    if database_is_ready():
        return

    try:
        logging.getLogger("pos.startup").info("Database schema missing; running first-run migrations")
        run_migrations()
        mark_setup_complete(database_parts())
        return
    except Exception as exc:  # noqa: BLE001 - prompt only in interactive first run
        logging.getLogger("pos.startup").warning("Automatic migration unavailable: %s", exc)

    if setup_marker_path().exists() and not sys.stdin.isatty():
        raise RuntimeError(
            "Database is unavailable. Check the password in .env or run "
            "'pos-server.exe --setup' again."
        )
    prompt_database_setup()


def configure_logging() -> None:
    log_file = LOG_DIR / "api.log"
    logging.basicConfig(
        level=getattr(logging, os.getenv("POS_LOG_LEVEL", "INFO").upper(), logging.INFO),
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
        handlers=[
            logging.FileHandler(log_file, encoding="utf-8"),
            logging.StreamHandler(sys.stdout),
        ],
    )


def _db_url() -> str:
    return os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://postgres:postgres@localhost:5432/pos",
    )


def wait_for_database(timeout: int = 120) -> None:
    """Retry PostgreSQL connectivity; fail fast with a useful log message."""
    from sqlalchemy import create_engine, text

    deadline = time.monotonic() + timeout
    last_error: Exception | None = None
    while time.monotonic() < deadline:
        engine = create_engine(_db_url(), pool_pre_ping=True, future=True)
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            engine.dispose()
            logging.getLogger("pos.startup").info("PostgreSQL is ready")
            return
        except Exception as exc:  # noqa: BLE001 - startup retry is intentionally broad
            last_error = exc
            engine.dispose()
            time.sleep(2)
    raise RuntimeError(f"PostgreSQL did not become ready in {timeout}s: {last_error}")


def run_migrations() -> int:
    """Run Alembic once. Used by installer/upgrade scripts only."""
    from alembic import command
    from alembic.config import Config

    root = Path(os.getenv("POS_API_ROOT", str(resource_root())))
    cfg = Config(str(root / "alembic.ini"))
    cfg.set_main_option("script_location", str(root / "alembic"))
    command.upgrade(cfg, "head")
    logging.getLogger("pos.migrate").info("Alembic migrations are up to date")
    return 0


def generate_self_signed_cert(hosts: list[str], cert_file: Path, key_file: Path, days: int) -> int:
    """Create a self-signed cert for the given DNS names/IP addresses.

    The installer helper imports the generated certificate into the local
    Trusted Root store so Electron, Biller terminals, and browsers can use
    HTTPS/WSS without a public certificate authority.
    """
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    if not hosts:
        raise ValueError("At least one --cert-host value is required")
    cert_file.parent.mkdir(parents=True, exist_ok=True)
    key_file.parent.mkdir(parents=True, exist_ok=True)

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name(
        [
            x509.NameAttribute(NameOID.COUNTRY_NAME, "US"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Department Store POS"),
            x509.NameAttribute(NameOID.COMMON_NAME, hosts[0]),
        ]
    )
    builder = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(datetime.now(timezone.utc) - timedelta(days=1))
        .not_valid_after(datetime.now(timezone.utc) + timedelta(days=max(1, days)))
    )

    alt_names: list[x509.GeneralName] = []
    for host in hosts:
        host = host.strip()
        if not host:
            continue
        try:
            alt_names.append(x509.IPAddress(ipaddress.ip_address(host)))
        except ValueError:
            alt_names.append(x509.DNSName(host))
    builder = builder.add_extension(x509.SubjectAlternativeName(alt_names), critical=False)
    builder = builder.add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
    cert = builder.sign(key, hashes.SHA256())

    key_file.write_bytes(
        key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    cert_file.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    try:
        os.chmod(key_file, 0o600)
    except OSError:
        pass
    logging.getLogger("pos.cert").info("Generated TLS certificate for %s", ", ".join(hosts))
    return 0


def start_discovery_responder(api_port: int) -> None:
    """Answer the desktop apps' UDP broadcast so they can find this server.

    The response intentionally omits ``host``; Electron uses the packet's
    source address, which is the correct LAN IP for the interface that received
    the broadcast.
    """
    discovery_port = int(os.getenv("POS_DISCOVERY_PORT", "41234"))

    def worker() -> None:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        try:
            sock.bind(("0.0.0.0", discovery_port))
        except OSError as exc:  # noqa: BLE001 - discovery is best-effort
            logging.getLogger("pos.discovery").warning(
                "LAN discovery disabled on port %s: %s", discovery_port, exc
            )
            sock.close()
            return

        logging.getLogger("pos.discovery").info(
            "LAN discovery listening on UDP %s", discovery_port
        )
        response = json.dumps(
            {"service": "pos-api", "port": api_port, "name": "POS Server"}
        ).encode("utf8")
        while True:
            try:
                data, addr = sock.recvfrom(1024)
            except OSError:
                break
            if data.strip() != b"POS_DISCOVER_V1":
                continue
            try:
                sock.sendto(response, addr)
            except OSError:
                pass

    threading.Thread(target=worker, name="pos-discovery", daemon=True).start()


def serve(args: argparse.Namespace) -> int:
    import uvicorn

    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8000"))
    try:
        ensure_database_ready()
    except Exception as exc:  # noqa: BLE001 - surface a clean operator message
        logging.getLogger("pos.startup").error("Database setup failed: %s", exc)
        print(f"Database setup failed: {exc}", file=sys.stderr)
        return 1
    wait_for_database(int(os.getenv("POS_DB_WAIT_SECONDS", "120")))

    # Import after setup so app.database binds to the final DATABASE_URL.
    from app.main import app
    logging.getLogger("pos.startup").info("Starting POS API on %s:%s", host, port)
    start_discovery_responder(port)

    cert_file = args.cert_file or os.getenv("POS_TLS_CERTFILE")
    key_file = args.key_file or os.getenv("POS_TLS_KEYFILE")
    tls_enabled = args.https or bool(cert_file and key_file)
    if bool(cert_file) != bool(key_file):
        raise RuntimeError("Both TLS certificate and key must be configured")

    uvicorn.run(
        app,
        host=host,
        port=port,
        reload=False,
        workers=1,
        log_config=None,
        access_log=True,
        ssl_certfile=str(cert_file) if tls_enabled else None,
        ssl_keyfile=str(key_file) if tls_enabled else None,
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Department Store POS API server")
    parser.add_argument("--setup", action="store_true", help="Interactive first-run database setup (prompts for the PostgreSQL password once)")
    parser.add_argument("--migrate", action="store_true", help="Run Alembic migrations and exit")
    parser.add_argument("--check-db", action="store_true", help="Check PostgreSQL connectivity and exit")
    parser.add_argument("--generate-cert", action="store_true", help="Generate a self-signed TLS certificate and exit")
    parser.add_argument("--cert-host", action="append", default=[], help="DNS name or IP for the generated certificate (repeatable)")
    parser.add_argument("--cert-file", type=Path, help="TLS certificate PEM file")
    parser.add_argument("--key-file", type=Path, help="TLS private key PEM file")
    parser.add_argument("--cert-days", type=int, default=825, help="Generated certificate validity in days")
    parser.add_argument("--https", action="store_true", help="Serve HTTPS/WSS using configured cert/key")
    args = parser.parse_args()

    configure_logging()
    if args.setup:
        try:
            prompt_database_setup()
            return 0
        except Exception as exc:  # noqa: BLE001 - interactive setup errors are operator-facing
            logging.getLogger("pos.setup").error("Setup failed: %s", exc)
            print(f"Setup failed: {exc}", file=sys.stderr)
            return 1
    if args.generate_cert:
        cert_file = args.cert_file or Path(os.getenv("POS_TLS_CERTFILE", runtime_root() / "tls" / "cert.pem"))
        key_file = args.key_file or Path(os.getenv("POS_TLS_KEYFILE", runtime_root() / "tls" / "key.pem"))
        return generate_self_signed_cert(args.cert_host, cert_file, key_file, args.cert_days)
    if args.migrate:
        return run_migrations()
    if args.check_db:
        wait_for_database(int(os.getenv("POS_DB_WAIT_SECONDS", "30")))
        return 0
    return serve(args)


if __name__ == "__main__":
    raise SystemExit(main())
