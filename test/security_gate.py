"""Enforce and report the mandatory security-test inventory for CI."""

from collections import defaultdict
from hashlib import sha256
import json
import os
from pathlib import Path
import tomllib

import pytest


def _function_id(nodeid: str) -> str:
    path, separator, function = nodeid.partition("::")
    return path + separator + function.partition("[")[0]


class SecurityGate:
    def __init__(self, config: pytest.Config) -> None:
        self.preflight_failed = False
        self.required = os.getenv("REQUIRE_SECURITY_DB_TESTS") == "1"
        self.report_path = Path(os.getenv("SECURITY_GATE_REPORT") or "security-gate-report.json")
        inventory_path = Path(
            os.getenv("SECURITY_INVENTORY_PATH") or config.rootpath / "test/security_inventory.toml"
        )
        self.inventory_sha256 = None
        self.inventory: dict[str, int] = {}
        self.violations: list[str] = []
        self.collected: set[str] = set()
        self.deselected: set[str] = set()
        self.marked: set[str] = set()
        self.results: dict[str, list[pytest.TestReport]] = defaultdict(list)
        try:
            content = inventory_path.read_bytes()
            self.inventory_sha256 = sha256(content).hexdigest()
            entries = tomllib.loads(content.decode("utf-8"))["tests"]
            if not isinstance(entries, list) or not entries:
                raise ValueError("expected a nonempty list of [[tests]] entries")
            for entry in entries:
                nodeid, kind, covers, minimum = (
                    entry["id"], entry["kind"], entry["covers"], entry["min_cases"],
                )
                if (
                    not isinstance(nodeid, str)
                    or nodeid.count("::") != 1
                    or not nodeid.partition("::")[0].endswith(".py")
                    or not nodeid.partition("::")[2].startswith("test_")
                    or nodeid != _function_id(nodeid)
                    or nodeid in self.inventory
                    or kind not in ("db", "unit")
                    or not isinstance(covers, list)
                    or not covers
                    or any(not isinstance(item, str) or not item.strip() for item in covers)
                    or type(minimum) is not int
                    or minimum < 1
                ):
                    raise ValueError(f"invalid or duplicate inventory entry: {nodeid!r}")
                self.inventory[nodeid] = minimum
        except (OSError, ValueError, TypeError, KeyError) as exc:
            self.violations.append(f"Cannot load security inventory: {exc}")

    def pytest_collection(self) -> None:
        if not self.required:
            return
        for name in ("TEST_DATABASE_URL", "TEST_MCP_DATABASE_URL"):
            if not os.getenv(name, "").strip():
                self.violations.append(f"Missing required database setting: {name}")
        if self.violations:
            self.preflight_failed = True
            pytest.exit("; ".join(self.violations), returncode=pytest.ExitCode.USAGE_ERROR)

    def _record_markers(self, items: list[pytest.Item]) -> None:
        self.marked.update(item.nodeid for item in items if item.get_closest_marker("security_db"))

    def pytest_collection_finish(self, session: pytest.Session) -> None:
        self.collected.update(item.nodeid for item in session.items)
        self._record_markers(session.items)

    def pytest_deselected(self, items: list[pytest.Item]) -> None:
        self.deselected.update(item.nodeid for item in items)
        self._record_markers(items)

    def pytest_runtest_logreport(self, report: pytest.TestReport) -> None:
        self.results[report.nodeid].append(report)

    @pytest.hookimpl(trylast=True)
    def pytest_sessionfinish(self, session: pytest.Session, exitstatus: int) -> None:
        entries = {nodeid: dict(id=nodeid, executed=0, passed=0, skipped=0, deselected=0)
                   for nodeid in self.inventory}
        optional_skips = []
        for nodeid in self.deselected:
            entry = entries.get(_function_id(nodeid))
            if entry is not None:
                entry["deselected"] += 1

        for nodeid, reports in self.results.items():
            entry = entries.get(_function_id(nodeid))
            skipped = any(report.skipped for report in reports)
            xfailed = any(hasattr(report, "wasxfail") for report in reports)
            executed = any(report.when == "call" for report in reports)
            passed = (
                executed and {report.when for report in reports} == {"setup", "call", "teardown"}
                and not xfailed and all(report.passed for report in reports)
            )
            if entry is not None:
                entry["executed"] += int(executed)
                entry["passed"] += int(passed)
                entry["skipped"] += int(skipped)
            elif skipped and nodeid not in self.marked:
                optional_skips.append(nodeid)
            if self.required and (entry is not None or nodeid in self.marked):
                if xfailed:
                    self.violations.append(f"Mandatory test was xfail or xpass: {nodeid}")
                elif skipped:
                    self.violations.append(f"Mandatory test skipped: {nodeid}")
                elif not passed:
                    self.violations.append(f"Mandatory test did not pass: {nodeid}")

        if self.required and not self.preflight_failed:
            collected_functions = {_function_id(nodeid) for nodeid in self.collected}
            for nodeid in self.marked:
                if _function_id(nodeid) not in entries:
                    self.violations.append(f"security_db test missing from inventory: {nodeid}")
            for nodeid, entry in entries.items():
                if nodeid not in collected_functions:
                    self.violations.append(f"Mandatory test was not collected: {nodeid}")
                if entry["deselected"]:
                    self.violations.append(f"Mandatory test was deselected: {nodeid}")
                if entry["executed"] < self.inventory[nodeid]:
                    self.violations.append(
                        f"Mandatory test executed {entry['executed']} cases; "
                        f"minimum is {self.inventory[nodeid]}: {nodeid}"
                    )
            if self.violations and session.exitstatus == pytest.ExitCode.OK:
                session.exitstatus = pytest.ExitCode.TESTS_FAILED

        report = {
            "status": "pass" if session.exitstatus == pytest.ExitCode.OK and not self.violations else "fail",
            "inventory_sha256": self.inventory_sha256,
            "entries": list(entries.values()),
            "violations": sorted(self.violations),
            "optional_skips": sorted(optional_skips),
        }
        self.report_path.parent.mkdir(parents=True, exist_ok=True)
        self.report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    def pytest_terminal_summary(self, terminalreporter) -> None:
        if self.required and self.violations:
            terminalreporter.section("Mandatory security gate")
            for violation in sorted(self.violations):
                terminalreporter.write_line(violation)


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "security_db: mandatory PostgreSQL security acceptance test")
    config.pluginmanager.register(SecurityGate(config), "phase0-security-gate")
